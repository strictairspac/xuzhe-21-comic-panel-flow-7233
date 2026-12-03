import { evaluate, readOrder } from '../domain/analysis'
import type { Certificate } from './certificate'
import type { Item } from './types'

export type Inspection =
  | { kind: 'legacy'; tone: 'neutral'; label: '仅供查阅'; message: string }
  | { kind: 'mismatch'; tone: 'warn'; label: '重算失败' | '读序不符'; message: string }
  | { kind: 'verified'; tone: 'good'; label: '读序一致'; message: string }

export function draftPanels(certificate: Certificate, keepBefore = false): Item[] {
  // 凭证里的先读要求只用于复算核对，落成本机底稿时改为“无”，不接到本机分格上。
  return (certificate.run.panels ?? []).map(panel => ({
    id: panel.id,
    name: panel.name,
    group: panel.group,
    note: panel.note,
    values: { ...panel.values, before: keepBefore ? panel.values.before : '无' },
  }))
}

export function inspectCertificate(certificate: Certificate): Inspection {
  if (!certificate.run.panels?.length) {
    return { kind: 'legacy', tone: 'neutral', label: '仅供查阅', message: '这份旧凭证缺少分格资料，只能查阅签发结论，无法另存底稿。' }
  }
  let recomputed
  try {
    // 按凭证原样的画幅、读向和分格（含签发时的先读要求）重算。
    recomputed = evaluate(draftPanels(certificate, true), certificate.run.parameters)
  } catch {
    return { kind: 'mismatch', tone: 'warn', label: '重算失败', message: '按凭证的原画幅、读向和分格重算失败，不能另存底稿。' }
  }
  const signed = readOrder(certificate.run.result)
  const next = readOrder(recomputed)
  const matches = signed.length === next.length && next.every((id, index) => id === signed[index])
  if (!matches) {
    return { kind: 'mismatch', tone: 'warn', label: '读序不符', message: '按原画幅、读向和分格重算的读序与凭证签发结果不一致，不能另存底稿。' }
  }
  return { kind: 'verified', tone: 'good', label: '读序一致', message: '已按原画幅、读向和分格重算，读序与凭证一致，可另存为可编辑底稿。' }
}
