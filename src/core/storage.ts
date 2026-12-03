import { meta } from './workspace'
import type { Draft, State } from './types'

const key = meta.slug + ':workspace:v1'

function completeDraft(draft: unknown, ids: Set<string>): draft is Draft {
  if (!draft || typeof draft !== 'object') return false
  const candidate = draft as Partial<Draft>
  return typeof candidate.id === 'string'
    && typeof candidate.runId === 'string'
    && typeof candidate.certId === 'string'
    && typeof candidate.at === 'string'
    && Array.isArray(candidate.panelIds)
    && Array.isArray(candidate.added)
    && Array.isArray(candidate.kept)
    && candidate.panelIds.every(panelId => typeof panelId === 'string' && ids.has(panelId))
}

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) return
    const ids = new Set<string>(data.items
      .map((item: { id?: unknown }) => item?.id)
      .filter((id: unknown): id is string => typeof id === 'string'))
    // 保存中断可能让底稿记录缺格：只有全部分格都在本机时才算导入完成，否则按未导入处理以便重试。
    data.drafts = Array.isArray(data.drafts) ? data.drafts.filter((draft: unknown) => completeDraft(draft, ids)) : []
    return data as State
  } catch {
    return undefined
  }
}

export function writeState(state: State) {
  try {
    localStorage.setItem(key, JSON.stringify(state))
    return ''
  } catch {
    return '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。'
  }
}
