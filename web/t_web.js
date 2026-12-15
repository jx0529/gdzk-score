const puppeteer = require('/opt/runtime/nodejs/node_modules/puppeteer-core');
const path='/home/user/Doubao/chats/38460535210621698/web/index_merged.html';
(async () => {
  const b = await puppeteer.launch({executablePath:'/usr/local/bin/chromium', args:['--no-sandbox','--disable-dev-shm-usage'], headless:'new'});
  const p = await b.newPage();
  await p.setViewport({width:390,height:844});
  const errs=[];
  p.on('console', m=>{ if(m.type()==='error' && !/lic\.json|ERR_FAILED/.test(m.text())) errs.push(m.text().slice(0,150)); });
  p.on('pageerror', e=>errs.push('PAGEERR '+String(e).slice(0,150)));
  p.on('dialog', d=>d.dismiss());
  await p.goto('file://'+path,{waitUntil:'domcontentloaded',timeout:30000});
  await new Promise(r=>setTimeout(r,2500));
  const s = await p.evaluate(()=>({
    api: window.__GDZK_API||'(空)',
    pill: (document.getElementById('gzUser')||{}).textContent||'(无)',
    mask: !!document.getElementById('gzMask'),
    lic: typeof window.LIC,
    syncLicFn: typeof window.LIC
  }));
  console.log(JSON.stringify(s));
  // 点开登录
  const clicked = await p.evaluate(()=>{ const e=document.getElementById('gzUser'); if(!e) return false; e.click(); return true; });
  await new Promise(r=>setTimeout(r,600));
  const s2 = await p.evaluate(()=>({mask: !!document.getElementById('gzMask'), phone: !!document.getElementById('gzPhone')}));
  console.log('点开:', JSON.stringify(s2), 'clicked=',clicked);
  console.log('ERRORS:', errs.length? errs.slice(0,4):'none');
  await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
