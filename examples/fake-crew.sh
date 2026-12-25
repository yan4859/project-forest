#!/usr/bin/env bash
# POST /api/work 的最小範例：每 8 秒送一次假的施工隊，直到按 Ctrl-C。預設送給測試森林（tools/dev.sh）。
# 用法：examples/fake-crew.sh [http://127.0.0.1:8893]
set -eu
URL="${1:-http://127.0.0.1:8893}"
BODY='{"robots":[
  {"id":"claude-a1","who":"claude","project":"recipe-box","kids":5},
  {"id":"codex-b2","who":"codex","project":"recipe-box"},
  {"id":"claude-c3","who":"claude","project":"cabin"},
  {"id":"codex-d4","who":"codex","project":"tide-clock","kids":2},
  {"id":"claude-e5","who":"claude","project":"star-map"},
  {"id":"codex-f6","who":"codex","project":null}]}'
while :; do
  curl -sS -o /dev/null -X POST -H 'X-Forest: 1' -H 'Content-Type: application/json' -d "$BODY" "$URL/api/work" || true
  sleep 8
done
