# 오픈런 클럽 서버 (외부 패키지 없음)
FROM node:24-alpine
WORKDIR /app
COPY . .
ENV NODE_ENV=production PORT=8787 DATA_DIR=/data
RUN mkdir -p /data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:8787/healthz || exit 1
CMD ["node","server/server.js"]
