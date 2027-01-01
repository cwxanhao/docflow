# AGENTS.md

## 项目概览

- 全栈在线文档项目：**React 19 + TypeScript + Vite 前端（`src/`）→ Node BFF（Express，`server/`，:3000）→ MySQL / Redis**；另有三个独立 Go 聚合服务调用 BFF 的 `/internal/*`：
  - `server-go/`：net/http，端口 3004，含 JWT 鉴权、按 IP 限流、结构化日志、优雅退出、Dockerfile；
  - `server-gin/`：Gin 版，端口 3002；
  - `server-rewrite/`：精简 net/http 重写版，端口 3003。
- 前端依赖：`react`、`react-dom`、`react-router-dom` v6、`zustand` v5、`axios`、`@tanstack/react-query`（已安装但现有代码基本未用）。
- 样式：原生 CSS（`src/index.css` + 页面级 CSS），类名带前缀（`doc-*`、`outline-*`、`lc-*`）。
- 运行环境：Node.js 22+（`package.json` `engines` 要求 `>=20.19.0`）；BFF 为 CommonJS + Express 4、mysql2、ioredis、jsonwebtoken、pino。Go 服务各自独立 `go.mod`。

## 常用命令

```bash
# 前端（根目录）
npm install
npm run dev        # Vite，默认 5173；被占用会递增，BFF CORS 已允许 5173/5174
npm run lint       # oxlint
npm run build      # tsc -b && vite build
npm run preview

# Node BFF
cd server
npm install
npm run dev        # node --watch index.js → http://localhost:3000
node --check <file>

# Go 服务（需先启动 Node BFF）
cd server-go && go run .        # :3004
cd server-gin && go run .       # :3002
cd server-rewrite && go run .   # :3003

# 数据库（MySQL 库名 docflow，BFF 启动时自动建表）
cd server && node scripts/import-docs.js && node scripts/import-doc-items.js
```

- 演示账号：`admin / 123456`。
- 项目没有自动化测试脚本；改动后至少跑 `npm run lint` 和 `npm run build`，JSON 数据用 Node 解析校验。

## 项目 Skills（`.claude/skills/`）

- `verify`：按改动范围执行 lint / build / 语法与数据校验 / 接口冒烟，并检查工作区干净。
- `docs-save-debug`：排查 `/docs` 数据源、本地保存、草稿缓存与保存状态栏问题。

## 目录与文件边界

- `.gitignore` 忽略：`src/local/`、`server/local/`、`src/data/*.json`（仅 `src/data/notes.json` 除外）、`.env`、`server/.env`、`server/logs/`、`dist/`、`*.local`。
- 除非任务明确要求，不要修改或大范围重构 `src/data/notes.local.json`、`src/local/*`、`server/local/*` 里的既有内容；不要把其中的个人数据或 `server/.env` 里的真实 Cookie / Token 写进文档、注释、日志或规则。
- 不要提交 `dist/`、`server/logs/`；不要把调试输出留在生产路由里。

## 源码结构（按页面与模块）

### `/login` 登录页

- `src/pages/LoginPage.tsx`：用户名/密码表单，`http.post('/login')` 成功后写 `localStorage` 的 `token`、`username` 并跳回 `state.from` 或 `/`。
- `src/api/http.ts`：axios 实例，`baseURL = http://localhost:3000/api`；请求拦截自动带 `Authorization: Bearer <token>`；401 清除 token 并提示。

### `/docs` 文档页

- `src/pages/DocsPage.tsx`：从 `useDocStore` 取字段传给 `DocumentEditor`；挂载时调用 `restoreSavedResult()`，服务端模式调用 `loadFromServer()`，并订阅 `startDocSync()`。
- `src/pages/DocumentEditor.tsx`：编辑器外壳，组合侧边栏、格式工具条、分组列表，以及 `syncState / syncError / onSyncNow / syncTarget` 的透传。
- `src/pages/editor/`：`SidebarOutline.tsx`（目录大纲 + 底部保存栏）、`DocGroupSection.tsx`（分组标题与段落列表）、`BlockEditor.tsx`（contentEditable 段落编辑器）、`FormatToolbar.tsx`、`Icon.tsx`、`blockHtml.ts`、`useDragSort.ts`、`useEditorFormat.ts`、`useScrollSpy.ts`。
- `src/pages/DocumentEditor.css`：docs 页面样式（`doc-*`、`outline-*` 等）。
- 状态与同步：`src/store/documentStore.ts`、`src/store/docStore.ts`、`src/store/docSync.ts`；数据源 `src/data/notes.json`（默认）与 `src/data/notes.local.json`（本机优先）。

