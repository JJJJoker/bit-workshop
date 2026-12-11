// 程序化视觉审计：计算样式 + 几何，确认电平流画面正确（模型不读图，用数据验证）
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
let fail = 0; const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.error('  ✗ ' + m); } };

const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.addInitScript(s => { try { localStorage.setItem('bit-workshop-save-v1', s); } catch {} }, save(30));
await p.goto('file://' + join(root, 'index.html'));
await p.waitForTimeout(400);
await p.selectOption('#speedSelect', '650');
await p.click('#runButton');
await p.waitForTimeout(2000);

const audit = await p.evaluate(() => {
  const cs = el => el ? getComputedStyle(el) : null;
  const il = document.getElementById('inputList'), rl = document.getElementById('resultList');
  // 流动块几何：每个块中心应落在其导线附近（取块 transform 与对应 path 最近点距离）
  const blocks = [...document.querySelectorAll('.flow-block')];
  // 块由 getPointAtLength 定位在各自导线上；审计取与「所有」live 导线的最近距离，
  // 避免误用同 SVG 内第一条导线做跨线比较。
  const livePaths = [...document.querySelectorAll('#wires .wire.live, #dockWires .wire.live')];
  const sampled = livePaths.map(path => { const len = path.getTotalLength(); const pts = []; const step = Math.max(3, len / 60); for (let s = 0; s <= len; s += step) pts.push(path.getPointAtLength(s)); return pts; });
  let onWire = 0, off = 0;
  for (const g of blocks) {
    const t = g.getAttribute('transform') || '';
    const m = t.match(/translate\(([-\d.]+),([-\d.]+)\)/);
    if (!m) { off++; continue; }
    const x = +m[1], y = +m[2];
    let best = 1e9;
    for (const pts of sampled) for (const pt of pts) { const d = Math.hypot(pt.x - x, pt.y - y); if (d < best) best = d; }
    if (best < 6) onWire++; else off++;
  }
  const tiles = [...document.querySelectorAll('.sample-row .value-tile')];
  const colored = tiles.filter(t => t.style.getPropertyValue('--blk')).length;
  const shipRow = document.querySelector('.result-row.shipping');
  return {
    beltInput: cs(il).backgroundImage.includes('repeating-linear-gradient'),
    beltOutput: cs(rl).backgroundImage.includes('repeating-linear-gradient'),
    inputFlowing: il.classList.contains('flowing'),
    blocks: blocks.length, onWire, off,
    coloredTiles: colored, totalTiles: tiles.length,
    millArc: document.querySelectorAll('.node .mill-arc').length,
    nodes: document.querySelectorAll('.node').length,
    shipAnim: shipRow ? cs(shipRow.querySelector('.actual')).animationName : 'none',
    docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 2,
  };
});
console.log('\n[视觉审计 · 第31关 流水线中段]');
ok(audit.beltInput, '供料带带面纹理已应用');
ok(audit.beltOutput, '出货带带面纹理已应用');
ok(audit.inputFlowing, '供料带流动中');
ok(audit.blocks > 0 && audit.off === 0, `全部流动块落在导线上 (on=${audit.onWire} off=${audit.off} / ${audit.blocks})`);
ok(audit.coloredTiles === audit.totalTiles && audit.totalTiles > 0, `电平块配色齐全 (${audit.coloredTiles}/${audit.totalTiles})`);
ok(audit.millArc === audit.nodes && audit.nodes > 0, `加工弧覆盖全部部件 (${audit.millArc}/${audit.nodes})`);
ok(audit.shipAnim === 'shipIn', `出货动画 shipIn (${audit.shipAnim})`);
ok(!audit.docOverflowX, '桌面无横向溢出');

// 移动端溢出检查
const m = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
await m.addInitScript(s => { try { localStorage.setItem('bit-workshop-save-v1', s); } catch {} }, save(0));
await m.goto('file://' + join(root, 'index.html'));
await m.waitForTimeout(400);
const mo = await m.evaluate(() => ({ overflow: document.documentElement.scrollWidth > window.innerWidth + 2, sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
console.log('\n[视觉审计 · 移动端 390×844]');
ok(!mo.overflow, `移动端无横向溢出 (scrollWidth=${mo.sw} innerWidth=${mo.iw})`);

await b.close();
console.log(fail === 0 ? '\n✓ VISUAL AUDIT GREEN' : `\n✗ VISUAL AUDIT FAILED (${fail})`);
process.exit(fail === 0 ? 0 : 1);
