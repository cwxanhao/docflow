---
name: verify
description: 验证 DocFlow 改动是否合格。适用于修改前端（src/）、Node BFF（server/）、Go 服务或任何 JSON 数据文件之后，在收尾或提交前运行。按改动范围执行 lint、构建、语法检查、数据校验和接口冒烟，并检查工作区不该出现的文件。
---

# 改动验证流程

按实际改动的范围选择性执行下面的步骤，不要无脑跑全量；但只要改了对应目录，就把该步骤跑完并把结果如实汇报。

## 1. 先确认改动范围

```bash
git status --short
git diff --name-only
```

根据变更文件决定要跑哪些检查。注意 `.gitignore` 忽略的私有文件（`src/local/`、`server/local/`、`src/data/*.json` 中除 `notes.json` 外的文件、`.env`、`dist/`、`server/logs/`）本来就不应提交，检查 `git status` 时不要误把 `dist/`、日志或私有数据加进来。

## 2. 前端改动（`src/`、`package.json`、`vite.config.ts`）

```bash
npm run lint      # oxlint，要求 0 error；现有代码可能有少量 warning，不要新增 error
npm run build     # tsc -b && vite build，必须通过
```

- `npm run build` 已包含 TypeScript 类型检查，不需要另跑 `tsc`。
- 有 `false` 日志/错误直接看报错文件行号修，不要为了让构建过而改无关代码。
- 不要手工编辑 `dist/`。

## 3. JSON 数据文件改动（`src/data/*.json`）

```bash
node -e "JSON.parse(require('fs').readFileSync('src/data/<file>.json','utf8')); console.log('JSON OK')"
```

- 除语法外，对照 `AGENTS.md` 检查该文件的数据结构约束（必填字段、id 唯一、level 取值等）。不要修改你本次任务范围之外的数据文件。

## 4. Node BFF 改动（`server/**/*.js`）

```bash
node --check server/<changed-file>.js
```

- 若 BFF 已在跑，可做接口冒烟：
  ```bash
  curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/api/docs
  ```
- 改了 `server/local/routes/` 下文件或新增本地路由文件时，`node --watch index.js` 不会自动感知新文件，需要重启 BFF 后再验证（可编辑已加载文件触发重启，或重新 `npm run dev`）。
- 需要真实 MySQL / Redis 的接口（`/api/docs`、`/api/docs/save`）如果环境没起会失败，要如实说明是环境问题，不要改业务逻辑迁就。

## 5. Go 服务改动（`server-go/`、`server-gin/`、`server-rewrite/`）

```bash
cd server-go && go build ./... && go vet ./...
```

- 改哪个目录就进哪个目录执行；三个服务是独立 module，互不影响。
- 需要跑起来验证时先确认 Node BFF（`:3000`）已启动，注意端口分别是 `:3004`、`:3002`、`:3003`。

## 6. 收尾

- 再跑一次 `git status --short`，确认没有误改/误提交被忽略的私有文件、构建产物或日志。
- 汇报结果时写清楚：跑了哪些命令、哪些通过、哪些失败（失败原因与是否与本次改动有关）。**没有实际执行过的检查不要声称通过。**
- 除非用户明确要求，不要主动 `git commit` 或 `git push`。