### `/workspace` 工作台

- `src/pages/WorkspacePage.tsx`：组合下面三个面板。
- `src/components/WorkspacePanel.tsx`：聚合接口（概览 + 最近更新，部分降级）。
- `src/components/TemplatesPanel.tsx`：模板列表（鉴权、限流、熔断 + 降级缓存）。
- `src/components/AiStream.tsx`：SSE 流式摘要（`http://localhost:3000/api/stream?token=...`）。

### `/about` 关于页

- 定义在 `src/App.tsx` 内的 `AboutPage` 组件（只做说明展示）。

### 路由与全局

- `src/App.tsx`：`BrowserRouter`、`Nav`、`RequireAuth`（检查 localStorage `token`）；路由 `/login`、`/docs`、`/workspace`、`/about`，`/` 与未知路径重定向 `/docs`；`src/local/*.tsx` 通过 `import.meta.glob('./local/*.tsx', { eager: true })` 自动挂载（需命名导出 `localRoute = { path, element, hideNav? }`）。
- `src/main.tsx`、`src/index.css`；`src/App.css` 未被任何地方 import。

### Node BFF（`server/`）

- `index.js`：中间件顺序 cors → compression → pino-http → `express.json({limit:'2mb'})` → 挂 `req.traceId` → `/api`、`/internal` 路由 → `server/local/routes/*.js` 自动挂载 → notFound → errorHandler；启动时 try 建表。
- `routes/`：`auth.js`（`POST /login`）、`docs.js`、`stream.js`（SSE）、`workspace.js`、`templates.js`、`internal.js`（`/internal/overview|recent|templates`）。
- `middleware/`：`auth.js`（JWT）、`error.js`（`notFound` / `errorHandler`）、`rateLimit.js`（内存滑动窗口）、`rateLimitRedis.js`（Redis 固定窗口）。
- `lib/`：`db.js`、`redis.js`、`cache.js`、`lock.js`、`circuitBreaker.js`、`fetchWithTimeout.js`、`errors.js`（`CODES` / `appErr`）、`logger.js`、`env.js`。
- `server/local/routes/notes.js`：本机私有路由，`GET/PUT /api/local-notes` 读写 `src/data/notes.local.json`（临时文件 + rename）。

### Go 服务

- `server-go/main.go`（:3004）、`server-gin/main.go`（:3002）、`server-rewrite/main.go`（:3003）：独立 module，调用 BFF `/internal/*`，是同一聚合能力的不同实现对照，不要合并或互相依赖。

## 前端约定

- 组件使用函数组件 + Hooks；props 用 `interface` 声明类型，回调通过 `onXxx` 函数 props 传递（参考 `BlockEditor` 的 `onChange` / `onFocusEditor` / `onBlurEditor`）。
- 导出风格：页面组件 `src/pages/*Page.tsx` 默认导出；`src/pages/editor/*`、`src/components/*` 命名导出；仅类型导入用 `import type`。
- Hooks 在组件顶层调用（oxlint `react/rules-of-hooks` 为 error）；避免在 `useEffect` 中做不必要的同步 `setState`。
- Zustand：组件里用 selector 按字段订阅 `useDocStore((s) => s.title)`，不要在 selector 里返回新对象字面量（必要时用 `useShallow`）；非组件代码用 `getState()` / `setState()` / `subscribe()`；所有 action 用不可变更新（`set((state) => ({ groups: state.groups.map(...) }))`），禁止直接改数组/对象。
- 类型复用 `src/store/documentStore.ts` 导出的 `DocGroup`、`DocBlock`、`DocumentState`、`SyncState`。
- 样式：原生 CSS，页面级文件跟着页面组件 import；类名保持前缀约定（如 `doc-*`、`outline-*`）；动态/一次性样式可继续用 `style={{}}`；全局 `#root` 默认居中的对齐需要页面容器重置。

## docs 数据与保存机制（不变量）

