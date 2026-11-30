# QuotaVault

轻量级、懂账单日的多账号凭证与配额管家（Excel 替代品）。

**技术栈：** React + Tailwind CSS + Prisma + SQLite  
**主题：** Future WorldMan pack，默认 **Light Moe Girl** (`light-moe-girl`)

## 端口（base 745）

| 环境 | Backend | Web |
|------|---------|-----|
| Dev | **2745** | **4745** |
| Deploy | **6745** | **8745** |

## 快速开始

```bash
cp .env.example .env
pnpm install
pnpm db:push
pnpm db:seed
pnpm dev
```

- Web: http://127.0.0.1:4745  
- API: http://127.0.0.1:2745  
- 默认账号：`admin` / `admin#changeme`

## Docker

```bash
pnpm -C web build
docker compose -f docker/docker-compose.yml up -d --build
```

- API / SPA（backend 静态）：http://host:6745  
- Nginx Web：http://host:8745（`/api` 反代到 backend）

数据卷：`/data/quotavault.db`

## MVP 能力

- 多用户 Session 鉴权 + Admin 初始化
- 凭证 AES-256-GCM 加密，脱敏一键复制
- 账单日动态周期（含 31 号跨小月）+ 紧迫度排序 +「建议优先使用」
- 看板 **卡片 / 列表** 视图切换；列表列可排序
- 语言 / 主题图标切换器（中英 · Future 色板）
- 个人 API Token → `/api/v1/accounts` · `/route` · `/usage`

## 环境变量

| 变量 | 说明 |
|------|------|
| `DATABASE_URL` | SQLite，如 `file:../data/quotavault.db` |
| `ENCRYPTION_KEY` | 64 位 hex（`openssl rand -hex 32`） |
| `ADMIN_PASSWORD` | 首次 admin 密码 |
| `PORT` | 默认开发 `2745`，部署 `6745` |
