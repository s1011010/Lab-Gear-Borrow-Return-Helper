"""把值班老师转述的自然语言整理成有依据的借用草稿。

关键约束：
- 只整理、不落库；老师核对更正后才由 /api/checkout、/api/checkin 办理；
- 模型调用失败或信息不足时返回 failed / needs_review，绝不当作成功；
- 没有课程凭据时启用离线替身，并在结果里明确标注 source=offline_stub。
"""
from __future__ import annotations

import http.client
import json
import re
import ssl
import threading
import time
from dataclasses import asdict, dataclass, field
from datetime import date, timedelta
from typing import Any
from urllib.error import HTTPError
from urllib.parse import urlparse

from . import config, store

ASSET_RE = re.compile(r"(?<![A-Z0-9])([A-Z]{2}-\d{2})(?![A-Z0-9])")
DATE_RE = re.compile(r"(\d{4})-(\d{2})-(\d{2})|(\d{1,2})月(\d{1,2})日")
WEEKDAY_CN = {"一": 0, "二": 1, "三": 2, "四": 3, "五": 4, "六": 5, "日": 6, "天": 6}

MODEL_HINTS = {
    "ESP32": "ESP32-DevKitC",
    "esp32": "ESP32-DevKitC",
    "万用表": "UT33D+",
    "Yanshee": "Yanshee",
    "悟空": "悟空",
    "uGOT": "uGOT",
    "DHT22": "DHT22",
    "温湿度": "DHT22",
    "超声波": "HC-SR04",
    "HC-SR04": "HC-SR04",
    "光敏": "GL5528 模块",
    "GL5528": "GL5528 模块",
}

SYSTEM_PROMPT = """你是信通实训室的值班辅助程序，只负责把老师转述的一句话整理成结构化草稿，不办理借还、不修改任何账目。

输出必须是单个 JSON 对象，不要 markdown、不要解释：
{
  "intent": "checkout | checkin | query | unknown",
  "asset_id": "台账中完整的资产编号，例如 DK-01；无依据则为 null",
  "borrower": "借用人化名，无依据则为 null",
  "purpose": "用途短语，无依据则为空字符串",
  "due_date": "YYYY-MM-DD；无约定则为 null",
  "teacher": "仅当原话明确提到经手老师时才填，否则 null",
  "evidence": ["逐字摘录的原文依据片段"],
  "confidence": 0.0 到 1.0,
  "uncertainty": "不确定或需要老师核对的地方，没有则为空字符串"
}

必须遵守的规则：
1. 资产编号认实物贴纸。型号相同的设备有多台，只说"ESP32 那块""上次那块表"而没有完整编号时，asset_id 必须为 null，并在 uncertainty 说明歧义。
2. 不要把群聊里的申请、声明或老师回复当作已借出/已归还的事实；点收两栏为空才算在外；约定日到了或同学说已还，都不能代替老师点收。
3. 约定归还日可以未知（null），绝不编造；相对日期按给定的 today 换算成 YYYY-MM-DD。
4. evidence 必须逐字来自原话，不得改写或补充。
5. 意向含混、编号缺失、借用人缺失时，confidence 不超过 0.5，uncertainty 写明需老师确认。
"""


@dataclass
class ParseResult:
    status: str  # ok | needs_review | failed
    source: str  # course_model | offline_stub
    intent: str = "unknown"
    draft: dict[str, Any] = field(default_factory=dict)
    evidence: list[str] = field(default_factory=list)
    issues: list[str] = field(default_factory=list)
    candidates: list[str] = field(default_factory=list)
    message: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def _failure(source: str, message: str, issues: list[str] | None = None) -> ParseResult:
    return ParseResult(status="failed", source=source, message=message, issues=issues or [message])


def _build_context(context: dict[str, Any] | None) -> dict[str, Any]:
    ctx = dict(context or {})
    ctx.setdefault("today", config.today_text())
    ctx.setdefault("as_of", ctx["today"])
    if "devices" not in ctx:
        try:
            ctx["devices"] = store.list_devices(as_of=config.as_of_date(ctx["as_of"]))
        except Exception:
            ctx["devices"] = []
    return ctx


def _endpoint(base_url: str) -> str:
    """把 .env 里的 Base URL 规整成 chat/completions 端点（容忍误填完整地址或尾部斜杠）。"""
    url = (base_url or "").strip().rstrip("/")
    for tail in ("/chat/completions", "/completions"):
        if url.endswith(tail):
            url = url[: -len(tail)].rstrip("/")
            break
    return url + "/chat/completions"


def _supports_thinking_toggle(base_url: str, model: str) -> bool:
    """百炼的 qwen3.x / qwen4 混合思考模型默认开启思考；非流式短问答显式关闭以加速并避免 400。"""
    host_ok = "dashscope" in base_url.lower() or "aliyuncs.com" in base_url.lower()
    return host_ok and bool(re.match(r"^qwen(3|4)", model.strip().lower()))


def _net_error(exc: Exception) -> dict[str, str]:
    reason = getattr(exc, "reason", None) or exc
    return {"status": "", "message": f"网络连接失败：{reason}", "code": "network_error",
            "request_id": "", "raw": ""}


def _error_from_raw(status: int, raw: bytes | str, headers=None) -> dict[str, str]:
    """解析服务端错误体，拿到真正的原因（error.message / code / request_id / Retry-After）。"""
    text = raw.decode("utf-8", "replace") if isinstance(raw, (bytes, bytearray)) else str(raw or "")
    msg = code = rid = ""
    try:
        data = json.loads(text)
    except Exception:  # noqa: BLE001
        data = None
    if isinstance(data, dict):
        err = data.get("error")
        if isinstance(err, dict):
            msg = str(err.get("message") or "")
            code = str(err.get("code") or err.get("type") or "")
        elif isinstance(err, str):
            msg = err
        rid = str(data.get("request_id") or data.get("id") or "")
        if not msg:
            msg = str(data.get("message") or data.get("code") or "")
    if not msg:
        msg = text.strip()[:300]
    detail = {"status": str(status), "message": msg, "code": code, "request_id": rid, "raw": text[:600]}
    if headers is not None:
        try:
            retry_after = str(headers.get("Retry-After") or "").strip()
        except Exception:  # noqa: BLE001
            retry_after = ""
        if retry_after:
            detail["retry_after"] = retry_after
    return detail


def _http_error_detail(exc: HTTPError) -> dict[str, str]:
    try:
        raw = exc.read()
    except Exception:  # noqa: BLE001
        raw = b""
    return _error_from_raw(exc.code, raw, exc.headers)


