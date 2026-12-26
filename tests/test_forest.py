"""python3 -W ignore tests/test_forest.py：資料層、伺服器、指令、離線補送。用暫存資料夾，不碰真資料。"""
import base64, hashlib, http.client, json, os, re, socket, subprocess, sys, tempfile, time, types, unittest, uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))
from store import ForestError, Store  # noqa: E402


def load(path):
    m = types.ModuleType("loaded"); m.__file__ = str(ROOT / path)
    exec(compile((ROOT / path).read_text(encoding="utf-8"), m.__file__, "exec"), m.__dict__); return m


def op(name, project="demo", **kw):
    return {"id": uuid.uuid4().hex, "op": name, "project": project, **kw}


class StoreTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.s = Store(Path(self.tmp.name))
        self.s.apply(op("project.new", fields={"name": "示範"}))

    def tearDown(self):
        self.tmp.cleanup()

    def view(self):
        return self.s.state()["projects"][0]

    def test_water_cycle(self):
        w = self.s.apply(op("water.ask", kind="verify", title="試試看"))["item"]
        self.assertEqual(self.view()["water"], "thirsty")
        self.s.apply(op("water.answer", item=w, answer="正常"))
        self.assertEqual(self.view()["water"], "watered")
        self.s.apply(op("water.undo", item=w))
        self.assertEqual(self.view()["water"], "thirsty")
        self.s.apply(op("water.answer", item=w, answer="正常"))
        self.s.apply(op("water.used", item=w))
        self.assertEqual(self.view()["water"], "ok")
        with self.assertRaises(ForestError):
            self.s.apply(op("water.answer", item=w, answer="再一次"))

    def test_wait_is_not_thirsty(self):
        self.s.apply(op("water.ask", kind="wait", title="等貨"))
        self.assertEqual((self.view()["water"], self.view()["waiting"]), ("ok", 1))

    def test_time(self):
        ask = lambda **kw: self.s.apply(op("water.ask", title="看", **kw))["item"]
        a = ask(kind="guide", time={"low": 20, "high": 30, "times": 4, "note": "一起談"}); b = ask(kind="verify"); ask(kind="wait")
        self.assertEqual(self.view()["minutes"], {"low": 80, "high": 120, "missing": 1})      # 等貨不算
        before, logs = self.view()["updated"], len(self.view()["log"])
        self.s.apply(op("time.set", item=b, time={"low": 5, "high": 10}, at="2099-01-01"))
        self.assertEqual(self.view()["minutes"], {"low": 85, "high": 130, "missing": 0})
        self.assertEqual((self.view()["updated"], len(self.view()["log"])), (before, logs))   # 補時間不算更新
        s = self.s.apply(op("plan.add", text="走一遍", time={"low": 60}))["item"]
        self.assertEqual(self.view()["plan"][0]["time"]["high"], 60)
        self.s.apply(op("time.set", item=s, time=None)); self.assertIsNone(self.view()["plan"][0]["time"])
        for bad in ({"low": 0}, {"low": 9, "high": 3}, {"low": 1.5}, {"low": True}, {"low": 5, "times": 0}, {"low": 5, "note": "長" * 81}, "15分", {}):
            with self.assertRaises(ForestError, msg=bad):
                self.s.apply(op("time.set", item=a, time=bad))
        del self.s.projects["demo"]["waters"][0]["time"]                                      # 以前存的沒有這一欄
        self.assertEqual(self.view()["minutes"]["missing"], 1)

    def test_issue(self):
        i = self.s.apply(op("issue.add", text="壞了", by="you"))["item"]
        self.assertEqual(self.view()["yellow"], 1)
        self.s.apply(op("issue.fix", item=i, fix="換掉"))
        self.assertEqual(self.view()["yellow"], 0)
        self.assertIn("換掉", self.view()["log"][0]["text"])

    def test_repeat_is_once(self):
        x = op("log.add", text="一次")
        self.s.apply(x); self.assertTrue(self.s.apply(x)["repeated"])
        self.assertEqual(len(self.view()["log"]), 1)

    def test_bad_input_changes_nothing(self):
        before = json.dumps(self.s.projects)
        for bad in (op("project.set", fields={"stage": "巨木"}), op("project.set", fields={"hack": 1}), op("nope"), op("__init__"),
                    op("log.add", text=" "), op("log.add", text=5), op("log.add", text="x", at="昨天"), op("plan.set", item="p99", status="done"),
                    op("project.new", fields={"name": "重複"}), op("project.new", "../x", fields={"name": "x"}),
                    op("project.set", fields={"links": [{"label": "x", "url": "javascript:alert(1)"}]}), op("log.add", "沒有的", text="x")):
            with self.assertRaises(ForestError, msg=bad):
                self.s.apply(bad)
        self.assertEqual(before, json.dumps(self.s.projects))

    def test_survives_restart_and_backup(self):
        self.s.apply(op("release.add", version="1.0", notes="第一版"))
        again = Store(Path(self.tmp.name))
        self.assertEqual(again.projects, self.s.projects)
        self.assertEqual(again.meta["rev"], self.s.meta["rev"])
        self.assertEqual(len(list((Path(self.tmp.name) / "backups").glob("*.json"))), 1)


