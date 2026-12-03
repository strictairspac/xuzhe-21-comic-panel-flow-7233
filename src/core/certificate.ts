import type { Handoff, Item, Parameters, Result, Snapshot } from './types'

export type Certificate = { workspace: string; version?: number; run: Snapshot; handoff: Handoff | null }
export type CertificateFile = { certificate?: Certificate; error?: string }

type UnknownRecord = Record<string, unknown>

function object(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function scalar(value: unknown): value is string | number {
  return typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))
}

function parameters(value: unknown): value is Parameters {
  return object(value) && Object.values(value).every(scalar)
}

function item(value: unknown): value is Item {
  if (!object(value)) return false
  return typeof value.id === 'string' && !!value.id
    && typeof value.name === 'string'
    && typeof value.group === 'string'
    && typeof value.note === 'string'
    && object(value.values)
    && Object.values(value.values).every(scalar)
}

function tone(value: unknown): boolean {
  return value === 'good' || value === 'warn' || value === 'neutral'
}

function finding(value: unknown): boolean {
  if (!object(value)) return false
  return typeof value.id === 'string'
    && typeof value.title === 'string'
    && typeof value.detail === 'string'
    && typeof value.value === 'string'
    && tone(value.tone)
}

function plot(value: unknown): value is Result['plot'] {
  if (!object(value)) return false
  const { title, unit, marks, variant, layout } = value
  if (typeof title !== 'string' || typeof unit !== 'string') return false
  if (typeof variant !== 'string' || !['bars', 'line', 'range', 'matrix', 'stack'].includes(variant)) return false
  if (!Array.isArray(marks)) return false
  if (!marks.every(mark => object(mark)
    && typeof mark.label === 'string'
    && typeof mark.value === 'number' && Number.isFinite(mark.value)
    && (mark.limit === undefined || (typeof mark.limit === 'number' && Number.isFinite(mark.limit)))
    && (mark.group === undefined || typeof mark.group === 'string'))) return false
  if (layout === undefined) return true
  if (!object(layout)
    || typeof layout.width !== 'number' || !Number.isFinite(layout.width)
    || typeof layout.height !== 'number' || !Number.isFinite(layout.height)) return false
  if (layout.blocks !== undefined) {
    if (!Array.isArray(layout.blocks)) return false
    for (const block of layout.blocks) {
      if (!object(block)) return false
      if (typeof block.x !== 'number' || typeof block.y !== 'number'
        || typeof block.width !== 'number' || typeof block.height !== 'number') return false
      if (block.label !== undefined && typeof block.label !== 'string') return false
      if (block.tone !== undefined && !tone(block.tone)) return false
    }
  }
  if (layout.paths !== undefined) {
    if (!Array.isArray(layout.paths)) return false
    for (const path of layout.paths) {
      if (!object(path) || !Array.isArray(path.points)) return false
      if (path.tone !== undefined && !tone(path.tone)) return false
      for (const point of path.points) {
        if (!Array.isArray(point) || point.length !== 2) return false
        if (!point.every(value => typeof value === 'number' && Number.isFinite(value))) return false
      }
    }
  }
  return true
}

function result(value: unknown): value is Result {
  if (!object(value)) return false
  return typeof value.headline === 'string'
    && typeof value.summary === 'string'
    && Array.isArray(value.metrics)
    && value.metrics.every(metric => object(metric)
      && typeof metric.label === 'string'
      && typeof metric.value === 'string'
      && typeof metric.detail === 'string')
    && Array.isArray(value.findings)
    && value.findings.every(finding)
    && (value.order === undefined || (Array.isArray(value.order) && value.order.every(entry => typeof entry === 'string')))
    && plot(value.plot)
}

function snapshot(value: unknown): value is Snapshot {
  if (!object(value)) return false
  const { id, at, scenario, parameters: runParameters, inputs, result: runResult, panels } = value
  if (typeof id !== 'string' || !id || typeof at !== 'string' || typeof scenario !== 'string') return false
  if (!parameters(runParameters) || !result(runResult)) return false
  if (!Array.isArray(inputs) || !inputs.every(input => typeof input === 'string')) return false
  if (panels !== undefined && (!Array.isArray(panels) || !panels.every(item))) return false
  return true
}

function handoff(value: unknown): value is Handoff {
  return object(value)
    && typeof value.runId === 'string'
    && typeof value.at === 'string'
    && typeof value.note === 'string'
}

export function readCertificate(text: string): CertificateFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { error: '文件不是有效的 JSON 凭证。' }
  }
  if (!object(data)) return { error: '无法识别这份凭证文件。' }
  const run = data.run
  if (!snapshot(run)) return { error: '凭证缺少可核对的演算或结果资料，无法打开。' }
  const signature = data.handoff ?? null
  if (signature !== null && !handoff(signature)) return { error: '凭证中的签发记录格式不正确。' }
  return {
    certificate: {
      workspace: typeof data.workspace === 'string' ? data.workspace : '',
      version: typeof data.version === 'number' && Number.isFinite(data.version) ? data.version : undefined,
      run,
      handoff: signature,
    },
  }
}
