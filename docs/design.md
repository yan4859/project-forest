# 內部做法

## 結構

- `server/`：`store.py` 資料層、`forest-server` 網頁伺服器、`still.py` 先畫好的森林圖（選用）。每個專案一個 JSON，每個改動另外記在 `journal.jsonl`，每天備份一份、留 60 天。
- `cli/forest`：Agent 用的指令。`web/`：網頁。
- `tools/dev.sh`：測試森林（8893 埠）。`tools/chrome.mjs`：量流暢度、截圖、做圖示。`tools/crew.py`：施工隊回報。`tools/limits.py`：額度回報。
- `examples/`：虛構的示範專案、假的施工隊。
- `deploy/install.sh`：裝成 macOS 服務。舊版留在 `bin.old`，舊的服務設定是 `service.old.plist`。
- `local/`（不進 Git）：自己的 `settings.env`；有 `after-install.sh` 的話部署完會接著跑，第一個參數是目標主機。

## 施工中的機器人

動作照 papercraft 配角的跳法（`paper-life.js` 的 critter），不做手腳關節。小屋在 `web/home.js`，用 papercraft 的 `boxFold` 和鄉村小屋的印法；機器人沿著路走，路遠就跑快一點，大約 6 秒內到。剛打開網頁時直接就位，不重走一遍。施工中的樹腳下鋪一張色紙，不動樹的顏色和描邊，因為那些已經用來表示樹的狀態。伺服器只把名單放在記憶體，30 秒沒收到就清空；網頁每 5 秒跟 `/api/rev` 一起拿。

## 打開網頁要快

1. 首頁（`forest-server` 的 `Site.page`）直接帶著現在的資料，清單不用再等一次來回；程式檔的網址帶版本指紋（`/v/<指紋>/…`），瀏覽器留著就不再問。
2. 開了 `--stills`，伺服器會先畫好森林圖（`server/still.py`）：哪些裝置來過就記下視窗大小和深淺色（最多 6 種，存 `data/stills/`），樹的樣子一變、停 12 秒後，用沒有畫面的 Chrome 開同一套網頁各畫一張。改文字不重畫。
3. 網頁先放那張圖，名字牌已經畫在圖裡，名字或件數一變就重畫；點樹或牌子打得開，不能轉。這台裝置自己算好立體森林後在上面淡入接手。算不出來就繼續用圖。

## 紙雕畫面

整套照 [xikhar/papercraft](https://github.com/xikhar/papercraft) 的做法，原檔在 `web/vendor/`，**不要改裡面的檔案**。自己寫的是 `web/scene.js`（哪個專案用哪種紙片、站在哪裡、鏡頭看哪裡）、`web/crew.js`（施工的機器人）和 `web/home.js`（兩間小屋）。

- 鏡頭用原作留的接口（`setCameraController`）自己控制：拖曳轉 360 度、滾輪或兩指縮放、右鍵／Shift／兩指平移，俯角照原作 40 到 55 度（再低會看到地面盡頭）。拉到最遠會回到整座。
- 燈跟著鏡頭轉，繞到背後才不會整片背光。果實、黃葉、燈籠前後各貼一片。單片的紙從正側面看是一條線，這是刻意接受的。
- 位置只看種下的順序。分成左右兩欄，欄寬依螢幕形狀自動選；新樹排在那一區最後面。
- 專案有變時，只有那棵樹摺下去、換新的再站起來。
- 紙聲預設關，右下角可以開。系統設定「減少動態」時完全不動。
- `index.html` 的 importmap 是唯一的內嵌程式，伺服器啟動時算它的指紋放行。

## 畫面測試

要有 Node 22 以上和 Google Chrome（不在 macOS 預設位置就設 `CHROME=路徑`）。先開測試森林：

```bash
tools/dev.sh fresh
```

休息、額度牌、點小屋（跑這支和 `clips.mjs` 之前要先關掉 `examples/fake-crew.sh`，並等 30 秒讓伺服器忘掉它）：

```bash
ACT=$PWD/tests/rest.mjs node tools/chrome.mjs shot build/rest.png 1440 900 light
```

手勢（尺寸換成 `375 812` 就測觸控）：

```bash
ACT=$PWD/tests/gestures.mjs node tools/chrome.mjs shot build/g.png 1440 900
```

機器人（另一個視窗先開著 `examples/fake-crew.sh`）：

```bash
ACT=$PWD/tests/crew.mjs node tools/chrome.mjs shot build/crew.png
```

開網頁的時間表：

```bash
ACT=$PWD/tests/load.mjs node tools/chrome.mjs shot build/load.png
```

流暢度用 `node tools/chrome.mjs fps` 量（Apple 晶片的 Mac 上轉視角約 59 張，剛放開手時降到 30 張，20 秒後完全不畫，見 `web/scene.js` 的「休息」）。有些編輯器內建的預覽窗格會把 3D 網頁限在每秒 20 張以下，不準。圖示用 `node tools/chrome.mjs icon` 重做。

## 名字牌和不穿圖

- 不變的規則：任何兩張紙不能互相穿過。`web/room.js` 記下每張立著的紙占了哪裡，樹、牌子、草叢、貓、小屋和機器人都先問過它才放。
- `web/signs.js` 幫每塊牌子試很多位置，先排除會碰到別的紙的，再挑字最不會被擋、也最少擋到植物的。藍、綠高牌在樹後面，從樹頂露出來；矮牌在矮植物後面。高的樹後面放矮牌會整塊看不到，所以改插在樹腳前的草地上。
- 機器人用同一份資料找路，並先排好時刻表，兩片會撞到就有一片晚點出發。真的沒有路，就直接在樹旁邊站起來。
- 檢查：`ACT=$PWD/tests/clips.mjs node tools/chrome.mjs shot build/clips.png`，會看靜止、出門、工作、收工四段。
