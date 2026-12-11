import { chromium } from '/Users/tongtianhao/.agents/skills/huashu-design/node_modules/playwright/index.mjs';
const url='file:///Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/signal-lab.html';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto(url);await page.waitForTimeout(400);
let pass=0,fail=0;const ok=(c,m)=>{c?(pass++,console.log('  ✓ '+m)):(fail++,console.log('  ✗ '+m));};

console.log('— 元件库分类 —');
const cats=await page.evaluate(()=>[...document.querySelectorAll('.cat-group')].map(g=>({title:g.querySelector('.cat-title').textContent,tools:[...g.querySelectorAll('.tool')].map(t=>t.dataset.add)})));
console.log('  分类:',JSON.stringify(cats));
ok(cats.length===4,'4 个分类组');
ok(cats.map(c=>c.title).join(',')==='信号源,时序,逻辑,测量','分类顺序：信号源/时序/逻辑/测量');
const allTools=cats.flatMap(c=>c.tools);
ok(allTools.length===6&&new Set(allTools).size===6,'6 个元件无遗漏无重复');
ok(cats.find(c=>c.title==='信号源').tools.includes('source')&&cats.find(c=>c.title==='时序').tools.includes('delay'),'信号源含 source、时序含 delay');

console.log('— 悬停功能说明 —');
for(const k of ['source','delay','opamp','probe']){
  await page.hover(`.tool[data-add="${k}"]`);
  await page.waitForTimeout(200);
  const tip=await page.evaluate(()=>{const t=document.querySelector('#tooltip');const r=t.getBoundingClientRect();return{show:t.classList.contains('show'),name:t.querySelector('.tt-name')?.textContent||'',desc:t.querySelector('.tt-desc')?.textContent||'',cat:t.querySelector('.tt-cat')?.textContent||'',inView:r.left>=0&&r.top>=0&&r.right<=window.innerWidth&&r.bottom<=window.innerHeight,w:r.width};});
  ok(tip.show&&tip.desc.length>10,`${k}: 悬停显示说明 (${tip.desc.length} 字, 类「${tip.cat}」)`);
  ok(tip.inView,`${k}: 提示框在视口内 (宽${Math.round(tip.w)})`);
}
// 移开后隐藏
await page.hover('#scope');await page.waitForTimeout(200);
const hidden=await page.evaluate(()=>!document.querySelector('#tooltip').classList.contains('show'));
ok(hidden,'移开后提示框隐藏');

// 截图：悬停延迟器时的提示
await page.hover('.tool[data-add="delay"]');await page.waitForTimeout(250);
await page.screenshot({path:'/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/lab-tooltip.png'});
ok(errors.length===0,'无页面错误'+(errors.length?': '+errors.join('|'):''));
console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
await browser.close();process.exit(fail?1:0);
