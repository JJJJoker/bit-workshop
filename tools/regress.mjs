// Regression harness: extract Engine + Campaign (scripts[0], scripts[1]) from two
// HTML builds, run all 54 reference solutions, and assert pass/cost/rows are identical.
// The UI script (scripts[2]) is never loaded here — it must not affect the engine.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

function extractScripts(html) {
  const blocks = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  if (blocks.length < 2) throw new Error('expected >=2 script blocks, got ' + blocks.length);
  return blocks;
}

function loadEngineCampaign(html) {
  const [engineSrc, campaignSrc] = extractScripts(html);
  const sandbox = {};
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.structuredClone = structuredClone;
  sandbox.console = console;
  vm.createContext(sandbox);
  vm.runInContext(engineSrc, sandbox, { filename: 'engine.js' });
  vm.runInContext(campaignSrc, sandbox, { filename: 'campaign.js' });
  if (!sandbox.window.Engine) throw new Error('Engine failed to load');
  if (!sandbox.window.Campaign) throw new Error('Campaign failed to load');
  return sandbox.window;
}

function fingerprint(win) {
  const C = win.Campaign;
  const out = [];
  for (let i = 0; i < C.levels.length; i++) {
    const level = C.levels[i];
    const graph = C.solution(i);
    let result;
    try {
      result = C.run(level, graph, C.referenceLibrary, {});
    } catch (e) {
      result = { throw: String(e && e.message || e) };
    }
    out.push({
      id: level.id,
      title: level.title,
      pass: result.pass,
      cost: result.cost,
      ticks: result.ticks,
      error: result.error ?? null,
      throw: result.throw ?? null,
      rowCount: result.rows ? result.rows.length : 0,
      rows: result.rows ? result.rows.map(r => ({
        inputIndex: r.inputIndex,
        match: r.match,
        output: r.output,
        expected: r.expected,
      })) : null,
    });
  }
  return out;
}

const baselinePath = process.argv[2] || join(root, 'baseline.html');
const modifiedPath = process.argv[3] || join(root, 'index.html');

const base = fingerprint(loadEngineCampaign(readFileSync(baselinePath, 'utf8')));
const mod = fingerprint(loadEngineCampaign(readFileSync(modifiedPath, 'utf8')));

let failures = 0;
if (base.length !== mod.length) {
  console.error(`LEVEL COUNT MISMATCH: baseline ${base.length} vs modified ${mod.length}`);
  failures++;
}
const n = Math.min(base.length, mod.length);
for (let i = 0; i < n; i++) {
  const b = base[i], m = mod[i];
  const bj = JSON.stringify(b), mj = JSON.stringify(m);
  if (bj !== mj) {
    failures++;
    console.error(`\n✗ level ${b.id} 「${b.title}」 differs`);
    for (const key of ['pass', 'cost', 'ticks', 'error', 'throw', 'rowCount']) {
      if (JSON.stringify(b[key]) !== JSON.stringify(m[key])) {
        console.error(`   ${key}: baseline=${JSON.stringify(b[key])} modified=${JSON.stringify(m[key])}`);
      }
    }
    if (JSON.stringify(b.rows) !== JSON.stringify(m.rows)) {
      const br = b.rows || [], mr = m.rows || [];
      for (let r = 0; r < Math.max(br.length, mr.length); r++) {
        if (JSON.stringify(br[r]) !== JSON.stringify(mr[r])) {
          console.error(`   row[${r}]: baseline=${JSON.stringify(br[r])} modified=${JSON.stringify(mr[r])}`);
          break;
        }
      }
    }
  }
}

const passCount = mod.filter(r => r.pass).length;
console.log(`\nlevels: ${mod.length}  reference-pass: ${passCount}/${mod.length}  mismatches: ${failures}`);
if (failures === 0 && passCount === mod.length) {
  console.log('✓ REGRESSION GREEN — engine + campaign identical, all reference solutions pass');
  process.exit(0);
} else {
  console.error('✗ REGRESSION FAILED');
  process.exit(1);
}
