#!/usr/bin/env python3
"""額度回報（選用）：Claude 和 Codex 的額度剩多少、什麼時候重置，顯示在森林裡兩間小屋旁邊的木牌上。

    python3 tools/limits.py          讀一次、送一次
    python3 tools/limits.py --dry    只印出來，不送

tools/crew.py 每 5 分鐘會順便做這件事，不用另外開。不問模型、不花額度，也不碰登入金鑰：
  Codex   它每次回話都把額度寫進自己的紀錄檔（~/.codex/sessions），讀最新的那一筆。所以沒用 Codex 時數字不會動。
  Claude  紀錄檔裡沒有，要請 Claude Code 指令（claude）自己去查，跟在裡面打 /usage 是同一份資料。
          指令要登入過：claude auth login。
送出去的只有：claude 或 codex、每段額度多長、用了幾 %、幾點重置、什麼時候讀的。
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from datetime import datetime

from crew import CODEX, HOME, part, server, tail

WEEK = 8 * 86400
ASK = ["--print", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--no-session-persistence",
       "--tools", "", "--strict-mcp-config", "--mcp-config", '{"mcpServers":{}}', "--setting-sources", "", "--settings", '{"disableAllHooks":true}']


def stamp(text) -> float:
    """ISO 時間 → 秒。Python 3.9 不認得結尾的 Z。"""
    try:
        return datetime.fromisoformat(str(text).replace("Z", "+00:00")).timestamp()
    except ValueError:
        return 0.0


def window(minutes, used, resets):
    if type(minutes) is int and type(used) in (int, float):
        return {"minutes": minutes, "used": max(0, min(100, round(used))), "resets": int(resets or 0)}
    return None


def codex(root: str = CODEX):
    files = []
    for f in glob.glob(root + "/*/*/*/*.jsonl"):
        try:
            files.append((os.path.getmtime(f), f))
        except OSError:
            pass
    at, best = 0.0, None
    for changed, f in sorted(files, reverse=True)[:40]:
        if changed < at or time.time() - changed > WEEK:      # 更舊的檔案不會有更新的數字
            break
        for d in reversed(tail(f)):
            limits = part(part(d, "payload"), "rate_limits")
            if limits and limits.get("limit_id") in (None, "codex"):       # 別的代號是個別模型另外算的
                if stamp(d.get("timestamp")) > at:
                    at, best = stamp(d.get("timestamp")), limits
                break
    if not best:
        return None
    rows = [window(w.get("window_minutes"), w.get("used_percent"), w.get("resets_at")) for w in (part(best, "primary"), part(best, "secondary"))]
    return {"who": "codex", "at": int(at), "windows": sorted((w for w in rows if w), key=lambda w: w["minutes"])}


def program():
    """背景服務的 PATH 很短，所以常見的安裝位置也找。"""
    return shutil.which("claude", path=os.pathsep.join([os.environ.get("PATH", ""), HOME + "/.local/bin", HOME + "/.claude/local", "/opt/homebrew/bin", "/usr/local/bin"]))


def claude(command=None, wait: float = 25):
    """開 Claude Code 一下，用它的控制協定問額度就關掉：沒有對話、不叫模型、不載入工具和 hook。"""
    command = command or ([program()] if program() else None)
    if not command:
        return None
    # 從別的 Claude 裡面執行時，不能把那邊的登入設定帶進來
    env = {k: v for k, v in os.environ.items() if not k.startswith(("CLAUDE", "ANTHROPIC"))}
    p = subprocess.Popen([*command, *ASK], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, text=True,
                         env={**env, "DISABLE_AUTOUPDATER": "1"}, cwd=tempfile.gettempdir())
    late = threading.Timer(wait, p.kill)
    late.start()

    def ask(name, request):
        p.stdin.write(json.dumps({"type": "control_request", "request_id": name, "request": request}) + "\n")
        p.stdin.flush()
        for line in p.stdout:
            try:
                r = part(json.loads(line), "response")
            except (ValueError, AttributeError):
                continue
            if r.get("request_id") == name:
                return part(r, "response") if r.get("subtype") == "success" else None
        return None

    try:
        got = ask("usage", {"subtype": "get_usage", "skip_behaviors": True}) if ask("start", {"subtype": "initialize"}) is not None else None
    except OSError:
        got = None
    finally:
        late.cancel()
        p.kill()
        p.wait()
        p.stdin.close()
        p.stdout.close()
    if got is None:                       # 沒回答：可能只是斷線，留著上一次的數字
        return None
    now = int(time.time())
    if not got.get("rate_limits_available"):
        return {"who": "claude", "at": now, "windows": [], "problem": "login"}
    rows = [window(m, part(part(got, "rate_limits"), k).get("utilization"), stamp(part(part(got, "rate_limits"), k).get("resets_at"))) for k, m in (("five_hour", 300), ("seven_day", 10080))]
    return {"who": "claude", "at": now, "windows": [w for w in rows if w]}


def read() -> list:
    return [x for x in (claude(), codex()) if x]


def send(url: str) -> None:
    body = json.dumps({"limits": read()}).encode()
    request = urllib.request.Request(url + "/api/limits", body, {"Content-Type": "application/json", "X-Forest": "1"})
    urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=5).close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--dry", action="store_true", help="印出來，不送")
    if ap.parse_args().dry:
        print(json.dumps(read(), ensure_ascii=False, indent=1))
    else:
        try:
            send(server())
        except OSError as e:
            sys.exit(f"送不到 {server()}：{e}")
