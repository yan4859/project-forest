"""（選用，伺服器加 --stills 才開）先算好的森林圖：開網頁時先給這張，等那台裝置自己把立體森林算好再接手。

哪些裝置開過網頁，就記下它的視窗大小和深淺色；專案的樣子一變，就在伺服器用沒有畫面的 Chrome
把每種大小各重畫一張（同一套網頁程式，所以接手時對得上）。圖只放 data/stills/，不外傳。
"""
from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
MOST = 6                  # 最多記幾種畫面大小，久沒用的先丟
KEEP = 30 * 86400
SETTLE = 12               # 改完停這麼多秒才重畫，免得 Agent 連續更新時一直畫
RETRY = 600               # 畫失敗隔多久再試
LIMIT = 90                # 一張最多畫幾秒
# 樣子會變的只有這些；改文字、記錄、時間都不用重畫
LOOKS = ("id", "group", "kind", "species", "stage", "state", "water", "yellow", "leafy", "created", "name")


def parse(view) -> dict:
    """「1440x900xlight」→ 大小和深淺色；不合理的回 None。"""
    m = re.fullmatch(r"(\d{3,4})x(\d{3,4})x(light|dark)", str(view or ""))
    if not m or not (320 <= int(m[1]) <= 3840 and 320 <= int(m[2]) <= 2400):
        return None
    return {"id": m[0], "w": int(m[1]), "h": int(m[2]), "scheme": m[3]}


