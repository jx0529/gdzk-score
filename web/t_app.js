const puppeteer = require('/opt/runtime/nodejs/node_modules/puppeteer-core');
(async () => {
  const b = await puppeteer.launch({executablePath:'/usr/local/bin/chromium', args:['--no-sandbox','--disable-dev-shm-usage'], headless:'new'});
  const p = await b.newPage();
  await p.setViewport({width:390,height:844});
  const errs=[];
  p.on('console', m=>{ if(m.type()==='error') errs.push(m.text().slice(0,160)); });
  p.on('pageerror', e=>errs.push('PAGEERR '+String(e).slice(0,160)));
  p.on('dialog', d=>d.dismiss());
  await p.goto('file:///home/user/Doubao/chats/38460535210621698/app/assets/index.html',{waitUntil:'domcontentloaded',timeout:30000});
  await new Promise(r=>setTimeout(r,2000));
  const s1 = await p.evaluate(()=>({
    pill: (document.getElementById('acPill')||{}).textContent||'(无)',
    pillRect: (()=>{const e=document.getElementById('acPill'); if(!e) return null; const r=e.getBoundingClientRect(); return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)};})(),
    acc: typeof window.ACC,
    mask: !!document.getElementById('acMask')
  }));
  console.log('初始:',JSON.stringify(s1));
  await p.click('#acPill');
  await new Promise(r=>setTimeout(r,400));
  const s2 = await p.evaluate(()=>({
    mask: !!document.getElementById('acMask'),
    go: (document.getElementById('acGo')||{}).textContent||'',
    fields: ['acName','acPhone','acPwd','acGo','acSkip','acErr'].map(id=>!!document.getElementById(id))
  }));
  console.log('点开:',JSON.stringify(s2));
  await p.screenshot({path:'/home/user/Doubao/chats/38460535210621698/web/shot_app_login.png'});
  console.log('ERRORS:', errs.length? errs.slice(0,4):'none');
  await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
