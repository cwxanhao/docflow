import { Icon } from './Icon'
import type { DragController } from './useDragSort'
import type { DocGroup, SyncState } from '../../store/documentStore'

interface SidebarOutlineProps {
  groups: DocGroup[]
  collapsed: Record<string, boolean>
  activeBlockId: string | null
  activeGroupId: string | null
  onToggleGroup: (id: string) => void
  onRenameGroup: (id: string, title: string) => void
  onRemoveGroup: (id: string, title: string) => void
  onGoToBlock: (groupId: string, blockId: string) => void
  onAddGroup: () => void
  onCollapse: () => void
  syncState?: SyncState
  syncError?: string
  onSyncNow?: () => void
  syncTarget?: string
  drag: DragController
}

export function SidebarOutline({
  groups,
  collapsed,
  activeBlockId,
  activeGroupId,
  onToggleGroup,
  onRenameGroup,
  onRemoveGroup,
  onGoToBlock,
  onAddGroup,
  onCollapse,
  syncState,
  syncError,
  onSyncNow,
  syncTarget = '服务端',
  drag,
}: SidebarOutlineProps) {
  return (
    <aside className="doc-sidebar">
      <div className="sidebar-heading">
        <span>目录</span>
        <div className="sidebar-heading-actions">
          <button className="icon-btn small" title="收起侧边栏" aria-label="收起侧边栏" onClick={onCollapse}>
            <Icon name="sidebar" size={15} />
          </button>
          <button className="icon-btn small" title="新增分组" aria-label="新增分组" onClick={onAddGroup}>
            <Icon name="plus" size={15} />
          </button>
        </div>
      </div>

      <div className="sidebar-scroll">
        {groups.map((group, groupIndex) => {
          const groupCollapsed = collapsed[group.id] ?? groupIndex > 0
          return (
            <div key={group.id}>
              <div
                className={`outline-group${activeGroupId === group.id ? ' active' : ''}${drag.hintClass(`group-${group.id}`)}`}
                draggable
                onDragStart={(event) => drag.onDragStart(event, { type: 'group', index: groupIndex })}
                onDragOver={(event) => drag.onGroupDragOver(event, group.id)}
                onDrop={(event) => drag.onDropGroup(event, groupIndex)}
                onDragEnd={drag.endDrag}
              >
                <button
                  className="outline-caret"
                  style={{ transform: groupCollapsed ? 'rotate(0deg)' : 'rotate(90deg)' }}
                  onClick={() => onToggleGroup(group.id)}
                >
                  <Icon name="chevron" size={12} />
                </button>
                <input
                  className="outline-input group-input"
                  value={group.title}
                  onChange={(event) => onRenameGroup(group.id, event.target.value)}
                  aria-label="分组名称"
                />
                <button
                  className="outline-action"
                  title="删除分组"
                  onClick={() => onRemoveGroup(group.id, group.title)}
                >
                  <Icon name="trash" size={13} />
                </button>
              </div>

              {!groupCollapsed &&
                group.blocks.map((item, blockIndex) => (
                  <div
                    key={item.id}
                    className={`outline-block${activeBlockId === item.id ? ' active' : ''}${drag.hintClass(`block-${item.id}`)}`}
                    draggable
                    onDragStart={(event) =>
                      drag.onDragStart(event, {
                        type: 'block',
                        groupId: group.id,
                        index: blockIndex,
                      })
                    }
                    onDragOver={(event) => drag.onBlockDragOver(event, item.id)}
                    onDrop={(event) => drag.onDropBlock(event, group.id, blockIndex)}
                    onDragEnd={drag.endDrag}
                  >
                    <span className="outline-dot" />
                    <button className="outline-block-text" onClick={() => onGoToBlock(group.id, item.id)}>
                      {item.title || '未命名段落'}
                    </button>
                  </div>
                ))}
            </div>
          )
        })}

        <button className="add-group-btn" onClick={onAddGroup}>
          <Icon name="plus" size={14} />
          新增分组
        </button>
      </div>

      {syncState && syncState !== 'idle' && (
        <div className="sidebar-footer">
          <div className={`repo-sync-status ${syncState}`} title={syncError}>
            <span className="sync-dot" />
            {syncState === 'saving' && `正在保存到${syncTarget}…`}
            {syncState === 'saved' && `已保存到${syncTarget}`}
            {syncState === 'error' && `保存失败：${syncError}`}
            {syncState === 'pending' && '等待保存'}
          </div>
          {syncState !== 'saved' && (
            <button className="sync-now-btn" onClick={onSyncNow} disabled={syncState === 'saving'}>
              立即保存到{syncTarget}
            </button>
          )}
        </div>
      )}
    </aside>
  )
}
