#!/usr/bin/env python3
"""虛構的示範專案清單。日期都從今天往回算，葉子多寡才看得出差別。

    python3 examples/demo.py demo.json      寫成一個檔，再用 forest apply demo.json 灌進去

也是「一次建好很多專案」的範例：每個動作的格式就是 POST /api/ops 收的那種。
"""
import json
import sys
from datetime import date, timedelta

ops = []


def day(n):
    return (date.today() - timedelta(days=n)).isoformat()


def tree(pid, name, group, stage, summary, now="", born=60, log=(), rel=(), done=(), doing=(), todo=(), ask=(), issue=(), **fields):
    def add(op, ago, **k):
        ops.append({"id": f"demo-{pid}-{len(ops)}", "op": op, "project": pid, "at": day(ago), **k})
    add("project.new", born, fields={"name": name, "group": group, "stage": stage, "summary": summary, "now": now, **fields})
    for ago, text in log:
        add("log.add", ago, text=text)
    for ago, version, notes in rel:
        add("release.add", ago, version=version, notes=notes)
    for status, steps in (("done", done), ("doing", doing), ("todo", todo)):
        for s in steps:
            text, low, high = s if isinstance(s, tuple) else (s, 0, 0)
            add("plan.add", 1, text=text, status=status, time={"low": low, "high": high} if low else None)
    for ago, kind, title, detail, options, time in ask:
        add("water.ask", ago, kind=kind, title=title, detail=detail, options=options, time=time and dict(zip(("low", "high", "times", "note"), time)))
    for ago, text in issue:
        add("issue.add", ago, text=text)


def busy(n, *words):
    """最近 n 天，每天一筆更新。"""
    return [(i, words[i % len(words)]) for i in range(n)]


# 家裡
tree("cabin", "小屋中樞", "家裡", "fruiting", "山上小屋的一台舊筆電，跑著全家會用到的小服務。", "服務都在跑，只有雨量計連不上。", 200, kind="great",
     log=busy(9, "相簿搬到新硬碟", "門廊燈改成日落自動開", "備份排程改到清晨"), rel=[(90, "1.0", "五個服務都搬進來了"), (20, "1.1", "加了門廊燈")],
     parts=[{"name": "相簿", "note": "全家的照片"}, {"name": "門廊燈", "note": "日落自動開"}, {"name": "雨量計", "note": "電池沒電了", "ok": False},
            {"name": "廣播", "note": "廚房的喇叭"}, {"name": "備份", "note": "每天清晨一次"}, {"name": "留言板", "note": "冰箱上的平板"}],
     ask=[(2, "do", "換雨量計的電池", "在後院柵欄上，兩顆三號電池。\n正常：蓋回去後綠燈閃三下，這裡的燈籠會亮起來。", ["換好了", "綠燈沒閃"], (5, 10))],
     issue=[(2, "雨量計從前天起沒有資料")], aliases=["小屋"])
tree("compost", "堆肥溫度計", "家裡", "tree", "堆肥箱裡的溫度計，太冷就提醒翻堆。", "提醒正常，等秋天的資料再調門檻。", 120, log=[(12, "提醒門檻改成 40 度"), (25, "換了防水接頭")], todo=["收集一季資料後重算門檻"])
tree("pantry", "儲藏室清單", "家裡", "sapling", "掃條碼記錄罐頭和有效期限。", "掃條碼可以用了，正在做到期提醒。", 45, log=busy(6, "條碼辨識完成", "加了期限欄位"), done=["掃條碼"], doing=["到期提醒"],
     ask=[(1, "answer", "到期前幾天提醒？", "罐頭放得久，建議 14 天；太早提醒會被忽略。", ["7 天", "14 天", "30 天"], (1, 2))])

