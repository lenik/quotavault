#!/usr/bin/env bash
# QuotaVault update: git pull → install → migrate → restart containers.
# Shows step progress + EST; dumps all captured logs on failure.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

LOG_DIR="${TMPDIR:-/tmp}/quotavault-update.$$"
mkdir -p "$LOG_DIR"
trap 'rm -rf "$LOG_DIR"' EXIT

# Expected durations (seconds) used for EST before real timings exist.
declare -A EST=(
  [git-pull]=8
  [pnpm-install]=45
  [db-migrate]=15
  [make-down]=8
  [make-up]=40
)

STEPS=(git-pull pnpm-install db-migrate make-down make-up)
TOTAL=${#STEPS[@]}

fmt_duration() {
  local s=$1
  if ((s < 0)); then s=0; fi
  if ((s >= 3600)); then
    printf '%dh%02dm%02ds' $((s / 3600)) $(((s % 3600) / 60)) $((s % 60))
  elif ((s >= 60)); then
    printf '%dm%02ds' $((s / 60)) $((s % 60))
  else
    printf '%ds' "$s"
  fi
}

elapsed_since() {
  echo $((SECONDS - $1))
}

remaining_est() {
  # $1 = index of next step (0-based), $2 = sum of actual secs for finished steps,
  # $3 = sum of expected secs for finished steps
  local next=$1 actual_done=$2 expected_done=$3
  local rem=0 i step
  for ((i = next; i < TOTAL; i++)); do
    step=${STEPS[$i]}
    rem=$((rem + EST[$step]))
  done
  if ((expected_done > 0 && actual_done > 0)); then
    # Scale remaining by observed speed (cap 0.25x–4x).
    local scaled
    scaled=$(awk -v a="$actual_done" -v e="$expected_done" -v r="$rem" \
      'BEGIN {
         f = a / e;
         if (f < 0.25) f = 0.25;
         if (f > 4) f = 4;
         printf "%d", r * f + 0.5
       }')
    echo "$scaled"
  else
    echo "$rem"
  fi
}

print_progress() {
  local idx=$1 name=$2 phase=$3  # phase: start|done|fail
  local n=$((idx + 1))
  local pct_start=$((idx * 100 / TOTAL))
  local pct_done=$((n * 100 / TOTAL))
  case "$phase" in
    start)
      printf '[%d/%d] %3d%%  %-14s  EST remaining ~%s\n' \
        "$n" "$TOTAL" "$pct_start" "$name…" \
        "$(fmt_duration "$(remaining_est "$idx" "$ACTUAL_DONE" "$EXPECTED_DONE")")"
      ;;
    done)
      printf '[%d/%d] %3d%%  %-14s  done in %s  |  EST remaining ~%s\n' \
        "$n" "$TOTAL" "$pct_done" "$name" \
        "$(fmt_duration "$(elapsed_since "$STEP_T0")")" \
        "$(fmt_duration "$(remaining_est $((idx + 1)) "$ACTUAL_DONE" "$EXPECTED_DONE")")"
      ;;
    fail)
      printf '[%d/%d] %3d%%  %-14s  FAILED after %s\n' \
        "$n" "$TOTAL" "$pct_start" "$name" \
        "$(fmt_duration "$(elapsed_since "$STEP_T0")")"
      ;;
  esac
}

dump_logs() {
  local failed=$1
  echo
  echo '========== UPDATE FAILED — full logs =========='
  local step logfile
  for step in "${STEPS[@]}"; do
    logfile="$LOG_DIR/$step.log"
    [[ -f "$logfile" ]] || continue
    echo
    echo "----- $step -----"
    cat "$logfile"
  done
  echo
  echo "----- failed step: $failed -----"
  echo "log dir (also under): $LOG_DIR"
  echo '==============================================='
}

run_step() {
  local idx=$1
  local name=${STEPS[$idx]}
  local logfile="$LOG_DIR/$name.log"
  STEP_T0=$SECONDS
  print_progress "$idx" "$name" start

  set +e
  case "$name" in
    git-pull)
      {
        echo "+ git pull --ff-only"
        git pull --ff-only
      } >"$logfile" 2>&1
      ;;
    pnpm-install)
      {
        echo "+ pnpm install"
        pnpm install
      } >"$logfile" 2>&1
      ;;
    db-migrate)
      {
        echo "+ pnpm run db:migrate"
        pnpm run db:migrate
      } >"$logfile" 2>&1
      ;;
    make-down)
      {
        echo "+ make down"
        make -C "$ROOT" down
      } >"$logfile" 2>&1
      ;;
    make-up)
      {
        echo "+ make up"
        make -C "$ROOT" up
      } >"$logfile" 2>&1
      ;;
    *)
      echo "unknown step: $name" >"$logfile"
      false
      ;;
  esac
  local rc=$?
  set -e

  local took
  took=$(elapsed_since "$STEP_T0")
  if ((rc != 0)); then
    print_progress "$idx" "$name" fail
    dump_logs "$name"
    # Keep logs after failure for inspection
    trap - EXIT
    echo "retained logs at: $LOG_DIR" >&2
    exit "$rc"
  fi

  ACTUAL_DONE=$((ACTUAL_DONE + took))
  EXPECTED_DONE=$((EXPECTED_DONE + EST[$name]))
  print_progress "$idx" "$name" done

  # Early exit after pull if tree unchanged
  if [[ "$name" == git-pull ]]; then
    if [[ "$HEAD_BEFORE" == "$(git rev-parse HEAD)" ]]; then
      echo
      echo "Already up to date (HEAD $HEAD_BEFORE) — nothing to do."
      exit 0
    fi
    echo "  pulled: $HEAD_BEFORE → $(git rev-parse --short HEAD)"
  fi
}

ACTUAL_DONE=0
EXPECTED_DONE=0
HEAD_BEFORE=$(git rev-parse HEAD)
UPDATE_T0=$SECONDS

echo "QuotaVault update  $(date -Is)"
echo "repo: $ROOT"
echo "HEAD: $(git rev-parse --short HEAD)  ($(git rev-parse --abbrev-ref HEAD))"
echo "steps: ${STEPS[*]}"
echo "initial EST total ~$(fmt_duration "$(remaining_est 0 0 0)")"
echo

for i in "${!STEPS[@]}"; do
  run_step "$i"
done

echo
echo "Update complete in $(fmt_duration "$(elapsed_since "$UPDATE_T0")")"
echo "HEAD: $(git rev-parse --short HEAD)"