class AddressTest(unittest.TestCase):
    def test_only_local_and_tailscale(self):
        """沒有帳號密碼，靠來源位址擋人：區網和網際網路都不收。"""
        server = load("server/forest-server")
        for ip in ("127.0.0.1", "::1", "::ffff:127.0.0.1", "100.64.0.1", "100.127.255.254", "fd7a:115c:a1e0::1", "::ffff:100.64.0.1"):
            self.assertTrue(server.allowed_ip(ip), ip)
        for ip in ("192.168.1.5", "10.0.0.2", "172.16.0.1", "8.8.8.8", "100.128.0.1", "100.63.255.255", "::ffff:192.168.1.5", "fe80::1%en0", "2001:db8::1", "x", ""):
            self.assertFalse(server.allowed_ip(ip), ip)


class LimitsTest(unittest.TestCase):
    """tools/limits.py：用假的紀錄檔和假的 claude 指令，不問真的帳號。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.dir = Path(self.tmp.name)
        sys.path.insert(0, str(ROOT / "tools")); self.limits = load("tools/limits.py")

    def tearDown(self):
        sys.path.remove(str(ROOT / "tools")); self.tmp.cleanup()

    def test_codex(self):
        row = lambda at, used, **k: {"timestamp": at, "type": "event_msg", "payload": {"type": "token_count", "rate_limits": {"limit_id": "codex", "primary": {"used_percent": used, "window_minutes": 10080, "resets_at": 1900000000}, "secondary": None, **k}}}
        self.assertIsNone(self.limits.codex(str(self.dir)))
        for name, rows in (("a", [row("2026-01-02T00:00:00.5Z", 10.0), row("2026-01-02T01:00:00Z", 12.4), row("2026-01-02T02:00:00Z", 99.0, limit_id="other")]), ("b", [row("2026-01-01T00:00:00Z", 80.0)])):
            f = self.dir / "2026/01/02" / f"{name}.jsonl"; f.parent.mkdir(parents=True, exist_ok=True); f.write_text("\n".join(json.dumps(r) for r in rows))
        got = self.limits.codex(str(self.dir)); self.assertEqual(got["windows"], [{"minutes": 10080, "used": 12, "resets": 1900000000}])
        self.assertEqual(got["at"], int(self.limits.stamp("2026-01-02T01:00:00Z")))

    def test_claude(self):
        fake = self.dir / "fake.py"; fake.write_text("""import json, os, sys
for line in sys.stdin:
    r = json.loads(line); print("不是 JSON 的雜訊"); how = sys.argv[1]
    if any(k.startswith(("CLAUDE", "ANTHROPIC")) for k in os.environ): sys.exit(1)
    if how == "dead": sys.exit(0)
    ok = {"rate_limits_available": how == "ok", "rate_limits": {"five_hour": {"utilization": 12.6, "resets_at": "2030-01-01T00:00:00.123456+00:00"}, "seven_day": {"utilization": 0, "resets_at": None}, "seven_day_opus": None}}
    print(json.dumps({"type": "control_response", "response": {"subtype": "success", "request_id": r["request_id"], "response": ok if r["request"]["subtype"] == "get_usage" else {}}}), flush=True)
