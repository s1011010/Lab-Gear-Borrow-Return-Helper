"""本地数据准备工具。

正常启动服务时会自动从 值班资料/ 两份 CSV 初始化 data/duty.db（幂等）。
本脚本仅在需要把本地账目重置回接班状态时显式使用：
    python -m scripts.init_data --reset
"""
from __future__ import annotations

import argparse

from app import store


def main() -> None:
    parser = argparse.ArgumentParser(description="准备或重置本地借用账目")
    parser.add_argument("--reset", action="store_true", help="清空本地数据库并重新导入接班数据")
    args = parser.parse_args()
    if args.reset:
        print("将清除本地 data/duty.db 中的全部办理记录并恢复为接班状态。")
        answer = input("确认重置？输入 yes 继续：").strip().lower()
        if answer != "yes":
            print("已取消。")
            return
    info = store.init_db(reset=args.reset)
    print(f"数据就绪：{info['devices']} 台设备 / {info['records']} 笔登记 -> {info['db_path']}")
    if info["imported_records"]:
        print(f"已从值班资料导入 {info['imported_devices']} 台设备、{info['imported_records']} 笔登记。")


if __name__ == "__main__":
    main()