def _http_hint(status: str, code: str, msg: str) -> str:
    low = f"{code} {msg}".lower()
    if status in ("", "0") or "network_error" in low or "urlopen error" in low or "timed out" in low:
        return ("连不上接口：检查网络/代理/防火墙是否能访问 COURSE_BASE_URL 的域名，确认地址可在外网打开、"
                "端口未被拦截，且机器系统时间正确（HTTPS 校验证书需要）。")
    if status == "401" or "invalid_api_key" in low or "invalid api-key" in low or "incorrect api key" in low:
        return ("API Key 无效或不完整：核对 .env 的 COURSE_API_KEY 是否复制完整（没有空格、换行或被截断），"
                "是否与控制台里「启用中」的那个 Key 完全一致（未被禁用/重置），"
                "并确认 Key 与 COURSE_BASE_URL 属于同一平台（例如 api.qnaigc.com 的 Key 只配 https://api.qnaigc.com/v1）。")
    if status == "403":
        if "restriction" in low or "api-key" in low and "access" in low:
            return ("该 API Key 设置了「访问模型范围（自定义权限）」，当前模型不在允许列表：到控制台 → API-KEY 管理，"
                    "把该 Key 权限改成「全部」，或在「自定义」里勾选当前模型（换 Base URL 绕不过）。")
        if "free tier" in low or "quota" in low or "exhausted" in low:
            return "模型免费额度已用完或开启了「免费额度用完即停」：到控制台关闭该开关并充值，或换用仍有额度的模型。"
        if "workspace" in low or "model access" in low or "access denied" in low or "accessdenied" in low or "access" in low:
            return ("无权访问该模型：① 检查 API Key 的访问模型范围是否包含该模型；"
                    "② 若 Key 属于子业务空间，请把 COURSE_BASE_URL 换成该空间的专属地址 "
                    "https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1（WorkspaceId 在控制台业务空间详情里）；"
                    "③ 确认该模型已在模型广场开通、未下线，账号未欠费。")
        return "请求被拒绝（403）：多为 API Key 权限范围、业务空间、模型未开通或免费额度用尽，请对照上面的 error.message 处理。"
    if status == "404":
        return "地址或模型不存在：确认 COURSE_BASE_URL 只填到 /v1（不要再带 /chat/completions），模型名与控制台完全一致。"
    if status == "400":
        return "请求参数被拒：常见为模型名写错、该模型不支持 temperature/enable_thinking 等参数，或输入超出上下文长度。"
    if status == "429":
        if "rpm" in low or "rate_limit" in low or "rate limit" in low or "too many requests" in low:
            return ("接口按「每分钟请求数（RPM）」限流——这是平台对请求频率的限制，跟控制台里的日/月/总消费限额开关无关。"
                    "程序已经自动排队等待并重试，仍然被拒说明该 Key / 模型的 RPM 很小：请隔 10~60 秒再问，"
                    "连续提问时页面会自动排队；也可以在控制台调高该 Key 的 RPM，或换一个限流更宽的模型。")
        return "触发限流或额度不足：稍等再试，或到控制台查看配额/账单。"
    if status in ("500", "503"):
        return "服务端临时错误或负载高：稍后重试即可。"
    return ""


def _error_text(d: dict[str, Any], status: int | str = "") -> str:
    code_txt = str(d.get("status") or status or "")
    head = (f"课程模型调用失败（HTTP {code_txt}）" if code_txt not in ("", "0")
            else "课程模型调用失败（无法连接接口）")
    text = head
    if d.get("message"):
        text += "：" + str(d["message"])
    metas = []
    if d.get("code"):
        metas.append(f"code={d['code']}")
    if d.get("request_id"):
        metas.append(f"request_id={d['request_id']}")
    if d.get("retried"):
        metas.append(f"已自动等待重试 {d['retried']} 次")
    if metas:
        text += "（" + "，".join(metas) + "）"
    hint = _http_hint(code_txt, str(d.get("code") or ""), str(d.get("message") or ""))
    if hint:
        text += "\n建议：" + hint
    return text


# ---------------------------------------------------------------------------
# 连接复用（省掉每次请求的 TLS 握手）+ 同一时刻只发一个模型请求
# ---------------------------------------------------------------------------
_POOL: dict[tuple[str, str, int], list] = {}
_POOL_LOCK = threading.Lock()
_CALL_GATE = threading.Semaphore(1)

# ---------------------------------------------------------------------------
# 限流（RPM）排队
# 平台是按「每分钟请求数」限流（与用户控制台里的消费限额无关），连问几句就会撞 429。
# 这里做三件事：
#   ① 记下最近 60 秒发出去过哪些请求（滑动窗口）；
#   ② 撞到 429 时按提示 / 窗口算出解禁时间，并从窗口内的请求数推断每分钟上限；
#   ③ 排队期间持续给前端发倒计时提示，等够了自动重试——不再直接把 429 当失败弹出来。
# ---------------------------------------------------------------------------
RATE_WINDOW = 60.0        # 平台的 RPM 窗口（秒）
RATE_BUDGET = 75.0        # 流式问答一次最多排队等多久（秒）
RATE_BUDGET_SHORT = 45.0  # AI 整理（非流式，没有倒计时可看）最多排队等多久（秒）
RATE_BUDGET_TEST = 15.0   # 「测试连接」按钮最多排队等多久（秒），要快
RATE_MIN_GAP = 0.6        # 两次请求的最小间隔，避免连点打爆
RATE_CAP_MAX = 60         # 学到的每分钟上限封顶
RATE_GROW_AFTER = 300.0   # 平稳运行这么久后试探性把上限 +1（平台额度调大时自动放开）
_PACE_TOLERANCE = 0.05    # 剩余等待小于该值就直接放行，避免死循环式补觉
_PACE_SLICE = 2.0         # 等待切片：每 2 秒刷新一次倒计时提示（也便于客户端断开时及时退出）

_RATE_LOCK = threading.Lock()
_RECENT: list[float] = []
_RATE_CAP: list[int | None] = [None]
_BLOCK_UNTIL = [0.0]
_CAP_SNOOZE_UNTIL = [0.0]
_LAST_START = [0.0]
_LAST_429 = [0.0]
_LAST_GROW = [0.0]


def reset_rate_state() -> None:
    """清空限流排队状态（单测用，正常运行时不需要调用）。"""
    with _RATE_LOCK:
        _RECENT.clear()
        _RATE_CAP[0] = None
        _BLOCK_UNTIL[0] = 0.0
        _CAP_SNOOZE_UNTIL[0] = 0.0
        _LAST_START[0] = 0.0
        _LAST_429[0] = 0.0
        _LAST_GROW[0] = 0.0


def _gate_enter() -> None:
    _CALL_GATE.acquire()


def _gate_exit() -> None:
    _CALL_GATE.release()


def _prune_recent(now: float) -> None:
    """调用方需持有 _RATE_LOCK。"""
    cutoff = now - RATE_WINDOW
    while _RECENT and _RECENT[0] < cutoff:
        _RECENT.pop(0)


