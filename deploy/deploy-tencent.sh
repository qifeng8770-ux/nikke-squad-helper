#!/usr/bin/env bash
set -euo pipefail

# 胜利女神双服截图配队助手 · 腾讯云一键构建部署脚本
# 用法：bash deploy/deploy-tencent.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
cd "${PROJECT_DIR}"

echo "==> [1/5] 检查运行环境..."
if ! command -v docker >/dev/null 2>&1; then
  echo "错误：未检测到 docker，请先安装 Docker（腾讯云轻量应用服务器可直接选用 Docker 镜像）。" >&2
  exit 1
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE_CMD=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE_CMD=(docker-compose)
else
  echo "错误：未检测到 docker compose 或 docker-compose。" >&2
  exit 1
fi

if [[ -d .git ]] && command -v git >/dev/null 2>&1; then
  echo "==> [2/5] 拉取最新代码..."
  git pull --ff-only || echo "提示：git pull 跳过（当前工作区有本地改动或未配置上游分支）。"
else
  echo "==> [2/5] 跳过 git pull（非 Git 仓库模式）。"
fi

echo "==> [3/5] 检查 .env 配置文件..."
if [[ ! -f .env ]]; then
  cp .env.example .env
  echo "已从 .env.example 生成 .env。如需开启服务端默认免费识图，请编辑 .env 填入 ZHIPU_API_KEY。"
fi

PORT_VAL="$(grep -E '^PORT=' .env | tail -n 1 | cut -d '=' -f 2 | tr -d '[:space:]' || true)"
PORT_VAL="${PORT_VAL:-3880}"

echo "==> [4/5] 构建并启动 Docker 容器..."
"${COMPOSE_CMD[@]}" up -d --build --remove-orphans

echo "==> [5/5] 等待服务健康检查通过（http://127.0.0.1:${PORT_VAL}/api/health）..."
for i in $(seq 1 20); do
  if curl -fsS "http://127.0.0.1:${PORT_VAL}/api/health" >/dev/null 2>&1; then
    echo "部署成功！服务已在线："
    echo "  本机地址：http://127.0.0.1:${PORT_VAL}"
    echo "  健康状态：$(curl -fsS "http://127.0.0.1:${PORT_VAL}/api/health")"
    echo "提示：如需绑定域名与 HTTPS，请将 deploy/nginx-nikke.conf 复制到 /etc/nginx/conf.d/ 并执行 nginx -s reload。"
    exit 0
  fi
  sleep 1
done

echo "警告：服务在 20 秒内未通过健康检查，请执行以下命令排查日志：" >&2
echo "  ${COMPOSE_CMD[*]} logs --tail=100" >&2
exit 1
