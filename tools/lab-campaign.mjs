import { chromium } from '/Users/tongtianhao/.agents/skills/huashu-design/node_modules/playwright/index.mjs';
const url='file:///Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/signal-lab.html';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto(url);await page.waitForTimeout(400);
await page.selectOption('#speedSel','16');
let pass=0,fail=0;const ok=(c,m)=>{c?(pass++,console.log('  ✓ '+m)):(fail++,console.log('  ✗ '+m));};
const waitPass=async(ms=6000)=>{const t0=Date.now();while(Date.now()-t0<ms){if(await page.evaluate(()=>window.__lab.passed))return true;await page.waitForTimeout(80);}return false;};

const meta=await page.evaluate(()=>({n:window.__lab.LEVELS.length,topics:window.__lab.TOPICS,names:window.__lab.LEVELS.map(l=>l.name),devices:window.__lab.LEVELS.map(l=>l.device),free:window.__lab.LEVELS.map(l=>!!l.free),interactive:window.__lab.LEVELS.map(l=>!!l.interactive)}));
console.log(`— ${meta.n} 关全可解验证 — 主题: ${meta.topics.join(' / ')}`);
const results=[];
for(let i=0;i<meta.n;i++){
  if(meta.free[i]){console.log(`  - 关${String(i+1).padStart(2,'0')} [${meta.devices[i]}] ${meta.names[i]}（自由地图，跳过达标）`);continue;}
  await page.evaluate(k=>window.__lab.loadLevel(k),i);
  await page.evaluate(()=>window.__lab.buildSolution());
  if(meta.interactive[i])await page.evaluate(()=>{window.__lab.autoInput=true;});
  const p=await waitPass();results.push(p);
  console.log(`  ${p?'✓':'✗'} 关${String(i+1).padStart(2,'0')} [${meta.devices[i]}] ${meta.names[i]}`);
  p?pass++:fail++;
}
const playable=meta.n-(meta.free.filter(Boolean).length);
ok(results.every(Boolean),`全部 ${playable} 关参考解法可达标`);

console.log('— 模拟章节设备响应 —');
await page.evaluate(()=>window.__lab.loadLevel(window.__lab.LEVELS.findIndex(l=>l.name==='闪烁灯塔')));
await page.evaluate(()=>window.__lab.buildSolution());
await page.waitForTimeout(1200);
const lamp=await page.evaluate(()=>{const s=document.querySelector('#deviceStage');return{hasSvg:!!s.querySelector('.dev-svg'),cap:s.querySelector('.dev-cap')?.textContent||''};});
ok(lamp.hasSvg&&lamp.cap.includes('灯泡'),'闪烁灯塔渲染灯泡设备');
const osc=await page.evaluate(()=>{const d=window.__lab.traces.get('goal').data;const mn=Math.min(...d),mx=Math.max(...d);return{min:mn,max:mx,oscillates:mx-mn>0.5};});
ok(osc.oscillates,`弛张振荡器自激振荡 (电平 ${osc.min.toFixed(2)}~${osc.max.toFixed(2)})`);
await page.screenshot({path:'/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/lab-analog-lamp.png'});
await page.evaluate(()=>window.__lab.loadLevel(window.__lab.LEVELS.findIndex(l=>l.name==='记忆开关')));
await page.evaluate(()=>window.__lab.buildSolution());
await page.evaluate(()=>{window.__lab.autoInput=false;});
const tap=async id=>page.evaluate(sid=>{const el=document.querySelector('.node[data-node="'+sid+'"]');if(el){el.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:1,clientY:1}));el.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:1,clientY:1}));}},id);
await tap('S');await page.waitForTimeout(700);
const hi=await page.evaluate(()=>{const d=window.__lab.traces.get('goal').data;return d.slice(-20).every(v=>v>0.7);});
await tap('R');await page.waitForTimeout(700);
const lo=await page.evaluate(()=>{const d=window.__lab.traces.get('goal').data;return d.slice(-20).every(v=>v<0.3);});
ok(hi&&lo,'记忆开关：点S灯亮、点R灯灭（开关输入生效）');
await page.screenshot({path:'/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/lab-latch.png'});

console.log('— 构造式可玩性（解法只用已解锁元件）—');
const validity=await page.evaluate(()=>{
  const PRIM=window.__lab.PRIMITIVES;
  const unlocked=new Set();const bad=[];
  window.__lab.LEVELS.forEach((lv,i)=>{
    const allowed=new Set([...PRIM,...unlocked]);
    for(const n of (lv.solution.nodes||[])){if(!allowed.has(n.type))bad.push(`关${i+1}${lv.name}用了未解锁的${n.type}`);}
    if(lv.builds)unlocked.add(lv.builds);
  });
  return bad;
});
ok(validity.length===0,'所有关卡解法只用原子元件+已解锁蓝图'+(validity.length?': '+validity.join('; '):''));

console.log('— 关卡地图 —');
await page.evaluate(()=>{window.__lab.renderMap();document.querySelector('#mapOverlay').classList.add('show');});
await page.waitForTimeout(200);
const map=await page.evaluate(()=>({topics:document.querySelectorAll('.map-topic').length,tiles:document.querySelectorAll('.map-tile').length,done:document.querySelectorAll('.map-tile.done').length}));
ok(map.topics===meta.topics.length&&map.tiles===meta.n,`地图 ${map.topics} 主题 ${map.tiles} 关`);
ok(map.done===meta.n-(meta.free.filter(Boolean).length),`可玩关卡全部达标 (${map.done})`);
await page.screenshot({path:'/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/lab-map2.png'});

ok(errors.length===0,'全程无错误'+(errors.length?': '+errors.slice(0,3).join('|'):''));
console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
await browser.close();process.exit(fail?1:0);
