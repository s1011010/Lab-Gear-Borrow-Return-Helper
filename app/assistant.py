"""把值班老师转述的自然语言整理成有依据的借用草稿。

关键约束：
- 只整理、不落库；老师核对更正后才由 /api/checkout、/api/checkin 办理；
- 模型调用失败或信息不足时返回 failed / needs_review，绝不当作成功；
- 没有课程凭据时启用离线替身，并在结果里明确标注 source=offline_stub。
"""
from __future__ import annotations

import json
import re
from dataclasses import asdict, dataclass, field
from datetime import date, timedelta
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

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


def _call_course_model(text: str, context: dict[str, Any]) -> tuple[dict[str, Any], str]:
    cfg = config.course_config()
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
    body = {
        "model": cfg["model"],
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0,
    }
    request = Request(
        cfg["base_url"].rstrip("/") + "/chat/completions",
        data=json.dumps(body, ensure_ascii=False).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": "Bearer " + cfg["api_key"],
        },
    )
    try:
        with urlopen(request, timeout=40) as response:
            payload = json.load(response)
        content = payload["choices"][0]["message"]["content"]
    except (HTTPError, URLError, OSError, KeyError, IndexError, ValueError, TypeError) as exc:
        raise RuntimeError(f"课程模型调用未完成：{exc}") from exc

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
    return parsed, cfg["model"]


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
