"""流式调用 / 429 自动重试 / 长连接复用的单元验证（本地假接口，不联网）。"""
from __future__ import annotations

import json
import os
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from app import assistant

ANSWER = "现在有 7 台设备在外未点收。"


class MockState:
    rate_limit_left = 0
    ports: list[int] = []
    streams: list[bool] = []


class MockHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args):  # noqa: D401
        pass

    def _json(self, code: int, data: dict) -> None:
        raw = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_POST(self) -> None:
        n = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(n) or b"{}")
        MockState.ports.append(self.client_address[1])
        MockState.streams.append(bool(body.get("stream")))
        if MockState.rate_limit_left > 0:
            MockState.rate_limit_left -= 1
            return self._json(429, {
                "error": {"message": "rate limit reached for RPM try again in 0.4s",
                          "code": "rate_limit_rpm_exceeded"},
                "request_id": "req-429",
            })
        if not body.get("stream"):
            return self._json(200, {"choices": [{"message": {"role": "assistant", "content": ANSWER}}]})
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Transfer-Encoding", "chunked")
        self.end_headers()
        for i in range(0, len(ANSWER), 4):
            ev = {"choices": [{"delta": {"content": ANSWER[i:i + 4]}, "finish_reason": None}]}
            raw = f"data: {json.dumps(ev, ensure_ascii=False)}\n\n".encode()
            self.wfile.write(f"{len(raw):x}\r\n".encode() + raw + b"\r\n")
            self.wfile.flush()
            time.sleep(0.01)
        self.wfile.write(b"0\r\n\r\n")
        self.wfile.flush()


class StreamTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), MockHandler)
        cls.port = cls.srv.server_address[1]
        cls.thread = threading.Thread(target=cls.srv.serve_forever, daemon=True)
        cls.thread.start()
        cls.saved = {k: os.environ.get(k) for k in ("COURSE_BASE_URL", "COURSE_API_KEY", "COURSE_MODEL")}
        os.environ.update({
            "COURSE_BASE_URL": f"http://127.0.0.1:{cls.port}/v1",
            "COURSE_API_KEY": "sk-test",
            "COURSE_MODEL": "deepseek",
        })

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()
        for k, v in cls.saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def setUp(self):
        MockState.rate_limit_left = 0
        MockState.ports.clear()
        MockState.streams.clear()
        assistant.reset_rate_state()

    def test_stream_yields_incrementally_and_reuses_connection(self):
        msgs = [{"role": "system", "content": "sys"}, {"role": "user", "content": "问"}]
        events = list(assistant.stream_completion(msgs, temperature=0.2, timeout=10))
        self.assertTrue(all(k == "delta" for k, _ in events))
        pieces = [p for _, p in events]
        self.assertEqual("".join(pieces), ANSWER)
        self.assertGreater(len(pieces), 3)
        self.assertTrue(all(MockState.streams), "stream=true 必须发给上游")
        # 第二次调用复用同一条 TCP 连接（不重新握手）
        list(assistant.stream_completion(msgs, temperature=0.2, timeout=10))
        self.assertEqual(MockState.ports[0], MockState.ports[1])
        # 非流式也能复用连接
        answer, model = assistant._chat_completion(msgs, temperature=0, timeout=10)
        self.assertEqual((answer, model), (ANSWER, "deepseek"))
        self.assertEqual(MockState.ports[-1], MockState.ports[0])

    def test_stream_retries_on_429(self):
        MockState.rate_limit_left = 1
        events = list(assistant.stream_completion([{"role": "user", "content": "问"}], temperature=0.2, timeout=10))
        notices = [p for k, p in events if k == "notice"]
        pieces = [p for k, p in events if k == "delta"]
        self.assertEqual("".join(pieces), ANSWER)
        self.assertGreaterEqual(len(notices), 1)
        self.assertIn("限流", notices[0])
        self.assertIn("秒", notices[0])
        # notice 必须出现在任何 delta 之前（等待重试时前端就能看到提示）
        self.assertEqual(events[0][0], "notice")
        self.assertEqual(len(MockState.ports), 2)

    def test_429_learns_cap_and_waits_by_window(self):
        """窗口内第 4 次被拒 → 学到每分钟约 3 次；没有 try again 提示时按窗口推算等待时长。"""
        now = time.time()
        assistant._RECENT.extend([now - 20, now - 15, now - 8, now - 1])
        wait = assistant._note_rate_limited({"status": "429", "code": "rate_limit_rpm_exceeded",
                                             "message": "rate limit reached for RPM", "raw": ""})
        self.assertEqual(assistant._RATE_CAP[0], 3)
        self.assertGreaterEqual(wait, 30.0)   # 等最早那次请求滑出 60 秒窗口（约 40 秒）
        self.assertLessEqual(wait, assistant.RATE_WINDOW)
        need = assistant._wait_needed(time.time())
        self.assertGreater(need, 10.0)
        # 学到的上限决定最小间隔（60/cap 秒），而不是每次都干等满一分钟
        self.assertEqual(assistant._pace_text(need, 3),
                         "接口限流（每分钟约 3 次请求）：已自动排队，约 %d 秒后继续…" % max(1, int(need + 0.999)))
        self.assertEqual(assistant._pace_text(20.2), "接口限流（RPM）：已自动排队等待，约 21 秒后继续…")

    def test_queue_notice_then_success(self):
        """解禁后自动放行：先给倒计时提示，再正常出字，不弹错误。"""
        assistant._BLOCK_UNTIL[0] = time.time() + 1.2
        events = list(assistant.stream_completion([{"role": "user", "content": "问"}], temperature=0.2, timeout=10))
        self.assertEqual(events[0][0], "notice")
        self.assertIn("约", events[0][1])
        self.assertEqual("".join(p for k, p in events if k == "delta"), ANSWER)
        self.assertEqual(len(MockState.ports), 1)

    def test_budget_exhausted_reports_429(self):
        """排队超过等待预算才报错，且不会再打上游一次请求。"""
        assistant._BLOCK_UNTIL[0] = time.time() + 120
        with self.assertRaises(RuntimeError) as ctx:
            list(assistant.stream_completion([{"role": "user", "content": "问"}], temperature=0.2,
                                             timeout=10, budget=0.3))
        self.assertIn("HTTP 429", str(ctx.exception))
        self.assertIn("RPM", str(ctx.exception))
        self.assertEqual(MockState.ports, [])

    def test_env_rpm_presets_pace(self):
        """`.env` 里填了 COURSE_RPM 就直接按它排队，不必先撞一次 429。"""
        os.environ['COURSE_RPM'] = '4'
        try:
            assistant.reset_rate_state()
            assistant._wait_needed(time.time())
            self.assertEqual(assistant._RATE_CAP[0], 4)
            self.assertIn('每分钟约 4 次请求', assistant._pace_text(5.0, assistant._RATE_CAP[0]))
            # 刚发过一单：下一单要等到 60/4 秒之后
            assistant._LAST_START[0] = time.time()
            self.assertGreater(assistant._wait_needed(time.time()), 10.0)
        finally:
            os.environ.pop('COURSE_RPM', None)
            assistant.reset_rate_state()

    def test_ask_stream_events(self):
        events = list(assistant.ask_stream("哪些设备已经逾期了？", as_of="2026-12-18"))
        kinds = [e["event"] for e in events]
        self.assertEqual(kinds[0], "meta")
        self.assertEqual(kinds[-1], "done")
        self.assertIn("delta", kinds)
        done = events[-1]["data"]
        self.assertTrue(done["ok"])
        self.assertEqual(done["answer"], ANSWER)
        # 空问题和超长问题直接返回 error 事件，不请求上游
        MockState.ports.clear()
        err = list(assistant.ask_stream("   "))
        self.assertEqual(err[0]["event"], "error")
        self.assertEqual(err[0]["data"]["code"], "empty")
        self.assertEqual(MockState.ports, [])


if __name__ == "__main__":
    unittest.main()
