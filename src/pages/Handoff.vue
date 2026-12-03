<script setup lang="ts">
import { computed, ref } from 'vue'
import { exportHandoff } from '../core/exports'
import { readCertificate } from '../core/certificate'
import type { Certificate } from '../core/certificate'
import { inspectCertificate } from '../core/imports'
import { meta, rowTime } from '../core/workspace'
import { useWorkspace, workspace } from '../store'
import ResultPanel from '../components/ResultPanel.vue'
import SectionHead from '../components/SectionHead.vue'

const app = useWorkspace()
const selected = ref('')
const note = ref('')
const error = ref('')
const run = computed(() => app.state.runs.find(row => row.id === selected.value) ?? app.state.runs[0])
const signed = computed(() => app.state.handoffs.find(item => item.runId === run.value?.id))
function choose(id: string) {
  selected.value = id
  note.value = ''
  error.value = ''
}

const opened = ref<Certificate>()
const openError = ref('')
const importError = ref('')
const notice = ref('')
const inspection = computed(() => opened.value ? inspectCertificate(opened.value) : undefined)
const draft = computed(() => opened.value ? app.state.drafts.find(item => item.runId === opened.value?.run.id) : undefined)
function reset() {
  opened.value = undefined
  openError.value = ''
  importError.value = ''
  notice.value = ''
}
async function open(event: Event) {
  const input = event.target as HTMLInputElement
  const chosen = input.files?.[0]
  input.value = ''
  if (!chosen) return
  reset()
  const result = readCertificate(await chosen.text())
  if (result.error) openError.value = result.error
  else opened.value = result.certificate
}
function keep() {
  if (!opened.value) return
  const message = workspace.import(opened.value)
  if (message) {
    importError.value = message
    notice.value = ''
  } else {
    const saved = app.state.drafts.find(item => item.runId === opened.value?.run.id)
    notice.value = `已另存底稿：新增 ${saved?.added.length ?? 0} 格，本机已有的 ${saved?.kept.length ?? 0} 格按原样保留。`
    importError.value = ''
  }
}
</script>

<template>
  <main>
    <SectionHead :title="meta.modules[3]" hint="检查输入快照和演算结论，签发并导出交接凭证；也可打开别处导出的凭证接着改稿。" />
    <div v-if="run" class="work-grid">
      <div class="result-stack">
        <section class="panel"><h2>演算历史</h2><div class="run-list">
          <button v-for="row in app.state.runs" :key="row.id" class="run-choice" :aria-pressed="run.id === row.id" @click="choose(row.id)">
            <strong>{{ row.scenario }}</strong><small>{{ rowTime(row.at) }} · {{ row.inputs.length }} 条输入</small>
          </button>
        </div></section>
        <section class="panel">
          <div class="actions"><h2>交接凭证</h2><StatusPill :tone="signed ? 'good' : 'neutral'">{{ signed ? '已签发' : '待签发' }}</StatusPill></div>
          <p v-if="signed" class="signed-note">{{ signed.note }}<br /><small>{{ rowTime(signed.at) }}</small></p>
          <label v-else class="field"><span>交接说明</span><textarea v-model="note" rows="3" :disabled="app.state.role !== 'reviewer'" /></label>
          <div class="actions action-row">
            <AppButton v-if="!signed" primary :disabled="app.state.role !== 'reviewer'" @click="error = workspace.sign(run.id, note)">{{ meta.handoff }}</AppButton>
            <AppButton :disabled="!signed || app.state.role === 'reader'" @click="exportHandoff(run, signed, app.state.items)">导出凭证</AppButton>
          </div>
          <p v-if="error" class="feedback" role="alert">{{ error }}</p>
          <p v-if="!signed && app.state.role !== 'reviewer'">请切换到复核员签发。</p>
        </section>
      </div>
      <ResultPanel :result="run.result" />
    </div>
    <section v-else class="panel"><h2>暂无结果</h2><p>先在{{ meta.modules[2] }}运行一次演算，再签发或打开交接凭证。</p>
      <RouterLink class="app-link" to="/workbench">前往{{ meta.modules[2] }}</RouterLink></section>

    <section class="panel certificate-panel">
      <div class="actions"><h2>打开交接凭证</h2><StatusPill v-if="inspection" :tone="inspection.tone">{{ inspection.label }}</StatusPill></div>
      <p>选择排版员导出的 JSON 凭证。缺少分格资料的旧凭证只供查阅；新凭证按原画幅、读向和分格重算，读序对上才另存为可编辑底稿。</p>
      <label class="field">
        <span>凭证文件</span>
        <input type="file" accept="application/json,.json" @change="open" />
      </label>
      <p v-if="openError" class="feedback" role="alert">{{ openError }}</p>
      <template v-if="opened">
        <div class="run-choice selected-cert">
          <strong>{{ opened.run.scenario }}</strong>
          <small>凭证 {{ opened.run.id.slice(0, 8) }} · {{ rowTime(opened.run.at) }} · {{ opened.run.panels?.length ?? 0 }} 格资料</small>
          <small v-if="opened.handoff">签发说明：{{ opened.handoff.note }}</small>
        </div>
        <p v-if="inspection" :class="inspection.kind === 'mismatch' ? 'feedback' : 'muted'">{{ inspection.message }}</p>
        <div class="actions action-row">
          <AppButton v-if="inspection?.kind === 'verified' && !draft" primary :disabled="app.state.role !== 'operator'" @click="keep">另存为可编辑底稿</AppButton>
          <span v-if="draft" class="pill good">已另存底稿</span>
          <AppButton @click="reset">关闭</AppButton>
        </div>
        <p v-if="inspection?.kind === 'verified' && !draft && app.state.role !== 'operator'">请切换到录入员另存底稿。</p>
        <p v-if="notice" class="feedback" role="status">{{ notice }}</p>
        <p v-if="importError" class="feedback" role="alert">{{ importError }}</p>
        <h3>凭证读序</h3>
        <ResultPanel :result="opened.run.result" />
      </template>
    </section>
  </main>
</template>

<style scoped>
.certificate-panel { margin-top: 20px; }
.certificate-panel .action-row { margin-top: 12px; }
.certificate-panel > .field { max-width: 420px; margin-top: 12px; }
.selected-cert { margin-top: 16px; background: var(--panel-strong); border-left: 4px solid var(--accent); }
.selected-cert small { display: block; }
.certificate-panel h3 { margin-top: 20px; }
</style>
