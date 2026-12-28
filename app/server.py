"""零新增 Web 依赖的 HTTP 服务：静态页面 + 借还业务 API。

启动：python -m app.server [--host 127.0.0.1] [--port 8000]
"""
from __future__ import annotations

import argparse
import json
import mimetypes
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from . import assistant, config, store

MAX_BODY = 256 * 1024
MIME_EXTRA = {
    ".webp": "image/webp",
    ".svg": "image/svg+xml",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
}


class ApiError(Exception):
    def __init__(self, message: str, status: int = 400, code: str = "bad_request"):
        super().__init__(message)
        self.message = message
        self.status = status
        self.code = code


class Handler(BaseHTTPRequestHandler):
    server_version = "DutyDesk/1.2"
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:
        print(f"[{self.log_date_time_string()}] {fmt % args}")

    # ---------- 基础响应 ----------
    def _send(self, status: int, body: bytes, content_type: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, data: dict | list, status: int = 200) -> None:
        self._send(status, json.dumps(data, ensure_ascii=False).encode("utf-8"),
                   "application/json; charset=utf-8")

    def _sse(self, events) -> None:
        """把事件生成器以 SSE（chunked）流式写给前端；客户端断开即停止。"""
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-transform")
        self.send_header("Connection", "close")
        self.send_header("X-Accel-Buffering", "no")
        self.send_header("Transfer-Encoding", "chunked")
        self.end_headers()
        self.close_connection = True
        try:
            for ev in events:
                body = (f"event: {ev.get('event', 'message')}\n"
                        f"data: {json.dumps(ev.get('data', {}), ensure_ascii=False)}\n\n").encode("utf-8")
                self.wfile.write(f"{len(body):x}\r\n".encode("ascii") + body + b"\r\n")
                self.wfile.flush()
            self.wfile.write(b"0\r\n\r\n")
            self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            close = getattr(events, "close", None)
            if close:
                close()

    def _body(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        if length > MAX_BODY:
            raise ApiError("请求体过大", 413, "too_large")
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ApiError("请求体不是合法 JSON", 400, "bad_json") from exc
        if not isinstance(data, dict):
            raise ApiError("请求体应为 JSON 对象", 400, "bad_json")
        return data

    def _static(self, rel: str) -> None:
        rel = rel.lstrip("/")
        if rel.startswith("static/"):
            rel = rel[len("static/"):]
        if rel in ("", "index.html"):
            target = config.STATIC_DIR / "index.html"
        else:
            target = (config.STATIC_DIR / rel).resolve()
            root = config.STATIC_DIR.resolve()
            if root not in target.parents and target != root:
                raise ApiError("禁止访问该路径", 403, "forbidden")
        if not target.is_file():
            raise ApiError("文件不存在", 404, "not_found")
        ctype = MIME_EXTRA.get(target.suffix.lower()) or mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        self._send(200, target.read_bytes(), ctype)

    def _dispatch(self, method: str) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        query = {k: v[0] for k, v in parse_qs(parsed.query).items()}
        try:
            if method == "GET" and not path.startswith("/api/"):
                return self._static(path)
            if method == "GET" and path == "/api/health":
                return self._json({"ok": True, "model_mode": "course_model" if config.model_ready() else "offline_stub"})
            if method == "GET" and path == "/api/ai/status":
                return self._json(assistant.qa_status())
            if method == "POST" and path == "/api/ai/test":
                return self._json(assistant.test_connection())
            if method == "GET" and path == "/api/bootstrap":
                as_of = config.as_of_date(query.get("as_of"))
                return self._json({
                    "overview": store.overview(as_of),
                    "devices": store.list_devices(as_of),
                    "active_records": [r for r in store.list_records(state="active", as_of=as_of)
                                       + store.list_records(state="overdue", as_of=as_of)],
                    "model_mode": "course_model" if config.model_ready() else "offline_stub",
                    "teachers": store.list_teachers(),
                    "handover_at": config.HANDOVER_AT,
                })
            if method == "GET" and path == "/api/overview":
                return self._json(store.overview(config.as_of_date(query.get("as_of"))))
            if method == "GET" and path == "/api/devices":
                return self._json({"devices": store.list_devices(config.as_of_date(query.get("as_of")))})
            if method == "GET" and path == "/api/records":
                return self._json({"records": store.list_records(
                    asset_id=query.get("asset_id"), state=query.get("state"), q=query.get("q"),
                    as_of=config.as_of_date(query.get("as_of")),
                )})
            if method == "GET" and path == "/api/clues":
                return self._json({
                    "handover_note": (config.MATERIAL_DIR / "交班便笺.txt").read_text(encoding="utf-8"),
                    "group_chat": (config.MATERIAL_DIR / "实训室群聊.txt").read_text(encoding="utf-8"),
                    "disclaimer": "仅作线索理解，不单独改账，无需导入。",
                })
            if method == "GET" and path == "/api/audit":
                return self._json({"logs": store.audit_logs()})
            if method == "GET" and path == "/api/master-data":
                return self._json(store.master_data())
            if method == "POST" and path == "/api/teachers":
                data = self._body()
                return self._json({"ok": True, **store.add_teacher(str(data.get("name") or ""))}, 201)
            if method == "DELETE" and path.startswith("/api/teachers/"):
                name = unquote(path.rsplit("/", 1)[-1])
                return self._json({"ok": True, **store.delete_teacher(name)})
            if method == "POST" and path == "/api/devices":
                data = self._body()
                return self._json({"ok": True, "device": store.add_device(data)}, 201)
            if method == "PATCH" and path.startswith("/api/devices/"):
                asset_id = unquote(path.rsplit("/", 1)[-1])
                return self._json({"ok": True, "device": store.update_device(asset_id, self._body())})
            if method == "DELETE" and path.startswith("/api/devices/"):
                asset_id = unquote(path.rsplit("/", 1)[-1])
                return self._json(store.delete_device(asset_id))
            if method == "POST" and path == "/api/ask":
                data = self._body()
                as_of = str(data.get("as_of") or "").strip() or None
                try:
                    config.as_of_date(as_of)
                except ValueError as exc:
                    raise ApiError("核对基准日无效", 400, "bad_as_of") from exc
                return self._json(assistant.ask_question(
                    data.get("question") if isinstance(data.get("question"), str) else "",
                    data.get("history"), as_of=as_of,
                ))
            if method == "POST" and path == "/api/ask/stream":
                data = self._body()
                as_of = str(data.get("as_of") or "").strip() or None
                try:
                    config.as_of_date(as_of)
                except ValueError as exc:
                    raise ApiError("核对基准日无效", 400, "bad_as_of") from exc
                question = data.get("question") if isinstance(data.get("question"), str) else ""
                return self._sse(assistant.ask_stream(question, data.get("history"), as_of=as_of))
            if method == "POST" and path == "/api/parse":
                data = self._body()
                result = assistant.parse_message(str(data.get("text") or ""), data.get("context"))
                return self._json(result.to_dict())
            if method == "POST" and path == "/api/checkout":
                data = self._body()
                record = store.checkout(
                    asset_id=str(data.get("asset_id") or ""),
                    borrower=str(data.get("borrower") or ""),
                    purpose=str(data.get("purpose") or ""),
                    due_date=data.get("due_date"),
                    teacher=str(data.get("teacher") or ""),
                    at=data.get("at"),
                )
                return self._json({"ok": True, "record": record}, 201)
            if method == "POST" and path == "/api/checkin":
                data = self._body()
                record = store.checkin(
                    asset_id=str(data.get("asset_id") or ""),
                    teacher=str(data.get("teacher") or ""),
                    at=data.get("at"),
                )
                return self._json({"ok": True, "record": record})
            if method == "PATCH" and path.startswith("/api/records/"):
                raw_id = path.rsplit("/", 1)[-1]
                if not raw_id.isdigit():
                    raise ApiError("登记编号无效", 400, "bad_id")
                data = self._body()
                changes = data.get("changes") if isinstance(data.get("changes"), dict) else data
                record = store.update_record(int(raw_id), changes)
                return self._json({"ok": True, "record": record})
            raise ApiError("接口不存在", 404, "not_found")
        except store.BusinessError as exc:
            code = "already_out" if exc.code == "already_out" else exc.code
            status = 409 if code == "already_out" else 400
            return self._json({"error": exc.message, "code": code}, status)
        except ApiError as exc:
            return self._json({"error": exc.message, "code": exc.code}, exc.status)
        except Exception as exc:
            self.log_error("未处理异常: %r", exc)
            return self._json({"error": f"服务内部错误：{exc}", "code": "internal_error"}, 500)

    def do_GET(self) -> None:
        self._dispatch("GET")

    def do_POST(self) -> None:
        self._dispatch("POST")

    def do_PATCH(self) -> None:
        self._dispatch("PATCH")

    def do_DELETE(self) -> None:
        self._dispatch("DELETE")


def create_server(host: str = "127.0.0.1", port: int = 8000) -> ThreadingHTTPServer:
    info = store.init_db()
    print(f"数据就绪：{info['devices']} 台设备 / {info['records']} 笔登记（{info['db_path']}）")
    print(f"AI 模式：{'课程大模型' if config.model_ready() else '离线替身（真实模型调用尚未验证）'}")
    return ThreadingHTTPServer((host, port), Handler)


def main() -> None:
    parser = argparse.ArgumentParser(description="信通实训室设备借还助手")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()
    httpd = create_server(args.host, args.port)
    print(f"访问 http://{args.host}:{args.port}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