- 双数据源：`documentStore.ts` 用 `import.meta.glob('../data/*.local.json', { eager: true })` 优先读 `notes.local.json`，否则用 `notes.json`；`hasLocalContent` 决定本地模式 / 服务端模式。
- 本地模式草稿：`docStore.ts` 给 `stateCreator` 套 `persist`，key `docflow-local-doc-v1`，`version = dataSeedVersion`（`documentStore.ts` 对 `{ title, groups }` 做 FNV-1a 哈希），`partialize` 只存 `{ title, groups }`；初始化前 `dropStaleLocalSnapshot()` 删除版本不匹配的旧缓存。文件内容变化后旧浏览器快照必须自动作废，不要绕过该机制。
- 保存流程（`docSync.ts`）：
  - 本地模式：点击保存按钮 → `saveLocalNotes()` → `PUT http://localhost:3000/api/local-notes` → `notes.js` 写 `notes.local.json`；写盘后 Vite 热更新刷新页面，刷新后靠 sessionStorage key `docflow-save-result-at` + `restoreSavedResult()` 恢复“已保存”提示。只在点击保存时写文件，不要加自动写盘。
  - 服务端模式：`saveNow()` → `PUT /api/docs/save` 带 `baseVersion`；409 时先 `loadFromServer()` 再抛错重试。
  - 外部修改 `notes.local.json` 会触发 Vite 刷新并显示最新内容（新哈希让旧 localStorage 快照失效），保存栏保持隐藏。
- `SyncState` 状态机（`SidebarOutline.tsx` 依赖）：`idle` = 无待保存（不渲染 `.sidebar-footer`）；`pending` = 内容改动后显示“等待保存”；`saving` 至少展示 `MIN_SAVING_MS = 800ms`；`saved` 展示 `SAVED_RESULT_MS = 2500ms` 后自动回 `idle`（期间隐藏保存按钮）；`error` 显示失败可重试；保存期间又有改动（`changedDuringSave`）回 `pending`；`loadFromServer()` 后重置 `idle`（不算用户改动）。
- `BlockEditor.tsx` 是非受控 `contentEditable`：内部 DOM 由 `blockHtml.ts` 的 `buildBlockHtml` / `readBlockContent` 手动同步；`focusedRef` 为 true 时不回写 `innerHTML`；输入 300ms 防抖、失焦 `flush()`，通过 `onChange(title, html)` 回写 store；`onChange` 在 `DocGroupSection` 同时触发 `onRenameBlock` 与 `onUpdateBlock`；`onPaste` 只插入纯文本，Enter 在标题区按回车把光标移到正文开头。不要改成直接受控渲染内部 HTML。

## 后端约定

- 统一响应 `{ code, message, traceId, data }`；成功 `code: 0`；错误用 `lib/errors.js` 的 `appErr` + `middleware/error.js` 的 `errorHandler`，或显式 `res.status(...).json({ code: 非0, message, traceId, data: null })`。
- `traceId`：`pino-http` 的 `genReqId` 从 `x-request-id` 透传或生成 uuid，写入响应头 `x-request-id` 并挂 `req.traceId`；新接口响应应带 `traceId`。
- 中间件顺序与现有治理机制不要破坏：读文档缓存（TTL 抖动、空值缓存、single-flight、ETag / `Cache-Control: private, no-cache`、写失效）；`PUT /api/docs/save` 用 `rateLimitRedis` + 分布式锁 + 事务内 `SELECT ... FOR UPDATE` 校验版本（409）；`/api/workspace` 用 `Promise.allSettled` 部分降级；`/api/templates` 带鉴权、限流、熔断、LRU 降级；`GET /api/stream` SSE 15s 心跳、断开中止上游、token 走 query。
- 修改路由前先复用 `server/lib/` 现有工具（`cache`、`lock`、`circuitBreaker`、`fetchWithTimeout`、`errors`、`logger` 等）。
- `server/local/routes/*.js` 本机私有、启动时自动挂载到 `/api`；新增/重命名文件后需重启 BFF（`node --watch index.js` 只监听已加载模块，可编辑已加载文件触发或手动重启）；`notes.js` 的 `GET/PUT /api/local-notes` 不要破坏。
- Go 服务用 `gofmt`；改完跑 `go build ./...` / `go vet ./...`；保留 JWT 鉴权、按 IP 限流、结构化日志、优雅退出与统一 JSON 响应。

## 验证清单

1. 前端改动：`npm run lint` 且 `npm run build` 通过。
2. 改 BFF：`node --check`，必要时 `curl http://localhost:3000/api/...`（新增本地路由需重启 BFF）。
3. 改 Go：`go build ./...` / `go vet ./...`。
4. 涉及 docs 保存流程时手工确认：初始无保存栏 → 编辑出现“等待保存” → 点击保存后“正在保存”≥0.8s → “已保存”约 2.5s 后收起 → 刷新仍显示已保存内容；外部改 `notes.local.json` 后页面刷新为最新。
