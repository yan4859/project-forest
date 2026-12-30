# 專案森林

[English](README.en.md)

把你所有的專案畫成一座紙雕森林，一個專案一棵樹。AI Agent（Claude Code、Codex 等）用 `forest` 指令更新進度；需要你驗收、回答或動手的事，會變成那棵樹「要澆水」。

![森林全景：左邊是要澆水的清單，右邊是立體紙雕森林](docs/forest.jpg)

（截圖裡的專案都是虛構的，就是 `tools/dev.sh fresh` 灌進去的示範。）

| 畫面 | 意思 |
|---|---|
| 樹的大小 | 階段：種子（只有構想）→ 幼苗 → 小樹（開發中）→ 大樹（可以用了）→ 結果（正式版） |
| 葉子多寡 | 最近 30 天更新得多不多 |
| 藍色高牌 | 在等你驗收、回答或動手；水滴裡是幾件，清單會寫大概要花多久 |
| 綠色高牌 | 你澆過水了，等下次開工 |
| 矮的米色牌 | 專案名字，現在不用你處理 |
| 澆水壺 | 你回答了，等 Agent 下次開工時處理 |
| 黃葉 | 一片是一個還沒解決的問題 |
| 果實 | 一顆是交付過的一版 |
| 燈籠 | 大專案底下的一個服務，壞了就不亮 |
| 積雪／樹樁 | 暫停／放棄 |
| 機器人 | 有 Agent 正在做：橘眼睛 Claude、藍眼睛 Codex，旁邊的小機器人是子 Agent。開工時從路盡頭的小屋走出來，收工走回去（選用） |
| 樹腳下的色紙 | 這棵樹正在施工：橘色 Claude、藍色 Codex |

## 安裝

只需要 Python 3.9 以上，不用裝任何套件。瀏覽器要能跑 WebGL。

先試玩（虛構的示範專案，資料放在 `build/`，不影響正式的）：

```bash
git clone https://github.com/yan4859/project-forest.git && cd project-forest && tools/dev.sh fresh
```

打開 <http://localhost:8893/>。關掉用 `tools/dev.sh stop`。

正式用，一行啟動：

```bash
python3 server/forest-server
```

打開 <http://localhost:8813/>，一開始是空的。資料放在 `~/forest-data`（用 `--data` 改），埠用 `--port` 改。

再把 `forest` 指令放進 PATH，種第一棵樹：

```bash
mkdir -p ~/.local/bin && ln -s "$PWD/cli/forest" ~/.local/bin/forest
```

```bash
forest new my-app --name "我的 App" --group 軟體 --path ~/my-app --summary "這是什麼"
```

`--path` 填專案資料夾，提交記錄會自動帶進來。分區固定是：裝置、軟體、研究、學習、家裡、構想。

### 開機自動啟動、裝到另一台 Mac（選用）

```bash
deploy/install.sh
```

裝成 macOS 的背景服務（launchd，不用 sudo）；加上 ssh 主機名就裝到那台。會先在目標機器跑測試，過了才換新版。Linux 沒有附安裝腳本，請自己寫 systemd 服務去跑同一行指令。

### 設定

```bash
mkdir -p local && cp settings.example.env local/settings.env
```

`local/` 不會進 Git。伺服器不在這台的話，把 `FOREST_URL` 改成它的網址。

## 誰連得進來（請先看）