def _seed_cap_from_env() -> None:
    """调用方需持有 _RATE_LOCK。.env 里填了 COURSE_RPM 就直接按它排队，省掉第一次 429。"""
    if _RATE_CAP[0] is None:
        rpm = config.course_rpm()
        if rpm:
            _RATE_CAP[0] = rpm


def _wait_needed(now: float) -> float:
    """算现在能不能发；不能发则返回还要等几秒。调用方需持有 _RATE_LOCK。

    限流期间分两层约束：① 解禁时间（由 429 时的提示 / 窗口推算）；② 学到的每分钟上限对应的
    最小间隔（60/cap 秒）——用间隔而不是「窗口计数」来限速，既不会再撞 429，也不会一卡就 60 秒。
    """
    _prune_recent(now)
    _seed_cap_from_env()
    wait = max(0.0, _BLOCK_UNTIL[0] - now)
    # 平台明确给了 try again in Xs 的那一轮，听平台的；平时才用学到上限折算出的间隔限速
    cap = _RATE_CAP[0] if now >= _CAP_SNOOZE_UNTIL[0] else None
    spacing = (RATE_WINDOW / cap * 1.05) if cap else RATE_MIN_GAP
    gap = spacing - (now - _LAST_START[0])
    if gap > wait:
        wait = gap
    return wait if wait > _PACE_TOLERANCE else 0.0


def _pace_text(wait: float, cap: int | None = None) -> str:
    secs = max(1, int(wait + 0.999))
    if cap:
        return f"接口限流（每分钟约 {cap} 次请求）：已自动排队，约 {secs} 秒后继续…"
    return f"接口限流（RPM）：已自动排队等待，约 {secs} 秒后继续…"


def _pace(deadline: float):
    """占一个请求名额：需要排队就先 yield ("notice", 倒计时)，等够了才记账放行。

    生成器返回值：True 表示已放行；False 表示排队会超出本次等待预算（仍被限流）。
    """
    while True:
        with _RATE_LOCK:
            now = time.time()
            wait = _wait_needed(now)
            if wait <= 0:
                _RECENT.append(now)
                _LAST_START[0] = now
                return True
            if now + wait > deadline:
                return False
            # 只有确实在限流排队（解禁时间 / 学到的上限）才提示；普通最小间隔不打扰界面
            cap_active = _RATE_CAP[0] if now >= _CAP_SNOOZE_UNTIL[0] else None
            notify = bool(_RATE_CAP[0]) or _BLOCK_UNTIL[0] > now
        if notify:
            yield ("notice", _pace_text(wait, cap_active))
        time.sleep(min(wait, _PACE_SLICE))


def _pace_block(deadline: float) -> bool:
    """非流式调用没有倒计时通道：静默排队（提示打到服务端日志）。"""
    gen = _pace(deadline)
    try:
        while True:
            _kind, text = next(gen)
            print(f"[限流排队] {text}")
    except StopIteration as stop:
        return bool(stop.value)


def _deadline_of(budget: float) -> float:
    return time.time() + max(0.0, budget)


def _checkout(key, host, port, scheme, timeout: int):
    with _POOL_LOCK:
        bucket = _POOL.get(key)
        if bucket:
            conn = bucket.pop()
            try:
                conn.timeout = timeout
                if conn.sock is not None:
                    conn.sock.settimeout(timeout)
                return conn
            except Exception:  # noqa: BLE001
                pass
    if scheme == "https":
        return http.client.HTTPSConnection(host, port, timeout=timeout, context=ssl.create_default_context())
    return http.client.HTTPConnection(host, port, timeout=timeout)


def _checkin(key, conn, resp, force_close: bool = False) -> None:
    """响应读完后把连接放回池里复用；异常或 will_close 则关掉。"""
    ok = (not force_close) and resp is not None and not getattr(resp, "will_close", True)
    if ok:
        try:
            if not resp.isclosed():
                resp.read()
        except Exception:  # noqa: BLE001
            ok = False
    if ok:
        with _POOL_LOCK:
            bucket = _POOL.setdefault(key, [])
            if len(bucket) < 4:
                bucket.append(conn)
                return
    try:
        conn.close()
    except Exception:  # noqa: BLE001
        pass


def _target(base_url: str):
    parts = urlparse(_endpoint(base_url))
    scheme = (parts.scheme or "https").lower()
    host = parts.hostname or ""
    port = parts.port or (443 if scheme == "https" else 80)
    path = parts.path or "/"
    if parts.query:
        path += "?" + parts.query
    return (scheme, host, port), host, port, scheme, path


def _headers(api_key: str, accept: str) -> dict[str, str]:
    return {
        "Content-Type": "application/json",
        "Accept": accept,
        "Authorization": "Bearer " + api_key,
        "User-Agent": "xintong-lab-assistant/1.3",
        "Connection": "keep-alive",
    }


def _retry_hint(detail: dict[str, Any]) -> float | None:
    """从 Retry-After 头或错误文案（try again in 3.4s）里读出平台建议的等待秒数。"""
    ra = str(detail.get("retry_after") or "").strip()
    if ra:
        try:
            val = float(ra)
            if val > 0:
                return val
        except ValueError:
            pass
    m = re.search(r"(?:try again|retry)\s+in\s+([0-9.]+)\s*(ms|s)", str(detail.get("message") or ""), re.I)
    if m:
        return float(m.group(1)) / (1000.0 if m.group(2).lower() == "ms" else 1.0)
    return None


def _retry_delay(detail: dict[str, Any], attempt: int) -> float:
    """兜底：按平台提示估算等待秒数，没提示就指数退避（上限一个 RPM 窗口）。"""
    hint = _retry_hint(detail)
    if hint is None:
        hint = 1.4 * (attempt + 1)
    return max(0.3, min(hint, RATE_WINDOW + 5))


def _note_rate_limited(detail: dict[str, Any]) -> float:
    """收到 429：推断每分钟上限 + 设置解禁时间，返回本轮建议等待秒数。"""
    now = time.time()
    with _RATE_LOCK:
        _prune_recent(now)
        n = len(_RECENT)  # 这次被拒的请求也占了一个名额
        if n >= 3:
            # 窗口内前 n-1 次都过了、第 n 次被拒 → 每分钟上限约 n-1（取历史最小值，只收紧不放宽）
            cap = max(2, n - 1)
            if _RATE_CAP[0] is None or cap < _RATE_CAP[0]:
                _RATE_CAP[0] = min(cap, RATE_CAP_MAX)
        oldest = _RECENT[0] if _RECENT else now
        window_wait = max(1.0, oldest + RATE_WINDOW - now + 0.3)
        hint = _retry_hint(detail)
        # 没有提示就只能等最早那次请求滑出窗口；有提示则以提示为准（窗口约束另由 _wait_needed 兜住）
        wait = window_wait if hint is None else max(hint, 1.0)
        wait = max(1.0, min(wait, RATE_WINDOW + 2))
        _BLOCK_UNTIL[0] = max(_BLOCK_UNTIL[0], now + wait)
        if hint is not None:
            # 平台给了明确的重试时间：这一轮按它的时间放行，不再叠加自己估算的间隔
            _CAP_SNOOZE_UNTIL[0] = max(_CAP_SNOOZE_UNTIL[0], now + wait + 1.5)
        _LAST_429[0] = now
        return wait


