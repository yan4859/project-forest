"""專案森林的資料：一個專案一個 JSON 檔，所有改動都是一個「動作」（op）。

動作帶唯一編號，重送不會做兩次（離線排隊補送要靠這個）；每個動作也追加進 journal.jsonl，
每天第一次改動前把全部專案存一份到 backups/，留 60 天。只用標準庫，Python 3.9 以上。
"""
from __future__ import annotations

import json
import os
import re
import threading
from datetime import datetime, timedelta
from pathlib import Path

STAGES = ["seed", "sprout", "sapling", "tree", "fruiting"]
STAGE_NAMES = dict(zip(STAGES, ["種子", "幼苗", "小樹", "大樹", "結果"]))
STATES = {"active": "進行中", "maintain": "維護中", "paused": "暫停", "stopped": "放棄"}
TIERS = ["次級", "標準小", "標準大", "高級", "未定"]
GROUPS = ["裝置", "軟體", "研究", "學習", "家裡", "構想"]
WATER_KINDS = {"verify": "驗收", "answer": "回答", "do": "動手", "guide": "一步一步跟", "wait": "等東西到"}
FIELDS = {"name", "group", "kind", "species", "tier", "stage", "state", "summary", "now", "path",
          "read_first", "links", "parts", "aliases"}
TEXT_MAX = 8000
KEEP_LOG = 400


class ForestError(Exception):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def now() -> str:
    return datetime.now().strftime("%Y-%m-%dT%H:%M")


def text(value, name: str, required: bool = True, limit: int = TEXT_MAX) -> str:
    if value is None:
        value = ""
    if not isinstance(value, str):
        raise ForestError(f"{name} 要是文字")
    value = value.strip()
    if required and not value:
        raise ForestError(f"{name} 不能空白")
    if len(value) > limit:
        raise ForestError(f"{name} 太長（最多 {limit} 字）")
    return value


def stamp(value) -> str:
    """接受 2026-12-25 或 2026-12-25T16:30；沒給就用現在。"""
    if not value:
        return now()
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d\d-\d\d(T\d\d:\d\d)?", value):
        raise ForestError("日期格式要像 2026-12-25 或 2026-12-25T16:30")
    try:
        datetime.strptime(value[:10], "%Y-%m-%d")
    except ValueError:
        raise ForestError(f"沒有這一天：{value}")
    return value


def minutes(value):
    """他要親自投入多久：一次 low 到 high 分鐘、共 times 次。沒估就是 None。"""
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ForestError("時間要是物件")
    low, high, times = value.get("low"), value.get("high", value.get("low")), value.get("times", 1)
    if any(type(n) is not int for n in (low, high, times)) or not (1 <= low <= high <= 6000 and 1 <= times <= 100):
        raise ForestError("時間要是 1 到 6000 分鐘、前面不能比後面大，次數 1 到 100")
    return {"low": low, "high": high, "times": times, "note": text(value.get("note"), "時間備註", False, 80)}


def total(items: list) -> dict:
    """加起來要多久；missing＝幾件沒估。"""
    known = [x["time"] for x in items if x.get("time")]
    return {"low": sum(t["low"] * t["times"] for t in known), "high": sum(t["high"] * t["times"] for t in known),
            "missing": len(items) - len(known)}


def write_json(path: Path, value) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(value, f, ensure_ascii=False, indent=1)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


