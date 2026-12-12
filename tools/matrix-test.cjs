// matrix-lab 阶段1+2+3 自测：10 关参考解（玩家自搭计数器/译码）+ 蓝图芯片 + 延时器/调色器 + 错误接线被拒 + 无 JS 错误
const { chromium } = require('/Users/tongtianhao/.agents/skills/huashu-design/node_modules/playwright');
const URL = 'file:///Users/tongtianhao/Desktop/myfile/deepseek/developed/bit-workshop/matrix-lab.html';

let pass = 0, fail = 0;
function ok(c, m){ if (c){ pass++; console.log('  ✓ '+m); } else { fail++; console.log('  ✗ FAIL: '+m); } }

(async () => {
  const b = await chromium.launch({ channel:'chrome', headless:true });
  const p = await b.newPage();
  const errs = [];
  p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('PAGEERR '+e.message));
  await p.goto(URL);
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForTimeout(300);

  // ---- 错误接线被拒：只给 G（绿≠红）----
  console.log('[拒绝错误接线]');
  const rej = await p.evaluate(() => {
    const M = window.__ML, S = M.S;
    const scr = S.nodes.find(n => n.type==='screen' && n.params.order===0);
    const m = M.place('miner', -3, -1);
    M.addWire({node:m, port:'y', dir:'out'}, {node:scr, port:'g0', dir:'in'});
    for (let i=0;i<20;i++) M.tick();
    const px = scr.st.px[0][0];
    return { pass: scr.st.pass, errs: scr.st.errs.length, px };
  });
  ok(rej.pass === false, '只接 G 线不算达标（绿≠红）');
  ok(rej.errs > 0, '错误像素被标记');
  ok(rej.px.g > 0.9 && rej.px.r < 0.1, '屏幕确实显示绿色');

  // ---- 清档重开，顺序解 10 关 ----
  console.log('[10 关参考解 · 玩家自搭计数器/译码]');
  await p.evaluate(() => localStorage.clear());
  await p.reload();
  await p.waitForTimeout(300);
  const res = await p.evaluate(() => {
    const M = window.__ML, S = M.S, out = [];
    const scrOf = i => S.nodes.find(n => n.type==='screen' && n.params.order===i);
    const run = n => { for (let i=0;i<n;i++) M.tick(); };
    const W = (a,ap,bn,bp) => M.addWire({node:a,port:ap,dir:'out'},{node:bn,port:bp,dir:'in'});
    let ci = 0;
    const mk = (type) => { let cx,cy; do { cx=-16+(ci%12); cy=-16+Math.floor(ci/12); ci++; } while (S.nodes.some(n=>n.cx===cx&&n.cy===cy)); return M.place(type,cx,cy); };
    const high = M.place('miner', -3, -1);  // dc_hi 恒压
    const trig = M.place('miner', -4, 2);   // sq2 方波
    if (!high || !trig) return { err:'矿放置失败' };
    const setColor = (n, cr,cg,cb) => { n.params = {ci:0, cr, cg, cb}; };

    // 关1：dc_hi → r0
    let scr = scrOf(0); W(high,'y',scr,'r0'); run(20); out.push({lv:1,pass:scr.st.pass});
    // 关2：再接 g0（黄）
    scr = scrOf(1); W(high,'y',scr,'r0'); W(high,'y',scr,'g0'); run(20); out.push({lv:2,pass:scr.st.pass});
    // 关3：2×2 横线
    scr = scrOf(2); W(high,'y',scr,'r0'); W(trig,'y',scr,'trig'); run(200); out.push({lv:3,pass:scr.st.pass});
    // 关4：r0 红 + b1 蓝
    scr = scrOf(3); W(high,'y',scr,'r0'); W(high,'y',scr,'b1'); W(trig,'y',scr,'trig'); run(200); out.push({lv:4,pass:scr.st.pass});
    const memUnlocked = !!S.unlocks.mem;

    // 关5：2×2 单像素 (0,1) —— 模2翻转器（mem + mux反相）
    scr = scrOf(4);
    const ff = mk('mem'), nq = mk('mux'), g = mk('sw');
    W(high,'y',nq,'in0'); W(ff,'q',nq,'sel'); W(nq,'y',ff,'d');
    W(trig,'y',ff,'clk'); W(trig,'y',scr,'trig');
    W(high,'y',g,'in'); W(ff,'q',g,'ctl'); W(g,'y',scr,'r0');
    run(150); out.push({lv:5,pass:scr.st.pass});

    // 关6：3×3 对角线 —— 模3计数器 + 译码
    scr = scrOf(5);
    const q0 = mk('mem'), q1 = mk('mem'), nq0 = mk('mux'), nq1 = mk('mux');
    W(high,'y',nq0,'in0'); W(q0,'q',nq0,'sel');
    W(high,'y',nq1,'in0'); W(q1,'q',nq1,'sel');
    const or01 = mk('mux'); W(q0,'q',or01,'in0'); W(high,'y',or01,'in1'); W(q1,'q',or01,'sel');
    const d0n = mk('mux'); W(high,'y',d0n,'in0'); W(or01,'y',d0n,'sel');
    W(d0n,'y',q0,'d');
    const d1 = mk('sw'); W(nq1,'y',d1,'in'); W(q0,'q',d1,'ctl');
    W(d1,'y',q1,'d');
    W(trig,'y',q0,'clk'); W(trig,'y',q1,'clk'); W(trig,'y',scr,'trig');
    const dec0 = mk('sw'); W(nq1,'y',dec0,'in'); W(nq0,'y',dec0,'ctl');
    const dec2 = mk('sw'); W(q1,'q',dec2,'in'); W(nq0,'y',dec2,'ctl');
    const r0 = mk('sw'); W(high,'y',r0,'in'); W(dec0,'y',r0,'ctl'); W(r0,'y',scr,'r0');
    const r1 = mk('sw'); W(high,'y',r1,'in'); W(d1,'y',r1,'ctl');   W(r1,'y',scr,'r1');
    const r2 = mk('sw'); W(high,'y',r2,'in'); W(dec2,'y',r2,'ctl'); W(r2,'y',scr,'r2');
    run(220); out.push({lv:6,pass:scr.st.pass});

    // 关7：4×4 方框 —— 模4计数器 + XNOR 边列
    scr = scrOf(6);
    const b0 = mk('mem'), b1 = mk('mem'), nb0 = mk('mux'), nb1 = mk('mux');
    W(high,'y',nb0,'in0'); W(b0,'q',nb0,'sel');
    W(high,'y',nb1,'in0'); W(b1,'q',nb1,'sel');
    W(nb0,'y',b0,'d');
    const x10 = mk('mux'); W(b1,'q',x10,'in0'); W(nb1,'y',x10,'in1'); W(b0,'q',x10,'sel'); W(x10,'y',b1,'d');
    W(trig,'y',b0,'clk'); W(trig,'y',b1,'clk'); W(trig,'y',scr,'trig');
    const x01 = mk('mux'); W(b0,'q',x01,'in0'); W(nb0,'y',x01,'in1'); W(b1,'q',x01,'sel');
    const xn = mk('mux'); W(high,'y',xn,'in0'); W(x01,'y',xn,'sel');
    W(high,'y',scr,'r0'); W(high,'y',scr,'r3');
    const m1 = mk('sw'); W(high,'y',m1,'in'); W(xn,'y',m1,'ctl'); W(m1,'y',scr,'r1');
    const m2 = mk('sw'); W(high,'y',m2,'in'); W(xn,'y',m2,'ctl'); W(m2,'y',scr,'r2');
    run(260); out.push({lv:7,pass:scr.st.pass});
    const colorUnlocked = !!S.unlocks.color, delayUnlocked = !!S.unlocks.delay;

    // 关8：2×2 四色 —— 模2计数器 + 调色器
    scr = scrOf(7);
    const f8 = mk('mem'), n8 = mk('mux');
    W(high,'y',n8,'in0'); W(f8,'q',n8,'sel'); W(n8,'y',f8,'d');
    W(trig,'y',f8,'clk'); W(trig,'y',scr,'trig');
    const cR = mk('color'), cG = mk('color'), cB = mk('color'), cY = mk('color');
    setColor(cR,1,0,0); setColor(cG,0,1,0); setColor(cB,0,0,1); setColor(cY,1,1,0);
    W(n8,'y',cR,'en'); W(f8,'q',cG,'en');     // 第0列红、第1列绿
    W(n8,'y',cB,'en'); W(f8,'q',cY,'en');     // 第0列蓝、第1列黄
    for (const s of [cR,cG]) { W(s,'r',scr,'r0'); W(s,'g',scr,'g0'); W(s,'b',scr,'b0'); }
    for (const s of [cB,cY]) { W(s,'r',scr,'r1'); W(s,'g',scr,'g1'); W(s,'b',scr,'b1'); }
    run(150); out.push({lv:8,pass:scr.st.pass});

    // 关9：4×4 字母 L —— 模4计数器 + 译码第0列
    scr = scrOf(8);
    const a0 = mk('mem'), a1 = mk('mem'), na0 = mk('mux'), na1 = mk('mux');
    W(high,'y',na0,'in0'); W(a0,'q',na0,'sel');
    W(high,'y',na1,'in0'); W(a1,'q',na1,'sel');
    W(na0,'y',a0,'d');
    const xa = mk('mux'); W(a1,'q',xa,'in0'); W(na1,'y',xa,'in1'); W(a0,'q',xa,'sel'); W(xa,'y',a1,'d');
    W(trig,'y',a0,'clk'); W(trig,'y',a1,'clk'); W(trig,'y',scr,'trig');
    const z0 = mk('sw'); W(na1,'y',z0,'in'); W(na0,'y',z0,'ctl');    // 第0列
    for (const i of [0,1,2]){ const gg = mk('sw'); W(high,'y',gg,'in'); W(z0,'y',gg,'ctl'); W(gg,'y',scr,'r'+i); }
    W(high,'y',scr,'r3');
    run(260); out.push({lv:9,pass:scr.st.pass});

    // 关10：4×4 棋盘 —— 模4计数器最低位 = 列奇偶
    scr = scrOf(9);
    const e0 = mk('mem'), e1 = mk('mem'), ne0 = mk('mux'), ne1 = mk('mux');
    W(high,'y',ne0,'in0'); W(e0,'q',ne0,'sel');
    W(high,'y',ne1,'in0'); W(e1,'q',ne1,'sel');
    W(ne0,'y',e0,'d');
    const xe = mk('mux'); W(e1,'q',xe,'in0'); W(ne1,'y',xe,'in1'); W(e0,'q',xe,'sel'); W(xe,'y',e1,'d');
    W(trig,'y',e0,'clk'); W(trig,'y',e1,'clk'); W(trig,'y',scr,'trig');
    for (const i of [0,2]){ const gg = mk('sw'); W(high,'y',gg,'in'); W(ne0,'y',gg,'ctl'); W(gg,'y',scr,'r'+i); }  // 偶数列
    for (const i of [1,3]){ const gg = mk('sw'); W(high,'y',gg,'in'); W(e0,'q',gg,'ctl');  W(gg,'y',scr,'r'+i); }  // 奇数列
    run(260); out.push({lv:10,pass:scr.st.pass});

    return { out, memUnlocked, colorUnlocked, delayUnlocked, cur:S.cur, screens:S.nodes.filter(n=>n.type==='screen').length };
  });
  if (res.err){ ok(false, res.err); }
  else {
    for (const r of res.out) ok(r.pass === true, '关卡 '+r.lv+' 参考解达标（玩家自搭）');
    ok(res.memUnlocked === true, '过关4后存储器已解锁');
    ok(res.colorUnlocked === true, '过关7后调色器已解锁');
    ok(res.delayUnlocked === true, '过关7后延时器已解锁');
    ok(res.cur === 10, '10 关全部完成 cur='+res.cur);
    ok(res.screens === 10, '10 块屏幕在地图上 screens='+res.screens);
  }

  // ---- 蓝图芯片 ----
  console.log('[蓝图芯片]');
  const bp = await p.evaluate(() => {
    const M = window.__ML, S = M.S;
    const W = (a,ap,bn,bp) => M.addWire({node:a,port:ap,dir:'out'},{node:bn,port:bp,dir:'in'});
    let ci = 500;
    const mk = (type) => { let cx,cy; do { cx=20+(ci%12); cy=-16+Math.floor(ci/12); ci++; } while (S.nodes.some(n=>n.cx===cx&&n.cy===cy)); return M.place(type,cx,cy); };
    const hB = M.place('miner', 1, 4);
    if (!hB) return { err:'第二矿放置失败' };
    const ffB = mk('mem'), nqB = mk('mux');
    W(hB,'y',nqB,'in0'); W(ffB,'q',nqB,'sel'); W(nqB,'y',ffB,'d');
    const b = M.makeBlueprint('翻转器', [hB.id, ffB.id, nqB.id]);
    if (!b) return { err:'makeBlueprint 失败' };
    S.blueprints.push(b);
    const chip = M.placeChip(b.id, 30, 6);
    if (!chip) return { err:'placeChip 失败' };
    const clkP = b.ports.find(p=>p.node===ffB.id && p.port==='clk' && p.dir==='in');
    const qP   = b.ports.find(p=>p.node===ffB.id && p.port==='q'   && p.dir==='out');
    if (!clkP || !qP) return { err:'端口推导缺 clk/q', ports:b.ports.map(p=>p.dir+':'+p.label) };
    const trig = S.nodes.find(n=>n.type==='miner' && n.st.ore==='sq2');
    W(trig,'y',chip,clkP.name);
    const seq = [];
    for (let i=0;i<120;i++){ M.tick(); seq.push(chip.out[qP.name]||0); }
    let toggles = 0; for (let i=1;i<seq.length;i++) if (seq[i]!==seq[i-1]) toggles++;
    return { name:b.name, ni:b.ports.filter(p=>p.dir==='in').length, no:b.ports.filter(p=>p.dir==='out').length,
             labels:b.ports.map(p=>p.dir+':'+p.label), toggles, chipOut:chip.out[qP.name] };
  });
  if (bp.err){ ok(false, bp.err + (bp.ports?(' ports='+JSON.stringify(bp.ports)):'')); }
  else {
    ok(bp.toggles >= 3, '芯片输出随触发键翻转 toggles='+bp.toggles);
    ok(bp.ni >= 1 && bp.no >= 1, '蓝图端口推导 '+bp.ni+'入/'+bp.no+'出 '+JSON.stringify(bp.labels));
    ok(bp.chipOut !== undefined, '芯片输出可读 chipOut='+bp.chipOut);
  }

  // ---- 延时器：out(t) = in(t-N-1) 逐拍吻合（含全局 1 拍同步延迟）----
  console.log('[延时器]');
  const dl = await p.evaluate(() => {
    const M = window.__ML, S = M.S;
    const W = (a,ap,bn,bp) => M.addWire({node:a,port:ap,dir:'out'},{node:bn,port:bp,dir:'in'});
    let ci = 900;
    const mk = (type) => { let cx,cy; do { cx=-30+(ci%10); cy=10+Math.floor(ci/10); ci++; } while (S.nodes.some(n=>n.cx===cx&&n.cy===cy)); return M.place(type,cx,cy); };
    const trig = S.nodes.find(n=>n.type==='miner' && n.st.ore==='sq2');
    const d = mk('delay'); d.params = {ni:2, n:4}; d.st.buf = [];
    W(trig,'y',d,'in');
    const tin = [], tout = [];
    for (let i=0;i<200;i++){ M.tick(); tin.push(trig.out.y||0); tout.push(d.out.y||0); }
    // N=4 → out(t) 应等于 in(t-5)
    let bad = 0;
    for (let t=5; t<200; t++) if (Math.abs(tout[t]-tin[t-5]) > 0.01) bad++;
    return { N:4, bad, tin:tin.slice(0,12).map(v=>v>0.5?1:0), tout:tout.slice(0,12).map(v=>v>0.5?1:0) };
  });
  ok(dl.bad === 0, '延时器 N=4：out(t)=in(t-5) 逐拍吻合 bad='+dl.bad+' in='+JSON.stringify(dl.tin)+' out='+JSON.stringify(dl.tout));

  // ---- 调色器：使能高输出配置色，使能低输出 0 ----
  console.log('[调色器]');
  const col = await p.evaluate(() => {
    const M = window.__ML, S = M.S;
    const W = (a,ap,bn,bp) => M.addWire({node:a,port:ap,dir:'out'},{node:bn,port:bp,dir:'in'});
    let ci = 950;
    const mk = (type) => { let cx,cy; do { cx=-30+(ci%10); cy=20+Math.floor(ci/10); ci++; } while (S.nodes.some(n=>n.cx===cx&&n.cy===cy)); return M.place(type,cx,cy); };
    const c = mk('color'); c.params = {ci:3, cr:1, cg:1, cb:0};
    const hi = mk('mux'); hi.params = {};   // 用一个恒高源：直接用 dc_hi 矿
    const src = S.nodes.find(n=>n.type==='miner' && n.st.ore==='dc_hi');
    W(src,'y',c,'en');
    for (let i=0;i<10;i++) M.tick();
    const on = { r:c.out.r, g:c.out.g, b:c.out.b };
    c.params = {ci:0, cr:0, cg:0, cb:0};
    for (let i=0;i<10;i++) M.tick();
    const off = { r:c.out.r, g:c.out.g, b:c.out.b };
    return { on, off };
  });
  ok(col.on.r===1 && col.on.g===1 && col.on.b===0, '调色器使能高时输出配置色（黄）'+JSON.stringify(col.on));
  ok(col.off.r===0 && col.off.g===0 && col.off.b===0, '调色器配置为黑时输出 0 '+JSON.stringify(col.off));

  // ---- 持久化 ----
  console.log('[持久化]');
  await p.evaluate(() => window.__ML.save());
  await p.reload();
  await p.waitForTimeout(300);
  const after = await p.evaluate(() => ({ cur: window.__ML.S.cur, bp: window.__ML.S.blueprints.length, mem: !!window.__ML.S.unlocks.mem, color: !!window.__ML.S.unlocks.color }));
  ok(after.cur === 10, '重载后 cur 仍为 10');
  ok(after.bp === 1, '重载后蓝图保留 bp='+after.bp);
  ok(after.mem && after.color, '重载后解锁保留');

  console.log('[运行时]');
  ok(errs.length === 0, '无 JS 错误' + (errs.length? ' → '+errs.slice(0,3).join(' | ') : ''));

  await b.close();
  console.log('\n'+pass+' 通过 / '+fail+' 失败');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