def _note_success() -> None:
    """调用成功：平稳一段时间后试探性放宽学到的上限，避免一次误判长期压着速度。"""
    now = time.time()
    with _RATE_LOCK:
        cap = _RATE_CAP[0]
        if cap and now - _LAST_429[0] >= RATE_GROW_AFTER and now - _LAST_GROW[0] >= RATE_GROW_AFTER:
            _RATE_CAP[0] = min(cap + 1, RATE_CAP_MAX)
            _LAST_GROW[0] = now


def _rate_error_detail(detail: dict[str, Any], tries: int, budget: float | None = None) -> dict[str, Any]:
    """排队等满预算仍被限流时，拼一份完整的错误详情（沿用上一次 429 的真实原因）。"""
    d = dict(detail or {})
    if not d.get("status"):
        waited = f"已自动排队 {int(budget)} 秒" if budget else "本次自动排队等待"
        d.update({"status": "429", "code": "rate_limit_rpm_exceeded", "request_id": "", "raw": "",
                  "message": f"rate limit reached for RPM（{waited}仍未放行）"})
    d["retried"] = tries
    return d


def _strip_unsupported(body: dict[str, Any], detail: dict[str, Any]) -> bool:
    text = f"{detail.get('code', '')} {detail.get('message', '')}".lower()
    changed = False
    for k in ("enable_thinking", "temperature"):
        if k in text and k in body:
            body.pop(k, None)
            changed = True
    return changed


def _request_body(base_url: str, model: str, messages: list[dict[str, str]],
                  temperature: float, stream: bool = False) -> dict[str, Any]:
    body: dict[str, Any] = {"model": model, "messages": messages, "temperature": temperature}
    if stream:
        body["stream"] = True
    if _supports_thinking_toggle(base_url, model):
        body["enable_thinking"] = False
    return body


def _post_chat(base_url: str, api_key: str, body: dict[str, Any], timeout: int,
               budget: float | None = None) -> tuple[dict[str, Any], int]:
    """非流式请求；429 自动排队等待重试（最多等 budget 秒），长连接复用，出错返回服务端真实原因。"""
    budget = RATE_BUDGET if budget is None else budget
    key, host, port, scheme, path = _target(base_url)
    data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    headers = _headers(api_key, "application/json")
    deadline = _deadline_of(budget)
    sock_retry = 0
    soft_retry = 0
    rate_tries = 0
    detail: dict[str, Any] = {}
    while True:
        if not _pace_block(deadline):
            return {"_error": _rate_error_detail(detail, rate_tries, budget)}, 429
        conn = None
        try:
            conn = _checkout(key, host, port, scheme, timeout)
            conn.request("POST", path, body=data, headers=headers)
            resp = conn.getresponse()
        except Exception as exc:  # noqa: BLE001
            if conn is not None:
                try:
                    conn.close()
                except Exception:  # noqa: BLE001
                    pass
            if sock_retry < 1:
                sock_retry += 1
                continue
            return {"_error": _net_error(exc)}, 0
        status = resp.status
        hdrs = resp.headers
        try:
            raw = resp.read()
        except Exception as exc:  # noqa: BLE001
            _checkin(key, conn, resp, force_close=True)
            if sock_retry < 1:
                sock_retry += 1
                continue
            return {"_error": _net_error(exc)}, 0
        if status == 200:
            _checkin(key, conn, resp)
            _note_success()
            try:
                return json.loads(raw.decode("utf-8")), 200
            except Exception:  # noqa: BLE001
                detail = {"status": "200", "message": f"接口返回不是合法 JSON：{raw[:160]!r}",
                          "code": "bad_response", "request_id": "", "raw": ""}
                return {"_error": detail}, 200
        detail = _error_from_raw(status, raw, hdrs)
        _checkin(key, conn, resp)
        if status in (502, 503, 504) and soft_retry < 1:
            soft_retry += 1
            time.sleep(0.8)
            continue
        if status == 429:
            # 记下上限/解禁时间，回到循环开头排队等待（不耗费重试次数，直到预算用尽）
            rate_tries += 1
            _note_rate_limited(detail)
            continue
        return {"_error": detail}, status


def _chat_completion(messages: list[dict[str, str]], temperature: float = 0.0,
                     timeout: int = 40, budget: float | None = None) -> tuple[str, str]:
    """调用课程大模型（OpenAI 兼容 /chat/completions），返回（正文, 模型名）。

    失败时抛出带服务端 error.message / 排查建议的 RuntimeError，方便界面直接显示原因。
    """
    cfg = config.course_config()
    model = cfg["model"]
    body = _request_body(cfg["base_url"], model, messages, temperature)
    _gate_enter()
    try:
        payload, status = _post_chat(cfg["base_url"], cfg["api_key"], body, timeout, budget=budget)
        # 有些模型/网关不接收 enable_thinking 或 temperature：去掉再试一次
        if payload.get("_error") and status == 400 and _strip_unsupported(body, payload["_error"]):
            payload, status = _post_chat(cfg["base_url"], cfg["api_key"], body, timeout, budget=budget)
    finally:
        _gate_exit()
    if payload.get("_error"):
        raise RuntimeError(_error_text(payload["_error"], status))
    try:
        content = payload["choices"][0]["message"]["content"]
    except (KeyError, IndexError, TypeError) as exc:
        raise RuntimeError(f"课程模型返回格式异常：{str(payload)[:200]}") from exc
    if not isinstance(content, str) or not content.strip():
        raise RuntimeError("课程模型没有返回内容")
    return content, model


def _parse_sse_payload(line: str) -> tuple[str, str] | None:
    """解析一行 SSE data：返回 (正文增量, 结束原因) 或 None。"""
    if not line.startswith("data:"):
        return None
    data = line[5:].strip()
    if not data:
        return None
    if data == "[DONE]":
        return "", "[DONE]"
    try:
        payload = json.loads(data)
    except Exception:  # noqa: BLE001
        return None
    if not isinstance(payload, dict) or payload.get("error"):
        return None
    choices = payload.get("choices") or []
    if not choices:
        return None
    ch = choices[0]
    delta = ch.get("delta") if isinstance(ch, dict) else None
    piece = ""
    if isinstance(delta, dict):
        val = delta.get("content")
        if isinstance(val, str):
            piece = val
    if not piece:
        msg = ch.get("message") if isinstance(ch, dict) else None
        if isinstance(msg, dict) and isinstance(msg.get("content"), str):
            piece = msg["content"]
    return piece, str(ch.get("finish_reason") or "")