class Store:
    def __init__(self, home: Path):
        self.home = Path(home)
        self.dir = self.home / "projects"
        self.backups = self.home / "backups"
        self.dir.mkdir(parents=True, exist_ok=True)
        self.backups.mkdir(exist_ok=True)
        self.lock = threading.RLock()
        self.projects = {}
        for f in sorted(self.dir.glob("*.json")):
            self.projects[f.stem] = json.loads(f.read_text(encoding="utf-8"))
        meta = self.home / "meta.json"
        self.meta = json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else {"rev": 0, "seen": []}

    # ---- 讀 ----
    def find(self, key: str) -> dict:
        if key in self.projects:
            return self.projects[key]
        low = (key or "").strip().lower()
        for p in self.projects.values():
            if low and low in [p["name"].lower()] + [a.lower() for a in p.get("aliases", [])]:
                return p
        near = [p["id"] for p in self.projects.values() if low and (low in p["id"] or low in p["name"].lower())]
        hint = f"；是不是 {'、'.join(near[:5])}？" if near else "；用 forest list 看全部"
        raise ForestError(f"沒有「{key}」這個專案{hint}", 404)

    @staticmethod
    def view(p: dict) -> dict:
        """存的資料＋算出來的狀態。網頁和指令都看這份，判斷只寫在這裡。"""
        v = dict(p)
        since = (datetime.now() - timedelta(days=30)).strftime("%Y-%m-%d")
        waters = p["waters"]
        thirsty = [w for w in waters if w["status"] == "open" and w["kind"] != "wait"]
        watered = [w for w in waters if w["status"] == "watered"]
        v["thirsty"] = len(thirsty)
        v["minutes"] = total(thirsty)
        v["waiting"] = sum(1 for w in waters if w["status"] == "open" and w["kind"] == "wait")
        v["watered"] = len(watered)
        v["water"] = "thirsty" if thirsty else "watered" if watered else "ok"
        v["yellow"] = sum(1 for i in p["issues"] if i["status"] == "open")
        recent = (p.get("git") or {}).get("commits_30d", 0) + sum(1 for x in p["log"] if x["at"][:10] >= since)
        v["recent"] = recent
        v["leafy"] = 0 if recent == 0 else 1 if recent < 5 else 2 if recent < 20 else 3
        return v

    def state(self) -> dict:
        with self.lock:
            return {"rev": self.meta["rev"], "at": now(), "projects": [self.view(p) for p in self.projects.values()]}

    # ---- 寫 ----
    def apply(self, op: dict) -> dict:
        if not isinstance(op, dict):
            raise ForestError("動作要是 JSON 物件")
        name = op.get("op")
        handler = getattr(self, "op_" + str(name).replace(".", "_"), None)
        if not isinstance(name, str) or handler is None:
            raise ForestError(f"不認識的動作：{name}")
        op_id = text(op.get("id"), "動作編號", limit=80)
        with self.lock:
            if op_id in self.meta["seen"]:
                return {"repeated": True, "rev": self.meta["rev"]}
            at = stamp(op.get("at"))
            if name == "project.new":
                p = self.blank(op, at)
            else:
                p = json.loads(json.dumps(self.find(text(op.get("project"), "專案", limit=80))))
            result = handler(p, op, at) or {}
            if name not in ("git.set", "time.set"):
                p["updated"] = max(p.get("updated", ""), at)
            p["log"] = sorted(p["log"], key=lambda x: x["at"], reverse=True)[:KEEP_LOG]
            self.backup()
            write_json(self.dir / (p["id"] + ".json"), p)
            self.projects[p["id"]] = p
            self.meta["rev"] += 1
            self.meta["seen"] = (self.meta["seen"] + [op_id])[-5000:]
            write_json(self.home / "meta.json", self.meta)
            if name != "git.set":
                with open(self.home / "journal.jsonl", "a", encoding="utf-8") as f:
                    f.write(json.dumps({"got": now(), **op}, ensure_ascii=False) + "\n")
            return {"rev": self.meta["rev"], "project": p["id"], **result}

    def backup(self) -> None:
        target = self.backups / (now()[:10] + ".json")
        if target.exists() or not self.projects:
            return
        write_json(target, self.projects)
        for old in sorted(self.backups.glob("*.json"))[:-60]:
            old.unlink()

    def blank(self, op: dict, at: str) -> dict:
        pid = text(op.get("project"), "專案代號", limit=40)
        if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", pid):
            raise ForestError("專案代號只能用小寫英文、數字和 -")
        if pid in self.projects:
            raise ForestError(f"已經有 {pid} 了", 409)
        return {"id": pid, "name": pid, "group": "軟體", "kind": "tree", "species": "", "tier": "未定", "stage": "sprout",
                "state": "active", "summary": "", "now": "", "path": "", "read_first": "", "links": [], "parts": [],
                "aliases": [], "plan": [], "waters": [], "issues": [], "releases": [], "log": [], "git": None,
                "next": 1, "created": at, "updated": at}

    @staticmethod
    def new_id(p: dict, letter: str) -> str:
        n = p["next"]
        p["next"] = n + 1
        return f"{letter}{n}"

    @staticmethod
    def item(p: dict, field: str, key, what: str) -> dict:
        for x in p[field]:
            if x["id"] == key:
                return x
        have = "、".join(x["id"] for x in p[field][-12:]) or "目前沒有"
        raise ForestError(f"{p['id']} 沒有編號 {key} 的{what}（有：{have}）", 404)

    def log(self, p: dict, at: str, message: str, by: str) -> None:
        p["log"].insert(0, {"at": at, "text": message, "by": by})   # 同一分鐘的，後寫的在前

    def op_project_new(self, p, op, at):
        fields = op.get("fields") or {}
        text(fields.get("name"), "名稱", limit=60)
        self.set_fields(p, fields)

    def op_project_set(self, p, op, at):
        self.set_fields(p, op.get("fields") or {})

    @staticmethod
    def set_fields(p, fields):
        if not isinstance(fields, dict) or not fields:
            raise ForestError("沒有要改的欄位")
        for k, v in fields.items():
            if k not in FIELDS:
                raise ForestError(f"沒有「{k}」這個欄位")
            choices = {"stage": STAGES, "state": list(STATES), "tier": TIERS, "group": GROUPS,
                       "kind": ["tree", "shrub", "great"], "species": ["", "apple", "pine", "ash", "pomelo"]}.get(k)
            if choices and v not in choices:
                raise ForestError(f"{k} 只能是：{'、'.join(c or '（空白）' for c in choices)}")
            if k == "links":
                if not isinstance(v, list) or any(not isinstance(x, dict) or not re.match(r"https?://", str(x.get("url", ""))) for x in v):
                    raise ForestError("連結要是 http 開頭的網址")
                v = [{"label": text(x.get("label"), "連結名稱", limit=60), "url": x["url"]} for x in v]
            elif k == "parts":
                if not isinstance(v, list) or any(not isinstance(x, dict) for x in v):
                    raise ForestError("parts 要是清單")
                v = [{"name": text(x.get("name"), "名稱", limit=60), "note": text(x.get("note"), "說明", False, 300),
                      "ok": bool(x.get("ok", True)), "url": x["url"] if re.match(r"https?://", str(x.get("url", ""))) else ""} for x in v]
            elif k == "aliases":
                if not isinstance(v, list):
                    raise ForestError("aliases 要是清單")
                v = [text(x, "別名", limit=60) for x in v]
            else:
                v = text(v, k, k in ("name", "stage", "state"), 60 if k == "name" else TEXT_MAX)
            p[k] = v

    def op_log_add(self, p, op, at):
        self.log(p, at, text(op.get("text"), "更新內容"), "你" if op.get("by") == "you" else "Agent")

    def op_plan_add(self, p, op, at):
        status = op.get("status", "todo")
        if status not in ("todo", "doing", "done"):
            raise ForestError("步驟狀態只能是 todo、doing、done")
        step = {"id": self.new_id(p, "p"), "text": text(op.get("text"), "步驟", limit=400), "status": status, "at": at, "time": minutes(op.get("time"))}
        p["plan"].append(step)
        return {"item": step["id"]}

    def op_plan_set(self, p, op, at):
        step = self.item(p, "plan", op.get("item"), "步驟")
        if "status" in op:
            if op["status"] not in ("todo", "doing", "done"):
                raise ForestError("步驟狀態只能是 todo、doing、done")
            step["status"] = op["status"]
        if "text" in op:
            step["text"] = text(op["text"], "步驟", limit=400)
        step["at"] = at

    def op_plan_remove(self, p, op, at):
        p["plan"].remove(self.item(p, "plan", op.get("item"), "步驟"))

    def op_water_ask(self, p, op, at):
        kind = op.get("kind", "answer")
        if kind not in WATER_KINDS:
            raise ForestError(f"種類只能是：{'、'.join(WATER_KINDS)}")
        options = op.get("options") or []
        if not isinstance(options, list) or len(options) > 6:
            raise ForestError("選項最多 6 個")
        w = {"id": self.new_id(p, "w"), "kind": kind, "title": text(op.get("title"), "要他做的事", limit=120),
             "detail": text(op.get("detail"), "說明", False), "options": [text(o, "選項", limit=80) for o in options],
             "status": "open", "asked": at, "answer": "", "watered": "", "time": minutes(op.get("time"))}
        p["waters"].append(w)
        return {"item": w["id"]}

    def op_time_set(self, p, op, at):
        key = str(op.get("item"))
        x = self.item(p, "plan", key, "步驟") if key.startswith("p") else self.item(p, "waters", key, "澆水")
        x["time"] = minutes(op.get("time"))

    def op_water_answer(self, p, op, at):
        w = self.item(p, "waters", op.get("item"), "澆水")
        if w["status"] not in ("open", "watered"):
            raise ForestError("這件事已經處理完了，不用再回答", 409)
        w["answer"] = text(op.get("answer"), "回答")
        w["status"], w["watered"] = "watered", at

    def op_water_undo(self, p, op, at):
        w = self.item(p, "waters", op.get("item"), "澆水")
        if w["status"] != "watered":
            raise ForestError("這件事現在沒有可以收回的回答", 409)
        w["status"], w["watered"], w["answer"] = "open", "", ""

    def op_water_used(self, p, op, at):
        w = self.item(p, "waters", op.get("item"), "澆水")
        if w["status"] == "used":
            return
        w["status"], w["used"] = "used", at
        if w["answer"]:
            self.log(p, at, f"處理了你的回答：{w['title']}→{w['answer'][:200]}", "Agent")

    def op_water_withdraw(self, p, op, at):
        p["waters"].remove(self.item(p, "waters", op.get("item"), "澆水"))

    def op_issue_add(self, p, op, at):
        by = "你" if op.get("by") == "you" else "Agent"
        i = {"id": self.new_id(p, "i"), "text": text(op.get("text"), "問題"), "by": by, "status": "open", "at": at, "fix": "", "fixed": ""}
        p["issues"].append(i)
        if by == "你":
            self.log(p, at, f"你回報問題：{i['text'][:200]}", "你")
        return {"item": i["id"]}

    def op_issue_fix(self, p, op, at):
        i = self.item(p, "issues", op.get("item"), "問題")
        i["status"], i["fixed"], i["fix"] = "fixed", at, text(op.get("fix"), "修法", False)
        self.log(p, at, f"修好了：{i['text'][:120]}" + (f"（{i['fix'][:200]}）" if i["fix"] else ""), "Agent")

    def op_issue_reopen(self, p, op, at):
        i = self.item(p, "issues", op.get("item"), "問題")
        i["status"], i["fixed"], i["fix"] = "open", "", ""

    def op_release_add(self, p, op, at):
        r = {"id": self.new_id(p, "v"), "version": text(op.get("version"), "版本", limit=40),
             "notes": text(op.get("notes"), "這版改了什麼"), "at": at}
        if any(x["version"] == r["version"] for x in p["releases"]):
            raise ForestError(f"已經有 {r['version']} 這一版了", 409)
        p["releases"].append(r)
        p["releases"].sort(key=lambda x: x["at"])
        self.log(p, at, f"交付 {r['version']}：{r['notes'][:300]}", "Agent")
        return {"item": r["id"]}

    def op_git_set(self, p, op, at):
        g = op.get("git")
        if g is not None and not isinstance(g, dict):
            raise ForestError("git 要是物件")
        if g is not None and len(json.dumps(g)) > 20000:
            raise ForestError("git 資料太大")
        if g is not None:
            g["synced"] = at
        p["git"] = g
