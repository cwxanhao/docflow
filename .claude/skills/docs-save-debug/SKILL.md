---
name: docs-save-debug
description: 排查 DocFlow 的 /docs 文档页数据源、本地保存、草稿缓存或保存状态栏问题。适用于页面显示的不是 notes.local.json 最新内容、点击保存没反应/提示一闪而过、保存后未写回 notes.local.json、保存栏一直显示或消失异常等场景。
---

# /docs 数据与保存问题排查

## 相关文件

- `src/store/documentStore.ts`：`hasLocalContent`、`dataSeedVersion`（FNV-1a 哈希）、`createDocumentState`
- `src/store/docStore.ts`：`useDocStore`、`PERSIST_KEY = 'docflow-local-doc-v1'`、`dropStaleLocalSnapshot()`
- `src/store/docSync.ts`：`startDocSync()`（`pending`）、`loadFromServer()`、`saveNow()`（服务端）、`saveLocalNotes()`（本地）、`showSavedResult()`、`restoreSavedResult()`、`MIN_SAVING_MS = 800`、`SAVED_RESULT_MS = 2500`
- `src/pages/DocsPage.tsx`：挂载时 `restoreSavedResult()`、`loadFromServer()`、`startDocSync()`；`syncTarget` 文案
- `src/pages/editor/SidebarOutline.tsx`：仅当 `syncState !== 'idle'` 时渲染 `.sidebar-footer`
- `src/data/notes.local.json`（本机优先，被忽略）、`src/data/notes.json`（默认）
- `server/local/routes/notes.js`：`GET/PUT /api/local-notes`（本机私有路由）

## 排查顺序

### 1. 确认当前运行模式与数据源

- 是否存在 `src/data/notes.local.json`：存在时为本地模式（`hasLocalContent === true`），否则走服务端模式（`notes.json` + `GET /api/docs`）。
- 本地模式不需要加载服务端文档；`DocsPage` 挂载时不会调用 `loadFromServer()`。
- 确认前端页面连的是哪个 Vite 端口（5173 或 5174，被占用会递增），避免看了旧端口的页面。
- 检查 `notes.local.json` 自身是否是合法 JSON：`node -e "JSON.parse(require('fs').readFileSync('src/data/notes.local.json','utf8'))"`。

### 2. 页面不是最新文件内容

本地模式有两层数据：

1. `import.meta.glob('../data/*.local.json')` 导入的 `notes.local.json`（构建/启动时读取）
2. 浏览器 `localStorage['docflow-local-doc-v1']` 里的草稿（`zustand/persist`，`{ state: { title, groups }, version }`）

正常逻辑：

- 页面加载时 `dropStaleLocalSnapshot()` 比较缓存里的 `version` 与当前文件算出的 `dataSeedVersion`；不一致就删除旧缓存 → 用文件内容；
- 文件未变时刷新会恢复浏览器草稿（这是预期行为）；
- 外部改文件后 Vite 监听 JSON 变化并刷新页面；新哈希使旧快照失效。

排查点：

- 看 `localStorage.getItem('docflow-local-doc-v1')` 的 `version` 是否与当前文件哈希一致；如果怀疑缓存问题，清掉该 key 再刷新。
- 是否修改了 `notes.local.json` 但 Vite 没有触发刷新/重启开发服务器。
- 不要为了“看起来是最新”直接删掉哈希版本逻辑，那是防止旧缓存盖新文件的机制。

### 3. 保存栏（`.sidebar-footer`）显示不对

`SyncState` 语义：

| 状态 | 页面表现 | 何时进入 |
|---|---|---|
| `idle` | 不渲染 `.sidebar-footer` | 初始值、保存成功后、`loadFromServer()` 后、`saved` 展示结束后 |
| `pending` | “等待保存” + 保存按钮 | 内容变化（`startDocSync` 订阅回调） |
| `saving` | “正在保存到…” + 禁用按钮 | 点击保存，`inFlight = true`，至少持续 `MIN_SAVING_MS`（800ms） |
| `saved` | “已保存到…”（无按钮） | 保存成功，保持 `SAVED_RESULT_MS`（2500ms）后自动回 `idle` |
| `error` | “保存失败：原因” + 可重试按钮 | 请求/校验失败 |

排查点：

- 编辑内容后仍不出现保存栏：确认 `DocsPage` 的 `startDocSync()` 已被订阅、组件仍挂载、`inFlight` 是否卡在 `true`（异常路径没有走到 `finally`）。
- 保存栏一直不消失：看状态是否停在 `pending`（`changedDuringSave` 为真，说明保存期间内容又变了）或 `error`；`saved` 的定时器只会把 `syncState === 'saved'` 改回 `idle`。
- 保存成功后“已保存”一闪而过：本地保存写盘会让 Vite 刷新页面，刷新后依靠 `sessionStorage['docflow-save-result-at']` 和 `restoreSavedResult()` 恢复提示；检查 key 是否被提前清除、`DocsPage` 挂载时是否调用了 `restoreSavedResult()`。
- 保存成功后页面刷新属于预期（文件变化触发），不要当作 bug。

### 4. 点击保存没有写入文件（本地模式）

链路：点击按钮 → `saveLocalNotes()` → `PUT http://localhost:3000/api/local-notes` → `server/local/routes/notes.js` 校验 `{ title, groups }` → 写 `.notes.local.json.tmp` 再 `rename` 成 `notes.local.json` → Vite 刷新。

排查点：

- BFF 是否在 `http://localhost:3000` 运行：`lsof -i :3000 -sTCP:LISTEN` 或 `curl -s http://localhost:3000/api/local-notes`（应返回 `code: 0` 与 `data.title/groups`）。
- 报 404：`server/local/routes/notes.js` 是启动时扫描挂载的，**新增/重命名本地路由后必须重启 BFF**（`node --watch index.js` 只监听已加载文件）。
- 报 400：请求体 `{ title, groups }` 不符合校验（`title` 为字符串、每个 group 含 `id/title/blocks`、每个 block 含 `id/title/html`）。
- 报 500：看 BFF 控制台/`server/logs/app.log` 的写文件错误（权限、目录、rename 失败）。
- 保存期间继续编辑会得到 `pending`（`changedDuringSave`），此时文件保存的是点击时快照，需再次保存。

### 5. 服务端模式（没有 `notes.local.json`）异常

- 加载：`GET http://localhost:3000/api/docs` → `loadFromServer()` 校验 `data.groups` 结构后 `useDocStore.setState`；加载失败会回退 `notes.json` 初始数据。
- 保存：`PUT /api/docs/save` 携带 `baseVersion`；HTTP 409 表示版本冲突，代码会先 `loadFromServer()` 再抛错提示重试，这是预期行为。
- 确认 `token` 是否在 `localStorage`（写接口限流/鉴权依赖）；跨域只允许 `http://localhost:5173`、`http://localhost:5174`（`server/config.js`）。

## 只读原则

- 排查期间不要随意改写 `src/data/notes.local.json`；如需验证写回，记录原内容或操作后恢复，并在结束时校验文件内容仍合法。
- 修改保存相关代码后，按 `verify` skill 跑 `npm run lint` 与 `npm run build`。
