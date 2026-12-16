#!/usr/bin/env bash
#
# prune-backups.sh — ลบไฟล์สำรองที่ล้าสมัยตามนโยบาย GFS (กันดิสก์เต็ม)
#
# นโยบาย (เจ้าของอนุมัติ 2026-12-16):
#   - เก็บรายวัน 7 ไฟล์ล่าสุด
#   - เก็บรายสัปดาห์ (สัปดาห์ละ 1 ไฟล์) สูงสุด 4 สัปดาห์
#   - เก็บรายเดือน (เดือนละ 1 ไฟล์) สูงสุด 3 เดือน
#   - เก็บไฟล์ล่าสุดเสมอ (ห้ามลบจนหมด)
#   - ลบเฉพาะไฟล์ที่ตรงรูปแบบ `waiwai-YYYYMMDD-HHMMSS.dump` และ `.sha256` คู่กัน
#     (ไม่แตะไฟล์ manual เช่น waiwai-deploy-20261208.dump)
#
# ใช้:
#   ./prune-backups.sh                 # ทำงานกับ ../backups
#   ./prune-backups.sh --dry-run       # ดูว่าจะลบอะไร ไม่ลบจริง
#   ./prune-backups.sh --dir=/path     # ระบุโฟลเดอร์เอง (ไว้ทดสอบ)
set -euo pipefail

KEEP_DAILY=7
KEEP_WEEKLY=4
KEEP_MONTHLY=3
WEEKLY_MAX_AGE_DAYS=35
MONTHLY_MAX_AGE_DAYS=120

dry_run=false
dir="$(cd "$(dirname "$0")/.." && pwd)/backups"

for arg in "$@"; do
  case "$arg" in
    --dry-run) dry_run=true ;;
    --dir=*) dir="${arg#--dir=}" ;;
    -h|--help)
      echo "usage: $0 [--dry-run] [--dir=PATH]"
      exit 0
      ;;
    *)
      echo "unknown argument: $arg" >&2
      exit 2
      ;;
  esac
done

if [ ! -d "$dir" ]; then
  echo "backup dir not found: $dir" >&2
  exit 1
fi

shopt -s nullglob
files=("$dir"/waiwai-[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]-[0-9][0-9][0-9][0-9][0-9][0-9].dump)
if [ "${#files[@]}" -eq 0 ]; then
  echo "no automatic backups to prune in $dir"
  exit 0
fi

mapfile -t sorted < <(for f in "${files[@]}"; do basename "$f"; done | sort -r)
now_epoch="$(date +%s)"

kept=0
deleted=0
daily_kept=0
weekly_kept=0
monthly_kept=0
seen_weeks=" "
seen_months=" "

for base in "${sorted[@]}"; do
  if [[ ! "$base" =~ ^waiwai-([0-9]{4})([0-9]{2})([0-9]{2})-([0-9]{6})\.dump$ ]]; then
    continue
  fi

  y="${BASH_REMATCH[1]}"
  m="${BASH_REMATCH[2]}"
  d="${BASH_REMATCH[3]}"
  date_str="$y-$m-$d"

  if ! file_epoch="$(date -d "$date_str" +%s 2>/dev/null)"; then
    echo "  keep (invalid date in filename) $base"
    kept=$((kept + 1))
    continue
  fi

  age_days=$(( (now_epoch - file_epoch) / 86400 ))
  if [ "$age_days" -lt 0 ]; then age_days=0; fi

  action=""
  if [ "$daily_kept" -lt "$KEEP_DAILY" ]; then
    action="daily"
    daily_kept=$((daily_kept + 1))
  elif [ "$age_days" -le "$WEEKLY_MAX_AGE_DAYS" ]; then
    week="$(date -d "$date_str" +%G-%V)"
    if [[ "$seen_weeks" != *" $week "* ]] && [ "$weekly_kept" -lt "$KEEP_WEEKLY" ]; then
      action="weekly"
      seen_weeks="$seen_weeks$week "
      weekly_kept=$((weekly_kept + 1))
    fi
  fi

  if [ -z "$action" ] && [ "$age_days" -le "$MONTHLY_MAX_AGE_DAYS" ]; then
    month="$(date -d "$date_str" +%Y-%m)"
    if [[ "$seen_months" != *" $month "* ]] && [ "$monthly_kept" -lt "$KEEP_MONTHLY" ]; then
      action="monthly"
      seen_months="$seen_months$month "
      monthly_kept=$((monthly_kept + 1))
    fi
  fi

  if [ -n "$action" ] || [ "$kept" -eq 0 ]; then
    if [ -n "$action" ]; then
      echo "  keep [$action] $base (age ${age_days}d)"
    else
      echo "  keep [latest] $base (age ${age_days}d)"
    fi
    kept=$((kept + 1))
  else
    if [ "$dry_run" = true ]; then
      echo "  [dry-run] delete $base (age ${age_days}d)"
    else
      rm -f "$dir/$base" "$dir/$base.sha256"
      echo "  delete $base (age ${age_days}d)"
    fi
    deleted=$((deleted + 1))
  fi
done

echo "retention: kept=$kept (daily=$daily_kept weekly=$weekly_kept monthly=$monthly_kept) deleted=$deleted dir=$dir"
