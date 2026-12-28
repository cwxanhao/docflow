# DocFlow — 在线文档与流式输出全栈服务

在线文档编辑与流式摘要的全栈项目：**React SPA → Node BFF → MySQL / Redis**，并提供 Go 聚合服务。

## 技术栈

- **前端**：React 19、TypeScript、Vite、Zustand、React Router、axios
- **后端**：Node.js、Express、MySQL（mysql2）、Redis（ioredis）、JWT、pino
- **Go 服务**：net/http、Gin

## 功能

- **文档编辑** `/docs`：分组 / 段落拖拽排序、目录大纲、格式工具条、自动保存；保存携带 `baseVersion`，版本冲突时返回 409 并重新加载最新数据。
- **工作台** `/workspace`：聚合文档概览与最近更新，展示模板列表，并支持 AI 文档摘要（SSE 流式输出）。
- **服务治理**：JWT 鉴权、限流、熔断与缓存降级。
- **Go 服务**：聚合接口的 net/http、Gin 及精简重写实现。

## 快速开始

环境：Node.js 22+（Vite 8 要求 ≥20.19 或 ≥22.12）、MySQL（库名 `docflow`，默认 `root` 空密码）、Redis（默认 `127.0.0.1:6379`，可选）。

```bash
# 前端
npm install
npm run dev           # http://localhost:5173

# Node BFF
cd server
npm install
cp .env.example .env
npm run dev           # http://localhost:3000

# Go 服务（按需，需先启动 Node BFF）
cd server-go && go run .          # :3004
cd server-gin && go run .         # :3002
cd server-rewrite && go run .     # :3003
```

登录账号：`admin` / `123456`。

### 数据库

```sql
CREATE DATABASE IF NOT EXISTS docflow DEFAULT CHARSET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

表结构由 BFF 启动时自动创建；导入初始文档：

```bash
cd server
node scripts/import-docs.js
node scripts/import-doc-items.js
```

### 数据文件

`src/data/notes.json` 是默认数据文件；本机可在 `src/data/notes.local.json` 放置自己的数据覆盖（不提交到 git）。

## 主要接口

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/login` | 登录，返回 JWT |
| GET | `/api/docs` | 获取文档 |
| GET | `/api/docs/toc` | 获取目录 |
| GET | `/api/docs/items?page=&pageSize=` | 分页获取段落 |
| PUT | `/api/docs/save` | 保存文档，版本冲突返回 409 |
| GET | `/api/stream` | SSE 流式输出（AI 文档摘要） |
| GET | `/api/workspace` | 工作台聚合接口 |
| GET | `/api/templates` | 模板列表 |

## 目录结构

```text
src/             React 前端
server/          Node BFF
server-go/       Go 服务（net/http）
server-gin/      Go 服务（Gin）
server-rewrite/  Go 服务（精简重写版）
```
