const puppeteer = require('/opt/runtime/nodejs/node_modules/puppeteer-core');
(async () => {
  const b = await puppeteer.launch({executablePath:'/usr/local/bin/chromium', args:['--no-sandbox','--disable-dev-shm-usage'], headless:'new'});
  const p = await b.newPage();
  await p.setViewport({width:390,height:900});
  const errs=[];
  p.on('pageerror', e=>errs.push('PAGEERR '+String(e).slice(0,160)));
  p.on('dialog', d=>d.dismiss());
  await p.evaluateOnNewDocument(() => {
    window.__acctPost = function(){ return { then: function(cb){ cb({ok:true,count:7,users:1,
      all:[{name:'曾德鑫',phone:'137****8557',dev:'web|Mozilla/5.0 (X11; Linux)',last:'2026-12-15T15:57:59Z',times:7}]}); return {catch:function(){}}; } }; };
  });
  await p.goto('file:///home/user/Doubao/chats/38460535210621698/app/assets/index.html',{waitUntil:'domcontentloaded',timeout:30000});
  await new Promise(r=>setTimeout(r,1200));
  // account.js 加载完会覆盖 __acctPost，所以这里再包一层
  await p.evaluate(()=>{
    window.__acctPost = function(){ return { then: function(cb){ cb({ok:true,count:7,users:1,
      all:[{name:'曾德鑫',phone:'137****8557',dev:'web|Mozilla/5.0 (X11; Linux)',last:'2026-12-15T15:57:59Z',times:7}]}); return {catch:function(){}}; } }; };
  });
  const r1 = await p.evaluate(()=>{ try { return JSON.stringify(window.LIC.activate('DDUXA-DLBV7-2457X-6MT3S')); } catch(e){ return 'ERR '+e.message; } });
  console.log('激活:', r1);
  const clicked = await p.evaluate(()=>{
    var btn = document.querySelector('nav button[data-v="about"]');
    if(!btn) return 'no about btn';
    btn.click(); return 'clicked';
  });
  console.log('切说明页:', clicked);
  await new Promise(r=>setTimeout(r,900));
  const html = await p.evaluate(()=>{ var e=document.getElementById('licuse'); return e? e.innerHTML.slice(0,500) : '(没有 #licuse)'; });
  console.log('渲染:\n'+html);
  await p.screenshot({path:'/home/user/Doubao/chats/38460535210621698/web/shot_use.png', fullPage:false});
  console.log('ERRORS:', errs.length? errs.slice(0,3):'none');
  await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
