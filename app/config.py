"""路径、交接时点与课程大模型配置。

环境变量（本机 .env）：
    COURSE_BASE_URL   接口根路径，不含 /chat/completions，须为 https://
    COURSE_API_KEY    课程密钥
    COURSE_MODEL      模型名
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


def model_ready() -> bool:
    cfg = course_config()
    return cfg["base_url"].startswith("https://") and bool(cfg["api_key"] and cfg["model"])


def now_text() -> str:
    """办理签认时间，精确到分钟。"""
    return datetime.now().strftime("%Y-%m-%d %H:%M")


def today_text() -> str:
    return date.today().isoformat()


def as_of_date(value: str | None = None) -> date:
    if value:
        return date.fromisoformat(value)
    return date.today()