- **沒有帳號密碼。** 伺服器只收本機和 [Tailscale](https://tailscale.com/) 位址的連線，家裡區網和網際網路都會收到 403。
- 也就是說，**你 Tailscale 網路裡的每個人、每台裝置都看得到、也能改**。跟別人共用 tailnet 的話，請用 Tailscale 的存取規則擋住這個埠。
- Tailscale 用的 `100.64.0.0/10` 也是部分電信業者的內部位址。機器如果直接拿到這種位址，請用防火牆擋住這個埠。
- 不要在前面架反向代理或把埠轉到外網：代理過來的連線看起來就像本機，等於全部放行。
- 用主機名連線（例如 `http://my-mac:8813/`）要在啟動時加 `--name my-mac`，這是為了擋別的網站冒用網域來讀資料。`localhost`、IP 和 `*.ts.net` 不用加。

## Agent 怎麼用

開工先讀，收工更新。`<專案>` 可以是代號、名稱、別名，或專案資料夾的路徑。

```bash
forest show <專案>
```

最上面是使用者澆的水（回答）和還在等的事；**先處理回答，不要重問**。收工：

```bash
forest update <專案> --log "做了什麼" --now "現在的狀況" --done "計畫步驟編號" --plan "新的下一步"
```

要讓 Agent 自己照做，把這段放進你的 `CLAUDE.md` 或 `AGENTS.md`：

> 每個專案開工先跑 `forest show .`，先處理使用者的回答；收工用 `forest update .` 寫下做了什麼、現在的狀況。需要使用者驗收、回答或動手時用 `--ask-verify`、`--ask-answer`、`--ask-do`，並寫大概要花多久。用法看 `forest update -h`。

| 參數 | 用途 |
|---|---|
| `--log` | 更新記錄，一句話講結果 |
| `--now` | 目前狀況（整段換掉） |
| `--stage` `--state` | 階段 seed／sprout／sapling／tree／fruiting；狀態 active／maintain／paused／stopped |
| `--plan` `--doing` `--done` `--drop` | 計畫：加一步、正在做、做完、不做了 |
| `--ask-verify` `--ask-answer` `--ask-do` | 請使用者澆水：`"標題::說明::選項一\|選項二"`。說明寫清楚去哪裡、正常長什麼樣 |
| `--ask-guide` | 細節還沒定、要使用者一步一步跟的，例如一題一題談規格 |
| `--time "編號=時間"` | 補上或改要花多久（澆水和計畫步驟都可以） |
| `--ask-wait` | 等東西到（不算缺水） |
| `--used 編號` | 回答處理完了；`--withdraw 編號` 不需要問了 |
| `--issue` `--fixed "編號::修法"` | 黃葉：發現問題、修好 |
| `--release "版本::內容"` | 交付一版，長一顆果實 |

**要花多久**：請使用者澆水時，最後一段寫時間；計畫裡要使用者參與的步驟也寫。沒寫的話指令會提醒補上。

```bash
forest update <專案> --ask-verify "讀一章看看::打開網頁，正常是…::可以|要改::40-60分，要連續讀"
```

```bash
forest update <專案> --ask-guide "一起定規格::還有 14 題要談，每題附建議::20-30分x4次" --plan "做完後請使用者實機走一遍::1小時"
```

- 時間寫法：`15分`、`10-20分`、`1.5小時`、`20-30分x4次`，後面可以加「，備註」。
- 只算使用者要親自花的時間：找東西、操作、看、想、寫回答都算；等機器跑、等到貨不算，寫在備註。
- 給範圍，不要只給最順利的情況。估之前先看清單有幾步、文件多長。發現估錯就用 `--time` 改。

新專案用 `forest new`，看全部用 `forest list`（`--water` 只看等使用者的）。只寫查得到的事實和日期；寫給使用者看的字用平常話，不寫密碼、金鑰。

伺服器連不上時，改動會先存在這台電腦，下次用 `forest` 時自動補送，不會重複。Git 版本由指令順便同步（每 6 小時最多一次），也可以手動 `forest sync`。要一次建很多專案，看 [examples/demo.py](examples/demo.py) 和 `forest apply`。

![點一棵樹，右邊會打開要澆水的事](docs/water.jpg)

## 選用：施工中的機器人

在跑 Claude Code 或 Codex 的電腦上開著這支，機器人就會自己出現：

```bash
python3 tools/crew.py
```

它只讀這兩個程式本來就會寫在電腦裡的紀錄檔，用固定規則判斷在做哪個專案，不問模型、不花 token。送出去的只有對話代號、claude 或 codex、專案代號、子 Agent 幾個。`--once --dry` 可以先看它會送什麼。專案的 `--path` 要填對才對得到樹。

紀錄檔的格式不是公開規格，這兩個程式改版後可能要跟著改。

想自己寫回報程式，送這個就好（能跑的範例：[examples/fake-crew.sh](examples/fake-crew.sh)）：

```
POST /api/work
X-Forest: 1
Content-Type: application/json

{"robots": [{"id": "claude-1a2b3c", "who": "claude", "project": "my-app", "kids": 2}]}
```

| 欄位 | 內容 |
|---|---|
| `id` | 小寫英文、`-`、1 到 40 個英文或數字。同一段對話要用同一個 |
| `who` | `claude` 或 `codex` |
| `project` | 專案代號；看不出來就給 `null`，機器人會留在自己的小屋前 |
| `kids` | 子 Agent 幾個，可以不寫，最多算 20 |

每次送「現在全部」的清單（最多 40 個），會整個換掉；30 秒沒再送就當作收工，所以沒變也要每 10 秒左右送一次。只放記憶體，不寫檔。

## 選用：額度牌

`tools/crew.py` 開著時，每 5 分鐘也會看一次 Claude 和 Codex 的額度，顯示在兩間小屋旁邊的小木牌上：綠色是還很多，黃色是剩一半以下，紅色是剩兩成以下。幾點重置，點木牌、點小屋或看「全部專案」清單。不想要就加 `--no-limits`；只想回報額度就定時跑 `python3 tools/limits.py`（`--dry` 先看會送什麼）。

- **Codex**：讀它自己寫在紀錄檔裡的數字，所以沒用 Codex 時不會更新。
- **Claude**：請 Claude Code 指令去查，跟在裡面打 `/usage` 是同一份資料；不叫模型、不花額度，也不讀你的登入金鑰。指令要登入過（`claude auth login`），沒登入時牌子會寫「要先登入」。

兩邊用的都不是公開規格，改版後可能要跟著改。自己寫回報程式的話，送這個：

```
POST /api/limits
X-Forest: 1
Content-Type: application/json

{"limits": [{"who": "claude", "at": 1767225600, "windows": [{"minutes": 300, "used": 12, "resets": 1767240000}]}]}
```

`at` 是什麼時候讀的，`minutes` 是這段額度多長（最多 3 段），`used` 是用掉幾 %，`resets` 是幾點重置；時間都是 Unix 秒，不知道重置時間就填 0。只放記憶體，不寫檔。

## 一直開著放在旁邊

20 秒沒人碰畫面，葉子和鳥會慢慢停下來，然後完全不畫。有 Agent 在施工時，機器人每 10 秒一起跳一下，其他時候站好。動一下滑鼠、有資料變了，就馬上恢復。在 M5 的 Mac 上量（1440×900、Retina）：動的時候這一頁用掉約 38% 的 GPU 時間，休息時沒人施工是 0%，有人施工約 2%。

沒人操作的螢幕（例如房間裡的電視）用**展示模式**：網址加 `?show`（例如 `http://xen:8813/?show`），只留森林，左邊清單、右下按鈕、提示和滑鼠游標都不出現，鏡頭用滿整個畫面。資料照常自己更新。在 M1 上用 AirPlay 投到 1280×720 的電視（2026-12-26 量）：休息時 GPU 0–1%，動的時候約 60%；那個 Chrome 約占 1.6 GB 記憶體（大多是立體貼圖，閒置時被壓縮）。

電腦忙、畫面跟不上時會自動畫粗一點（最多兩級，但不低於螢幕的 1 倍，所以 1280×720 的電視永遠是 1280×720），順了一陣子會自己升回來。測試：`tests/grain.mjs`。

## 選用：讓網頁開得更快

伺服器加 `--stills`，就會用那台的 Google Chrome 在背景先畫好森林圖，打開網頁馬上看得到，立體的算好再接手。只有在樹的樣子變了、而且有裝置來看過時才畫。沒加或沒有 Chrome 都不影響功能。Chrome 不在預設位置（macOS）的話用 `--chrome` 指定。

## 限制

- 介面只有繁體中文。
- 給一個人用：沒有帳號、沒有權限分別。
- 使用者澆水後不會自動叫 Agent 開工，要等下次有人跑 `forest show`。
- 立體畫面需要 WebGL；畫不出來時清單和澆水照常可以用。
- 只在 macOS 上實際用過。伺服器和指令只用標準庫，Linux 應該可以，還沒測過。

## 測試

```bash
python3 -W ignore tests/test_forest.py
```

畫面測試和內部做法見 [docs/design.md](docs/design.md)。

## 用到的東西與授權

- [xikhar/papercraft](https://github.com/xikhar/papercraft)（MIT，commit `d47993e`）：紙的質感、摺紙、燈光、配角的動作全靠它。原檔與授權在 [web/vendor/papercraft](web/vendor/papercraft/)。
- [three.js](https://threejs.org/) 0.187.0（MIT）：原檔與授權在 [web/vendor/three](web/vendor/three/)。

`web/vendor/` 裡的檔案都沒有改過。其他程式和圖示是這個專案自己的，用 [MIT 授權](LICENSE)。