# 軟體
tree("recipe-box", "食譜盒", "軟體", "fruiting", "把手寫食譜拍照變成可以搜尋的網頁。", "1.3 上線，手寫辨識可用；正在做份量換算。", 180, log=busy(24, "修正分數顯示", "搜尋可以打食材", "列印版面重排"),
     rel=[(120, "1.0", "可以拍照存食譜"), (70, "1.1", "搜尋"), (40, "1.2", "列印"), (6, "1.3", "手寫辨識")], done=["拍照存檔", "搜尋", "手寫辨識"], doing=["份量換算"], todo=[("請使用者拿三道菜實際煮一次", 60, 90)],
     ask=[(1, "verify", "看手寫辨識準不準", "打開「蘋果派」那一頁，對照原本的照片。\n正常：食材和份量都一樣，只有塗改過的地方標成黃色。", ["可以", "有錯字"], (10, 15)),
          (3, "guide", "一起定份量換算的規則", "還有 6 題要談，例如「一小撮」要不要換算。每題附建議。", [], (20, 30, 2))])
tree("star-map", "星圖", "軟體", "tree", "輸入地點和時間，印出當晚的星空。", "能印了，字型等你挑。", 90, log=busy(11, "加入星座連線", "銀河改成點狀"), rel=[(10, "0.9", "可以輸出 PDF")], done=["星座連線", "輸出 PDF"],
     ask=[(4, "answer", "星座名稱用哪種字？", "三種都印在樣張上了。建議用圓體，小字比較清楚。", ["圓體", "明體", "手寫體"], (3, 5))])
tree("bike-log", "騎車日誌", "軟體", "tree", "把碼表的紀錄畫成一年一張的路線圖。", "穩定使用中。", 150, state="maintain", log=[(18, "支援新的碼表格式")], rel=[(60, "2.0", "一年一張圖")])
tree("chord-cards", "和弦卡", "軟體", "sapling", "練吉他用的和弦翻卡。", "卡片做好了，聲音還沒接。", 30, log=busy(5, "畫好 24 張卡", "加了翻面動畫"), doing=["接上聲音"], todo=["隨機出題"], issue=[(1, "Safari 上翻面會閃一下")])
tree("lost-socks", "襪子配對", "軟體", "sprout", "拍一堆襪子，找出哪兩隻是一雙。", "先試顏色比對。", 8, log=[(3, "收集了 40 張照片")], todo=["顏色比對", "花紋比對"])
tree("font-press", "活字印刷模擬", "軟體", "sapling", "在網頁上排鉛字、上墨、印一張。", "先放著，等有空。", 100, state="paused", log=[(50, "油墨效果完成")])

# 裝置
tree("tide-clock", "潮汐鐘", "裝置", "tree", "掛在門口的鐘，指針指出現在是漲潮還是退潮。", "走得準，外殼等你試裝。", 110, log=busy(14, "步進馬達降噪", "改用離線潮汐表"), rel=[(15, "1.0", "可以掛上牆")],
     ask=[(1, "verify", "把外殼裝上去看看", "四個螺絲孔對齊後鎖緊。\n正常：指針轉一圈不會碰到面板。", ["正常", "會碰到"], (15, 25)), (5, "wait", "等黃銅指針寄到", "到了之後換掉現在的塑膠指針。", [], None)])
tree("bird-feeder", "餵鳥器相機", "裝置", "sapling", "有鳥來就拍一張，晚上寄出當天的照片。", "會拍了，防水還沒過。", 40, log=busy(8, "動作偵測改用紅外線", "加了太陽能板"), done=["動作偵測"], doing=["防水測試"], issue=[(3, "下大雨鏡頭會起霧"), (6, "麻雀太快，常常只拍到尾巴")])
tree("knob-box", "旋鈕盒", "裝置", "fruiting", "六個旋鈕，剪影片時控制音量和時間軸。", "正式版在用。", 210, state="maintain", log=[(33, "換了比較緊的旋鈕")], rel=[(130, "1.0", "六個旋鈕都能用"), (80, "1.1", "可以自訂功能"), (33, "1.2", "手感調整")])
tree("night-light", "走廊夜燈", "裝置", "sprout", "有人經過才亮，亮度跟著月相變。", "等零件。", 12, log=[(5, "電路圖畫好")], ask=[(5, "wait", "等感測器寄到", "到了之後先測感應距離。", [], None)])
tree("weather-kite", "風箏氣象站", "裝置", "sapling", "把溫濕度計放上風箏，量不同高度的空氣。", "第三次試飛成功，放棄了：線太重。", 170, state="stopped", log=[(75, "第三次試飛")])

