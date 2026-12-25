#!/usr/bin/env bash
# 把專案森林裝成開機自動啟動的服務（macOS），不用 sudo。用法：deploy/install.sh [ssh 主機名]
# 不給主機名就裝在這台；設定放 local/settings.env（看 settings.example.env）。
#   1. 程式和網頁 → 那台的 ~/<FOREST_DIR>/bin/（舊版留在 bin.old）；資料 ~/<FOREST_DIR>/data 不動
#   2. 先在那台用系統 python3 跑測試，過了才換新版
#   3. 寫好 LaunchAgent、重啟、確認有回應
#   4. 這台電腦的 forest 指令 → ~/.local/bin/forest
#   5. 有 local/after-install.sh 就接著跑（放自己家裡才需要的步驟）
set -eu
HERE="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$HERE/local/settings.env" ] && . "$HERE/local/settings.env"
TARGET="${1:-${FOREST_TARGET:-}}"; DIR="${FOREST_DIR:-forest-server}"; LABEL="${FOREST_LABEL:-local.project-forest}"; PORT="${FOREST_PORT:-8813}"; ARGS="${FOREST_ARGS:-}"
case "$DIR$LABEL" in *[!A-Za-z0-9._-]*) echo "FOREST_DIR 和 FOREST_LABEL 只能用英文、數字、. _ -"; exit 1;; esac
case "$PORT" in ''|*[!0-9]*) echo "FOREST_PORT 要是數字"; exit 1;; esac
on() { if [ -n "$TARGET" ]; then ssh "$TARGET" "$1"; else (cd ~ && /bin/bash -c "$1"); fi; }     # 在那台執行（從家目錄開始）

on '[ "$(uname)" = Darwin ]' || { echo "這支腳本只給 macOS；別的系統請直接執行 python3 server/forest-server"; exit 1; }
STAGE="$(mktemp -d)"; trap 'rm -rf "$STAGE"' EXIT
mkdir "$STAGE/bin"; for d in server web cli tests tools examples; do cp -R "$HERE/$d" "$STAGE/bin/"; done; find "$STAGE" -name __pycache__ -prune -exec rm -rf {} +
python3 - "$STAGE/service.plist" "$DIR" "$LABEL" "$PORT" "$ARGS" <<'PY'
import plistlib, shlex, sys
out, folder, label, port, extra = sys.argv[1:]
home = "__HOME__/" + folder
with open(out, "wb") as f:
    plistlib.dump({"Label": label, "ProgramArguments": ["/usr/bin/python3", home + "/bin/server/forest-server", "--data", home + "/data", "--port", port, *shlex.split(extra)],
                   "RunAtLoad": True, "KeepAlive": True, "LimitLoadToSessionType": "Aqua", "ProcessType": "Background",
                   "StandardOutPath": home + "/forest.log", "StandardErrorPath": home + "/forest.log"}, f)
PY

echo "== 傳到 ${TARGET:-這台} 的 ~/$DIR =="
COPYFILE_DISABLE=1 tar -C "$STAGE" -cf - bin service.plist | on "rm -rf $DIR/incoming && mkdir -p $DIR/incoming $DIR/data && tar -C $DIR/incoming -xf -"

echo "== 測試（那台的系統 python3）=="
on "/usr/bin/python3 -W ignore $DIR/incoming/bin/tests/test_forest.py 2>&1 | tail -3 | tee /dev/stderr | grep -qx OK" || { echo "測試沒過，不換新版"; exit 1; }

echo "== 換新版、重啟 =="
on "set -e; P=\$HOME/Library/LaunchAgents/$LABEL.plist; mkdir -p \$HOME/Library/LaunchAgents; cd $DIR
  if [ -f \$P ]; then cp \$P service.old.plist; fi
  rm -rf bin.old; if [ -d bin ]; then mv bin bin.old; fi; mv incoming/bin bin
  sed \"s#__HOME__#\$HOME#g\" incoming/service.plist > \$P; rm -rf incoming
  launchctl bootout gui/\$(id -u)/$LABEL 2>/dev/null || true
  for i in 1 2 3 4 5; do launchctl bootstrap gui/\$(id -u) \$P 2>/dev/null && break; sleep 1; done
  for i in 1 2 3 4 5 6 7 8 9 10; do curl -sf -o /dev/null http://127.0.0.1:$PORT/health && break; sleep .5; done
  curl -sf http://127.0.0.1:$PORT/health > /dev/null || { echo 沒有回應，看 ~/$DIR/forest.log; exit 1; }
  echo 有回應了"

mkdir -p ~/.local/bin; ln -sfn "$HERE/cli/forest" ~/.local/bin/forest
if [ -x "$HERE/local/after-install.sh" ]; then "$HERE/local/after-install.sh" "$TARGET"; fi
URL="${FOREST_URL:-http://127.0.0.1:8813}"
echo "完成。forest 指令連的是 $URL（要改就寫在 local/settings.env）"
