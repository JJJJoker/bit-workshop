// Browser smoke test: seed reference-solution saves, run levels, assert the
// Factorio-style flow renders and gameplay completes without JS errors.
import { chromium } from '/Users/tongtianhao/.agents/skills/huashu-design/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const url = 'file://' + join(root, 'index.html');

// 在 Node 侧提取 Engine+Campaign 生成参考解存档（避免浏览器 pagehide 覆写种子）
const html = readFileSync(join(root, 'index.html'), 'utf8');
const [engineSrc, campaignSrc] = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
const sandbox = {}; sandbox.window = sandbox; sandbox.self = sandbox; sandbox.structuredClone = structuredClone; sandbox.console = console;
vm.createContext(sandbox);
vm.runInContext(engineSrc, sandbox, { filename: 'engine.js' });
vm.runInContext(campaignSrc, sandbox, { filename: 'campaign.js' });
const C = sandbox.window.Campaign;
function buildSave(levelId) {
  const progress = {};
  for (const l of C.levels) progress[l.id] = { stars: [true, true, true], currentStars: [true, true, true], verified: true };
  const graphs = {}; graphs[levelId] = C.solution(levelId);
  return JSON.stringify({ version: 1, current: levelId, progress, graphs, library: C.referenceLibrary, programs: {}, drafts: {} });
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('  ✓ ' + msg); else { failures++; console.error('  ✗ ' + msg); } };

async function newPage(opts = {}) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  return { ctx, page };
}

// Seed a save via addInitScript: runs in the new document BEFORE game init,
// after any old-page pagehide save, so the seed is what the game actually reads.
async function seed(page, levelId) {
  const saveJson = buildSave(levelId);
  await page.addInitScript((s) => { try { localStorage.setItem('bit-workshop-save-v1', s); } catch {} }, saveJson);
  await page.goto(url);
  await page.waitForFunction(() => document.getElementById('levelTitle')?.textContent?.length > 0);
  await page.waitForTimeout(120);
}

async function runAndWait(page, speedValue, timeout = 15000) {
  await page.selectOption('#speedSelect', String(speedValue));
  await page.click('#runButton');
  // wait for victory dialog OR result status settle
  await page.waitForFunction(() => {
    const v = document.getElementById('victoryDialog');
    const st = document.getElementById('resultStatus')?.textContent || '';
    return (v && v.open) || /完全一致|不同|少出货|不一致|未完成/.test(st);
  }, { timeout });
}

console.log('\n[1] 桌面 · 第1关（运放跟随器，纯基础件）标准速度');
{
  const { ctx, page } = await newPage({ viewport: { width: 1440, height: 900 } });
  await seed(page, 0);
  await page.selectOption('#speedSelect', '300');
  await page.click('#runButton');
  await page.waitForTimeout(200);
  const flowMid = await page.evaluate(() => ({
    blocks: document.querySelectorAll('.flow-block').length,
    flowing: document.getElementById('inputList').classList.contains('flowing'),
    live: document.querySelectorAll('#wires .wire.live').length,
    processing: document.querySelectorAll('.node.processing').length,
  }));
  ok(flowMid.blocks > 0, `导线流动电平块存在 (${flowMid.blocks})`);
  ok(flowMid.flowing, '供料带流动中');
  ok(flowMid.live > 0, `live 导线 (${flowMid.live})`);
  await page.waitForFunction(() => document.getElementById('victoryDialog')?.open, { timeout: 15000 });
  const after = await page.evaluate(() => ({
    fed: document.querySelectorAll('.sample-row.fed').length,
    rows: document.querySelectorAll('.result-row.ok').length,
    stars: document.getElementById('victoryStars')?.textContent,
    blocks: document.querySelectorAll('.flow-block').length,
  }));
  ok(after.fed > 0, `已供料电平块 (${after.fed})`);
  ok(after.rows === 6, `6 项输出全对 (${after.rows})`);
  ok(after.stars === '★★★', `三星 (${after.stars})`);
  ok(after.blocks === 0, '通关后流动块已清理');
  await ctx.close();
}

console.log('\n[2] 桌面 · 第5关（NAND，含蓝图）即时速度');
{
  const { ctx, page } = await newPage({ viewport: { width: 1440, height: 900 } });
  await seed(page, 5);
  await runAndWait(page, 0);
  const r = await page.evaluate(() => ({
    open: document.getElementById('victoryDialog')?.open,
    ok: document.querySelectorAll('.result-row.ok').length,
    total: document.querySelectorAll('.result-row').length,
  }));
  ok(r.open, '即时模式通关弹窗');
  ok(r.ok === r.total && r.total === 4, `4 项全对 (${r.ok}/${r.total})`);
  await ctx.close();
}

