"""可复跑的业务规则验证。全部在临时数据库副本上运行，不污染交付数据。

运行：python -m unittest discover -s tests -v
"""
from __future__ import annotations

import os
import tempfile
import unittest
from datetime import date
from pathlib import Path

from app import assistant, config, store

HANDOVER = date(2026, 12, 18)


class BusinessRuleTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Path(self.tmp.name) / "test_duty.db"
        self.info = store.init_db(reset=True, db_path=self.db)
        # 单元测试不联网：默认清空课程模型环境变量（需要“已配置”的用例自己设置并还原）
        self._env_saved = {k: os.environ.get(k) for k in ("COURSE_BASE_URL", "COURSE_API_KEY", "COURSE_MODEL")}
        for k in self._env_saved:
            os.environ[k] = ""

    def tearDown(self):
        for k, v in self._env_saved.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        self.tmp.cleanup()

    def test_seed_matches_handover_state(self):
        self.assertEqual((self.info["devices"], self.info["records"]), (36, 72))
        ov = store.overview(HANDOVER, self.db)
        self.assertEqual((ov["total_devices"], ov["in_stock"], ov["out"], ov["overdue"]), (36, 29, 7, 1))
        active = {d["asset_id"] for d in store.list_devices(HANDOVER, self.db) if d["state"] != "in_stock"}
        self.assertEqual(active, {"DK-01", "DK-06", "MT-01", "RB-03", "TH-04", "UG-02", "US-04"})
        overdue = [d for d in store.list_devices(HANDOVER, self.db) if d["state"] == "overdue"]
        self.assertEqual([d["asset_id"] for d in overdue], ["MT-01"])

    def test_model_not_sufficient_to_identify_asset(self):
        devices = store.list_devices(HANDOVER, self.db)
        esp32 = [d["asset_id"] for d in devices if d["model"] == "ESP32-DevKitC"]
        self.assertEqual(len(esp32), 8)
        self.assertEqual(len({d["asset_id"] for d in devices}), 36)

    def test_checkout_blocked_until_checked_in(self):
        r = store.checkout("DK-04", "测试代称", "蓝牙调试", "2026-12-24", "陈佑楷",
                           at="2026-12-18 18:10", db_path=self.db)
        self.assertEqual(r["ledger_ref"], "07-01")
        self.assertEqual(r["source"], "app")
        with self.assertRaises(store.BusinessError) as ctx:
            store.checkout("DK-04", "另一个代称", "", None, "陈佑楷",
                           at="2026-12-18 18:20", db_path=self.db)
        self.assertEqual(ctx.exception.code, "already_out")

        done = store.checkin("DK-04", "周未", at="2026-12-19 09:00", db_path=self.db)
        self.assertEqual(done["checkin_teacher"], "周未")
        again = store.checkout("DK-04", "第三位代称", "", None, "陈佑楷",
                               at="2026-12-19 10:00", db_path=self.db)
        self.assertEqual(again["ledger_ref"], "07-02")
        history = store.list_records(asset_id="DK-04", db_path=self.db)
        self.assertEqual(len(history), 3)  # 原始 1 笔 + 新借出 2 笔
        self.assertTrue(any(r["borrower"] == "测试代称" for r in history))

    def test_due_date_and_chat_do_not_replace_checkin(self):
        # MT-01 约定 12-17，基准 12-18 已逾期，但没有点收签认
        mt = next(d for d in store.list_devices(HANDOVER, self.db) if d["asset_id"] == "MT-01")
        self.assertEqual(mt["state"], "overdue")
        conn = store.connect(self.db)
        try:
            active = store.active_record(conn, "MT-01")
        finally:
            conn.close()
        self.assertIsNotNone(active)
        self.assertIsNone(active["checkin_at"])
        with self.assertRaises(store.BusinessError) as ctx:
            store.checkout("MT-01", "测试代称", "", None, "陈佑楷", db_path=self.db)
        self.assertEqual(ctx.exception.code, "already_out")

    def test_correction_is_audited(self):
        target = next(r for r in store.list_records(asset_id="DK-06", db_path=self.db) if not r["checkin_at"])
        updated = store.update_record(target["id"], {"borrower": "核对后代称"}, db_path=self.db)
        self.assertEqual(updated["borrower"], "核对后代称")
        logs = store.audit_logs(20, self.db)
        self.assertTrue(any(log["action"] == "correct" for log in logs))

    def test_assistant_never_guesses_and_never_writes(self):
        ctx = {"today": "2026-12-18", "devices": store.list_devices(HANDOVER, self.db)}
        before = store.overview(HANDOVER, self.db)["total_records"]

        ambiguous = assistant.parse_message("上次那块 ESP32 借我一下", ctx)
        self.assertEqual(ambiguous.status, "needs_review")
        self.assertIsNone(ambiguous.draft["asset_id"])
        self.assertEqual(len(ambiguous.candidates), 8)

        clue = assistant.parse_message("马彦彬只在群里问了 DK-04，人还没来", ctx)
        self.assertEqual(clue.status, "needs_review")
        self.assertEqual(clue.intent, "unknown")

        clear = assistant.parse_message("黄博远想借 ESP32，DK-06，串口联调，下周一送回", ctx)
        self.assertEqual(clear.status, "ok")
        self.assertEqual(clear.intent, "checkout")
        self.assertEqual(clear.draft["asset_id"], "DK-06")
        self.assertEqual(clear.draft["due_date"], "2026-12-21")
        self.assertEqual(store.overview(HANDOVER, self.db)["total_records"], before)


    def test_master_data_add_and_protect_history(self):
        before = store.overview(HANDOVER, self.db)
        store.add_teacher("测试老师", self.db)
        self.assertIn("测试老师", store.list_teachers(self.db))
        dev = store.add_device({
            "asset_id": "zz-99", "name": "测试开发板",
            "model": "ESP32-DevKitC", "home_location": "嵌入式区 A1",
        }, self.db)
        self.assertEqual(dev["asset_id"], "ZZ-99")
        self.assertEqual(store.overview(HANDOVER, self.db)["total_devices"], before["total_devices"] + 1)
        store.checkout("ZZ-99", "测试代称", "", None, "测试老师",
                       at="2026-12-18 18:10", db_path=self.db)
        with self.assertRaises(store.BusinessError) as ctx:
            store.delete_device("ZZ-99", self.db)
        self.assertEqual(ctx.exception.code, "device_in_use")
        with self.assertRaises(store.BusinessError) as ctx2:
            store.delete_teacher("测试老师", self.db)
        self.assertEqual(ctx2.exception.code, "teacher_in_use")
        store.checkin("ZZ-99", "测试老师", at="2026-12-18 19:00", db_path=self.db)
        # 已点收但仍有历史，设备仍不可删
        with self.assertRaises(store.BusinessError) as ctx3:
            store.delete_device("ZZ-99", self.db)
        self.assertEqual(ctx3.exception.code, "device_in_use")
        logs = store.audit_logs(20, self.db)
        actions = {log["action"] for log in logs}
        self.assertTrue({"add_teacher", "add_device"}.issubset(actions))

    def test_master_data_delete_unused(self):
        store.add_teacher("临时老师", self.db)
        store.add_device({
            "asset_id": "XX-01", "name": "临时设备",
            "model": "ESP32-DevKitC", "home_location": "嵌入式区 A1",
        }, self.db)
        store.delete_teacher("临时老师", self.db)
        store.delete_device("XX-01", self.db)
        self.assertNotIn("临时老师", store.list_teachers(self.db))
        self.assertNotIn("XX-01", [d["asset_id"] for d in store.list_devices(HANDOVER, self.db)])

    # ------------------------------------------------------------------
    # AI 提问：与 .env 联动、错误原因透传（不真的联网）
    # ------------------------------------------------------------------
    def test_ask_requires_env(self):
        keys = ("COURSE_BASE_URL", "COURSE_API_KEY", "COURSE_MODEL")
        saved = {k: os.environ.get(k) for k in keys}
        try:
            for k in keys:
                os.environ[k] = ""
            res = assistant.ask_question("现在有几台设备在外？", as_of="2026-12-18", db_path=self.db)
            self.assertEqual((res["ok"], res["configured"], res["code"]), (False, False, "no_api"))
            self.assertIn("COURSE_BASE_URL", res["message"])
            self.assertEqual(assistant.ask_question("  ", db_path=self.db)["code"], "empty")
            self.assertEqual(assistant.ask_question("设备" * 600, db_path=self.db)["code"], "too_long")
            status = assistant.qa_status()
            self.assertFalse(status["configured"])
            self.assertEqual(status["missing"], ["COURSE_BASE_URL", "COURSE_API_KEY", "COURSE_MODEL"])
            self.assertEqual(assistant.test_connection()["code"], "no_api")
        finally:
            for k, v in saved.items():
                if v is None:
                    os.environ.pop(k, None)
                else:
                    os.environ[k] = v

    def test_ask_context_and_error_detail(self):
        keys = ("COURSE_BASE_URL", "COURSE_API_KEY", "COURSE_MODEL")
        saved = {k: os.environ.get(k) for k in keys}
        orig = (assistant._post_chat, assistant._supports_thinking_toggle)
        seen = {}
        try:
            os.environ.update({"COURSE_BASE_URL": "https://dashscope.aliyuncs.com/compatible-mode/v1/",
                               "COURSE_API_KEY": "sk-test-0000000000000000",
                               "COURSE_MODEL": "qwen3.8-flash"})
            self.assertEqual(assistant._endpoint(os.environ["COURSE_BASE_URL"]),
                             "https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions")
            self.assertEqual(assistant._endpoint("https://x/v1/chat/completions/"), "https://x/v1/chat/completions")
            self.assertTrue(assistant._supports_thinking_toggle(os.environ["COURSE_BASE_URL"], "qwen3.8-flash"))
            self.assertFalse(assistant._supports_thinking_toggle("https://api.example.com/v1", "qwen3.8-flash"))
            self.assertEqual(assistant.qa_status()["key_hint"], "sk-tes…0000")

            def fake_post(base, key, body, timeout, **kw):
                seen["body"] = body
                return {"choices": [{"message": {"role": "assistant", "content": "现在有 7 台在外。"}}]}, 200
            assistant._post_chat = fake_post
            res = assistant.ask_question("哪些设备已经逾期了？", as_of="2026-12-18", db_path=self.db)
            self.assertTrue(res["ok"])
            self.assertEqual(res["answer"], "现在有 7 台在外。")
            self.assertIs(seen["body"].get("enable_thinking"), False)
            msgs = seen["body"]["messages"]
            self.assertEqual(msgs[0]["role"], "system")
            self.assertIn(assistant.QA_RULES, msgs[0]["content"])
            self.assertEqual(msgs[-1], {"role": "user", "content": "哪些设备已经逾期了？"})
            prompt = msgs[0]["content"] + "\n" + msgs[-1]["content"]
            for needle in ("在外未点收 7", "其中逾期 1", "MT-01", "DK-06", "在柜 29",
                           "【使用规则】", "【全部设备台账】", "【最近登记 12 笔", "哪些设备已经逾期了？"):
                self.assertIn(needle, prompt)
            # 429 的提示文案要点明 RPM 限流与等待重试
            detail = {"status": "429", "code": "rate_limit_rpm_exceeded",
                      "message": "rate limit reached for RPM try again in 1.2s", "request_id": "r1", "retried": 2, "raw": ""}
            msg = assistant._error_text(detail, 429)
            self.assertIn("HTTP 429", msg)
            self.assertIn("RPM", msg)
            self.assertIn("已自动等待重试 2 次", msg)
            self.assertAlmostEqual(assistant._retry_delay({"message": "try again in 1.2s"}, 0), 1.2, places=3)
            self.assertEqual(assistant._retry_delay({"retry_after": "2"}, 0), 2.0)
            self.assertEqual(assistant._parse_sse_payload('data: {"choices":[{"delta":{"content":"你好"}}]}'),
                             ("你好", ""))
            self.assertEqual(assistant._parse_sse_payload("data: [DONE]"), ("", "[DONE]"))
            self.assertIsNone(assistant._parse_sse_payload("data: {not json}"))

            # 403 时把服务端 error.message / code / request_id 与排查建议交给界面
            def forbidden(base, key, body, timeout, **kw):
                detail = {"status": "403", "code": "access_denied",
                          "message": "Access denied by API-Key restrictions.", "request_id": "req-123", "raw": ""}
                return {"_error": detail}, 403
            assistant._post_chat = forbidden
            res2 = assistant.test_connection()
            self.assertEqual(res2["code"], "model_error")
            self.assertIn("HTTP 403", res2["message"])
            self.assertIn("Access denied by API-Key restrictions.", res2["message"])
            self.assertIn("req-123", res2["message"])
            self.assertIn("访问模型范围", res2["message"])
        finally:
            assistant._post_chat, assistant._supports_thinking_toggle = orig
            for k, v in saved.items():
                if v is None:
                    os.environ.pop(k, None)
                else:
                    os.environ[k] = v


if __name__ == "__main__":
    unittest.main()
