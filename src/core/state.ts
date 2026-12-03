import { fields, seedRecords } from '../domain/records'
import { controls } from '../domain/controls'
import { readState, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { inspectCertificate, draftPanels } from './imports'
import type { Certificate } from './certificate'
import type { Draft, Item, Parameters, Role, Snapshot, State } from './types'

export function createWorkspace() {
  let current: State = readState() ?? { items: structuredClone(seedRecords), runs: [], handoffs: [], drafts: [], role: 'operator' }
  const observers = new Set<() => void>()

  function commit(next: State) {
    const error = writeState(next)
    if (!error) {
      current = next
      for (const refresh of observers) refresh()
    }
    return error
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    role(role: Role) { return commit({ ...current, role }) },
    save(source: Item) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
      if (!item.name || !item.group) return '请填写记录名称和分组。'
      const error = validateFields(fields, item.values)
      if (error) return error
      if (!item.id) return commit({ ...current, items: [...current.items, { ...item, id: crypto.randomUUID() }] })
      return commit({ ...current, items: current.items.map(existing => existing.id === item.id ? item : existing) })
    },
    remove(id: string) {
      if (current.role !== 'operator') return '当前身份仅可查看原始记录。'
      return commit({ ...current, items: current.items.filter(item => item.id !== id) })
    },
    run(parameters: Parameters, scenario: string, selected: string[]) {
      if (current.role === 'reader') return '访客仅可查看已有结论。'
      const items = current.items.filter(item => selected.includes(item.id))
      if (!items.length) return '请至少选择一条记录。'
      const error = validateFields(controls, parameters)
      if (error) return error
      try {
        const run: Snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
          panels: structuredClone(items),
        }
        return commit({ ...current, runs: [run, ...current.runs] })
      } catch {
        return '演算未完成，请检查当前输入和参数。'
      }
    },
    sign(runId: string, note: string) {
      if (current.role !== 'reviewer') return '请切换到复核员后签发。'
      if (!note.trim()) return '请填写交接说明。'
      if (!current.runs.some(run => run.id === runId)) return '这份演算记录已经不存在。'
      if (current.handoffs.some(handoff => handoff.runId === runId)) return '这份记录已签发。'
      const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...current.handoffs]
      return commit({ ...current, handoffs })
    },
    import(certificate: Certificate) {
      if (current.role !== 'operator') return '请切换到录入员后另存底稿。'
      if (current.drafts.some(draft => draft.runId === certificate.run.id)) return '这份凭证已经另存过底稿，未重复导入。'
      const inspection = inspectCertificate(certificate)
      if (inspection.kind === 'legacy') return '旧凭证缺少分格资料，只能查阅，无法另存底稿。'
      if (inspection.kind === 'mismatch') return inspection.message
      const panels = draftPanels(certificate)
      const incoming: Item[] = []
      for (const panel of panels) {
        const values = { ...panel.values, before: '无' }
        const error = validateFields(fields, values)
        if (error) return `凭证中的分格 ${panel.name} 无法另存：${error}`
        incoming.push(panel)
      }
      const existing = new Set(current.items.map(item => item.id))
      const added = incoming.filter(item => !existing.has(item.id))
      const kept = incoming.filter(item => existing.has(item.id)).map(item => item.id)
      const draft: Draft = {
        id: crypto.randomUUID(),
        certId: certificate.run.id,
        runId: certificate.run.id,
        at: new Date().toISOString(),
        panelIds: incoming.map(item => item.id),
        added: added.map(item => item.id),
        kept,
      }
      // 底稿与新增分格一次性提交：中断时要么两条都落盘，要么都未落盘，重试不会重复。
      return commit({ ...current, items: [...current.items, ...added], drafts: [draft, ...current.drafts] })
    },
  }
}

export const workspace = createWorkspace()
