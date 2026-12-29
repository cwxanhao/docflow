import type { StateCreator } from 'zustand'
import defaultContent from '../data/notes.json'

export interface DocBlock {
  id: string
  title: string
  html: string
}

export interface DocGroup {
  id: string
  title: string
  blocks: DocBlock[]
}

export type SyncState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

export interface DocumentState {
  title: string
  groups: DocGroup[]
  syncState: SyncState
  syncError: string
  renameDoc: (title: string) => void
  addGroup: () => void
  renameGroup: (id: string, title: string) => void
  removeGroup: (id: string) => void
  moveGroup: (fromIndex: number, toIndex: number) => void
  addBlock: (groupId: string) => void
  addBlockAt: (groupId: string, index: number, position: 'before' | 'after') => string
  renameBlock: (groupId: string, blockId: string, title: string) => void
  updateBlock: (groupId: string, blockId: string, html: string) => void
  removeBlock: (groupId: string, blockId: string) => void
  moveBlock: (groupId: string, fromIndex: number, toIndex: number) => void
}

const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

// 本地数据覆盖：src/data/*.local.json 存在时优先使用（该文件只在本机，不进 git）；
// 没有时使用 notes.json（仓库默认数据）。
const localModules = import.meta.glob<{ default: { title: string; groups: DocGroup[] } }>(
  '../data/*.local.json',
  { eager: true }
)
const localContent = Object.values(localModules)[0]?.default

export const hasLocalContent = Boolean(localContent)

const defaultTitle = localContent?.title ?? defaultContent.title
const defaultGroups = (localContent?.groups ?? defaultContent.groups) as DocGroup[]

function hashSeed(text: string): number {
  let hash = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0) || 1
}

// 数据文件内容变化时版本号会变，用于作废浏览器里过期的本地缓存
export const dataSeedVersion = hashSeed(JSON.stringify({ title: defaultTitle, groups: defaultGroups }))

function structuredCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

const EMPTY_BLOCK_TITLE = '新段落'
const EMPTY_BLOCK_HTML = '<p>在这里开始编写文档内容……</p>'

export const createDocumentState = (
  title = defaultTitle,
  groups: DocGroup[] = defaultGroups
): StateCreator<DocumentState> => (set) => ({
      title,
      groups: structuredCopy(groups),
      syncState: 'idle',
      syncError: '',

      renameDoc: (title) => set({ title }),

      addGroup: () =>
        set((state) => ({
          groups: [
            ...state.groups,
            { id: uid(), title: '新分组', blocks: [{ id: uid(), title: EMPTY_BLOCK_TITLE, html: EMPTY_BLOCK_HTML }] },
          ],
        })),

      renameGroup: (id, title) =>
        set((state) => ({
          groups: state.groups.map((group) => (group.id === id ? { ...group, title } : group)),
        })),

      removeGroup: (id) =>
        set((state) => ({ groups: state.groups.filter((group) => group.id !== id) })),

      moveGroup: (fromIndex, toIndex) =>
        set((state) => {
          if (
            fromIndex === toIndex ||
            fromIndex < 0 ||
            toIndex < 0 ||
            fromIndex >= state.groups.length ||
            toIndex >= state.groups.length
          ) {
            return state
          }
          const groups = [...state.groups]
          const [moved] = groups.splice(fromIndex, 1)
          groups.splice(toIndex, 0, moved)
          return { groups }
        }),

      addBlock: (groupId) =>
        set((state) => ({
          groups: state.groups.map((group) =>
            group.id === groupId
              ? {
                  ...group,
                  blocks: [
                    ...group.blocks,
                    { id: uid(), title: EMPTY_BLOCK_TITLE, html: EMPTY_BLOCK_HTML },
                  ],
                }
              : group
          ),
        })),

      addBlockAt: (groupId, index, position) => {
        const id = uid()
        set((state) => ({
          groups: state.groups.map((group) => {
            if (group.id !== groupId) return group
            const insertIndex = Math.max(
              0,
              Math.min(group.blocks.length, position === 'before' ? index : index + 1)
            )
            return {
              ...group,
              blocks: [
                ...group.blocks.slice(0, insertIndex),
                { id, title: EMPTY_BLOCK_TITLE, html: EMPTY_BLOCK_HTML },
                ...group.blocks.slice(insertIndex),
              ],
            }
          }),
        }))
        return id
      },

      renameBlock: (groupId, blockId, title) =>
        set((state) => ({
          groups: state.groups.map((group) =>
            group.id === groupId
              ? {
                  ...group,
                  blocks: group.blocks.map((item) =>
                    item.id === blockId ? { ...item, title } : item
                  ),
                }
              : group
          ),
        })),

      updateBlock: (groupId, blockId, html) =>
        set((state) => ({
          groups: state.groups.map((group) =>
            group.id === groupId
              ? {
                  ...group,
                  blocks: group.blocks.map((item) =>
                    item.id === blockId ? { ...item, html } : item
                  ),
                }
              : group
          ),
        })),

      removeBlock: (groupId, blockId) =>
        set((state) => ({
          groups: state.groups.map((group) =>
            group.id === groupId
              ? { ...group, blocks: group.blocks.filter((item) => item.id !== blockId) }
              : group
          ),
        })),

      moveBlock: (groupId, fromIndex, toIndex) =>
        set((state) => ({
          groups: state.groups.map((group) => {
            if (group.id !== groupId) return group
            if (
              fromIndex === toIndex ||
              fromIndex < 0 ||
              toIndex < 0 ||
              fromIndex >= group.blocks.length ||
              toIndex >= group.blocks.length
            ) {
              return group
            }
            const blocks = [...group.blocks]
            const [moved] = blocks.splice(fromIndex, 1)
            blocks.splice(toIndex, 0, moved)
            return { ...group, blocks }
          }),
        })),
})
