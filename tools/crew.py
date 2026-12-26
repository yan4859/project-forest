#!/usr/bin/env python3
"""施工隊回報（選用）：告訴森林現在哪個 Agent 正在做哪個專案，樹旁邊就會有機器人。

    python3 tools/crew.py                 一直跑，按 Ctrl-C 停
    python3 tools/crew.py --once --dry    只看一次會送什麼，不送出去

在跑 Claude Code 或 Codex 的那台電腦上執行。它只讀這兩個程式本來就會寫的紀錄檔，不問模型、不花 token。
送出去的只有四樣：對話代號、claude 或 codex、專案代號、開了幾個子 agent；不送標題、內容、指令。
每 5 分鐘也會順便回報兩邊的額度（tools/limits.py）；不要的話加 --no-limits。

怎麼知道在做哪個專案（越近的操作越重，明顯超過現在這棵才換）：
  1. 跑過 forest show／update／new <專案>   最準
  2. 工具動到的檔案在哪個專案的資料夾（專案的 path 要填對）
  3. 都沒有就看工作目錄；還是看不出來，機器人留在自己的小屋前
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import re
import sys
import threading
import time
import urllib.request
from pathlib import Path

HOME = os.path.expanduser("~")
CLAUDE, CODEX = HOME + "/.claude/projects", HOME + "/.codex/sessions"
EVERY = 3                    # 幾秒看一次
BEAT = 10                    # 沒變也要送一次；森林 30 秒沒聽到就當作沒人在做
RELOAD = 300                 # 多久重拿一次專案清單
LIMITS = 300                 # 多久看一次額度
QUIET = 300                  # 沒寫「做完了」、又這麼久沒動靜，就當作中斷了
FADE = 0.93                  # 每往前一次操作，份量剩這麼多
SAID, TOUCHED, STANDING, LEAST, STAY = 3.0, 1.0, 0.4, 0.3, 1.3

_SAID = re.compile(r"\bforest\s+(?:show|update|new)\s+([^\s\"'`;|&<>)\\]+)")
_PATH = re.compile(re.escape(HOME) + r"/[^\"'`;|&<>\n\\]*")


def tail(path: str, n: int = 400) -> list:
    """檔尾最後 n 行（紀錄檔可能很大，不整個讀）。"""
    with open(path, "rb") as f:
        end, buf = f.seek(0, 2), b""
        while end > 0 and buf.count(b"\n") <= n:
            step = min(65536, end)
            end -= step
            f.seek(end)
            buf = f.read(step) + buf
    out = []
    for line in buf.decode("utf-8", "replace").splitlines()[-n:]:
        try:
            d = json.loads(line)
        except ValueError:               # 尾讀會切到半行
            continue
        if isinstance(d, dict):
            out.append(d)
    return out


def part(d: dict, key: str) -> dict:
    return d[key] if isinstance(d.get(key), dict) else {}


def ended(rows: list) -> bool:
    """這一輪做完了嗎。Claude 看最後一句是不是 end_turn，Codex 看有沒有 task_complete。"""
    for d in reversed(rows):
        kind = d.get("type")
        if kind in ("user", "assistant"):
            return kind == "assistant" and part(d, "message").get("stop_reason") == "end_turn"
        if kind == "event_msg":
            what = part(d, "payload").get("type")
            if what in ("task_started", "task_complete", "turn_aborted"):
                return what != "task_started"
    return False


def calls(rows: list, cwd: str):
    """依時間順序吐出（工具呼叫的內容, 當時的工作目錄）。"""
    for d in rows:
        cwd = d.get("cwd") or cwd
        content = part(d, "message").get("content")
        if d.get("type") == "assistant" and isinstance(content, list):
            for b in content:
                if isinstance(b, dict) and b.get("type") == "tool_use":
                    yield json.dumps(b.get("input"), ensure_ascii=False), cwd
        p = part(d, "payload")
        if d.get("type") == "turn_context" and p.get("cwd"):
            cwd = p["cwd"]
        elif p.get("type") in ("custom_tool_call", "function_call"):
            yield str(p.get("input") or p.get("arguments") or ""), cwd


class Trees:
    """專案清單（代號、名稱、資料夾）。資料夾一層包一層時，以最裡面那個為準。"""

    def __init__(self, projects: list):
        self.names, self.folders, self.at = {}, [], {}
        for p in projects:
            for n in [p["id"], p.get("name"), *(p.get("aliases") or [])]:
                if n:
                    self.names.setdefault(str(n).lower(), p["id"])
            if p.get("path"):
                self.folders.append((os.path.expanduser(p["path"]).rstrip("/"), p["id"]))
        self.folders.sort(key=lambda x: -len(x[0]))

    def folder(self, path: str):
        for d, pid in self.folders:
            if path.startswith(d) and path[len(d):len(d) + 1] in ("", "/", " ", ",", ")"):
                return pid
        return None

    def read(self, text: str, cwd: str) -> dict:
        """一次工具呼叫說明了什麼。"""
        said = {self.folder(cwd) if m[1] == "." else self.names.get(m[1].lower()) for m in _SAID.finditer(text)} - {None}
        if said:
            return {pid: SAID for pid in said}
        text = text.replace("~/", HOME + "/").replace("$HOME/", HOME + "/")
        hits = {self.folder(m[0]) for m in _PATH.finditer(text)} - {None}
        if hits:                          # 一次提到好幾個專案，份量平分
            return {pid: TOUCHED / len(hits) for pid in hits}
        pid = self.folder(cwd) if cwd else None
        return {pid: STANDING} if pid else {}

    def find(self, sid: str, rows: list, cwd: str):
        score, w = {}, 1.0
        for text, at in reversed(list(calls(rows, cwd))):
            for pid, n in self.read(text, at).items():
                score[pid] = score.get(pid, 0.0) + n * w
            w *= FADE
        if not score and cwd and self.folder(cwd):
            score[self.folder(cwd)] = STANDING
        if self.at.get(sid) in score:
            score[self.at[sid]] *= STAY
        best = max(score, key=score.get) if score else None
        if best is None or score[best] < LEAST:
            return None
        self.at[sid] = best
        return best


def fresh(pattern: str, now: float) -> list:
    out = []
    for f in glob.glob(pattern, recursive=True):
        try:
            if now - os.path.getmtime(f) < QUIET:
                out.append(f)
        except OSError:
            pass
    return out


def short(path: str) -> str:
    """檔名最後的 uuid，去掉連字號。"""
    return re.sub(r"[^0-9a-zA-Z]", "", Path(path).stem[-36:])


def claude(now: float):
    kids = {}                             # 子 agent 各有一份紀錄在 <對話>/subagents/，做完時旁邊的 meta.json 會寫 finished
    for f in fresh(CLAUDE + "/*/*/subagents/**/agent-*.jsonl", now):
        try:
            done = json.loads(Path(f[:-6] + ".meta.json").read_text(encoding="utf-8")).get("finished")
        except (OSError, ValueError, AttributeError):
            done = False
        if not done:
            mother = f.split("/subagents/")[0] + ".jsonl"
            kids[mother] = kids.get(mother, 0) + 1
    for f in {*fresh(CLAUDE + "/*/*.jsonl", now), *kids}:
        if os.path.exists(f):
            rows = tail(f)
            if kids.get(f) or not ended(rows):
                yield "claude", short(f), rows, "", kids.get(f, 0)


def codex(now: float):
    mothers, kids = [], {}                # 子 agent 是獨立的對話，第一行記著母對話是誰
    for f in fresh(CODEX + "/*/*/*/*.jsonl", now):
        with open(f, encoding="utf-8", errors="replace") as h:
            try:
                meta = part(json.loads(h.readline()), "payload")
            except (ValueError, AttributeError):
                continue
        rows, source = tail(f), meta.get("source")
        if ended(rows):
            continue
        if isinstance(source, dict):
            mother = part(part(source, "subagent"), "thread_spawn").get("parent_thread_id")
            if mother:
                kids[short(mother)] = kids.get(short(mother), 0) + 1
        else:
            mothers.append((short(f), rows, meta.get("cwd") or ""))
    for sid, rows, cwd in mothers:
        yield "codex", sid, rows, cwd, kids.get(sid, 0)


def crew(trees: Trees, now: float) -> list:
    out = [{"id": f"{who}-{sid}", "who": who, "kids": n, "project": trees.find(who + sid, rows, cwd)}
           for source in (claude, codex) for who, sid, rows, cwd, n in source(now)]
    return sorted(out, key=lambda r: r["id"])[:40]


def server() -> str:
    """跟 forest 指令用同一個設定：環境變數，再來 local/settings.env。"""
    try:
        lines = (Path(__file__).resolve().parent.parent / "local/settings.env").read_text(encoding="utf-8").splitlines()
    except OSError:
        lines = []
    kept = [x.partition("=")[2].strip().strip("\"'") for x in lines if x.startswith("FOREST_URL=")]
    return (os.environ.get("FOREST_URL") or (kept or [""])[-1] or "http://127.0.0.1:8813").rstrip("/")


def limits(url: str) -> None:
    """額度在旁邊慢慢讀，不耽誤機器人；讀不到就下次再說。"""
    import limits as reader
    while True:
        try:
            reader.send(url)
        except (OSError, ValueError):
            pass
        time.sleep(LIMITS)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--once", action="store_true", help="只做一次")
    ap.add_argument("--dry", action="store_true", help="印出來，不送")
    ap.add_argument("--no-limits", action="store_true", help="不要回報額度")
    a = ap.parse_args()
    url, opener = server(), urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def call(path, body=None):
        data = None if body is None else json.dumps(body).encode()
        with opener.open(urllib.request.Request(url + path, data, {"Content-Type": "application/json", "X-Forest": "1"}), timeout=5) as r:
            return json.load(r)

    if not (a.once or a.dry or a.no_limits):
        threading.Thread(target=limits, args=(url,), daemon=True).start()
    trees, loaded, sent, broken = None, 0.0, (None, 0.0), False
    while True:
        now = time.time()
        try:
            if trees is None or now - loaded > RELOAD:
                old, trees, loaded = trees, Trees(call("/api/state")["projects"]), now
                trees.at = old.at if old else {}
            robots = crew(trees, now)
            if a.dry:
                print(json.dumps({"robots": robots}, ensure_ascii=False), flush=True)
            elif robots != sent[0] or now - sent[1] >= BEAT:
                call("/api/work", {"robots": robots})
                sent = (robots, now)
            if broken:
                print("又連上了", file=sys.stderr)
            broken = False
        except (OSError, ValueError) as e:
            if a.once:
                sys.exit(f"連不上 {url}：{e}")
            if not broken:                # 同一段斷線只印一次
                print(f"連不上 {url}（{e}），會一直重試", file=sys.stderr)
            broken = True
        if a.once:
            return
        time.sleep(EVERY)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
