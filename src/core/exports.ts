import type { Handoff, Item, Snapshot } from './types'
import { meta } from './workspace'

function panelsOf(run: Snapshot, items?: Item[]): Item[] | undefined {
  if (run.panels?.length) return run.panels
  if (!items?.length) return undefined
  const ids = run.inputs.map(input => input.slice(input.lastIndexOf(' · ') + 3))
  if (!ids.length || ids.some(id => !items.some(item => item.id === id))) return undefined
  return ids.map(id => items.find(item => item.id === id)!)
}

export function exportHandoff(run: Snapshot, handoff?: Handoff, items?: Item[]) {
  const panels = panelsOf(run, items)
  const payload = { workspace: meta.title, version: 2, handoff: handoff ?? null, run: { ...run, panels } }
  const text = JSON.stringify(payload, null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }))
  const anchor = Object.assign(document.createElement('a'), {
    href: url,
    download: meta.slug + '-' + run.id.slice(0, 8) + '.json',
  })
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
