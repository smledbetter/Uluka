#!/usr/bin/env bash
# Flowstate Sprint 0 Metrics Collector
# Parses Claude Code JSONL session logs for sprint metrics.
#
# Usage: ./metrics/collect.sh <session-id> [session-id...]
#   Session IDs are the UUIDs from ~/.claude/projects/-Users-stevo-Sites-Uluka/
#
# Example:
#   ./metrics/collect.sh abc123-def456 789abc-def012

set -euo pipefail

PROJECT_LOGS="$HOME/.claude/projects/-Users-stevo-Sites-Uluka"

if [ $# -eq 0 ]; then
  echo "Usage: $0 <session-id> [session-id...]"
  echo ""
  echo "Available sessions (most recent first):"
  ls -t "$PROJECT_LOGS"/*.jsonl 2>/dev/null | while read -r f; do
    sid=$(basename "$f" .jsonl)
    first_ts=$(head -1 "$f" | python3 -c "import sys,json; print(json.load(sys.stdin).get('timestamp','?'))" 2>/dev/null)
    last_ts=$(tail -1 "$f" | python3 -c "import sys,json; print(json.load(sys.stdin).get('timestamp','?'))" 2>/dev/null)
    echo "  $sid  ($first_ts -> $last_ts)"
  done | head -20
  exit 1
fi

SESSION_IDS=("$@")

echo "========================================"
echo "  Flowstate Sprint 0 - Metrics Report"
echo "========================================"
echo ""

# Collect all JSONL files
LOGFILES=()
for sid in "${SESSION_IDS[@]}"; do
  logfile="$PROJECT_LOGS/$sid.jsonl"
  if [ ! -f "$logfile" ]; then
    echo "WARNING: Session log not found: $logfile"
    continue
  fi
  LOGFILES+=("$logfile")
done

if [ ${#LOGFILES[@]} -eq 0 ]; then
  echo "ERROR: No valid session logs found."
  exit 1
fi

# --- WALL TIME ---
echo "## Wall Time"
echo ""
total_seconds=0
for logfile in "${LOGFILES[@]}"; do
  sid=$(basename "$logfile" .jsonl)
  duration=$(python3 -c "
import json

first_ts = None
last_ts = None
with open('$logfile') as f:
    for line in f:
        try:
            d = json.loads(line)
            ts = d.get('timestamp')
            if ts:
                if first_ts is None:
                    first_ts = ts
                last_ts = ts
        except:
            continue

if first_ts and last_ts:
    from datetime import datetime
    t1 = datetime.fromisoformat(first_ts.replace('Z', '+00:00'))
    t2 = datetime.fromisoformat(last_ts.replace('Z', '+00:00'))
    delta = (t2 - t1).total_seconds()
    print(f'{delta:.0f}')
else:
    print('0')
")
  mins=$((duration / 60))
  secs=$((duration % 60))
  echo "  Session ${sid:0:8}...: ${mins}m ${secs}s"
  total_seconds=$((total_seconds + duration))
done
total_mins=$((total_seconds / 60))
total_secs=$((total_seconds % 60))
echo ""
echo "  TOTAL: ${total_mins}m ${total_secs}s"
echo ""

# --- TOKEN USAGE ---
echo "## Token Usage"
echo ""
python3 -c "
import json, sys
from collections import defaultdict

input_tokens = 0
output_tokens = 0
cache_read = 0
cache_creation = 0
model_tokens = defaultdict(lambda: {'input': 0, 'output': 0, 'cache_read': 0, 'cache_creation': 0})

for logfile in sys.argv[1:]:
    with open(logfile) as f:
        for line in f:
            try:
                d = json.loads(line)
                if d.get('type') != 'assistant':
                    continue
                msg = d.get('message', {})
                usage = msg.get('usage', {})
                model = msg.get('model', 'unknown')

                inp = usage.get('input_tokens', 0)
                out = usage.get('output_tokens', 0)
                cr = usage.get('cache_read_input_tokens', 0)
                cc = usage.get('cache_creation_input_tokens', 0)

                input_tokens += inp
                output_tokens += out
                cache_read += cr
                cache_creation += cc

                model_tokens[model]['input'] += inp
                model_tokens[model]['output'] += out
                model_tokens[model]['cache_read'] += cr
                model_tokens[model]['cache_creation'] += cc
            except:
                continue

total = input_tokens + output_tokens + cache_read + cache_creation
new_work = input_tokens + output_tokens + cache_creation
cache_pct = (cache_read / total * 100) if total > 0 else 0

print(f'  Input tokens:          {input_tokens:>12,}')
print(f'  Output tokens:         {output_tokens:>12,}')
print(f'  Cache read tokens:     {cache_read:>12,}')
print(f'  Cache creation tokens: {cache_creation:>12,}')
print(f'  -----------------------------------')
print(f'  Total tokens:          {total:>12,}')
print(f'  New-work tokens:       {new_work:>12,}  (input + output + cache_creation)')
print(f'  Cache hit rate:        {cache_pct:>11.1f}%')
print()
print('## Model Mix')
print()
for model, counts in sorted(model_tokens.items()):
    mtotal = counts['input'] + counts['output'] + counts['cache_read'] + counts['cache_creation']
    pct = (mtotal / total * 100) if total > 0 else 0
    print(f'  {model}: {mtotal:>12,} tokens ({pct:.1f}%)')
" "${LOGFILES[@]}"
echo ""

# --- AGENT SPAWN COUNT ---
echo "## Agent Spawn Count"
echo ""
spawn_count=0
for logfile in "${LOGFILES[@]}"; do
  count=$(grep '"type":"tool_use"' "$logfile" 2>/dev/null | grep -c '"Task"' 2>/dev/null || echo 0)
  spawn_count=$((spawn_count + count))
done
echo "  Subagents spawned: $spawn_count"
echo ""

# --- API CALL COUNT ---
echo "## API Calls"
echo ""
api_count=0
for logfile in "${LOGFILES[@]}"; do
  count=$(grep -c '"type":"assistant"' "$logfile" 2>/dev/null || echo 0)
  api_count=$((api_count + count))
done
echo "  Total API calls: $api_count"
echo ""

echo "========================================"
echo "  Run these manually:"
echo "========================================"
echo ""
echo "  # LOC delta:"
echo "  git diff --stat {start-sha}..HEAD"
echo ""
echo "  # Test count:"
echo "  npx vitest --run 2>&1 | tail -5"
echo ""
echo "  # Coverage:"
echo "  npx vitest --coverage 2>&1 | tail -20"
echo ""
