#!/usr/bin/env bash
# 試玩／測試用的森林：只在這台電腦的 8893 埠，資料放 build/dev，不碰真的資料。
#   tools/dev.sh fresh   清空，灌進虛構的示範專案，再打開
#   tools/dev.sh         沿用上次的資料（改了程式時用）
#   tools/dev.sh stop    關掉
set -eu; cd "$(dirname "$0")/.."; mkdir -p build
if [ -f build/dev.pid ] && ps -p "$(cat build/dev.pid)" -o command= | grep -q forest-server; then kill "$(cat build/dev.pid)"; sleep .4; fi
rm -f build/dev.pid
[ "${1:-}" = stop ] && exit 0
[ "${1:-}" = fresh ] && rm -rf build/dev build/client
nohup python3 server/forest-server --data build/dev --port 8893 > build/dev.log 2>&1 & echo $! > build/dev.pid
for _ in 1 2 3 4 5 6 7 8 9 10; do curl -sf -o /dev/null http://127.0.0.1:8893/health && break; sleep .3; done
curl -sf -o /dev/null http://127.0.0.1:8893/health || { cat build/dev.log; exit 1; }
if [ "${1:-}" = fresh ]; then
  python3 examples/demo.py build/demo.json
  FOREST_URL=http://127.0.0.1:8893 FOREST_HOME="$PWD/build/client" ./cli/forest apply build/demo.json > build/seed.log
fi
echo "http://localhost:8893/"
