const puppeteer = require('/opt/runtime/nodejs/node_modules/puppeteer-core');
(async () => {
  const b = await puppeteer.launch({executablePath:'/usr/local/bin/chromium', args:['--no-sandbox','--disable-dev-shm-usage'], headless:'new'});
  const p = await b.newPage();
  await p.setViewport({width:390,height:844});
  const errs=[];
  p.on('pageerror', e=>errs.push('PAGEERR '+String(e).slice(0,160)));
  p.on('dialog', d=>d.dismiss());
  // 模拟 App 原生桥（注入名 Android）
  await p.evaluateOnNewDocument(() => {
    window.__calls = [];
    window.Android = {
      devId: () => 'dev-test-1',
      toast: (m) => { window.__toast = m; },
      httpGet: (url) => { window.__calls.push(['GET', url]); 
        if (url.indexOf('/api/mylic')>=0) return JSON.stringify({ok:true,list:[{code:'DDUXA-DLBV7-2457X-6MT3S'}]});
        if (url.indexOf('/api/me')>=0) return JSON.stringify({ok:true,user:{name:'曾同学',phone:'13700001234'}});
        return ''; },
      post: (url, body, cb) => {
        window.__calls.push(['POST', url, body]);
        setTimeout(() => {
          if (window.__acctCb && window.__acctCb[cb]) {
            window.__acctCb[cb](200, JSON.stringify({ok:true, token:'TK123', user:{name:'曾同学', phone:'13700001234'}}));
          }
        }, 20);
      }
    };
  });
  await p.goto('file:///home/user/Doubao/chats/38460535210621698/app/assets/index.html',{waitUntil:'domcontentloaded',timeout:30000});
  await new Promise(r=>setTimeout(r,1500));
  await p.click('#acPill');
  await new Promise(r=>setTimeout(r,300));
  await p.type('#acPhone','13700001234');
  await p.type('#acPwd','abc123456');
  await p.click('#acGo');
  await new Promise(r=>setTimeout(r,1200));
  const out = await p.evaluate(()=>({
    calls: window.__calls,
    token: localStorage.getItem('gdzk_token'),
    user: localStorage.getItem('gdzk_user'),
    pill: (document.getElementById('acPill')||{}).textContent,
    mask: !!document.getElementById('acMask'),
    toast: window.__toast||'',
    lic: (function(){ try { return window.LIC.status(); } catch(e){ return String(e); } })()
  }));
  console.log(JSON.stringify(out,null,1));
  console.log('ERRORS:', errs.length? errs.slice(0,3):'none');
  await b.close();
})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