def stream_completion(messages: list[dict[str, str]], temperature: float = 0.2, timeout: int = 60,
                      budget: float | None = None):
    """流式调用（stream=true）：逐段 yield 事件 ("delta", 文本) 或 ("notice", 倒计时提示)。

    首个字到达就能显示；遇到 429 限流时先 yield ("notice", …) 再排队等待，等够了自动重试。
    """
    cfg = config.course_config()
    model = cfg["model"]
    base_url, api_key = cfg["base_url"], cfg["api_key"]
    key, host, port, scheme, path = _target(base_url)
    body = _request_body(base_url, model, messages, temperature, stream=True)
    data = json.dumps(body, ensure_ascii=False).encode("utf-8")
    headers = _headers(api_key, "text/event-stream, application/json")
    budget = RATE_BUDGET if budget is None else budget
    deadline = _deadline_of(budget)
    _gate_enter()
    try:
        sock_retry = 0
        soft_retry = 0
        rate_tries = 0
        detail: dict[str, Any] = {}
        while True:
            # 先排队拿名额（限流期间这里会产出倒计时提示），拿不到就说明预算用尽
            granted = yield from _pace(deadline)
            if not granted:
                raise RuntimeError(_error_text(_rate_error_detail(detail, rate_tries, budget), 429))
            conn = None
            try:
                conn = _checkout(key, host, port, scheme, timeout)
                conn.request("POST", path, body=data, headers=headers)
                resp = conn.getresponse()
            except Exception as exc:  # noqa: BLE001
                if conn is not None:
                    try:
                        conn.close()
                    except Exception:  # noqa: BLE001
                        pass
                if sock_retry < 1:
                    sock_retry += 1
                    continue
                raise RuntimeError(_error_text(_net_error(exc), 0)) from exc
            status = resp.status
            hdrs = resp.headers
            ctype = (hdrs.get("Content-Type") or "").lower()
            if status == 200 and "event-stream" in ctype:
                got = []
                try:
                    for raw_line in resp:
                        line = raw_line.decode("utf-8", "replace").strip() if isinstance(raw_line, bytes) else str(raw_line).strip()
                        if not line or not line.startswith("data:"):
                            continue
                        parsed = _parse_sse_payload(line)
                        if parsed is None:
                            continue
                        piece, finish = parsed
                        if finish == "[DONE]":
                            break
                        if piece:
                            got.append(piece)
                            yield ("delta", piece)
                finally:
                    _checkin(key, conn, resp)
                if not "".join(got).strip():
                    raise RuntimeError("课程模型没有返回内容")
                _note_success()
                return
            # 非 200，或网关无视 stream 直接回了整段 JSON
            try:
                raw = resp.read()
            except Exception as exc:  # noqa: BLE001
                _checkin(key, conn, resp, force_close=True)
                raise RuntimeError(_error_text(_net_error(exc), 0)) from exc
            _checkin(key, conn, resp)
            if status == 200:
                try:
                    payload = json.loads(raw.decode("utf-8"))
                    content = payload["choices"][0]["message"]["content"]
                except Exception as exc:  # noqa: BLE001
                    raise RuntimeError(f"课程模型返回格式异常：{raw[:200]!r}") from exc
                if not isinstance(content, str) or not content.strip():
                    raise RuntimeError("课程模型没有返回内容")
                _note_success()
                yield ("delta", content)
                return
            detail = _error_from_raw(status, raw, hdrs)
            if status == 400 and _strip_unsupported(body, detail):
                data = json.dumps(body, ensure_ascii=False).encode("utf-8")
                continue
            if status in (502, 503, 504) and soft_retry < 1:
                soft_retry += 1
                yield ("notice", f"接口临时不可用（HTTP {status}），稍后自动重试…")
                time.sleep(0.8)
                continue
            if status == 429:
                # 记下学到的上限 / 解禁时间后回到循环开头排队，不再直接抛错
                rate_tries += 1
                _note_rate_limited(detail)
                continue
            raise RuntimeError(_error_text(detail, status))
    finally:
        _gate_exit()


def test_connection(timeout: int = 20) -> dict[str, Any]:
    """测试 .env 课程模型是否真的可调用，返回可直接显示给老师的结果与耗时。"""
    import time as _time
    ready = config.model_ready()
    if not ready:
        return {"ok": False, "configured": False, "code": "no_api", "model": "", "ms": 0,
                "message": "尚未接入 API：请在项目根目录的 .env 中填写 COURSE_BASE_URL、COURSE_API_KEY、COURSE_MODEL，然后重启服务。"}
    started = _time.time()
    try:
        content, model = _chat_completion([{"role": "user", "content": "只回复两个字：正常"}],
                                          temperature=0, timeout=timeout, budget=RATE_BUDGET_TEST)
        return {"ok": True, "configured": True, "code": "ok", "model": model,
                "ms": int((_time.time() - started) * 1000),
                "message": f"连接成功（{model}，{int((_time.time() - started) * 1000)} ms）：{(content or '').strip()[:40]}"}
    except RuntimeError as exc:
        return {"ok": False, "configured": True, "code": "model_error", "model": config.course_config()["model"],
                "ms": int((_time.time() - started) * 1000), "message": str(exc)}


def _call_course_model(text: str, context: dict[str, Any]) -> tuple[dict[str, Any], str]:
    devices = context["devices"]
    inventory = "\n".join(
        f"{d['asset_id']} {d['name']} / {d['model']} / {d['home_location']}" for d in devices
    )
    active = "\n".join(
        f"{d['asset_id']} {d['borrower']} 借出 {d['checkout_at']} 约定 {d['due_date'] or '未知'}"
        for d in devices if d["state"] in ("active", "overdue")
    )
    user_prompt = (
        f"today = {context['today']}\n"
        f"接班时点 = {config.HANDOVER_AT}\n\n"
        f"【设备台账】\n{inventory}\n\n"
        f"【当前在外（未点收）】\n{active or '无'}\n\n"
        f"【老师转述的原话】\n{text}\n\n"
        "请只输出 JSON。"
    )
    content, model = _chat_completion([
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": user_prompt},
    ], temperature=0, budget=RATE_BUDGET_SHORT)

    cleaned = content.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise RuntimeError(f"模型返回不是合法 JSON：{exc}") from exc
    if not isinstance(parsed, dict):
        raise RuntimeError("模型返回的 JSON 不是对象")
    return parsed, model


