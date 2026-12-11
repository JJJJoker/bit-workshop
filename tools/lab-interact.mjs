import { chromium } from '/Users/tongtianhao/.agents/skills/huashu-design/node_modules/playwright/index.mjs';
const url='file:///Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/signal-lab.html';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
await page.goto(url);await page.waitForTimeout(500);
let pass=0,fail=0;const ok=(c,m)=>{c?(pass++,console.log('  ✓ '+m)):(fail++,console.log('  ✗ '+m));};

console.log('— 布局审计 —');
const layout=await page.evaluate(()=>{
  const wrap=document.querySelector('#canvasWrap').getBoundingClientRect();
  const nodes=[...document.querySelectorAll('.node')].map(n=>{const r=n.getBoundingClientRect();return{id:n.dataset.node,left:r.left-wrap.left,top:r.top-wrap.top,right:r.right-wrap.left,bottom:r.bottom-wrap.top,w:r.width,h:r.height};});
  const inBounds=nodes.every(n=>n.left>=0&&n.top>=0&&n.right<=wrap.width+1&&n.bottom<=wrap.height+1);
  const wires=[...document.querySelectorAll('path.wire')].map(p=>p.getAttribute('d'));
  const wiresValid=wires.every(d=>d&&d.startsWith('M')&&d.includes('C'));
  const scope=document.querySelector('#scope').getBoundingClientRect();
  const ports=[...document.querySelectorAll('.port')].map(p=>{const r=p.getBoundingClientRect();const nr=p.closest('.node').getBoundingClientRect();return{dir:p.dataset.dir,relX:r.left-nr.left,inLeft:p.dataset.dir==='in'?r.left-nr.left<8:null,outRight:p.dataset.dir==='out'?r.right-nr.left>nr.width-8:null};});
  const portsOk=ports.every(p=>p.dir==='in'?p.inLeft:p.outRight);
  return{nodeCount:nodes.length,inBounds,wireCount:wires.length,wiresValid,scopeW:scope.width,scopeH:scope.height,portsOk,wrapW:wrap.width,wrapH:wrap.height,nodes};
});
ok(layout.inBounds,`所有节点在画布内 (${layout.nodeCount} 个, 画布 ${Math.round(layout.wrapW)}×${Math.round(layout.wrapH)})`);
ok(layout.wiresValid,`导线均为有效贝塞尔路径 (${layout.wireCount} 条)`);
ok(layout.portsOk,'输入端口在左缘 / 输出端口在右缘');
ok(layout.scopeW>300&&layout.scopeH>400,`示波器尺寸充足 (${Math.round(layout.scopeW)}×${Math.round(layout.scopeH)})`);
console.log('  节点位置:',layout.nodes.map(n=>`${n.id}(${Math.round(n.left)},${Math.round(n.top)})`).join(' '));

console.log('— 连线交互 —');
const wireTest=await page.evaluate(()=>{
  window.__lab.loadPreset('delay');
  const before=window.__lab.graph.wires.length;
  // 添加一个探针，从 src 输出连到新探针输入
  document.querySelector('[data-add="probe"]').click();
  const newNode=window.__lab.graph.nodes[window.__lab.graph.nodes.length-1];
  const outPort=document.querySelector(`.port[data-node="src"][data-port="y"][data-dir="out"]`);
  outPort.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  const inPort=document.querySelector(`.port[data-node="${newNode.id}"][data-port="x"][data-dir="in"]`);
  inPort.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  const after=window.__lab.graph.wires.length;
  const hasNew=window.__lab.graph.wires.some(w=>w.from.node==='src'&&w.to.node===newNode.id);
  return{before,after,hasNew};
});
ok(wireTest.hasNew&&wireTest.after===wireTest.before+1,`点输出→点输入成功连线 (${wireTest.before}→${wireTest.after})`);

console.log('— 调参交互 —');
const paramTest=await page.evaluate(()=>{
  window.__lab.loadPreset('delay');
  const dly=window.__lab.graph.nodes.find(n=>n.type==='delay');
  // 选中延迟器
  document.querySelector(`.node[data-node="${dly.id}"] .node-head`).dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  const slider=document.querySelector('[data-param="delay"]');
  const exists=!!slider;
  if(slider){slider.value='40';slider.dispatchEvent(new Event('input',{bubbles:true}));}
  const changed=dly.params.delay===40;
  return{exists,changed};
});
ok(paramTest.exists,'选中延迟器显示延迟滑块');
ok(paramTest.changed,'拖动滑块更新延迟参数=40');

console.log('— 删除交互 —');
const delTest=await page.evaluate(()=>{
  window.__lab.loadPreset('comp');
  const before=window.__lab.graph.nodes.length;
  const ref=window.__lab.graph.nodes.find(n=>n.type==='ref');
  document.querySelector(`.node[data-node="${ref.id}"] .node-head`).dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));
  document.querySelector('#delNode').click();
  const after=window.__lab.graph.nodes.length;
  const wiresAfter=window.__lab.graph.wires.every(w=>w.from.node!==ref.id&&w.to.node!==ref.id);
  return{before,after,wiresAfter};
});
ok(delTest.after===delTest.before-1&&delTest.wiresAfter,'删除元件并清除其连线');

console.log('— 暂停/运行 —');
const pauseTest=await page.evaluate(async()=>{
  window.__lab.loadPreset('ring');
  const t0=window.__lab.sim.t;
  document.querySelector('#runBtn').click(); // 暂停
  const paused=!window.__lab.running;
  await new Promise(r=>setTimeout(r,300));
  const t1=window.__lab.sim.t;
  document.querySelector('#runBtn').click(); // 恢复
  return{paused,frozen:t1===t0};
});
ok(pauseTest.paused&&pauseTest.frozen,'暂停后 tick 冻结');

ok(errors.length===0,'全程无页面错误'+(errors.length?': '+errors.join('|'):''));
console.log(`\n结果: ${pass} 通过, ${fail} 失败`);
await browser.close();process.exit(fail?1:0);
