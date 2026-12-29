import { useEffect } from 'react'
import DocumentEditor from './DocumentEditor'
import { useDocStore } from '../store/docStore'
import { hasLocalContent } from '../store/documentStore'
import { loadFromServer, restoreSavedResult, saveLocalNotes, startDocSync, syncNow } from '../store/docSync'

export default function DocsPage() {
  const title = useDocStore((state) => state.title)
  const groups = useDocStore((state) => state.groups)
  const renameDoc = useDocStore((state) => state.renameDoc)
  const addGroup = useDocStore((state) => state.addGroup)
  const addBlock = useDocStore((state) => state.addBlock)
  const addBlockAt = useDocStore((state) => state.addBlockAt)
  const renameGroup = useDocStore((state) => state.renameGroup)
  const removeGroup = useDocStore((state) => state.removeGroup)
  const moveGroup = useDocStore((state) => state.moveGroup)
  const moveBlock = useDocStore((state) => state.moveBlock)
  const renameBlock = useDocStore((state) => state.renameBlock)
  const updateBlock = useDocStore((state) => state.updateBlock)
  const removeBlock = useDocStore((state) => state.removeBlock)
  const syncState = useDocStore((state) => state.syncState)
  const syncError = useDocStore((state) => state.syncError)

  useEffect(() => {
    restoreSavedResult()
    if (!hasLocalContent) void loadFromServer()
    return startDocSync()
  }, [])

  return (
    <DocumentEditor
      title={title}
      groups={groups}
      renameDoc={renameDoc}
      addGroup={addGroup}
      addBlock={addBlock}
      addBlockAt={addBlockAt}
      renameGroup={renameGroup}
      removeGroup={removeGroup}
      moveGroup={moveGroup}
      moveBlock={moveBlock}
      renameBlock={renameBlock}
      updateBlock={updateBlock}
      removeBlock={removeBlock}
      syncState={syncState}
      syncError={syncError}
      onSyncNow={hasLocalContent ? saveLocalNotes : syncNow}
      syncTarget={hasLocalContent ? '本地 notes.local.json' : '服务端'}
    />
  )
}