def _validate_model_result(parsed: dict[str, Any], text: str, context: dict[str, Any]) -> ParseResult:
    issues: list[str] = []
    intent = str(parsed.get("intent") or "unknown").strip().lower()
    if intent not in {"checkout", "checkin", "query", "unknown"}:
        return _failure("course_model", f"模型给出了无法识别的意图：{intent}")

    asset_id = parsed.get("asset_id")
    asset_id = asset_id.strip().upper() if isinstance(asset_id, str) and asset_id.strip() else None
    valid_ids = {d["asset_id"] for d in context["devices"]}
    if asset_id and asset_id not in valid_ids:
        issues.append(f"资产编号 {asset_id} 不在台账中，请核对实物贴纸")
        asset_id = None

    borrower = parsed.get("borrower")
    borrower = borrower.strip() if isinstance(borrower, str) and borrower.strip() else None
    due_date = parsed.get("due_date")
    due_date = due_date.strip() if isinstance(due_date, str) and due_date.strip() else None
    if due_date:
        try:
            if not DATE_RE.fullmatch(due_date):
                raise ValueError
            date.fromisoformat(due_date)
        except ValueError:
            issues.append(f"约定归还日 {due_date} 格式无效，已清空待核对")
            due_date = None

    evidence = parsed.get("evidence")
    evidence = [str(x).strip() for x in evidence if str(x).strip()] if isinstance(evidence, list) else []
    evidence = [e for e in evidence if e in text]  # 必须是原文逐字依据
    try:
        confidence = float(parsed.get("confidence", 0))
    except (TypeError, ValueError):
        confidence = 0.0

    draft = {
        "intent": intent,
        "asset_id": asset_id,
        "borrower": borrower,
        "purpose": str(parsed.get("purpose") or "").strip(),
        "due_date": due_date,
        "teacher": str(parsed.get("teacher") or "").strip() or None,
    }
    uncertainty = str(parsed.get("uncertainty") or "").strip()
    if uncertainty:
        issues.append(uncertainty)
    if intent == "checkout":
        if not asset_id:
            issues.append("缺少完整资产编号：同型号有多台，不能凭型号或位置推断")
        if not borrower:
            issues.append("缺少借用人（化名）")
    elif intent == "checkin":
        if not asset_id:
            issues.append("缺少完整资产编号：归还同样要对贴纸，不能凭口头或群聊声明点收")
    elif intent == "unknown":
        issues.append("未能识别办理意图，请改用快捷办理或补充说明")

    status = "failed" if confidence < 0.25 or not evidence else ("needs_review" if issues else "ok")
    message = {
        "ok": "整理完成，请老师核对后办理。",
        "needs_review": "整理结果需要老师核对补充，未做任何账目变更。",
        "failed": "整理依据不足或输出不可信，未做任何账目变更。",
    }[status]
    return ParseResult(status=status, source="course_model", intent=intent, draft=draft,
                       evidence=evidence, issues=issues, message=message)


def _relative_date(token: str, today: date) -> date | None:
    if token == "今天":
        return today
    if token == "明天":
        return today + timedelta(days=1)
    if token == "后天":
        return today + timedelta(days=2)
    match = re.search(r"(下)?(?:周|星期)([一二三四五六日天])", token)
    if match:
        target = WEEKDAY_CN[match.group(2)]
        if match.group(1):  # 下周X：以自然周计算，不受今天是周几影响
            next_monday = today - timedelta(days=today.weekday()) + timedelta(days=7)
            return next_monday + timedelta(days=target)
        delta = (target - today.weekday()) % 7 or 7
        return today + timedelta(days=delta)
    return None


def _extract_due_date(text: str, today: date) -> tuple[str | None, list[str]]:
    match = DATE_RE.search(text)
    if match:
        if match.group(1):
            return f"{int(match.group(1)):04d}-{int(match.group(2)):02d}-{int(match.group(3)):02d}", [match.group(0)]
        return f"{today.year:04d}-{int(match.group(4)):02d}-{int(match.group(5)):02d}", [match.group(0)]
    for token in ("下周", "今天", "明天", "后天", "本周", "周", "星期"):
        idx = text.find(token)
        if idx < 0:
            continue
        snippet = text[idx:idx + 8]
        result = _relative_date(snippet, today)
        if result:
            return result.isoformat(), [snippet[:5]]
    return None, []


NON_NAME_RE = re.compile(
    r"^(今天|明天|后天|昨天|前天|下周|本周|这周|上周|周[一二三四五六日天]|星期[一二三四五六日天]|"
    r"上午|下午|中午|晚上|放学前|上次|这次|老师|同学|值班|门口|蓝筐|柜子)"
)


def _extract_borrower(text: str, known_names: set[str], teachers: set[str]) -> tuple[str | None, list[str], list[str]]:
    hits = [name for name in known_names if name in text]
    if len(hits) == 1:
        return hits[0], [hits[0]], []
    if len(hits) > 1:
        return None, hits, [f"原话出现多个借用人候选：{'、'.join(hits)}，请核对"]
    # 未在历史名单中的虚构代称
    pattern = re.compile(r"(?<![一-龥])([\u4e00-\u9fa5]{2,3})(?=(?:想借|来借|要借|借|领|拿|把|说|送回|放回|用|同学))")
    found = [
        m.group(1) for m in pattern.finditer(text)
        if m.group(1) not in teachers and not NON_NAME_RE.match(m.group(1))
    ]
    found = list(dict.fromkeys(found))
    if len(found) == 1:
        return found[0], found, []
    if len(found) > 1:
        return None, found, [f"出现多个姓名候选：{'、'.join(found)}，请核对"]
    return None, [], []


RETURN_PATTERNS = ("归还", "送回", "放回", "交回", "收回", "点收", "还回", "还了", "还回来",
                   "来还", "还来", "放值班台", "放门口", "放蓝筐", "装回", "还给我")
CHECKOUT_PATTERNS = ("借走", "借出", "借一下", "借我", "想借", "来借", "要借", "来领", "领走",
                     "拿走", "带走", "申请借", "登记借", "能借", "方便借", "借给")
QUERY_PATTERNS = ("哪些", "还在外", "还在外面", "谁借", "历史", "记录", "列表", "状态",
                  "有没有", "查一下", "查询", "借给过谁", "还差")
RETURN_PATTERNS_EN = ("return", "check in", "check-in", "bring back", "hand back")
CHECKOUT_PATTERNS_EN = ("borrow", "check out", "checkout", "take ", "lend")
QUERY_PATTERNS_EN = ("list", "status", "history", "query", "who borrowed")
CLUE_PATTERNS = ("没来", "还没来", "只在群里", "问了", "打算", "等通知", "等排课", "还没对上")


