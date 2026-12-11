// 捕捉流水线中段画面用于视觉验证
import { chromium } from '/Users/tongtianhao/.agents/skills/huashu-design/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs'; import vm from 'node:vm';
import { fileURLToPath } from 'node:url'; import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const [e, c] = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const sb = {}; sb.window = sb; sb.self = sb; sb.structuredClone = structuredClone; sb.console = console;
vm.createContext(sb); vm.runInContext(e, sb); vm.runInContext(c, sb);
const C = sb.window.Campaign;
function save(id) { const progress = {}; for (const l of C.levels) progress[l.id] = { stars: [true, true, true], currentStars: [true, true, true], verified: true }; const graphs = {}; graphs[id] = C.solution(id); return JSON.stringify({ version: 1, current: id, progress, graphs, library: C.referenceLibrary, programs: {}, drafts: {} }); }
const b = await chromium.launch({ channel: 'chrome', headless: true });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })).newPage();
await p.addInitScript(s => { try { localStorage.setItem('bit-workshop-save-v1', s); } catch {} }, save(30));
await p.goto('file://' + join(root, 'index.html'));
await p.waitForTimeout(400);
await p.selectOption('#speedSelect', '650');
await p.click('#runButton');
await p.waitForTimeout(2600);
await p.screenshot({ path: join(root, 'flow-counter.png') });
const st = await p.evaluate(() => ({ blocks: document.querySelectorAll('.flow-block').length, proc: document.querySelectorAll('.node.processing').length, fed: document.querySelectorAll('.sample-row.fed').length, comp: document.getElementById('inputList').classList.contains('compressed'), status: document.getElementById('resultStatus').textContent }));
console.log('计数器中段:', JSON.stringify(st));
await b.close();
