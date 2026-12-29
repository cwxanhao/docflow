import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  createDocumentState,
  dataSeedVersion,
  hasLocalContent,
  type DocumentState,
} from './documentStore'

const stateCreator = createDocumentState()

const PERSIST_KEY = 'docflow-local-doc-v1'

// 本地数据模式（存在 *.local.json）下改动保存在浏览器本地；
// 但只认与当前 notes.local.json 内容一致的缓存：文件更新后旧缓存直接作废，
// 否则浏览器里的旧快照会盖掉新的本地数据。
function dropStaleLocalSnapshot() {
  if (typeof localStorage === 'undefined') return
  try {
    const raw = localStorage.getItem(PERSIST_KEY)
    if (!raw) return
    const saved = JSON.parse(raw) as { version?: number } | null
    if (!saved || saved.version !== dataSeedVersion) localStorage.removeItem(PERSIST_KEY)
  } catch {
    localStorage.removeItem(PERSIST_KEY)
  }
}

if (hasLocalContent) dropStaleLocalSnapshot()

// 否则以服务端文档为准，由 docSync 负责加载与保存。
export const useDocStore = hasLocalContent
  ? create<DocumentState>()(
      persist(stateCreator, {
        name: PERSIST_KEY,
        version: dataSeedVersion,
        partialize: ({ title, groups }) => ({ title, groups }),
      })
    )
  : create<DocumentState>()(stateCreator)