# 研究
tree("birdsong", "鳥鳴辨識", "研究", "sapling", "用窗邊的錄音分辨來的是哪種鳥。", "能分 12 種，下雨天常認錯。", 75, log=busy(17, "加入雨聲樣本", "重新訓練，準確率 87%", "整理錄音"), done=["收集錄音", "分出 12 種"], doing=["處理雨聲"], issue=[(4, "雨聲會被當成啄木鳥")],
     ask=[(2, "verify", "聽 10 段錄音對答案", "每段 5 秒，畫面上有辨識結果。聽起來不對就按錯。", ["都對", "有錯，已標記"], (8, 12, 1, "要戴耳機"))])
tree("coffee-map", "咖啡風味地圖", "研究", "sprout", "把喝過的豆子照風味排成一張地圖。", "先定評分表。", 20, log=[(2, "評分表第二版"), (9, "記了 15 支豆子")], todo=["畫第一張地圖"], ask=[(2, "answer", "酸度要分幾級？", "分太細每次給的分數會飄，建議 5 級。", ["3 級", "5 級", "10 級"], (2, 3))])
tree("paper-planes", "紙飛機比較", "研究", "tree", "五種摺法各丟一百次，哪種飛最遠。", "資料收完，寫結論中。", 65, log=busy(4, "畫好比較圖", "補測逆風"), done=["五種摺法各丟一百次"], doing=["寫結論"])

# 學習
tree("sourdough", "酸種麵包", "學習", "tree", "從養酵母開始，學會每週烤一條。", "第八條成功，下次試全麥。", 85, log=busy(7, "第八條：氣孔漂亮", "水量降到 70%"), rel=[(7, "第一條成功的麵包", "外脆內軟")], todo=[("一起烤一條全麥的", 90, 120)])
tree("knots", "繩結練習", "學習", "sapling", "三十種實用繩結，一天學一種。", "學到第 18 種。", 35, log=busy(10, "稱人結", "雙套結", "漁人結"), doing=["第 19 種：八字結"])
tree("watercolor", "水彩入門", "學習", "sprout", "照著六堂課練基本技法。", "第二堂：疊色。", 25, log=[(6, "第一堂完成：平塗")], ask=[(6, "do", "畫第二堂的練習", "三個方格各疊兩層，等第一層全乾再上第二層。畫完拍照。", ["畫好了"], (30, 45, 1, "中間要等乾"))])
tree("sign-language", "手語基礎", "學習", "seed", "想學會自我介紹和一百個日常詞。")

# 構想
tree("idea-moss", "苔蘚時鐘", "構想", "seed", "用苔蘚長出來的數字當鐘面。", "只有一張草圖。", 50)
tree("idea-echo", "回音地圖", "構想", "seed", "在城市裡拍手，記錄每個地方的回音。", "", 48)
tree("idea-letters", "慢信箱", "構想", "seed", "寫給自己的信，隨機一年內寄到。", "", 30)
tree("idea-cloud", "雲的圖鑑", "構想", "seed", "每天拍一朵雲，自動分類。", "", 22)
tree("idea-bench", "公園長椅評分", "構想", "seed", "哪張長椅下午有樹蔭、看得到什麼。", "", 15)

out = json.dumps(ops, ensure_ascii=False, indent=1)
if len(sys.argv) > 1:
    with open(sys.argv[1], "w", encoding="utf-8") as f:
        f.write(out)
    print(f"{len({o['project'] for o in ops})} 個示範專案、{len(ops)} 個動作 → {sys.argv[1]}")
else:
    print(out)
