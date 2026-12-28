"""SQLite 持久化与借还业务规则。

业务规则（见 TASK.md）：
- 资产编号认实物，型号可重复，归位位置不代表当前是否在柜；
- 单件办理；老师实际交付/点收并留下时间，才算借出/归还；
- 未点收的设备不能再借；约定日到了或同学说已还，都不能代替点收；
- 归期可留空（未知）；归还后可再借，旧记录继续可查。
"""
from __future__ import annotations

import csv
import json
import re
import sqlite3
from datetime import date, datetime
from typing import Any

from . import config

DATETIME_RE = re.compile(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
LEDGER_RE = re.compile(r"^(\d{2})-(\d{2})$")
ASSET_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{1,19}$")

SCHEMA = """
CREATE TABLE IF NOT EXISTS devices (
    asset_id      TEXT PRIMARY KEY,
    name          TEXT NOT NULL,
    model         TEXT NOT NULL,
    home_location TEXT NOT NULL,
    data_nature   TEXT NOT NULL DEFAULT '虚构教学数据'
);

CREATE TABLE IF NOT EXISTS teachers (
    name          TEXT PRIMARY KEY,
    created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS records (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    ledger_ref       TEXT UNIQUE NOT NULL,
    asset_id         TEXT NOT NULL REFERENCES devices(asset_id),
    borrower         TEXT NOT NULL,
    purpose          TEXT NOT NULL DEFAULT '',
    checkout_at      TEXT NOT NULL,
    checkout_teacher TEXT NOT NULL DEFAULT '',
    due_date         TEXT,
    checkin_at       TEXT,
    checkin_teacher  TEXT,
    data_nature      TEXT NOT NULL DEFAULT '虚构教学数据',
    source           TEXT NOT NULL DEFAULT 'seed'
);

-- 数据库层兜底：同一资产最多只能有一条未点收记录
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_record_per_asset
    ON records(asset_id) WHERE checkin_at IS NULL OR checkin_at = '';

CREATE INDEX IF NOT EXISTS idx_records_asset ON records(asset_id);
CREATE INDEX IF NOT EXISTS idx_records_checkout ON records(checkout_at);

CREATE TABLE IF NOT EXISTS audit_log (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    at        TEXT NOT NULL,
    action    TEXT NOT NULL,
    record_id INTEGER,
    detail    TEXT NOT NULL
);
"""


class BusinessError(Exception):
    """业务校验失败，应反馈给老师而不是静默落库。"""

    def __init__(self, message: str, code: str = "business_error"):
        super().__init__(message)
        self.message = message
        self.code = code


def connect(db_path=None) -> sqlite3.Connection:
    path = str(db_path or config.DB_PATH)
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _clean(value: Any) -> str | None:
    if value is None:
        return None
    text = str(value).strip()
    return text or None


def _validate_datetime(value: str, label: str) -> str:
    text = (value or "").strip()
    if not DATETIME_RE.match(text):
        raise BusinessError(f"{label}格式应为 YYYY-MM-DD HH:MM", "bad_datetime")
    try:
        datetime.strptime(text, "%Y-%m-%d %H:%M")
    except ValueError as exc:
        raise BusinessError(f"{label}不是有效日期时间", "bad_datetime") from exc
    return text


def _validate_date(value: str | None, label: str = "约定归还日") -> str | None:
    text = _clean(value)
    if text is None:
        return None
    if not DATE_RE.match(text):
        raise BusinessError(f"{label}格式应为 YYYY-MM-DD", "bad_date")
    try:
        date.fromisoformat(text)
    except ValueError as exc:
        raise BusinessError(f"{label}不是有效日期", "bad_date") from exc
    return text


def _require_teacher(teacher: str | None) -> str:
    text = _clean(teacher) or ""
    if not text:
        raise BusinessError("请填写经手老师，签认才能留痕", "missing_teacher")
    return text


def _log(conn: sqlite3.Connection, action: str, record_id: int | None, detail: dict) -> None:
    conn.execute(
        "INSERT INTO audit_log(at, action, record_id, detail) VALUES (?, ?, ?, ?)",
        (config.now_text(), action, record_id, json.dumps(detail, ensure_ascii=False)),
    )


def _import_csv(conn: sqlite3.Connection) -> tuple[int, int]:
    """一次性把两份 UTF-8 BOM CSV 导入本地库。"""
    if not config.INVENTORY_CSV.exists() or not config.LEDGER_CSV.exists():
        raise BusinessError("值班资料中的设备台账.csv 或 借用登记簿.csv 缺失", "missing_data")

    with config.INVENTORY_CSV.open("r", encoding="utf-8-sig", newline="") as fh:
        devices = list(csv.DictReader(fh))
    with config.LEDGER_CSV.open("r", encoding="utf-8-sig", newline="") as fh:
        records = list(csv.DictReader(fh))

    for row in devices:
        conn.execute(
            "INSERT OR REPLACE INTO devices(asset_id, name, model, home_location, data_nature) "
            "VALUES (?, ?, ?, ?, ?)",
            (
                _clean(row["资产编号"]),
                _clean(row["设备名称"]),
                _clean(row["型号或套件标识"]),
                _clean(row["归位位置"]),
                _clean(row["资料性质"]) or "虚构教学数据",
            ),
        )

    for row in records:
        checkout_at = _validate_datetime(_clean(row["借出签认时间"]), "借出签认时间")
        checkin_at = _clean(row["点收签认时间"])
        if checkin_at:
            checkin_at = _validate_datetime(checkin_at, "点收签认时间")
        conn.execute(
            "INSERT INTO records(ledger_ref, asset_id, borrower, purpose, checkout_at, "
            "checkout_teacher, due_date, checkin_at, checkin_teacher, data_nature, source) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'seed')",
            (
                _clean(row["登记页码行号"]),
                _clean(row["资产编号"]),
                _clean(row["借用人（化名）"]),
                _clean(row["用途"]) or "",
                checkout_at,
                _clean(row["经手老师"]) or "",
                _validate_date(_clean(row["约定归还日"])),
                checkin_at,
                _clean(row["点收老师"]),
                _clean(row["资料性质"]) or "虚构教学数据",
            ),
        )
    return len(devices), len(records)


def init_db(reset: bool = False, db_path=None) -> dict[str, Any]:
    """建库并按需导入 CSV；正常启动幂等，reset 会重建为接班状态。"""
    path = db_path or config.DB_PATH
    if reset:
        for suffix in ("", "-wal", "-shm"):
            target = str(path) + suffix
            import os
            if os.path.exists(target):
                os.remove(target)
    else:
        config.DATA_DIR.mkdir(parents=True, exist_ok=True)

    conn = connect(path)
    try:
        conn.executescript(SCHEMA)
        conn.commit()
        dev_count = conn.execute("SELECT COUNT(*) FROM devices").fetchone()[0]
        rec_count = conn.execute("SELECT COUNT(*) FROM records").fetchone()[0]
        imported = (0, 0)
        if dev_count == 0 or rec_count == 0:
            imported = _import_csv(conn)
            conn.commit()
            _log(conn, "init_data", None, {"devices": imported[0], "records": imported[1]})
            conn.commit()
        # 老师名录：首次建表时放入默认老师及登记簿中出现过的老师，之后由用户维护
        if conn.execute("SELECT COUNT(*) FROM teachers").fetchone()[0] == 0:
            names = list(config.DEFAULT_TEACHERS)
            for row in conn.execute("SELECT DISTINCT checkout_teacher, checkin_teacher FROM records"):
                for val in (row[0], row[1]):
                    name = _clean(val)
                    if name and name not in names:
                        names.append(name)
            conn.executemany(
                "INSERT OR IGNORE INTO teachers(name, created_at) VALUES (?, ?)",
                [(name, config.now_text()) for name in names],
            )
            conn.commit()
        return {
            "db_path": str(path),
            "devices": conn.execute("SELECT COUNT(*) FROM devices").fetchone()[0],
            "records": conn.execute("SELECT COUNT(*) FROM records").fetchone()[0],
            "imported_devices": imported[0],
            "imported_records": imported[1],
        }
    finally:
        conn.close()


def _next_ledger_ref(conn: sqlite3.Connection) -> str:
    pages = []
    for row in conn.execute("SELECT ledger_ref FROM records"):
        match = LEDGER_RE.match(row["ledger_ref"] or "")
        if match:
            pages.append((int(match.group(1)), int(match.group(2))))
    if not pages:
        return "01-01"
    page, line = max(pages)
    if line < 12:
        return f"{page:02d}-{line + 1:02d}"
    return f"{page + 1:02d}-01"


def _state_of(row: sqlite3.Row, as_of: date) -> str:
    if row["checkin_at"]:
        return "returned"
    if row["due_date"] and date.fromisoformat(row["due_date"]) < as_of:
        return "overdue"
    return "active"


def active_record(conn: sqlite3.Connection, asset_id: str) -> sqlite3.Row | None:
    return conn.execute(
        "SELECT * FROM records WHERE asset_id = ? AND (checkin_at IS NULL OR checkin_at = '')",
        (asset_id,),
    ).fetchone()


def checkout(
    asset_id: str,
    borrower: str,
    purpose: str = "",
    due_date: str | None = None,
    teacher: str = "",
    at: str | None = None,
    db_path=None,
) -> dict[str, Any]:
    """办理借出：只有老师确认交付并留下时间才落库。"""
    asset_id = _clean(asset_id) or ""
    borrower = _clean(borrower) or ""
    if not asset_id:
        raise BusinessError("请先确定资产编号（按实物贴纸，不按型号）", "missing_asset")
    if not borrower:
        raise BusinessError("请填写借用人（化名）", "missing_borrower")
    due_date = _validate_date(due_date)
    teacher = _require_teacher(teacher)
    checkout_at = _validate_datetime(at or config.now_text(), "借出签认时间")

    conn = connect(db_path)
    try:
        with conn:
            device = conn.execute("SELECT * FROM devices WHERE asset_id = ?", (asset_id,)).fetchone()
            if device is None:
                raise BusinessError(f"资产编号 {asset_id} 不在设备台账中", "unknown_asset")
            if active_record(conn, asset_id) is not None:
                raise BusinessError(f"{asset_id} 尚未点收，不能再次借出", "already_out")
            ledger_ref = _next_ledger_ref(conn)
            cur = conn.execute(
                "INSERT INTO records(ledger_ref, asset_id, borrower, purpose, checkout_at, "
                "checkout_teacher, due_date, checkin_at, checkin_teacher, data_nature, source) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, '虚构教学数据', 'app')",
                (ledger_ref, asset_id, borrower, _clean(purpose) or "", checkout_at, teacher, due_date),
            )
            _log(conn, "checkout", cur.lastrowid, {"ledger_ref": ledger_ref, "asset_id": asset_id,
                                                   "borrower": borrower, "checkout_at": checkout_at,
                                                   "due_date": due_date, "teacher": teacher})
            return dict(conn.execute("SELECT * FROM records WHERE id = ?", (cur.lastrowid,)).fetchone())
    except sqlite3.IntegrityError as exc:
        raise BusinessError(f"{asset_id} 尚未点收，不能再次借出", "already_out") from exc
    finally:
        conn.close()


def checkin(asset_id: str, teacher: str = "", at: str | None = None, db_path=None) -> dict[str, Any]:
    """办理点收：老师实际点收并签认时间后，设备才回到在柜状态。"""
    asset_id = _clean(asset_id) or ""
    teacher = _require_teacher(teacher)
    checkin_at = _validate_datetime(at or config.now_text(), "点收签认时间")

    conn = connect(db_path)
    try:
        with conn:
            row = active_record(conn, asset_id)
            if row is None:
                raise BusinessError(f"{asset_id} 当前没有未点收的借用记录，无需点收", "not_out")
            if checkin_at < row["checkout_at"]:
                raise BusinessError("点收时间不能早于借出时间", "bad_datetime")
            conn.execute(
                "UPDATE records SET checkin_at = ?, checkin_teacher = ? WHERE id = ?",
                (checkin_at, teacher, row["id"]),
            )
            _log(conn, "checkin", row["id"], {"ledger_ref": row["ledger_ref"], "asset_id": asset_id,
                                              "checkin_at": checkin_at, "teacher": teacher})
            return dict(conn.execute("SELECT * FROM records WHERE id = ?", (row["id"],)).fetchone())
    finally:
        conn.close()


EDITABLE_FIELDS = {
    "borrower", "purpose", "checkout_at", "checkout_teacher",
    "due_date", "checkin_at", "checkin_teacher",
}


def update_record(record_id: int, changes: dict[str, Any], db_path=None) -> dict[str, Any]:
    """老师核对更正：只改传入的字段，更正前后都写入审计日志。"""
    unknown = set(changes) - EDITABLE_FIELDS
    if unknown:
        raise BusinessError(f"不允许更正字段：{', '.join(sorted(unknown))}", "bad_field")
    changes = dict(changes)
    if "borrower" in changes and not _clean(changes["borrower"]):
        raise BusinessError("借用人不能为空", "missing_borrower")
    if "checkout_at" in changes:
        changes["checkout_at"] = _validate_datetime(changes["checkout_at"], "借出签认时间")
    if "checkin_at" in changes:
        val = _clean(changes["checkin_at"])
        changes["checkin_at"] = _validate_datetime(val, "点收签认时间") if val else None
    if "due_date" in changes:
        changes["due_date"] = _validate_date(changes["due_date"])
    for key in ("purpose", "checkout_teacher", "checkin_teacher"):
        if key in changes:
            changes[key] = _clean(changes[key]) or ""

    conn = connect(db_path)
    try:
        with conn:
            before = conn.execute("SELECT * FROM records WHERE id = ?", (record_id,)).fetchone()
            if before is None:
                raise BusinessError("未找到该笔登记", "not_found")
            assignments = ", ".join(f"{key} = ?" for key in changes) or "id = id"
            conn.execute(f"UPDATE records SET {assignments} WHERE id = ?", (*changes.values(), record_id))
            _log(conn, "correct", record_id, {
                "ledger_ref": before["ledger_ref"],
                "before": {k: before[k] for k in changes},
                "after": changes,
            })
            return dict(conn.execute("SELECT * FROM records WHERE id = ?", (record_id,)).fetchone())
    except sqlite3.IntegrityError as exc:
        raise BusinessError("更正后会造成同一设备重复在外，请检查点收状态", "conflict") from exc
    finally:
        conn.close()


def list_devices(as_of: date | None = None, db_path=None) -> list[dict[str, Any]]:
    as_of = as_of or config.as_of_date()
    conn = connect(db_path)
    try:
        rows = conn.execute(
            "SELECT d.*, r.ledger_ref, r.borrower, r.purpose, r.checkout_at, r.checkout_teacher, "
            "r.due_date, r.checkin_at, r.id AS record_id "
            "FROM devices d LEFT JOIN records r ON r.asset_id = d.asset_id "
            "AND (r.checkin_at IS NULL OR r.checkin_at = '') "
            "ORDER BY d.asset_id"
        ).fetchall()
        counts = {
            row["asset_id"]: row["cnt"]
            for row in conn.execute("SELECT asset_id, COUNT(*) AS cnt FROM records GROUP BY asset_id")
        }
        result = []
        for row in rows:
            state = "in_stock" if row["record_id"] is None else _state_of(row, as_of)
            result.append({
                "asset_id": row["asset_id"],
                "name": row["name"],
                "model": row["model"],
                "home_location": row["home_location"],
                "state": state,
                "active_record_id": row["record_id"],
                "ledger_ref": row["ledger_ref"],
                "borrower": row["borrower"],
                "purpose": row["purpose"],
                "checkout_at": row["checkout_at"],
                "checkout_teacher": row["checkout_teacher"],
                "due_date": row["due_date"],
                "history_count": counts.get(row["asset_id"], 0),
            })
        return result
    finally:
        conn.close()


def list_records(
    asset_id: str | None = None,
    state: str | None = None,
    q: str | None = None,
    as_of: date | None = None,
    limit: int = 500,
    db_path=None,
) -> list[dict[str, Any]]:
    as_of = as_of or config.as_of_date()
    sql = (
        "SELECT r.*, d.name AS device_name, d.model AS model, d.home_location "
        "FROM records r JOIN devices d ON d.asset_id = r.asset_id WHERE 1=1"
    )
    params: list[Any] = []
    if asset_id:
        sql += " AND r.asset_id = ?"
        params.append(asset_id.strip())
    if q:
        sql += (" AND (r.asset_id LIKE ? OR r.borrower LIKE ? OR r.purpose LIKE ? "
                "OR r.ledger_ref LIKE ? OR d.name LIKE ? OR d.model LIKE ?)")
        like = f"%{q.strip()}%"
        params.extend([like] * 6)
    sql += " ORDER BY r.checkout_at DESC, r.id DESC LIMIT ?"
    params.append(max(1, min(limit, 2000)))
    conn = connect(db_path)
    try:
        result = []
        for row in conn.execute(sql, params):
            item = dict(row)
            item["state"] = _state_of(row, as_of)
            if state and item["state"] != state:
                continue
            result.append(item)
        return result
    finally:
        conn.close()


def overview(as_of: date | None = None, db_path=None) -> dict[str, Any]:
    as_of = as_of or config.as_of_date()
    devices = list_devices(as_of, db_path)
    records = list_records(as_of=as_of, db_path=db_path)
    by_state = {"in_stock": 0, "active": 0, "overdue": 0}
    for dev in devices:
        by_state[dev["state"]] += 1
    today = as_of.isoformat()
    return {
        "as_of": today,
        "handover_at": config.HANDOVER_AT,
        "total_devices": len(devices),
        "in_stock": by_state["in_stock"],
        "out": by_state["active"] + by_state["overdue"],
        "overdue": by_state["overdue"],
        "total_records": len(records),
        "checkout_today": sum(1 for r in records if r["checkout_at"].startswith(today)),
        "checkin_today": sum(1 for r in records if (r["checkin_at"] or "").startswith(today)),
        "models": sorted({d["model"] for d in devices}),
        "teachers": list_teachers(db_path),
    }


def audit_logs(limit: int = 50, db_path=None) -> list[dict[str, Any]]:
    conn = connect(db_path)
    try:
        return [dict(r) for r in conn.execute(
            "SELECT * FROM audit_log ORDER BY id DESC LIMIT ?", (limit,)
        )]
    finally:
        conn.close()


# ---------- 基础资料维护：经手老师 / 设备台账 ----------
def list_teachers(db_path=None) -> list[str]:
    conn = connect(db_path)
    try:
        return [r[0] for r in conn.execute("SELECT name FROM teachers ORDER BY rowid")]
    finally:
        conn.close()


def add_teacher(name: str, db_path=None) -> dict[str, Any]:
    text = _clean(name) or ""
    if not text:
        raise BusinessError("请填写老师姓名", "missing_teacher")
    if len(text) > 30:
        raise BusinessError("老师姓名不能超过 30 个字", "bad_teacher")
    conn = connect(db_path)
    try:
        with conn:
            if conn.execute("SELECT 1 FROM teachers WHERE name = ?", (text,)).fetchone():
                raise BusinessError(f"老师「{text}」已在名录中", "teacher_exists")
            conn.execute("INSERT INTO teachers(name, created_at) VALUES (?, ?)", (text, config.now_text()))
            _log(conn, "add_teacher", None, {"name": text})
        return {"name": text, "teachers": list_teachers(db_path)}
    finally:
        conn.close()


def delete_teacher(name: str, db_path=None) -> dict[str, Any]:
    text = _clean(name) or ""
    conn = connect(db_path)
    try:
        with conn:
            row = conn.execute("SELECT 1 FROM teachers WHERE name = ?", (text,)).fetchone()
            if not row:
                raise BusinessError("老师不在名录中", "not_found")
            used = conn.execute(
                "SELECT COUNT(*) FROM records WHERE checkout_teacher = ? OR checkin_teacher = ?",
                (text, text),
            ).fetchone()[0]
            if used:
                raise BusinessError(f"「{text}」已有 {used} 笔签认记录，不能删除", "teacher_in_use")
            conn.execute("DELETE FROM teachers WHERE name = ?", (text,))
            _log(conn, "delete_teacher", None, {"name": text})
        return {"ok": True, "teachers": list_teachers(db_path)}
    finally:
        conn.close()


def _clean_device_fields(payload: dict[str, Any]) -> tuple[str, str, str, str]:
    asset_id = (_clean(payload.get("asset_id")) or "").upper()
    name = _clean(payload.get("name")) or ""
    model = _clean(payload.get("model")) or ""
    home_location = _clean(payload.get("home_location")) or ""
    if not ASSET_ID_RE.match(asset_id):
        raise BusinessError("资产编号需为 2–20 位字母、数字、短横线或下划线", "bad_asset")
    if not name or len(name) > 40:
        raise BusinessError("请填写设备名称（不超过 40 字）", "bad_name")
    if not model or len(model) > 40:
        raise BusinessError("请填写型号或套件标识（不超过 40 字）", "bad_model")
    if not home_location or len(home_location) > 40:
        raise BusinessError("请填写归位位置（不超过 40 字）", "bad_location")
    return asset_id, name, model, home_location


def add_device(payload: dict[str, Any], db_path=None) -> dict[str, Any]:
    asset_id, name, model, home_location = _clean_device_fields(payload)
    conn = connect(db_path)
    try:
        with conn:
            if conn.execute("SELECT 1 FROM devices WHERE asset_id = ?", (asset_id,)).fetchone():
                raise BusinessError(f"资产编号 {asset_id} 已在设备台账中", "device_exists")
            conn.execute(
                "INSERT INTO devices(asset_id, name, model, home_location, data_nature) "
                "VALUES (?, ?, ?, ?, '虚构教学数据')",
                (asset_id, name, model, home_location),
            )
            _log(conn, "add_device", None, {"asset_id": asset_id, "name": name,
                                            "model": model, "home_location": home_location})
        return {"asset_id": asset_id, "name": name, "model": model, "home_location": home_location}
    finally:
        conn.close()


def update_device(asset_id: str, changes: dict[str, Any], db_path=None) -> dict[str, Any]:
    allowed = {"name", "model", "home_location"}
    unknown = set(changes) - allowed
    if unknown:
        raise BusinessError(f"不允许修改字段：{', '.join(sorted(unknown))}", "bad_field")
    changes = {k: _clean(v) or "" for k, v in changes.items() if k in allowed}
    if not changes:
        raise BusinessError("没有需要修改的内容", "bad_field")
    for key, label in (("name", "设备名称"), ("model", "型号"), ("home_location", "归位位置")):
        if key in changes and (not changes[key] or len(changes[key]) > 40):
            raise BusinessError(f"{label}不能为空且不超过 40 字", "bad_field")
    asset_id = (_clean(asset_id) or "").upper()
    conn = connect(db_path)
    try:
        with conn:
            before = conn.execute("SELECT * FROM devices WHERE asset_id = ?", (asset_id,)).fetchone()
            if before is None:
                raise BusinessError("未找到该设备", "not_found")
            sql = ", ".join(f"{k} = ?" for k in changes)
            conn.execute(f"UPDATE devices SET {sql} WHERE asset_id = ?", (*changes.values(), asset_id))
            _log(conn, "update_device", None, {
                "asset_id": asset_id,
                "before": {k: before[k] for k in changes},
                "after": changes,
            })
            row = conn.execute("SELECT * FROM devices WHERE asset_id = ?", (asset_id,)).fetchone()
        return dict(row)
    finally:
        conn.close()


def delete_device(asset_id: str, db_path=None) -> dict[str, Any]:
    asset_id = (_clean(asset_id) or "").upper()
    conn = connect(db_path)
    try:
        with conn:
            row = conn.execute("SELECT * FROM devices WHERE asset_id = ?", (asset_id,)).fetchone()
            if row is None:
                raise BusinessError("未找到该设备", "not_found")
            used = conn.execute("SELECT COUNT(*) FROM records WHERE asset_id = ?", (asset_id,)).fetchone()[0]
            if used:
                raise BusinessError(f"{asset_id} 已有 {used} 笔登记记录，不能删除", "device_in_use")
            conn.execute("DELETE FROM devices WHERE asset_id = ?", (asset_id,))
            _log(conn, "delete_device", None, {"asset_id": asset_id, "name": row["name"]})
        return {"ok": True}
    finally:
        conn.close()


def master_data(db_path=None) -> dict[str, Any]:
    conn = connect(db_path)
    try:
        return {
            "teachers": list_teachers(db_path),
            "models": [r[0] for r in conn.execute("SELECT DISTINCT model FROM devices ORDER BY model")],
            "home_locations": [r[0] for r in conn.execute(
                "SELECT DISTINCT home_location FROM devices ORDER BY home_location")],
        }
    finally:
        conn.close()
