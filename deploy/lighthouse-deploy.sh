#!/usr/bin/env bash
set -euo pipefail

# Snowball Battle (雪球大作战) 一键部署脚本 — 适配腾讯云轻量应用服务器 (Lighthouse)
# 用法:
#   chmod +x deploy/lighthouse-deploy.sh
#   sudo PORT=8080 ./deploy/lighthouse-deploy.sh

APP_NAME="snowball-battle"
APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-8080}"
HOST="${HOST:-0.0.0.0}"

echo "==> [Snowball Battle] Deploying from ${APP_DIR} on ${HOST}:${PORT}"

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: 未检测到 Node.js，请先安装 Node.js 18+ (例如: curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt-get install -y nodejs)"
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "${NODE_MAJOR}" -lt 18 ]; then
  echo "ERROR: Node.js 版本过低 ($(node -v))，请升级至 Node.js 18+"
  exit 1
fi

if [ ! -f "${APP_DIR}/dist/index.html" ]; then
  echo "==> 未检测到 dist/index.html，尝试执行构建..."
  if [ ! -d "${APP_DIR}/node_modules" ]; then
    (cd "${APP_DIR}" && npm ci)
  fi
  (cd "${APP_DIR}" && npm run build)
fi

if command -v systemctl >/dev/null 2>&1 && [ "$(id -u)" -eq 0 ]; then
  NODE_BIN="$(command -v node)"
  UNIT_PATH="/etc/systemd/system/${APP_NAME}.service"
  cat > "${UNIT_PATH}" <<EOF
[Unit]
Description=Snowball Battle Multiplayer Server (HTTP + WebSocket)
After=network.target

[Service]
Type=simple
WorkingDirectory=${APP_DIR}
Environment=NODE_ENV=production
Environment=HOST=${HOST}
Environment=PORT=${PORT}
ExecStart=${NODE_BIN} ${APP_DIR}/server/index.js
Restart=always
RestartSec=2

[Install]
WantedBy=multi-user.target
EOF
  systemctl daemon-reload
  systemctl enable "${APP_NAME}"
  systemctl restart "${APP_NAME}"
  echo "==> systemd 服务已启动: systemctl status ${APP_NAME}"
else
  echo "==> 使用 nohup 后台启动..."
  pkill -f "server/index.js" >/dev/null 2>&1 || true
  nohup env HOST="${HOST}" PORT="${PORT}" node "${APP_DIR}/server/index.js" > "/tmp/${APP_NAME}.log" 2>&1 &
  echo "==> 日志文件: /tmp/${APP_NAME}.log"
fi

sleep 1
echo "==> 健康检查:"
curl -fsS "http://127.0.0.1:${PORT}/healthz" || echo "(请稍等片刻后重试 curl http://127.0.0.1:${PORT}/healthz)"
echo ""
echo "==> 别忘了在腾讯云轻量控制台【防火墙】放行 TCP ${PORT} (以及 Nginx 80/443)!"