def _detect_intent(text: str) -> tuple[str, list[str]]:
    scored = []
    lowered = text.lower()
    for intent, patterns, en_patterns in (
        ("checkin", RETURN_PATTERNS, RETURN_PATTERNS_EN),
        ("checkout", CHECKOUT_PATTERNS, CHECKOUT_PATTERNS_EN),
        ("query", QUERY_PATTERNS, QUERY_PATTERNS_EN),
    ):
        hits = [(lowered.find(p.lower()), p) for p in (*patterns, *en_patterns) if p.lower() in lowered]
        if hits:
            scored.append((min(hits), intent, min(hits)[1]))
    if not scored:
        return "unknown", []
    scored.sort(key=lambda item: item[0])
    return scored[0][1], [scored[0][2]]


def _offline_parse(text: str, context: dict[str, Any]) -> ParseResult:
    devices = context["devices"]
    valid_ids = {d["asset_id"] for d in devices}
    today = date.fromisoformat(context["today"])
    issues: list[str] = []
    candidates: list[str] = []
    evidence: list[str] = []

    ids = []
    for match in ASSET_RE.finditer(text):
        candidate = match.group(1)
        if candidate in valid_ids and candidate not in ids:
            ids.append(candidate)
        elif candidate not in valid_ids:
            issues.append(f"资产编号 {candidate} 不在台账中")
    if len(ids) > 1:
        issues.append(f"原话包含多个资产编号：{'、'.join(ids)}，请确认办理哪一台")
        asset_id = None
    elif len(ids) == 1:
        asset_id = ids[0]
        evidence.append(asset_id)
    else:
        asset_id = None

    model_tokens = [model for hint, model in MODEL_HINTS.items() if hint in text]
    unique_models = list(dict.fromkeys(model_tokens))
    if asset_id is None and unique_models:
        candidates = [d["asset_id"] for d in devices if d["model"] in unique_models]
        issues.append(
            f"只提到型号（{'/'.join(unique_models)}），同型号有多台，不能凭型号推断具体编号；"
            f"候选：{'、'.join(candidates)}"
        )

    intent, verb_hits = _detect_intent(text)
    evidence.extend(verb_hits)
    if any(clue in text for clue in CLUE_PATTERNS):
        issues.append("这是群聊线索或意向询问，不构成实际交付/点收事实，不能据此改账")
        if intent in ("checkin", "checkout"):
            intent = "unknown"

    known_names = {r["borrower"] for r in store.list_records()}
    teachers = set(config.DEFAULT_TEACHERS)
    borrower, name_hits, name_issues = _extract_borrower(text, known_names, teachers)
    issues.extend(name_issues)
    evidence.extend(name_hits)

    due_date, date_hits = _extract_due_date(text, today)
    evidence.extend(date_hits)
    if any(w in text for w in ("没定", "未定", "还没定", "不确定", "等通知")):
        due_date = None

    teacher = next((t for t in config.DEFAULT_TEACHERS if t in text), None)
    if intent == "checkout":
        if not asset_id:
            issues.append("缺少完整资产编号，需老师按实物贴纸确认")
        if not borrower:
            issues.append("缺少借用人（化名）")
    elif intent == "checkin":
        if not asset_id:
            issues.append("缺少完整资产编号，归还需核对贴纸，不能凭口头声明点收")
    elif intent == "query":
        pass
    else:
        issues.append("未识别办理意图，请补充说明或用快捷办理")

    draft = {
        "intent": intent,
        "asset_id": asset_id,
        "borrower": borrower,
        "purpose": "",
        "due_date": due_date if intent == "checkout" else None,
        "teacher": teacher,
    }
    status = "needs_review" if issues or not evidence else "ok"
    message = (
        "离线替身整理完成，请老师核对后办理（真实课程模型尚未验证）。"
        if status == "ok"
        else "离线替身整理结果需要核对或依据不足，未做任何账目变更（真实课程模型尚未验证）。"
    )
    return ParseResult(status=status, source="offline_stub", intent=intent, draft=draft,
                       evidence=list(dict.fromkeys(evidence)), issues=issues,
                       candidates=candidates, message=message)


def parse_message(text: str, context: dict[str, Any] | None = None) -> ParseResult:
    """整理一句话，返回草稿与依据；不写数据库。"""
    if not text or not text.strip():
        return _failure("offline_stub", "请先输入需要整理的话。")
    ctx = _build_context(context)
    if not config.model_ready():
        return _offline_parse(text.strip(), ctx)
    try:
        parsed, _model = _call_course_model(text.strip(), ctx)
    except RuntimeError as exc:
        # 有凭据但调用失败：如实报失败，不偷偷降级，也不当作成功
        return _failure("course_model", str(exc), [str(exc)])
    return _validate_model_result(parsed, text.strip(), ctx)


# ---------------------------------------------------------------------------
# 设备借还助手 · 问答（接入 .env 里配置的课程大模型）
# ---------------------------------------------------------------------------
QA_SYSTEM_PROMPT = """你是「信通实训室 · 设备借还助手」页面内置的问答助手，只回答与这个设备借还系统有关的问题：设备台账、在柜 / 在外 / 逾期情况、某台设备借给了谁、约定归还日、借还办理流程与规则、如何使用页面功能等。

必须遵守：
1. 只能依据本消息里的【实时数据】和【使用规则】作答，不得编造资产编号、借用人、日期、数量或记录。
2. 数据里查不到就直说“现在的台账 / 登记里没有这条信息”，不要猜测，也不要拿别的型号代替某台设备。
3. 你不能办理借出或归还、也不能修改任何记录；用户要办理时，请引导他到「快捷办理」由值班老师签认。
4. 统计数量必须与实时数据一致，并在合适时列出关键明细（资产编号、借用人、约定归还日）。
5. 与设备借还助手无关的问题，礼貌说明你只负责这个系统的咨询。
6. 回答简洁清楚，中文提问用中文回答（不超过 5 句、200 字内），英文提问用英文回答；不要输出表格，重点可用 **粗体** 或短列表。"""

QA_RULES = """【使用规则】
1. 资产编号以实物贴纸为准；型号可重复（如 ESP32 有多块 DK-01~DK-08），归位位置只是平时存放处，不能用来判断是否在柜。
2. 当前按单件办理：借出和归还都要值班老师实际交付 / 点收并在「快捷办理」或「AI 整理 → 核对」里签认，留下时间。
3. 没有点收（归还）的设备仍算在外，不能再次借出；约定归还日到了、或同学说“已还”，都不能代替点收。
4. 约定归还日可以留空表示未知；超过约定归还日仍未点收即判定为「已逾期」。
5. 归还后记录继续保留可查，也可以再次借出；「AI 整理」只生成草稿，不会自动改账。
6. 页面视图：数据总览、AI 整理、AI 提问、快捷办理、设备矩阵、基础资料维护、登记簿流水、系统设置。"""


