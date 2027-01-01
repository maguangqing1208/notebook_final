import {readFileSync} from 'node:fs';
const read = file => readFileSync(new URL(file,import.meta.url),'utf8');
// Reuse the same RPC and provider adapters without adding a dependency or duplicating them.
export function buildMonitor(){
  const [codex,entry]=read('../public/athelenena-codex-quota.mjs').split('// SINGLE_SNAPSHOT_ENTRY');
  if(!entry)throw Error('Missing Codex snapshot entry');
  return ['// athelenena live model connector — Node 18+. Stop with Ctrl+C.',
    read('../model-probe.mjs'),read('../dialog-models.mjs'),read('dialog-bridge.mjs'),codex.slice(codex.indexOf('import ')),read('model-monitor.mjs')].join('\n');
}
