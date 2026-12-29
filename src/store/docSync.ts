import { useDocStore } from './docStore'
import type { DocGroup, DocumentState } from './documentStore'

const BASE_URL = 'http://localhost:3000'
let serverVersion = 0;

let inFlight = false

const MIN_SAVING_MS = 800
const SAVED_RESULT_MS = 2500
const SAVED_FLAG_KEY = 'docflow-save-result-at'

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
let savedTimer: ReturnType<typeof setTimeout> | undefined

function clearSavedFlag() {
  try {
    sessionStorage.removeItem(SAVED_FLAG_KEY)
  } catch {
    // 某些浏览器环境禁用 sessionStorage，忽略即可
  }
}

/** 展示“已保存”结果，停留一会儿后自动收起保存栏 */
function showSavedResult() {
  useDocStore.setState({ syncState: 'saved', syncError: '' })
  if (savedTimer) clearTimeout(savedTimer)
  savedTimer = setTimeout(() => {
    savedTimer = undefined
    clearSavedFlag()
    if (useDocStore.getState().syncState === 'saved') {
      useDocStore.setState({ syncState: 'idle', syncError: '' })
    }
  }, SAVED_RESULT_MS)
}

/** 本地保存写文件后 Vite 会热更新刷新页面，刷新后凭 sessionStorage 标记补上“已保存”提示 */
export function restoreSavedResult() {
  let savedAt = 0
  try {
    savedAt = Number(sessionStorage.getItem(SAVED_FLAG_KEY) || 0)
  } catch {
    return
  }
  if (!savedAt) return
  clearSavedFlag()
  if (Date.now() - savedAt > 10000) return
  showSavedResult()
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isDocGroupArray(value: unknown): value is DocGroup[] {
  return (
    Array.isArray(value) &&
    value.every(
      (group) =>
        isRecord(group) &&
        typeof group.id === 'string' &&
        typeof group.title === 'string' &&
        Array.isArray(group.blocks) &&
        group.blocks.every(
          (block) =>
            isRecord(block) &&
            typeof block.id === 'string' &&
            typeof block.title === 'string' &&
            typeof block.html === 'string'
        )
    )
  )
}

function snapshot(state: DocumentState) {
  return JSON.stringify({ title: state.title, groups: state.groups })
}

/** 文档内容变化时把同步状态重置为待保存 */
export function startDocSync() {
  return useDocStore.subscribe((state, previous) => {
    if (!inFlight && (state.title !== previous.title || state.groups !== previous.groups)) {
      useDocStore.setState({ syncState: 'pending', syncError: '' })
    }
  })
}

async function saveNow() {
  if (inFlight) return
  inFlight = true
  useDocStore.setState({ syncState: 'saving', syncError: '' })
  try {
    // 至少展示一段时间的“正在保存”，避免请求太快导致状态一闪而过
    await wait(MIN_SAVING_MS)
    const state = useDocStore.getState()
    const payload = snapshot(state)
    const res = await fetch(BASE_URL + '/api/docs/save', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({title: state.title, groups: state.groups, baseVersion: serverVersion}),
    })
    const data = (await res.json().catch(() => null)) as { code?: number; data?: {version?: number };message?: string } | null
    if (res.status === 409) {
        await loadFromServer();
        throw new Error('版本冲突，已拉取服务端最新数据，请重试保存')
    }
    if(!res.ok || data?.code !== 0) throw new Error(data?.message || `HTTP ${res.status}`)
    serverVersion = data?.data?.version ?? serverVersion;
    const changedDuringSave = snapshot(useDocStore.getState()) !== payload;
    if (changedDuringSave) {
      useDocStore.setState({ syncState: 'pending', syncError: '' })
    } else {
      showSavedResult()
    }
  } catch (error) {
    useDocStore.setState({
      syncState: 'error',
      syncError: error instanceof Error ? error.message : String(error),
    })
  } finally {
    inFlight = false
  }
}

export async function loadFromServer(): Promise<boolean> {
    try {
        const res = await fetch(BASE_URL + '/api/docs');
        if (!res.ok) return false;
        const body = await res.json() as {
            data?: { title?: string;groups?: unknown[];version?: number}
        }
        const data = body?.data;
        if (!data || !isDocGroupArray(data.groups)) return false;
        serverVersion = data.version ?? 0;
        useDocStore.setState({
          title: data.title,
          groups: data.groups,
        })
        // 拉取服务端数据不算用户改动，重置为“无待保存”
        useDocStore.setState({ syncState: 'idle', syncError: '' })
        return true;
    } catch (error) {
       return false;
    }
}

/** 供文档页手动保存到服务端 */
export function syncNow() {
  void saveNow()
}

/** 本地数据模式：把当前文档内容写回 src/data/notes.local.json */
export async function saveLocalNotes() {
  if (inFlight) return
  inFlight = true
  useDocStore.setState({ syncState: 'saving', syncError: '' })
  try {
    // 至少展示一段时间的“正在保存”，避免请求太快导致状态一闪而过
    await wait(MIN_SAVING_MS)
    const state = useDocStore.getState()
    const payload = snapshot(state)
    // 写文件会触发 Vite 热更新刷新页面，先打标记，刷新后还能展示“已保存”
    try {
      sessionStorage.setItem(SAVED_FLAG_KEY, String(Date.now()))
    } catch {
      // 忽略无 sessionStorage 的环境
    }
    const res = await fetch(BASE_URL + '/api/local-notes', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: state.title, groups: state.groups }),
    })
    const data = (await res.json().catch(() => null)) as { code?: number; message?: string } | null
    if (!res.ok || data?.code !== 0) throw new Error(data?.message || `HTTP ${res.status}`)
    const changedDuringSave = snapshot(useDocStore.getState()) !== payload
    if (changedDuringSave) {
      clearSavedFlag()
      useDocStore.setState({ syncState: 'pending', syncError: '' })
    } else {
      showSavedResult()
    }
  } catch (error) {
    clearSavedFlag()
    useDocStore.setState({
      syncState: 'error',
      syncError: error instanceof Error ? error.message : String(error),
    })
  } finally {
    inFlight = false
  }
}
