import { chromium } from '/Users/tongtianhao/.agents/skills/huashu-design/node_modules/playwright/index.mjs';
const url='file:///Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/signal-lab.html';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto(url);await page.waitForTimeout(500);
let pass=0,fail=0;const ok=(c,m)=>{c?(pass++,console.log('  ✓ '+m)):(fail++,console.log('  ✗ '+m));};
const wire=(from,to)=>page.evaluate(([f,t])=>{window.__lab.tryWire(f[0],f[1],'out');window.__lab.tryWire(t[0],t[1],'in');},[from,to]);
const waitPass=async(ms=6000)=>{const t0=Date.now();while(Date.now()-t0<ms){if(await page.evaluate(()=>window.__lab.passed))return true;await page.waitForTimeout(150);}return false;};

console.log('— 加载与关卡结构 —');
ok(errors.length===0,'无错误'+(errors.length?': '+errors.join('|'):''));
const struct=await page.evaluate(()=>({level:window.__lab.curLevel,nodes:window.__lab.graph.nodes.map(n=>({id:n.id,type:n.type,fixed:!!n.fixed})),name:window.__lab.LEVELS[0].name}));
ok(struct.level===0&&struct.name==='反相器','默认载入关卡 1 反相器');
ok(struct.nodes.some(n=>n.id==='src'&&n.fixed)&&struct.nodes.some(n=>n.id==='goal'&&n.type==='target'&&n.fixed),'含固定信号源 src + 目标点 goal');

console.log('— 关卡 1：反相器（source→非门→目标）—');
await page.evaluate(()=>window.__lab.addNode('not'));
const notId=await page.evaluate(()=>window.__lab.graph.nodes.filter(n=>!n.fixed).pop().id);
await wire(['src','y'],[notId,'x']);await wire([notId,'y'],['goal','x']);
ok(await waitPass(),'搭建非门后目标达标');
const wave1=await page.evaluate(()=>{const cv=document.querySelector('#wireCanvas');const ctx=cv.getContext('2d');const d=ctx.getImageData(0,0,cv.width,cv.height).data;let bright=0;for(let i=0;i<d.length;i+=4)if(d[i]>120||d[i+1]>120||d[i+2]>120)bright++;return bright;});
ok(wave1>300,`导线上有流动波形像素 (${wave1} 亮点)`);
await page.screenshot({path:'/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/lab-lv1.png'});

console.log('— 关卡 2：比较器（正弦→运放+参考→目标）—');
await page.evaluate(()=>window.__lab.loadLevel(1));await page.waitForTimeout(200);
await page.evaluate(()=>{window.__lab.addNode('opamp');window.__lab.addNode('ref');});
const ids2=await page.evaluate(()=>{const ns=window.__lab.graph.nodes.filter(n=>!n.fixed);return{amp:ns.find(n=>n.type==='opamp').id,ref:ns.find(n=>n.type==='ref').id};});
await wire(['src','y'],[ids2.amp,'a']);await wire([ids2.ref,'y'],[ids2.amp,'b']);await wire([ids2.amp,'y'],['goal','x']);
ok(await waitPass(),'搭建比较器后目标达标');
await page.screenshot({path:'/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/lab-lv2.png'});

console.log('— 关卡 3：与门（A,B→与门→目标）—');
await page.evaluate(()=>window.__lab.loadLevel(2));await page.waitForTimeout(200);
await page.evaluate(()=>window.__lab.addNode('and'));
const andId=await page.evaluate(()=>window.__lab.graph.nodes.filter(n=>!n.fixed).pop().id);
await wire(['a','y'],[andId,'a']);await wire(['b','y'],[andId,'b']);await wire([andId,'y'],['goal','x']);
ok(await waitPass(),'搭建与门后目标达标');
await page.screenshot({path:'/Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/tools/lab-lv3.png'});

console.log('— 错误电路不达标 —');
await page.evaluate(()=>window.__lab.loadLevel(0));await page.waitForTimeout(200);
await page.evaluate(()=>window.__lab.addNode('not'));
const nid3=await page.evaluate(()=>window.__lab.graph.nodes.filter(n=>!n.fixed).pop().id);
await wire(['src','y'],[nid3,'x']); // 只连到非门，未接目标
await page.waitForTimeout(2500);
ok(!(await page.evaluate(()=>window.__lab.passed)),'未接目标时不达标');
const status=await page.evaluate(()=>document.querySelector('#matchStatus').textContent);
ok(status.includes('未连接'),`状态提示「${status}」`);

console.log('— 元件库分类 + 悬停 —');
const cats=await page.evaluate(()=>[...document.querySelectorAll('.cat-group')].map(g=>g.querySelector('.cat-title').textContent));
ok(cats.includes('逻辑')&&cats.includes('测量'),'元件按类别分组');
await page.hover('.tool[data-add="not"]');await page.waitForTimeout(200);
const tip=await page.evaluate(()=>{const t=document.querySelector('#tooltip');return{show:t.classList.contains('show'),desc:t.querySelector('.tt-desc')?.textContent||''};});
ok(tip.show&&tip.desc.length>8,'悬停显示功能说明');

ok(errors.length===0,'全程无错误'+(errors.length?': '+errors.join('|'):''));
console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
await browser.close();process.exit(fail?1:0);
