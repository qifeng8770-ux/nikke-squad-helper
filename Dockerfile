FROM node:22-slim

WORKDIR /app

# 仅安装生产依赖（含 sharp 预编译原生二进制）
COPY package.json package-lock.json* ./
RUN npm install --omit=dev --no-audit --no-fund

# 复制运行所需服务端、共享数据引擎、热加载数据与静态前端
COPY server ./server
COPY shared ./shared
COPY data ./data
COPY web ./web
COPY scripts ./scripts

ENV NODE_ENV=production \
    PORT=3880

EXPOSE 3880

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3880) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.js"]
