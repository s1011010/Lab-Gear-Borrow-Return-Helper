"""以 1920×1095 初始窗口启动设备借还助手。

用法：python -m scripts.run [--host 127.0.0.1] [--port 8000]
"""
from __future__ import annotations

import argparse
import shutil
import subprocess
import threading
import time
import webbrowser

from app import server

DESIGN_SIZE = "1920,1095"


def _launch_browser(url: str) -> None:
    time.sleep(0.6)
    for name in ("chromium", "chromium-browser", "google-chrome", "chrome", "msedge"):
        exe = shutil.which(name)
        if not exe:
            continue
        try:
            subprocess.Popen(
                [exe, f"--window-size={DESIGN_SIZE}", "--window-position=0,0",
                 f"--app={url}"],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            return
        except OSError:
            continue
    webbrowser.open(url)


def main() -> None:
    parser = argparse.ArgumentParser(description="信通实训室设备借还助手（1920×1095 初始窗口）")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()

    httpd = server.create_server(args.host, args.port)
    url = f"http://{args.host}:{args.port}"
    print(f"初始界面大小：{DESIGN_SIZE.replace(',', ' × ')}")
    print(f"访问 {url}")
    if not args.no_browser:
        threading.Thread(target=_launch_browser, args=(url,), daemon=True).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