""", encoding="utf-8")
        os.environ["CLAUDE_TEST"] = "1"; ask = lambda how: self.limits.claude([sys.executable, "-X", "utf8", str(fake), how], 10)
        try:
            self.assertEqual(ask("ok")["windows"], [{"minutes": 300, "used": 13, "resets": 1893456000}, {"minutes": 10080, "used": 0, "resets": 0}])
            self.assertEqual((ask("login")["problem"], ask("login")["windows"]), ("login", [])); self.assertIsNone(ask("dead"))
        finally:
            del os.environ["CLAUDE_TEST"]


class CrewTest(unittest.TestCase):
    """tools/crew.py：用假的紀錄檔，不讀這台電腦真的對話。"""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.home = Path(self.tmp.name)
        self.crew = load("tools/crew.py")
        self.crew.CLAUDE, self.crew.CODEX = str(self.home / "claude"), str(self.home / "codex")
        self.trees = self.crew.Trees([{"id": "star-map", "name": "星圖", "path": "/work/star-map"}, {"id": "print", "name": "列印", "path": "/work/star-map/print"}, {"id": "knots", "name": "繩結", "path": ""}])

    def tearDown(self):
        self.tmp.cleanup()

    def log(self, name, *rows):
        f = self.home / name; f.parent.mkdir(parents=True, exist_ok=True); f.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows)); return f

    def test_who_is_where(self):
        use = lambda cwd, **i: {"type": "assistant", "cwd": cwd, "message": {"stop_reason": "tool_use", "content": [{"type": "tool_use", "input": i}]}}
        end = {"type": "assistant", "message": {"stop_reason": "end_turn", "content": []}}
        self.log("claude/a/00000000-0000-0000-0000-000000000001.jsonl", use("/work/star-map"), use("/tmp", command="forest show 繩結"))
        self.log("claude/a/00000000-0000-0000-0000-000000000002.jsonl", use("/work/star-map/print"), end)                       # 做完了
        self.log("claude/a/00000000-0000-0000-0000-000000000003.jsonl", use("/work/star-map/print/x"), end)                     # 自己停了，子 agent 還在做
        kids = "claude/a/00000000-0000-0000-0000-000000000003/subagents/agent-"
        self.log(kids + "1.jsonl", {}); self.log(kids + "2.jsonl", {}); self.log(kids + "2.meta.json", {"finished": True})
        self.log("claude/a/00000000-0000-0000-0000-000000000004.jsonl", use("/elsewhere"))
        old = self.log("claude/a/00000000-0000-0000-0000-000000000005.jsonl", use("/work/star-map")); os.utime(old, (1, 1))     # 很久沒動
        meta = lambda **k: {"type": "session_meta", "payload": {"cwd": "/work/star-map", **k}}; go, stop = ({"type": "event_msg", "payload": {"type": t}} for t in ("task_started", "task_complete"))
        mother = "00000000-0000-0000-0000-0000000000aa"
        self.log(f"codex/2026/01/01/rollout-{mother}.jsonl", meta(source="cli"), go)
        self.log("codex/2026/01/01/rollout-00000000-0000-0000-0000-0000000000bb.jsonl", meta(source={"subagent": {"thread_spawn": {"parent_thread_id": mother}}}), go)
        self.log("codex/2026/01/01/rollout-00000000-0000-0000-0000-0000000000cc.jsonl", meta(source="cli"), go, stop)
        got = [(r["who"], r["id"][-2:], r["project"], r["kids"]) for r in self.crew.crew(self.trees, time.time())]
        self.assertEqual(got, [("claude", "01", "knots", 0), ("claude", "03", "print", 1), ("claude", "04", None, 0), ("codex", "aa", "star-map", 1)])


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        with socket.socket() as k:
            k.bind(("127.0.0.1", 0)); self.port = k.getsockname()[1]
        self.start()
        self.env = {**os.environ, "FOREST_URL": f"http://127.0.0.1:{self.port}", "FOREST_HOME": self.tmp.name + "/client"}

    def fake(self):
        """假的 Chrome：照真的那樣打開外框頁，再把一張假圖交回去，然後等著被關掉。"""
        f = Path(self.tmp.name) / "chrome"
        f.write_text(f"""#!{sys.executable}
