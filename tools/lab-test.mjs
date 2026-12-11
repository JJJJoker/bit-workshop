import { chromium } from '/Users/tongtianhao/.agents/skills/huashu-design/node_modules/playwright/index.mjs';
const url='file:///Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/signal-lab.html';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];
page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
page.on('pageerror',e=>errors.push('PAGEERROR: '+e.message));
await page.goto(url);
await page.waitForTimeout(600);
let pass=0,fail=0;
const ok=(c,msg)=>{if(c){pass++;console.log('  ✓ '+msg);}else{fail++;console.log('  ✗ '+msg);}};

console.log('— 加载与运行 —');
ok(errors.length===0,'无控制台错误'+(errors.length?': '+errors.join('|'):''));
const t0=await page.evaluate(()=>window.__lab.sim.t);
await page.waitForTimeout(500);
const t1=await page.evaluate(()=>window.__lab.sim.t);
ok(t1>t0,`tick 实时推进 (${t0}→${t1})`);
ok(await page.evaluate(()=>window.__lab.running),'默认运行中');

console.log('— 延迟预设：正弦 + 相移 —');
const delayCheck=await page.evaluate(()=>{
  const g=JSON.parse(JSON.stringify(window.__lab.graph));
  const sim=window.__lab.createSim(g);const src=[],dly=[];
  for(let i=0;i<200;i++){const s=sim.tick();src.push(s.values.src.y);dly.push(s.values.dly.y);}
  const varies=new Set(src.map(v=>v.toFixed(2))).size>10;
  const inRange=src.every(v=>v>=0&&v<=1);
  let shiftOk=true;for(let i=25;i<200;i++)if(Math.abs(dly[i]-src[i-20])>1e-9)shiftOk=false;
  return{varies,inRange,shiftOk,min:Math.min(...src),max:Math.max(...src)};
});
ok(delayCheck.varies,'信号源连续变化（正弦）');
ok(delayCheck.inRange&&delayCheck.min<0.1&&delayCheck.max>0.9,`电平在 0~1 全幅 (${delayCheck.min.toFixed(2)}~${delayCheck.max.toFixed(2)})`);
ok(delayCheck.shiftOk,'延迟器输出 = 20 tick 前的输入（相移正确）');

console.log('— 环振器预设：反馈振荡 —');
await page.evaluate(()=>window.__lab.loadPreset('ring'));
await page.waitForTimeout(300);
const ringCheck=await page.evaluate(()=>{
  const g=JSON.parse(JSON.stringify(window.__lab.graph));
  const sim=window.__lab.createSim(g);const inv=[];
  for(let i=0;i<200;i++)inv.push(sim.tick().values.inv.y);
  const has0=inv.includes(0),has1=inv.includes(1);
  const transitions=inv.filter((v,i)=>i>0&&v!==inv[i-1]).length;
  let periodOk=true;for(let i=40;i<200;i++)if(inv[i]!==inv[i-20])periodOk=false;
  let halfOk=true;for(let i=40;i<200;i++)if(inv[i]===inv[i-10])halfOk=false;
  return{has0,has1,transitions,periodOk,halfOk};
});
ok(ringCheck.has0&&ringCheck.has1,'环振器输出含 0 与 1（振荡）');
ok(ringCheck.transitions>5,`多次翻转 (${ringCheck.transitions} 次)`);
ok(ringCheck.periodOk,'振荡周期 = 2×延迟 = 20 tick');
ok(ringCheck.halfOk,'半周期反相（互补方波）');

console.log('— 比较器预设：模拟→数字 —');
await page.evaluate(()=>window.__lab.loadPreset('comp'));
await page.waitForTimeout(300);
const compCheck=await page.evaluate(()=>{
  const g=JSON.parse(JSON.stringify(window.__lab.graph));
  const sim=window.__lab.createSim(g);let ok=true,hi=0,lo=0;
  for(let i=0;i<200;i++){const s=sim.tick();const expect=s.values.src.y>0.5?1:0;if(s.values.amp.y!==expect)ok=false;if(s.values.amp.y===1)hi++;else lo++;}
  return{ok,hi,lo};
});
ok(compCheck.ok,'运放输出 = (正弦>0.5)?1:0 逐 tick 正确');
ok(compCheck.hi>20&&compCheck.lo>20,`输出方波占空比合理 (高${compCheck.hi}/低${compCheck.lo})`);

console.log('— 时钟分频预设 —');
await page.evaluate(()=>window.__lab.loadPreset('clock'));
await page.waitForTimeout(300);
const clockCheck=await page.evaluate(()=>{
  const g=JSON.parse(JSON.stringify(window.__lab.graph));
  const sim=window.__lab.createSim(g);const clk=[],inv=[];
  for(let i=0;i<200;i++){const s=sim.tick();clk.push(s.values.clk.y);inv.push(s.values.inv.y);}
  const square=clk.every(v=>v===0||v===1);
  const trans=clk.filter((v,i)=>i>0&&v!==clk[i-1]).length;
  let invOk=true;for(let i=20;i<200;i++)if(inv[i]!==(clk[i-12]>=0.5?0:1))invOk=false;
  return{square,trans,invOk};
});
ok(clockCheck.square&&clockCheck.trans>5,`时钟为方波 (${clockCheck.trans} 次翻转)`);
ok(clockCheck.invOk,'延迟+非门链路正确');

console.log('— 示波器渲染 —');
await page.evaluate(()=>window.__lab.loadPreset('delay'));
await page.waitForTimeout(900);
const scopePix=await page.evaluate(()=>{
  const cv=document.querySelector('#scope');const ctx=cv.getContext('2d');
  const d=ctx.getImageData(0,0,cv.width,cv.height).data;let bright=0;
  for(let i=0;i<d.length;i+=4){if(d[i]>120||d[i+1]>120||d[i+2]>120)bright++;}
  return{bright,total:d.length/4,w:cv.width,h:cv.height};
});
ok(scopePix.bright>500,`示波器有迹线像素 (${scopePix.bright} 亮点, ${scopePix.w}×${scopePix.h})`);
const legendN=await page.evaluate(()=>document.querySelectorAll('.legend-row').length);
ok(legendN>=3,`图例 ${legendN} 条迹线`);

console.log('— 交互：添加/连线/删除 —');
const inter=await page.evaluate(()=>{
  const before=window.__lab.graph.nodes.length;
  document.querySelector('[data-add="ref"]').click();
  const after=window.__lab.graph.nodes.length;
  return{before,after};
});
ok(inter.after===inter.before+1,'点击元件库添加节点');

// 截图三个预设
for(const p of ['delay','ring','comp']){
  await page.evaluate(k=>window.__lab.loadPreset(k),p);
  await page.waitForTimeout(1100);
  await page.screenshot({path:`/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/lab-${p}.png`});
}
console.log('  截图已保存 lab-delay/ring/comp.png');
console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
if(errors.length)console.log('控制台错误:',errors);
await browser.close();
process.exit(fail?1:0);
