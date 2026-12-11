import { chromium } from '/Users/tongtianhao/.agents/skills/huashu-design/node_modules/playwright/index.mjs';
const BASE='https://yuntan.tth-test.top/bit-workshop';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
let pass=0,fail=0;const ok=(c,m)=>{c?(pass++,console.log('  ✓ '+m)):(fail++,console.log('  ✗ '+m));};

console.log('— 线上入口 hub —');
await page.goto(BASE+'/',{waitUntil:'networkidle'});
const hub=await page.evaluate(()=>({title:document.title,links:[...document.querySelectorAll('.card')].map(a=>a.getAttribute('href'))}));
ok(hub.title.includes('比特工坊'),'hub 标题：'+hub.title);
ok(hub.links.includes('signal-lab.html')&&hub.links.includes('classic.html'),'hub 链接两个游戏：'+hub.links.join(', '));
await page.screenshot({path:'/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/live-hub.png'});

console.log('— 线上信号游戏（公网加载 + 实玩）—');
await page.goto(BASE+'/signal-lab.html',{waitUntil:'networkidle'});
await page.waitForTimeout(500);
await page.selectOption('#speedSel','16');
const n=await page.evaluate(()=>window.__lab.LEVELS.length);
ok(n===143,'线上载入 143 关');
const pal=await page.evaluate(()=>[...document.querySelectorAll('#palette .tool')].map(t=>t.dataset.add));
ok(!pal.includes('schmitt')&&!pal.includes('sampler')&&!pal.includes('and'),'线上开局元件栏无黑箱（只有原子元件）');
// 玩闪烁灯塔（按名字定位）
await page.evaluate(()=>window.__lab.loadLevel(window.__lab.LEVELS.findIndex(l=>l.name==='闪烁灯塔')));
await page.evaluate(()=>window.__lab.buildSolution());
const t0=Date.now();let passed=false;while(Date.now()-t0<6000){if(await page.evaluate(()=>window.__lab.passed)){passed=true;break;}await page.waitForTimeout(100);}
ok(passed,'线上「闪烁灯塔」搭解法后达标');
const lamp=await page.evaluate(()=>!!document.querySelector('#deviceStage .dev-svg'));
ok(lamp,'线上灯泡设备渲染');
await page.screenshot({path:'/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/live-lamp.png'});
ok(errors.length===0,'线上无错误'+(errors.length?': '+errors.slice(0,3).join('|'):''));

console.log('— 线上经典版 —');
await page.goto(BASE+'/classic.html',{waitUntil:'networkidle'});
await page.waitForTimeout(400);
const classic=await page.evaluate(()=>({title:document.title,hasEngine:typeof window.Engine!=='undefined'||!!document.querySelector('script')}));
ok(classic.title.includes('比特工坊'),'经典版标题：'+classic.title);

console.log('— 首页服务索引 —');
await page.goto('https://yuntan.tth-test.top/',{waitUntil:'networkidle'});
const tile=await page.evaluate(()=>{const a=document.querySelector('a[href="/bit-workshop/"]');return a?a.textContent.trim():null;});
ok(!!tile,'首页含比特工坊条目：'+(tile||'').replace(/\s+/g,' '));

console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
await browser.close();process.exit(fail?1:0);
