#!/usr/bin/env bash
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
mkdir -p .baseline
: > .baseline/summary.txt
run_step() {
  local name="$1"; shift
  local log=".baseline/${name}.log"
  local start end rc
  start=$(date +%s)
  echo "=== ${name} ===" | tee -a .baseline/summary.txt
  "$@" >"$log" 2>&1
  rc=$?
  end=$(date +%s)
  printf '%s: exit=%s duration=%ss log=%s\n' "$name" "$rc" "$((end-start))" "$log" | tee -a .baseline/summary.txt
  return 0
}
run_step install bun install --frozen-lockfile
run_step check npm run check
run_step lint npm run lint
run_step test npm run test
run_step build npm run build
printf '\n=== repository ===\n' | tee -a .baseline/summary.txt
git status --short --branch >> .baseline/summary.txt 2>&1 || true
printf '\n=== generated output ===\n' | tee -a .baseline/summary.txt
if [ -d .output ]; then du -sh .output .output/public .output/server 2>/dev/null | tee -a .baseline/summary.txt; find .output/public/assets -type f 2>/dev/null | wc -l | awk '{print "public_asset_files: "$1}' | tee -a .baseline/summary.txt; else echo 'output: missing' | tee -a .baseline/summary.txt; fi
printf '\n=== source inventory ===\n' | tee -a .baseline/summary.txt
find src -type f 2>/dev/null | wc -l | awk '{print "src_files: "$1}' | tee -a .baseline/summary.txt
find . -path './node_modules' -prune -o -path './.git' -prune -o -type f \( -name '*.ts' -o -name '*.tsx' -o -name '*.js' -o -name '*.jsx' -o -name '*.sql' \) -print0 2>/dev/null | xargs -0 grep -nE 'TODO|FIXME|temporary|temporar(y|io)|pendiente' 2>/dev/null | wc -l | awk '{print "todo_like_matches: "$1}' | tee -a .baseline/summary.txt
printf '\n=== largest source files ===\n' | tee -a .baseline/summary.txt
find src supabase/functions scripts -type f 2>/dev/null -printf '%s %p\n' | sort -nr | head -20 | tee -a .baseline/summary.txt