console.log('\n[3] 桌面 · 第31关（计数器，多帧）慢速 + 中途暂停/继续');
{
  const { ctx, page } = await newPage({ viewport: { width: 1440, height: 900 } });
  await seed(page, 30);
  await page.selectOption('#speedSelect', '650');
  await page.click('#runButton');
  await page.waitForTimeout(700);
  const mid = await page.evaluate(() => ({
    blocks: document.querySelectorAll('.flow-block').length,
    revealed: document.querySelectorAll('.result-row.ok, .result-row.bad').length,
  }));
  ok(mid.blocks > 0, `慢速流动块 (${mid.blocks})`);
  await page.click('#runButton'); // pause
  await page.waitForTimeout(120);
  const paused = await page.evaluate(() => ({
    label: document.getElementById('runLabel').textContent,
    blocks: document.querySelectorAll('.flow-block').length,
  }));
  ok(paused.label === '运行', '暂停后按钮回到「运行」');
  ok(paused.blocks === 0, '暂停清理流动块');
  await page.click('#runButton'); // resume
  await page.waitForFunction(() => document.getElementById('victoryDialog')?.open, { timeout: 30000 });
  ok(true, '暂停后继续可通关');
  await ctx.close();
}

console.log('\n[4] 桌面 · 第53关（完整 CPU，program 关）节拍灯 + 出货序列');
{
  const { ctx, page } = await newPage({ viewport: { width: 1440, height: 900 } });
  await seed(page, 52);
  const hasLamp = await page.evaluate(() => !!document.getElementById('clkLamp'));
  ok(hasLamp, 'CPU 关节拍灯存在');
  await page.selectOption('#speedSelect', '80');
  await page.click('#runButton');
  await page.waitForFunction(() => document.getElementById('victoryDialog')?.open, { timeout: 30000 });
  const r = await page.evaluate(() => ({
    ok: document.querySelectorAll('.result-row.ok').length,
    total: document.querySelectorAll('.result-row').length,
    stars: document.getElementById('victoryStars')?.textContent,
  }));
  ok(r.ok === r.total && r.total >= 1, `CPU 出货序列全对 (${r.ok}/${r.total})`);
  ok(r.stars === '★★★', `CPU 三星 (${r.stars})`);
  await ctx.close();
}

console.log('\n[5] 单步按钮');
{
  const { ctx, page } = await newPage({ viewport: { width: 1440, height: 900 } });
  await seed(page, 0);
  await page.selectOption('#speedSelect', '80');
  await page.click('#stepButton');
  await page.waitForTimeout(500);
  const s1 = await page.evaluate(() => document.querySelectorAll('.result-row.ok, .result-row.bad').length);
  ok(s1 === 1, `单步推进 1 项 (${s1})`);
  await page.click('#stepButton');
  await page.waitForTimeout(500);
  const s2 = await page.evaluate(() => document.querySelectorAll('.result-row.ok, .result-row.bad').length);
  ok(s2 === 2, `再单步推进到 2 项 (${s2})`);
  await ctx.close();
}

console.log('\n[6] 移动端 390×844 三 tab');
{
  const { ctx, page } = await newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await seed(page, 0);
  const tabs = await page.evaluate(() => document.querySelectorAll('.mobile-tab').length);
  ok(tabs === 3, `移动三 tab (${tabs})`);
  await page.click('.mobile-tab[data-tab="input"]');
  const inputVisible = await page.evaluate(() => getComputedStyle(document.querySelector('.input-panel')).display !== 'none');
  ok(inputVisible, '输入面板可切换显示');
  await page.click('.mobile-tab[data-tab="canvas"]');
  await page.selectOption('#speedSelect', '0');
  await page.click('#runButton');
  await page.waitForFunction(() => document.getElementById('victoryDialog')?.open, { timeout: 15000 });
  ok(true, '移动端即时通关');
  await ctx.close();
}

console.log('\n[7] prefers-reduced-motion 回退');
{
  const { ctx, page } = await newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  await seed(page, 0);
  await page.selectOption('#speedSelect', '300');
  await page.click('#runButton');
  await page.waitForTimeout(250);
  const rm = await page.evaluate(() => {
    const b = document.querySelector('.flow-block');
    return { blocks: document.querySelectorAll('.flow-block').length, hidden: b ? getComputedStyle(b).display === 'none' : true };
  });
  ok(rm.hidden, 'reduced-motion 下流动块隐藏');
  await page.waitForFunction(() => document.getElementById('victoryDialog')?.open, { timeout: 15000 });
  ok(true, 'reduced-motion 仍可通关');
  await ctx.close();
}

console.log('\n[8] 编辑电路后运行重置');
{
  const { ctx, page } = await newPage({ viewport: { width: 1440, height: 900 } });
  await seed(page, 0);
  await page.selectOption('#speedSelect', '0');
  await page.click('#runButton');
  await page.waitForFunction(() => document.getElementById('victoryDialog')?.open, { timeout: 15000 });
  await page.click('#victoryDialog [data-close]');
  // delete a node via select + delete to trigger changed()
  await page.evaluate(() => { document.querySelector('.node .node-handle')?.click(); });
  await page.click('#deleteButton');
  await page.waitForTimeout(150);
  const reset = await page.evaluate(() => ({
    status: document.getElementById('resultStatus').textContent,
    blocks: document.querySelectorAll('.flow-block').length,
  }));
  ok(reset.status === '等待运行', `编辑后重置 (${reset.status})`);
  ok(reset.blocks === 0, '编辑后无残留流动块');
  await ctx.close();
}

await browser.close();
console.log('\n控制台错误数: ' + errors.length);
if (errors.length) { console.error(errors.slice(0, 10).join('\n')); failures += errors.length; }
console.log(failures === 0 ? '\n✓ SMOKE GREEN — 全部通过，无 JS 报错' : `\n✗ SMOKE FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