def _qa_context_text(as_of: str | None = None, db_path=None) -> str:
    """把实时台账 / 登记压成尽量短的文本（令牌少 → 首字更快，也更容易做前缀缓存）。"""
    day = config.as_of_date(as_of)
    ov = store.overview(day, db_path)
    devices = store.list_devices(day, db_path)
    records = store.list_records(as_of=day, db_path=db_path)
    out_rows = [d for d in devices if d["state"] in ("active", "overdue")]
    ordered = sorted(out_rows, key=lambda d: (d["state"] != "overdue", d["due_date"] or "9999", d["asset_id"]))
    lines = [
        "【实时数据】",
        f"基准日 {ov['as_of']}｜接班时点 {ov['handover_at']}",
        f"设备 {ov['total_devices']} 台｜在柜 {ov['in_stock']}｜在外未点收 {ov['out']}（其中逾期 {ov['overdue']}）｜登记簿 {ov['total_records']} 笔",
        "",
        "【在外未点收明细】（已逾期在前）",
    ]
    if ordered:
        for d in ordered:
            lines.append(
                f"- {d['asset_id']} {d['name']}/{d['model']}｜{d['borrower']}｜借出 {d['checkout_at']}｜"
                f"约定 {d['due_date'] or '未约定'}｜{d['ledger_ref']}｜{'已逾期' if d['state'] == 'overdue' else '借出中'}"
            )
    else:
        lines.append("- 无")
    groups: dict[tuple[str, str, str], list[str]] = {}
    for d in devices:
        k = (d["name"], d["model"], d["home_location"])
        groups.setdefault(k, []).append(d["asset_id"] + ("在柜" if d["state"] == "in_stock" else "在外"))
    lines += ["", "【全部设备台账】（按名称/型号/归位分组，每台后标注 在柜 / 在外）"]
    for (name, model, loc), items in groups.items():
        lines.append(f"- {name} / {model}（归位 {loc}）：" + "、".join(items))
    recent = records[:12]
    lines += ["", "【最近登记 12 笔（按登记倒序）】"]
    if recent:
        for r in recent:
            lines.append(
                f"{r.get('ledger_ref')}｜{r['asset_id']}｜{r['borrower']}｜{r.get('purpose') or '—'}｜"
                f"借 {r['checkout_at']}｜约 {r.get('due_date') or '未约定'}｜收 {r.get('checkin_at') or '未点收'}"
            )
    else:
        lines.append("无")
    return "\n".join(lines)


def _qa_system_text(as_of: str | None = None, db_path=None) -> str:
    """系统消息 = 问答规则 + 实时数据（同一基准日内完全不变，便于模型侧做前缀缓存）。"""
    return "\n\n".join([QA_SYSTEM_PROMPT, QA_RULES, _qa_context_text(as_of, db_path)])


def _qa_messages(question: str, history: Any, as_of: str | None, db_path) -> list[dict[str, str]]:
    messages: list[dict[str, str]] = [{"role": "system", "content": _qa_system_text(as_of, db_path)}]
    messages.extend(_clean_history(history))
    messages.append({"role": "user", "content": question})
    return messages


def _clean_history(history: Any) -> list[dict[str, str]]:
    if not isinstance(history, list):
        return []
    cleaned: list[dict[str, str]] = []
    for item in history[-8:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        content = item.get("content")
        if role in ("user", "assistant") and isinstance(content, str) and content.strip():
            cleaned.append({"role": role, "content": content.strip()[:800]})
    return cleaned[-6:]


def _qa_precheck(question: Any) -> tuple[str, dict[str, Any] | None]:
    q = (question or "").strip() if isinstance(question, str) else ""
    ready = config.model_ready()
    if not q:
        return q, {"ok": False, "configured": ready, "code": "empty", "answer": "",
                   "model": "", "message": "请先输入要问的问题。"}
    if len(q) > 1000:
        return q, {"ok": False, "configured": ready, "code": "too_long", "answer": "",
                   "model": "", "message": "问题太长了，请精简到 1000 字以内。"}
    if not ready:
        return q, {
            "ok": False, "configured": False, "code": "no_api", "answer": "", "model": "",
            "message": "尚未接入 API：请在项目根目录的 .env 中填写 COURSE_BASE_URL、COURSE_API_KEY、COURSE_MODEL，然后重启服务。",
        }
    return q, None


def ask_question(question: str, history: Any = None, as_of: str | None = None,
                 db_path=None) -> dict[str, Any]:
    """回答关于设备借还助手的问题（非流式）；未配置 .env（课程大模型）时返回 no_api 提示。"""
    q, bad = _qa_precheck(question)
    if bad:
        return bad
    messages = _qa_messages(q, history, as_of, db_path)
    try:
        answer, model = _chat_completion(messages, temperature=0.2, timeout=45)
    except RuntimeError as exc:
        return {"ok": False, "configured": True, "code": "model_error", "answer": "",
                "model": "", "message": str(exc)}
    return {"ok": True, "configured": True, "code": "ok", "answer": answer.strip(),
            "model": model, "message": ""}


def ask_stream(question: str, history: Any = None, as_of: str | None = None, db_path=None):
    """流式问答：逐个产出 {"event": "meta|notice|delta|done|error", "data": {...}}。"""
    q, bad = _qa_precheck(question)
    if bad:
        yield {"event": "error", "data": bad}
        return
    messages = _qa_messages(q, history, as_of, db_path)
    model = config.course_config()["model"]
    yield {"event": "meta", "data": {"configured": True, "model": model}}
    parts: list[str] = []
    try:
        for kind, payload in stream_completion(messages, temperature=0.2, timeout=60):
            if kind == "notice":
                yield {"event": "notice", "data": {"text": payload}}
            else:
                parts.append(payload)
                yield {"event": "delta", "data": {"text": payload}}
    except RuntimeError as exc:
        yield {"event": "error", "data": {"ok": False, "configured": True, "code": "model_error",
                                          "answer": "".join(parts), "model": "", "message": str(exc)}}
        return
    yield {"event": "done", "data": {"ok": True, "configured": True, "code": "ok",
                                     "answer": "".join(parts).strip(), "model": model, "message": ""}}


def qa_status() -> dict[str, Any]:
    cfg = config.course_config()
    ready = config.model_ready()
    key = cfg["api_key"]
    hint = (key[:6] + "…" + key[-4:]) if len(key) > 12 else ("已填写" if key else "")
    return {
        "configured": ready,
        "model": cfg["model"] if ready else "",
        "base_url": cfg["base_url"],
        "endpoint": _endpoint(cfg["base_url"]) if cfg["base_url"] else "",
        "key_hint": hint,
        "env_file": (config.BASE_DIR / ".env").is_file(),
        "missing": [k for k, v in (
            ("COURSE_BASE_URL", config.base_url_ok(cfg["base_url"])),
            ("COURSE_API_KEY", bool(cfg["api_key"])),
            ("COURSE_MODEL", bool(cfg["model"])),
        ) if not v],
    }
