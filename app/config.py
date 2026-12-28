"""路径、交接时点与课程大模型配置。

环境变量（本机 .env）：
    COURSE_BASE_URL   接口根路径，不含 /chat/completions，须为 https://
    COURSE_API_KEY    课程密钥
    COURSE_MODEL      模型名
    COURSE_RPM        （可选）该 Key/模型每分钟允许的请求数，填了程序就直接按它排队；不填则按 429 自动学习
"""
from __future__ import annotations

import os
from datetime import date, datetime
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
MATERIAL_DIR = BASE_DIR / "值班资料"
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "duty.db"
STATIC_DIR = BASE_DIR / "static"
ASSETS_DIR = STATIC_DIR / "assets"

LEDGER_CSV = MATERIAL_DIR / "借用登记簿.csv"
INVENTORY_CSV = MATERIAL_DIR / "设备台账.csv"

HANDOVER_AT = "2026-12-18 17:00"
DEFAULT_TEACHERS = ("陈佑楷", "周未", "黎岳龙")

load_dotenv(BASE_DIR / ".env")


def course_config() -> dict[str, str]:
    return {
        "base_url": os.getenv("COURSE_BASE_URL", "").strip(),
        "api_key": os.getenv("COURSE_API_KEY", "").strip(),
        "model": os.getenv("COURSE_MODEL", "").strip(),
    }


def course_rpm() -> int:
    """可选的每分钟请求数上限（.env 的 COURSE_RPM）；0 表示不预设、由程序在遇到 429 时自行学习。"""
    try:
        value = int(float((os.getenv("COURSE_RPM", "") or "0").strip()))
    except ValueError:
        return 0
    return max(0, min(value, 600))


def base_url_ok(value: str) -> bool:
    """接口地址要求 https://；本机网关（127.0.0.1 / localhost）允许 http://，方便接本地模型。"""
    url = (value or "").strip().lower()
    return url.startswith("https://") or url.startswith("http://127.0.0.1") or url.startswith("http://localhost")


def model_ready() -> bool:
    cfg = course_config()
    return base_url_ok(cfg["base_url"]) and bool(cfg["api_key"] and cfg["model"])


def now_text() -> str:
    """办理签认时间，精确到分钟。"""
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def today_text() -> str:
    return date.today().isoformat()


def as_of_date(value: str | None = None) -> date:
    if value:
        return date.fromisoformat(value)
    return date.today()