import json, re, sys, time, urllib.request as u
page = u.urlopen(sys.argv[-1]).read().decode(); base = sys.argv[-1].split("/snap")[0]; assert "width:1440px;height:900px" in page
inner = u.urlopen(base + re.search('src="([^"]+)"', page)[1]).read().decode(); snap = json.loads(re.search('id="boot">(.*?)</script>', inner, re.S)[1])["snap"]
import base64; image = "data:image/webp;base64," + base64.b64encode(b"RIFF0000WEBPxxxx").decode()
u.urlopen(u.Request(base + "/api/still", json.dumps({{"token": snap["token"], "image": image, "trees": [["demo", 1, 2, 3, None]], "zones": []}}).encode(), {{"X-Forest": "1"}})); time.sleep(60)
"""); f.chmod(0o755); return str(f)

    def start(self):
        self.server = subprocess.Popen([sys.executable, str(ROOT / "server/forest-server"), "--port", str(self.port), "--data", self.tmp.name + "/data", "--stills", "--chrome", self.fake(), "--name", "My-Mac"], stdout=subprocess.DEVNULL)
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", self.port), 1).close(); return
            except OSError:
                time.sleep(.05)
        self.fail("伺服器沒起來")

    def stop(self):
        self.server.terminate(); self.server.wait()

    def tearDown(self):
        self.stop(); self.tmp.cleanup()

    def test_sandbox(self):
        """沙盒：連不上、也不能寫。讀得到舊資料；更新要明講沒存到，不能假裝成功。"""
        self.forest("new", "demo", "--name", "示範", "--group", "軟體"); self.forest("show", "demo")
        home = Path(self.tmp.name) / "client"; self.env["FOREST_URL"] = "http://127.0.0.1:9"; home.chmod(0o500)
        try:
            self.assertIn("沙盒外", self.forest("show", "demo"))
            self.assertIn("沒有存到", self.forest("update", "demo", "--log", "x", ok=False))
        finally:
            home.chmod(0o700)

    def forest(self, *args, ok=True):
        r = subprocess.run([sys.executable, str(ROOT / "cli/forest"), *args], env=self.env, capture_output=True, text=True)
        self.assertEqual(r.returncode == 0, ok, r.stdout + r.stderr)
        return r.stdout + r.stderr

    def http(self, method, path, body=None, **headers):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        c.request(method, path, body, headers)
        r = c.getresponse(); data = r.read(); c.close()
        return r.status, data

    def test_guards(self):
        self.assertEqual(self.http("GET", "/health")[0], 200)
        for host, status in (("evil.example", 403), ("other-mac:8813", 403), ("my-mac:8813", 200), ("localhost", 200), ("a.b.ts.net", 200), ("192.168.1.5", 403), ("100.100.1.2:8813", 200)):
            self.assertEqual(self.http("GET", "/api/state", Host=host)[0], status, host)
        self.assertEqual(self.http("POST", "/api/op", "{}")[0], 403)
        self.assertEqual(self.http("POST", "/api/op", "{壞掉".encode(), **{"X-Forest": "1"})[0], 400)
        self.assertEqual(self.http("POST", "/api/op", "x" * 600000, **{"X-Forest": "1"})[0], 413)
        for p in ("/../server/store.py", "/%2e%2e/server/store.py", "/.gitignore", "/nothing"):
            self.assertEqual(self.http("GET", p)[0], 404, p)

    def test_limits(self):
        """額度：只留認得的欄位；舊的不蓋過新的；格式不對就退回。"""
        head = {"X-Forest": "1"}; post = lambda body, **h: self.http("POST", "/api/limits", json.dumps(body), **h)[0]; now = lambda: json.loads(self.http("GET", "/api/rev")[1])["limits"]
        week = lambda used: [{"minutes": 10080, "used": used, "resets": 1900000000}]; self.assertEqual(now(), [])
        self.assertEqual(post({"limits": [{"who": "codex", "at": 100, "windows": week(1), "email": "不該留下"}]}, **head), 200)
        self.assertEqual(post({"limits": [{"who": "claude", "at": 100, "windows": [], "problem": "login"}, {"who": "codex", "at": 50, "windows": week(9)}]}, **head), 200)
        self.assertEqual(now(), [{"who": "claude", "at": 100, "windows": [], "problem": "login"}, {"who": "codex", "at": 100, "windows": week(1)}])
        self.assertEqual(post({"limits": []}), 403)
        for bad in ([], {"limits": [1]}, {"limits": [{"who": "gpt", "at": 1, "windows": []}]}, {"limits": [{"who": "codex", "at": 1, "windows": week(101)}]}, {"limits": [{"who": "codex", "at": 1, "windows": week(True)}]}, {"limits": [{"who": "codex", "at": "1", "windows": []}]}):
            self.assertEqual(post(bad, **head), 400, bad)

    def test_work(self):
        """施工中的 Agent：不認得的專案變成 None；不算專案更新；沒再回報就清空。"""
        self.forest("new", "demo", "--name", "示範"); head = {"X-Forest": "1"}
        rev = json.loads(self.http("GET", "/api/rev")[1]); self.assertEqual(rev["work"], [])
        post = lambda body, **h: self.http("POST", "/api/work", json.dumps(body), **h)[0]
        self.assertEqual(post({"robots": [{"id": "claude-1a", "who": "claude", "project": "demo", "title": "不該留下", "kids": 3}, {"id": "codex-2b", "who": "codex", "project": "沒有這棵"}]}, **head), 200)
        got = json.loads(self.http("GET", "/api/rev")[1]); self.assertEqual(got["rev"], rev["rev"])
        self.assertEqual(got["work"], [{"id": "claude-1a", "who": "claude", "project": "demo", "kids": 3}, {"id": "codex-2b", "who": "codex", "project": None, "kids": 0}])
        self.assertEqual(post({"robots": []}), 403)
        for bad in ([], {"robots": [{"id": "x", "who": "gpt"}]}, {"robots": [{"id": "<b>", "who": "claude"}]}, {"robots": [{"id": "claude-1", "who": "claude"}] * 41}):
            self.assertEqual(post(bad, **head), 400)
        self.stop(); self.start(); self.assertEqual(json.loads(self.http("GET", "/api/rev")[1])["work"], [])

    def test_page_is_ready_at_once(self):
        """首頁自己帶資料；程式檔網址帶版本，瀏覽器可以永遠留著。"""
        self.forest("new", "demo", "--name", "</script><b>壞名字")
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5); c.request("GET", "/"); r = c.getresponse(); page = r.read().decode(); c.close()
        self.assertNotIn("</script><b>", page); self.assertIn("\\u003c/script>\\u003cb>壞名字", page)
        boot = json.loads(re.search(r'id="boot">(.*?)</script>', page, re.S)[1]); self.assertEqual(boot["state"]["projects"][0]["id"], "demo"); self.assertIsNone(boot["still"])
        mark = re.search(r"'sha256-([^']+)'", r.getheader("Content-Security-Policy"))[1]; inline = re.search(r'<script type="importmap">(.*?)</script>', page, re.S)[1]
        self.assertEqual(mark, base64.b64encode(hashlib.sha256(inline.encode()).digest()).decode())
        for path in re.findall(r'(?:href|src)="(/v/[^"]+)"', page):
            c.request("GET", path, headers={"Accept-Encoding": "gzip"}); r = c.getresponse(); r.read(); self.assertEqual(r.status, 200, path); self.assertIn("immutable", r.getheader("Cache-Control"), path)
        c.request("GET", "/v/000000000000/app.js"); r = c.getresponse(); r.read(); c.close(); self.assertNotIn("immutable", r.getheader("Cache-Control"))

    def test_still(self):
        """有裝置來過就先畫一張它那麼大的圖；別人不能塞圖。用假的 Chrome。"""
        head = {"X-Forest": "1"}; self.forest("new", "demo", "--name", "示範"); ask = lambda v: json.loads(self.http("POST", "/api/view", json.dumps({"view": v}), **head)[1])["still"]
        for bad in ("1x1xlight", "../../x", None, "9999x900xlight"):
            self.assertIsNone(ask(bad))
        self.assertIsNone(ask("1440x900xlight")); still = None
        for _ in range(60):
            still = ask("1440x900xlight")
            if still: break
            time.sleep(.2)
        self.assertEqual(still["trees"], [["demo", 1, 2, 3, None]]); self.assertEqual(self.http("GET", still["url"])[1][:4], b"RIFF")
        self.assertTrue(ask("1440x860xlight")); self.assertIsNone(ask("1440x900xdark")); self.assertIsNone(ask("900x900xlight"))
        self.assertIn(still["url"], self.http("GET", "/", Cookie="a=1; view=1440x900xlight")[1].decode())
        self.assertEqual(self.http("POST", "/api/still", json.dumps({"token": "x", "image": "data:,"}), **head)[0], 403)
        self.assertEqual(self.http("GET", "/snap?token=x")[0], 404); self.assertEqual(self.http("GET", "/still/1x1xlight.webp")[0], 404)

    def test_demo(self):
        """示範專案整份灌得進去，再灌一次不會重複。"""
        f = self.tmp.name + "/demo.json"; subprocess.run([sys.executable, str(ROOT / "examples/demo.py"), f], check=True, stdout=subprocess.DEVNULL)
        self.forest("apply", f); once = self.forest("list"); self.forest("apply", f)
        self.assertEqual(once, self.forest("list")); self.assertIn("食譜盒", once)

    def test_time_words(self):
        self.forest("new", "demo", "--name", "示範")
        out = self.forest("update", "demo", "--ask-verify", "讀一章::打開看::可以|要改::30-60分，要連續讀", "--ask-guide", "一起定規格::有 14 題::20-30分x4次",
                          "--ask-do", "插線::黃線接 4", "--plan", "實機走一遍::1.5小時", "--plan", "寫程式：a::b", "--ask-wait", "等貨::到了說一聲")
        self.assertIn('--time "w4=…分"', out); self.assertNotIn("w3=", out); self.assertNotIn("w5=", out); self.assertNotIn("w6=", out)
        shown = self.forest("show", "demo")
        for words in ("約 30–60 分鐘，要連續讀", "約 80 分鐘–2 小時，分 4 次、每次 20–30 分鐘", "實機走一遍｜要他約 1.5 小時", "寫程式：a::b", "插線｜沒估時間"):
            self.assertIn(words, shown)
        self.forest("update", "demo", "--time", "w4=約 5 分鐘"); self.assertIn("插線｜約 5 分鐘", self.forest("show", "demo"))
        self.assertIn("看不懂", self.forest("update", "demo", "--time", "w4=一下下", ok=False))
        p = json.loads(self.forest("show", "demo", "--json")); self.assertEqual(p["waters"][0]["options"], ["可以", "要改"]); self.assertEqual(p["minutes"]["missing"], 0)
        self.assertIn("等他3（約 2–3 小時）", self.forest("list"))

    def test_agent_flow_with_offline(self):
        self.forest("new", "demo", "--name", "示範", "--path", str(ROOT))
        self.forest("update", "demo", "--plan", "第一步", "--ask-verify", "打開看看::應該是綠的::正常|不正常", "--issue", "有點慢", "--now", "開始了")
        shown = self.forest("show", "示範")
        self.assertIn("打開看看", shown); self.assertIn("第一步", shown)
        self.http("POST", "/api/op", json.dumps(op("water.answer", item="w2", answer="正常")), **{"X-Forest": "1"})
        self.assertIn("他的回答", self.forest("show", str(ROOT / "web")))
        self.stop()
        self.assertIn("先存在這台電腦", self.forest("update", "demo", "--used", "w2", "--done", "p1", "--release", "1.0::能用了", "--log", "離線寫的"))
        self.assertIn("舊資料", self.forest("show", "demo"))
        self.start()
        self.assertIn("補送", self.forest("show", "demo"))
        p = json.loads(self.forest("show", "demo", "--json"))
        self.assertEqual((p["water"], p["plan"][0]["status"], p["releases"][0]["version"]), ("ok", "done", "1.0"))
        self.assertEqual(sum(x["text"] == "離線寫的" for x in p["log"]), 1)
        self.forest("update", "demo", "--done", "p77", ok=False)
        self.forest("show", "demoo", ok=False)


if __name__ == "__main__":
    unittest.main()