class Stills:
    def __init__(self, folder: Path, store, url: str, version, chrome: str = CHROME):
        self.dir, self.store, self.url, self.version, self.chrome = folder, store, url, version, chrome
        self.dir.mkdir(parents=True, exist_ok=True)
        self.lock = threading.Lock()
        self.chrome_now = None
        self.job = None                       # 正在畫的那張：{token, view, key, done}
        self.failed: dict[str, float] = {}
        self.meta, self.memo = {}, (None, "")
        try:
            self.meta = json.loads((self.dir / "views.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            pass

    def save(self) -> None:
        tmp = self.dir / "views.tmp"
        tmp.write_text(json.dumps(self.meta, ensure_ascii=False), encoding="utf-8")
        os.replace(tmp, self.dir / "views.json")

    def key(self) -> str:
        """現在的森林長什麼樣子＋哪一版程式。"""
        now = (self.version(), self.store.meta["rev"], time.strftime("%F"))      # 沒有任何更新就不用重算
        if self.memo[0] == now:
            return self.memo[1]
        looks = [[p.get(k) for k in LOOKS] + [len(p["releases"]), [x.get("ok") for x in p["parts"]], p["thirsty"] > 0] for p in self.store.state()["projects"]]
        self.memo = (now, hashlib.sha1(json.dumps([now[0], sorted(looks, key=lambda x: x[0])], ensure_ascii=False).encode()).hexdigest()[:16])
        return self.memo[1]

    # ---- 給網頁 ----
    def seen(self, view) -> None:
        v = parse(view)
        if not v:
            return
        with self.lock:
            old, now = self.meta.get(v["id"], {}), time.time()
            if now - old.get("seen", 0) > 3600:           # 不必每次開都寫檔
                self.meta[v["id"]] = {**old, "seen": now}
                for k in sorted(self.meta, key=lambda k: -self.meta[k]["seen"])[MOST:]:
                    self.meta.pop(k)
                    (self.dir / f"{k}.webp").unlink(missing_ok=True)
                self.save()

    def find(self, view) -> dict | None:
        """最接近的一張。手機網址列收合會差一點高度，差太多就不給，免得跳動。"""
        v = parse(view)
        if not v:
            return None
        with self.lock:
            best = None
            for k, m in self.meta.items():
                o = parse(k)
                if not o or not m.get("still") or o["scheme"] != v["scheme"]:
                    continue
                off = max(abs(o["w"] / v["w"] - 1), abs(o["h"] / v["h"] - 1) * .7)
                if off < .1 and (best is None or off < best[0]):
                    best = (off, {**m["still"], "w": o["w"], "h": o["h"], "url": f"/still/{k}.webp?{m['still']['key']}"})
            return best and best[1]

    def file(self, name: str) -> bytes | None:
        with self.lock:
            if name.removesuffix(".webp") not in self.meta:
                return None
        try:
            return (self.dir / name).read_bytes()
        except OSError:
            return None

    # ---- 畫 ----
    def take(self, body) -> bool:
        """畫圖的那一頁交回來的成品。只認這次發出去的一次性代碼。"""
        job = self.job
        if not job or not isinstance(body, dict) or not secrets.compare_digest(str(body.get("token")), job["token"]):
            return False
        data = base64.b64decode(str(body.get("image", "")).partition(",")[2], validate=True)
        if data[:4] != b"RIFF" or data[8:12] != b"WEBP":
            raise ValueError("不是 WebP")
        tmp = self.dir / "new.tmp"
        tmp.write_bytes(data)
        with self.lock:
            os.replace(tmp, self.dir / f"{job['view']}.webp")
            self.meta.setdefault(job["view"], {"seen": time.time()})["still"] = {"key": job["key"], "trees": body.get("trees"), "zones": body.get("zones")}
            self.save()
        job["ok"] = True
        job["done"].set()
        return True

    def draw(self, view: str, key: str) -> bool:
        v = parse(view)
        self.job = job = {"token": secrets.token_hex(16), "view": view, "key": key, "done": threading.Event(), "ok": False}
        home = tempfile.mkdtemp(prefix="forest-still-")
        p = self.chrome_now = subprocess.Popen([self.chrome, "--headless=new", *(["--use-angle=metal"] if sys.platform == "darwin" else []), "--mute-audio", "--no-first-run", "--disable-extensions", "--disable-background-networking",
                              f"--user-data-dir={home}", "--force-device-scale-factor=2", f"--window-size={v['w'] + 200},{v['h'] + 200}",
                              f"{self.url}/snap?view={view}&token={job['token']}"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            job["done"].wait(LIMIT)
        finally:
            self.job = self.chrome_now = None
            p.terminate()
            try:
                p.wait(10)
            except subprocess.TimeoutExpired:
                p.kill()
                p.wait()
            shutil.rmtree(home, ignore_errors=True)
        return job["ok"]

    def step(self, last: dict) -> None:
        key, now = self.key(), time.time()
        if key != last.get("key"):
            last.update(key=key, at=now)
        with self.lock:
            todo = [k for k, m in sorted(self.meta.items(), key=lambda x: -x[1]["seen"]) if now - m["seen"] < KEEP and (m.get("still") or {}).get("key") != key and now - self.failed.get(k, 0) > RETRY]
            first = [k for k in todo if not self.meta[k].get("still")]
        if first or (todo and now - last["at"] >= SETTLE):
            view, t = (first or todo)[0], time.time()
            ok = self.draw(view, key)
            if ok:
                self.failed.pop(view, None)
            else:
                self.failed[view] = time.time()
            print(time.strftime("%F %T"), f"森林圖 {view}", "畫好" if ok else "沒畫成，10 分鐘後再試", f"{time.time() - t:.1f} 秒", flush=True)

    def loop(self) -> None:
        last: dict = {}
        while True:
            try:
                self.step(last)
            except Exception as e:            # 圖只是加速用，壞了網頁照樣能用
                print(time.strftime("%F %T"), "森林圖出錯", repr(e), flush=True)
                time.sleep(60)
            time.sleep(3)

    def stop(self) -> None:
        """伺服器要關了：正在畫的 Chrome 一起關，不留在背景。"""
        p = self.chrome_now
        if p and p.poll() is None:
            p.terminate()

    def start(self) -> None:
        if Path(self.chrome).exists():
            threading.Thread(target=self.loop, daemon=True).start()
        else:
            print(f"找不到 Chrome（{self.chrome}），不先畫森林圖；用 --chrome 指定", flush=True)
