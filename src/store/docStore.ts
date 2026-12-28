import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { createDocumentState, hasLocalContent, type DocumentState } from './documentStore'

const stateCreator = createDocumentState()

// 本地数据模式（存在 *.local.json）下改动保存在浏览器本地；
// 否则以服务端文档为准，由 docSync 负责加载与保存。
export const useDocStore = hasLocalContent
  ? create<DocumentState>()(
      persist(stateCreator, {
        name: 'docflow-local-doc-v1',
        partialize: ({ title, groups }) => ({ title, groups }),
      })
    )
  : create<DocumentState>()(stateCreator)
