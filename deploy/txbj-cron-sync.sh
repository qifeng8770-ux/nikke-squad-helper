#!/usr/bin/env bash
set -euo pipefail

# 胜利女神双服截图配队助手 · 腾讯云 tx-bj 每日定时热更新脚本
# - 默认单机免 GitHub 直连运行 --source all，同时更新 data/live-events-cn.json 与 data/live-events-global.json；
# - 仍保留可选 GLOBAL_EVENTS_RAW_URL / ROSTER_PATCHES_RAW_URL 覆盖拉取入口（原子落盘，绝不覆盖国服文件）；
# - 服务端 server/live-store.js 按 mtimeMs 自动热加载，全程无需重启 Node。
#
# 推荐 crontab（每天凌晨 04:15 执行）：
#   15 4 * * * /opt/nikke-squad-helper/deploy/txbj-cron-sync.sh >> /var/log/nikke-sync.log 2>&1

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${PROJECT_DIR}"

read_env_var() {
  local key="$1"
  if [[ -f .env ]]; then
    local line
    line="$(grep -E "^${key}=" .env | tail -n 1 || true)"
    if [[ -n "${line}" ]]; then
      local val="${line#${key}=}"
      val="${val%\"}"
      val="${val#\"}"
      val="${val%\'}"
      val="${val#\'}"
      printf '%s' "${val}"
    fi
  fi
}

fetch_json_atomic() {
  local url="$1"
  local target="$2"
  local label="$3"
  local tmp="${target}.tmp.$$"

  if ! command -v curl >/dev/null 2>&1; then
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] 跳过拉取 ${label}：未安装 curl。"
    return 0
  fi

  if curl -fsSL --max-time 20 "${url}" -o "${tmp}"; then
    if node -e "const d=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); if(!d||typeof d!=='object'||Array.isArray(d)) process.exit(1);" "${tmp}" 2>/dev/null; then
      mv -f "${tmp}" "${target}"
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] 已原子更新 ${label} -> ${target}"
    else
      rm -f "${tmp}"
      echo "[$(date '+%Y-%m-%d %H:%M:%S')] 警告：${label} 返回内容非合法 JSON 对象，已保留旧文件。" >&2
    fi
  else
    rm -f "${tmp}"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] 警告：拉取 ${label} 失败，已保留旧文件。" >&2
  fi
}

echo "[$(date '+%Y-%m-%d %H:%M:%S')] 开始同步双服热加载情报..."

# 仅读取必要变量，绝不打印任何 Key
ZHIPU_VAL="$(read_env_var ZHIPU_API_KEY)"
if [[ -n "${ZHIPU_VAL}" ]]; then
  export ZHIPU_API_KEY="${ZHIPU_VAL}"
fi

GLOBAL_EVENTS_RAW_URL="${GLOBAL_EVENTS_RAW_URL:-$(read_env_var GLOBAL_EVENTS_RAW_URL)}"
ROSTER_PATCHES_RAW_URL="${ROSTER_PATCHES_RAW_URL:-$(read_env_var ROSTER_PATCHES_RAW_URL)}"

if ! command -v node >/dev/null 2>&1; then
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 错误：未找到 node 可执行文件。" >&2
  exit 1
fi

echo "[$(date '+%Y-%m-%d %H:%M:%S')] [1/4] 单机国内直连同步双服公开情报（--source all）..."
node scripts/sync-live-feeds.mjs --source all

echo "[$(date '+%Y-%m-%d %H:%M:%S')] [2/4] 检查可选远端覆盖拉取（GLOBAL_EVENTS_RAW_URL / ROSTER_PATCHES_RAW_URL）..."
if [[ -n "${GLOBAL_EVENTS_RAW_URL}" ]]; then
  fetch_json_atomic "${GLOBAL_EVENTS_RAW_URL}" "data/live-events-global.json" "live-events-global.json"
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 未配置 GLOBAL_EVENTS_RAW_URL，跳过远端国际服活动拉取。"
fi

if [[ -n "${ROSTER_PATCHES_RAW_URL}" ]]; then
  fetch_json_atomic "${ROSTER_PATCHES_RAW_URL}" "data/roster-patches.json" "roster-patches.json"
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 未配置 ROSTER_PATCHES_RAW_URL，跳过远端角色补丁拉取。"
fi

echo "[$(date '+%Y-%m-%d %H:%M:%S')] [3/4] 执行热加载数据完整性自检..."
node scripts/sync-live-feeds.mjs --check

echo "[$(date '+%Y-%m-%d %H:%M:%S')] [4/4] 检查增量拉取新角色/活动本地素材..."
if [[ -f scripts/fetch-nikke-assets.mjs ]]; then
  node scripts/fetch-nikke-assets.mjs --incremental || echo "[warn] 增量拉图跳过或部分失败，保留现有本地素材"
else
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 未找到 scripts/fetch-nikke-assets.mjs，跳过增量拉图。"
fi

echo "[$(date '+%Y-%m-%d %H:%M:%S')] 同步流程结束（Node 服务按 mtimeMs 自动热生效，无需重启）。"
