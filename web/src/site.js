/* ============================================================
   网页版兼容层（只在网页里加载，APK 内不会用到）
   1. 把主页面依赖的 window.Android 用浏览器能力补齐
   2. 登录 / 注册（手机号 + 密码），登录态存本机
   3. 手机 / 平板 / 电脑的排版适配
   ============================================================ */
(function () {
  var W = window;

  /* ---------------- 1. 设备号 ---------------- */
  function randHex(n) {
    var s = '', c = '0123456789abcdef', i;
    for (i = 0; i < n; i++) s += c.charAt(Math.floor(Math.random() * 16));
    return s;
  }
  function devId() {
    var k = 'gdzk_web_dev', v = '';
    try { v = localStorage.getItem(k) || ''; } catch (e) {}
    if (!v || v.length < 12) {
      v = 'W' + randHex(27);
      try { localStorage.setItem(k, v); } catch (e) {}
    }
    return v;
  }

  /* ---------------- 2. 同步 GET（主页面按同步方式调用） ---------------- */
  function syncGet(url, token) {
    try {
      var x = new XMLHttpRequest();
      x.open('GET', url, false);
      if (token) x.setRequestHeader('x-token', token);
      x.send(null);
      return x.responseText || '';
    } catch (e) { return ''; }
  }

  W.Android = {
    devId: devId,
    copy: function (t) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t); return; }
      } catch (e) {}
      try {
        var ta = document.createElement('textarea');
        ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); ta.remove();
      } catch (e) {}
    },
    openUrl: function (u) { try { W.open(u, '_blank'); } catch (e) {} },
    printPage: function () { try { W.print(); } catch (e) {} },
    httpGet: function (u) { return syncGet(u); },
    httpGetToken: function (u, tk) { return syncGet(u, tk); },
    versionName: function () { return '4.9'; },
    versionCode: function () { return '43'; }
  };

  /* ---------------- 2.5 云端账号开关 ----------------
   * 留空 = 本机模式（账号只存这台手机，不联网）
   * 填服务器地址 = 云端模式（调 /api/reg、/api/auth、/api/me，账号在云库）
   */
  var API_BASE = 'https://api.xinyu828.asia';
  var API_ALT = 'https://gdzk-cloud.qx13715318557.workers.dev';
  try { window.__GDZK_API = API_BASE; window.__GDZK_API_ALT = API_ALT; } catch (e) {}
  function apiGet(path) {
    return fetch(API_BASE + path, { cache: 'no-store' })
      .catch(function () { return fetch(API_ALT + path, { cache: 'no-store' }); });
  }

  function post(path, body) {
    return fetch(API_BASE + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json(); })
      .catch(function () {
        /* 主接口不通就自动换备用通道 */
        return fetch(API_ALT + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body || {})
        }).then(function (r) { return r.json(); });
      });
  }

  /* ---------------- 3. 登录态 ---------------- */
  var TK = 'gdzk_token', UK = 'gdzk_user';
  function getToken() { try { return localStorage.getItem(TK) || ''; } catch (e) { return ''; } }
  function getUser() { try { return JSON.parse(localStorage.getItem(UK) || 'null'); } catch (e) { return null; } }
  function webDev() { try { return ('web|' + (navigator.userAgent || '')).slice(0, 60); } catch (e) { return 'web'; } }

  /* ---- 免费试用次数：本地扣、云端记（手机号 + 设备取大），只增不减 ---- */
  function trialUp(step) {
    var tk = getToken();
    var body = { deviceId: webDev(), add: step || 1 };
    if (tk) body.token = tk;
    return post('/api/trial', body).then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok && typeof d.used === 'number' && window.LIC && LIC.trialSet) {
          LIC.trialSet(d.used);
          try { if (W.refresh) W.refresh(); else render(); } catch (e) {}
        }
        return d;
      }).catch(function () { return null; });
  }
  function trialSync() {
    var tk = getToken();
    var q = '/api/trial?dev=' + encodeURIComponent(webDev() || '') + (tk ? ('&token=' + encodeURIComponent(tk)) : '');
    return apiGet(q).then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.ok && typeof d.used === 'number' && window.LIC && LIC.trialSet) LIC.trialSet(d.used);
        return d;
      }).catch(function () { return null; });
  }

  window.__trialUp = trialUp;

  function saveLogin(tk, user) {
    try {
      var ph = String((user && user.phone) || '');
      var owner = localStorage.getItem('gzw_lic_owner') || '';
      /* 授权只认手机号：换账号登录时清掉上一个账号的本地授权，避免新号白得会员 */
      var hadLic2 = false;
      try { hadLic2 = !!(window.LIC && LIC.status && LIC.status().active); } catch (e3) {}
      if (ph && (owner !== ph) && (owner || hadLic2)) {
        try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e0) {}
        try { localStorage.removeItem('gzw_tk'); } catch (e1) {}
      }
      if (ph) localStorage.setItem('gzw_lic_owner', ph);
      localStorage.setItem(TK, tk); localStorage.setItem(UK, JSON.stringify(user));
    } catch (e) {}
  }
  function clearLogin() {
    /* 授权跟着账号走：退出登录即失效，重新登录后再按手机号取回 */
    try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e0) {}
    try { localStorage.removeItem('gzw_tk'); } catch (e1) {}
    try { localStorage.removeItem('gzw_lic_owner'); } catch (e2) {}
    try { localStorage.removeItem(TK); localStorage.removeItem(UK); } catch (e) {}
  }


  /* ---------------- 4. 样式 ---------------- */
  var CSS = ''
    + '#gzMask{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px;'
    + 'background:linear-gradient(160deg,#1b3f8f 0%,#2f5cf6 55%,#4a7cff 100%);overflow:auto}'
    + '#gzMask .gzcard{width:100%;max-width:392px;background:#fff;border-radius:20px;padding:26px 22px 20px;'
    + 'box-shadow:0 24px 60px rgba(8,22,60,.35)}'
    + '.gzlogo{width:52px;height:52px;border-radius:15px;background:linear-gradient(135deg,#2f5cf6,#1b3f8f);color:#fff;'
    + 'display:flex;align-items:center;justify-content:center;font-weight:800;font-size:19px;letter-spacing:.5px;margin-bottom:14px}'
    + '.gzh1{font-size:19px;font-weight:800;color:#131a26;margin:0 0 6px}'
    + '.gzsub{font-size:12.5px;color:#6b7688;margin:0 0 18px;line-height:1.6}'
    + '.gztabs{display:flex;background:#f2f5fa;border-radius:11px;padding:4px;margin-bottom:16px}'
    + '.gztabs button{flex:1;border:0;background:none;padding:9px 0;border-radius:8px;font:inherit;font-size:14px;color:#6b7688;cursor:pointer}'
    + '.gztabs button.on{background:#fff;color:#1b3f8f;font-weight:700;box-shadow:0 2px 8px rgba(20,40,90,.1)}'
    + '.gzfield{margin-bottom:12px}'
    + '.gzfield label{display:block;font-size:12.5px;color:#6b7688;margin-bottom:6px}'
    + '.gzfield input{width:100%;box-sizing:border-box;border:1px solid #e2e8f3;border-radius:11px;padding:12px 13px;'
    + 'font:inherit;font-size:15px;background:#fbfcfe;color:#131a26;outline:none}'
    + '.gzfield input:focus{border-color:#2f5cf6;background:#fff}'
    + '.gzbtn{width:100%;border:0;border-radius:12px;padding:13px;background:linear-gradient(135deg,#2f5cf6,#1b3f8f);'
    + 'color:#fff;font:inherit;font-size:15.5px;font-weight:700;cursor:pointer;margin-top:6px}'
    + '.gzbtn[disabled]{opacity:.6;cursor:default}'
    + '.gzerr{min-height:18px;font-size:12.5px;color:#d93f3f;margin-top:10px;text-align:center}'
    + '.gzfoot{font-size:11px;color:#9aa4b5;text-align:center;margin-top:12px;line-height:1.7}'
    + 'body.printing #gzUser,body.printing #gzDl,body.printing #expbar{display:none!important}'
    + '#gzUser{position:absolute;right:12px;top:calc(12px + env(safe-area-inset-top));z-index:46;width:34px;height:34px;padding:0;'
    + 'border-radius:50%;background:#fff;border:1px solid rgba(255,255,255,.55);display:none;'
    + 'align-items:center;justify-content:center;overflow:hidden;cursor:pointer;'
    + 'box-shadow:0 3px 10px rgba(16,34,72,.16)}'
    + '#gzUser img{width:34px;height:34px;object-fit:cover;display:block}'
    + '#gzUser span{width:34px;height:34px;border-radius:50%;background:linear-gradient(135deg,#3f6fff,#6a8dff);color:#fff;'
    + 'display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800}'
    + '#gzUser em{display:none!important}'
    + '.gzgreet{position:absolute;right:56px;top:19px;font-size:11.5px;color:rgba(255,255,255,.9);font-weight:600;max-width:46vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;letter-spacing:.1px}'
    + '#gzProf{position:fixed;inset:0;z-index:80;background:rgba(12,26,52,.42);display:flex;align-items:center;'
    + 'justify-content:center;padding:18px;backdrop-filter:blur(2px)}'
    + '.gzpbox{width:100%;max-width:340px;max-height:88vh;overflow:auto;background:#fff;border-radius:20px;padding:18px 18px 16px;'
    + 'box-shadow:0 18px 50px rgba(10,25,60,.22)}'
    + '.gzph{font-size:16.5px;font-weight:800;color:#16213c;margin-bottom:12px}'
    + '.gzpavwrap{display:flex;align-items:center;gap:12px;margin-bottom:14px}'
    + '.gzpav{width:62px;height:62px;border-radius:50%;overflow:hidden;background:linear-gradient(135deg,#3f6fff,#6a8dff);'
    + 'color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:800;flex:0 0 auto}'
    + '.gzpav img{width:100%;height:100%;object-fit:cover;display:block}'
    + '.gzplb{display:block;font-size:12px;color:#68748c;margin:10px 0 5px;font-weight:600}'
    + '.gzpin{width:100%;height:42px;border-radius:11px;border:1px solid #dbe3f0;background:#f8fafe;padding:0 12px;'
    + 'font:inherit;font-size:14px;color:#1a2438;outline:none}'
    + '.gzpin:focus{border-color:#7fa3ff;background:#fff}'
    + '.gzpgray{width:100%;height:40px;border-radius:11px;border:1px solid #dbe3f0;background:#fff;color:#44506b;'
    + 'font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;margin-top:8px}'
    + '.gzpsmall{font-size:12px;color:#4b74d6;font-weight:700;background:none;border:0;padding:0;cursor:pointer}'
    /* 平板 / 电脑排版 */
    + '@media (min-width:700px){'
    + '  .wrap{max-width:660px}'
    + '  body{font-size:15.5px}'
    + '  nav{max-width:660px;margin:0 auto;border-radius:16px 16px 0 0;box-shadow:0 -8px 26px rgba(20,40,90,.07)}'
    + '  nav button{font-size:11.5px}'
    + '  #gzMask .gzcard{max-width:420px;padding:30px 28px 22px}'
    + '}'
    + '@media (min-width:1080px){'
    + '  .wrap{max-width:760px}'
    + '  body{font-size:16px}'
    + '  nav{max-width:760px}'
    + '  nav button{font-size:12px}'
    + '  #gzMask .gzcard{max-width:440px}'
    + '}'
    /* 我的其他站点入口 */
    + '#gzSites{background:#fff;border:1px solid #e6ecf7;border-radius:16px;padding:14px 14px 6px;margin:0 0 14px;box-shadow:0 6px 20px rgba(20,40,90,.06)}'
    + '#gzSites .gzt{font-size:13px;font-weight:800;color:#1b3f8f;margin-bottom:10px}'
    + '#gzSites .gza{display:flex;align-items:center;gap:10px;padding:11px 12px;margin-bottom:9px;border-radius:12px;'
    + 'background:#f5f8fe;border:1px solid #e6ecf7;text-decoration:none;color:inherit;-webkit-tap-highlight-color:transparent}'
    + '#gzSites .gza:active{background:#eaf0fb}'
    + '#gzSites .gzn{font-size:13.5px;font-weight:700;color:#16233d;flex:0 0 auto}'
    + '#gzSites .gzd{font-size:11px;color:#8b96a8;flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
    + '#gzSites .gzr{font-size:14px;color:#2f5cf6;font-weight:800;flex:0 0 auto}';

  function injectCss() {
    if (document.getElementById('gzStyle')) return;
    var st = document.createElement('style');
    st.id = 'gzStyle';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  /* ---------------- 5. 登录层 ---------------- */
  var mode = 'login';

  function maskHTML() {
    return ''
      + '<div class="gzcard">'
      + '  <div class="gzlogo">3+</div>'
      + '  <h2 class="gzh1">广东 3+证书 分数线定位</h2>'
      + '  <p class="gzsub">填一次就好，只存在这台手机的浏览器里</p>'
      + '  <div class="gztabs">'
      + '    <button type="button" data-gzt="login" class="on">登录</button>'
      + '    <button type="button" data-gzt="reg">注册</button>'
      + '  </div>'
      + '  <form id="gzForm" autocomplete="on">'
      + '    <div class="gzfield" id="gzNameWrap" style="display:none">'
      + '      <label>姓名</label>'
      + '      <input id="gzName" type="text" placeholder="填你的真实姓名" maxlength="20" autocomplete="name">'
      + '    </div>'
      + '    <div class="gzfield">'
      + '      <label>手机号</label>'
      + '      <input id="gzPhone" type="tel" inputmode="numeric" placeholder="11 位手机号" maxlength="11" autocomplete="username">'
      + '    </div>'
      + '    <div class="gzfield">'
      + '      <label>密码</label>'
      + '      <input id="gzPwd" type="password" placeholder="至少 6 位" autocomplete="current-password">'
      + '    </div>'
      + '    <div class="gzfield">'
      + '      <label>特邀码（选填）</label>'
      + '      <input id="gzInv" type="text" placeholder="有特邀码就填，登录后自动开通" autocomplete="off" spellcheck="false">'
      + '    </div>'
      + '    <button class="gzbtn" type="submit" id="gzGo">登录</button>'
      + '    <div class="gzerr" id="gzErr"></div>'
      + '    <button type="button" id="gzSkip" style="width:100%;margin-top:10px;background:none;border:none;color:#7a869a;font-size:12.5px;padding:8px;cursor:pointer;font-family:inherit">先不填，直接看</button>'
      + '  </form>'
      + '  <div class="gzfoot">网页版本地模式：不联网、不上传，换手机要重新填</div>'
      + '</div>';
  }

  function showMask() {
    if (document.getElementById('gzMask')) return;
    var d = document.createElement('div');
    d.id = 'gzMask';
    d.innerHTML = maskHTML();
    document.body.appendChild(d);

    d.addEventListener('click', function (e) {
      var t = e.target.closest('[data-gzt]');
      if (!t) return;
      mode = t.getAttribute('data-gzt');
      d.querySelectorAll('[data-gzt]').forEach(function (b) { b.classList.toggle('on', b === t); });
      document.getElementById('gzNameWrap').style.display = (mode === 'reg') ? '' : 'none';
      document.getElementById('gzGo').textContent = (mode === 'reg') ? '注册并登录' : '登录';
      document.getElementById('gzErr').textContent = '';
    });

    var sk = document.getElementById('gzSkip');
    if (sk) sk.addEventListener('click', function () {
      saveLogin('guest', { name: '游客', phone: '' });
      var m = document.getElementById('gzMask');
      if (m) m.remove();
      paintUser();
    });

    document.getElementById('gzForm').addEventListener('submit', function (e) {
      e.preventDefault();
      submit();
    });
  }

  function submit() {
    var err = document.getElementById('gzErr');
    var name = (document.getElementById('gzName').value || '').trim();
    var phone = (document.getElementById('gzPhone').value || '').trim();
    var pwd = document.getElementById('gzPwd').value || '';
    err.textContent = '';
    if (!/^1[3-9]\d{9}$/.test(phone)) { err.textContent = '手机号填 11 位数字'; return; }
    if (mode === 'reg') {
      var w0 = pwdWeak(pwd);
      if (w0) { err.textContent = '密码要' + w0 + '（不少于 6 位，含大写、小写、数字）'; return; }
    } else if (pwd.length < 6) { err.textContent = '密码至少 6 位'; return; }
    if (API_BASE) {
      var go2 = document.getElementById('gzGo');
      go2.disabled = true;
      go2.textContent = mode === 'reg' ? '注册中…' : '登录中…';
      post(mode === 'reg' ? '/api/reg' : '/api/auth',
        { name: name, phone: phone, password: pwd, deviceId: devId(), from: 'web' })
        .then(function (d) {
          go2.disabled = false;
          go2.textContent = mode === 'reg' ? '注册并登录' : '登录';
          if (!d || !d.ok) { err.textContent = (d && d.msg) || '失败了，稍后再试'; return; }
          saveLogin(d.token, d.user || { name: name, phone: phone });
          var invv = (document.getElementById('gzInv') ? document.getElementById('gzInv').value : '') || '';
          var m2 = document.getElementById('gzMask');
          if (m2) m2.remove();
          paintUser();
          syncLic(d.token);
          if (d.needPwd) setTimeout(function () { try { forcePwd(d.token, pwd); } catch (e) {} }, 400);
          if (invv.trim()) setTimeout(function () { redeemInvite(invv.trim(), d.token); }, 500);
        })
        .catch(function () {
          go2.disabled = false;
          go2.textContent = mode === 'reg' ? '注册并登录' : '登录';
          err.textContent = '连不上服务器，检查网络';
        });
      return;
    }

    var old = getUser();
    if (mode === 'login') {
      if (old && old.phone && old.phone === phone && old.pwd && old.pwd !== pwd) {
        err.textContent = '密码不对，换个密码或点「注册」'; return;
      }
      if (old && old.phone && old.phone === phone) name = old.name || name;
      if (!name) name = '同学';
    } else if (!name) {
      err.textContent = '请填姓名';
      return;
    }
    saveLogin('local', { name: name || '同学', phone: phone, pwd: pwd });
    var m = document.getElementById('gzMask');
    if (m) m.remove();
    paintUser();
  }

  /* 特邀码：从卡池领一张卡绑到账号，本机直接开通 */
  function redeemInvite(code, tk) {
    if (!code) return Promise.resolve({ ok: false, msg: '没填特邀码' });
    return post('/api/invite/redeem', { code: code, token: tk, deviceId: devId(), from: 'web' })
      .then(function (r) {
        if (!r || !r.ok) { if (W.toastMsg) W.toastMsg((r && r.msg) || '特邀码用不了'); return r || { ok: false }; }
        /* 网页版的卡密清单是异步下载的：先试正常激活（能拿到到期日），
           清单没下载完就重试两次，最后才退回「账号直通」 */
        /* 服务端刚发卡一定有效：先用「账号直通」落库（带服务端给的到期日），
           再去争取正常激活（能覆盖更细的规格） */
        try { LIC.acctActivate(r.code, { m: r.m || '', n: r.n || 0, exp: r.e || '', both: !!r.both, total: r.n || 0 }); } catch (e0) {}
        try { if (W.render) W.render(); } catch (e1) {}
        var tries = 0;
        function tryAct() {
          var r2 = null;
          try { r2 = LIC.activate(r.code); } catch (e) { r2 = null; }
          if (r2 && r2.ok) { try { if (W.render) W.render(); } catch (e2) {} return; }
          tries++;
          if (tries < 4) { setTimeout(tryAct, 1200 * tries); return; }
          try { if (LIC.acctActivate) LIC.acctActivate(r.code); } catch (e5) {}
          try { syncLic(tk, true); } catch (e6) {}
          try { if (W.render) W.render(); } catch (e7) {}
        }
        tryAct();
        try { if (W.render) W.render(); } catch (e2) {}
        if (W.toastMsg) W.toastMsg('特邀码已生效：' + (r.forever ? '永久授权' : (r.exp ? ('到 ' + r.exp + ' 00:00') : '已授权')));
        return r;
      })
      .catch(function () { return { ok: false }; });
  }
  W.__redeemInvite = redeemInvite;

  function isLogged() {
    var u = getUser();
    return !!(u && u.token !== 'guest' && u.token !== 'local' && u.phone);
  }
  function escH(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function shortName(nm) { nm = String(nm || '').trim(); if (!nm) return '我'; return nm.length > 1 ? nm.slice(-1) : nm; }

  function paintUser() {
    var u = getUser() || {};
    var el = document.getElementById('gzUser');
    if (!el) {
      el = document.createElement('div');
      el.id = 'gzUser';
      document.body.appendChild(el);
    }
    if (!isLogged()) {
      el.style.display = 'flex';
      el.className = '';
      el.innerHTML = '<span>登</span>';
      el.onclick = function () { showMask(); };
      paintGreet();
      return;
    }
    var nm = String(u.name || '').replace(/[<>&]/g, '');
    el.style.display = 'flex';
    el.className = '';
    el.title = nm;
    el.innerHTML = (u.avatar ? '<img src="' + u.avatar + '" alt="">' : '<span>' + escH(shortName(nm)) + '</span>');
    el.onclick = openProfile;
    paintGreet();
  }

  /* 问候语：某某某同学，你好 */
  function paintGreet() {
    var hd = document.querySelector('header');
    if (!hd) return;
    var el = document.getElementById('gzGreet');
    if (!el) {
      el = document.createElement('span');
      el.id = 'gzGreet';
      el.className = 'gzgreet';
      hd.appendChild(el);
    }
    var u = getUser() || {};
    var nm = String(u.name || '').replace(/[<>&]/g, '');
    if (!isLogged() || !nm) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.textContent = nm + (/(同学)$/.test(nm) ? '' : '同学') + '，你好';
  }

  /* 头像压缩到 192×192 的 JPEG */
  function shrinkImg(file, cb) {
    var fr = new FileReader();
    fr.onload = function (e) {
      var img = new Image();
      img.onload = function () {
        var S = 192, cv = document.createElement('canvas');
        cv.width = S; cv.height = S;
        var ctx = cv.getContext('2d');
        var m = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, S, S);
        cb(cv.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { cb(''); };
      img.src = e.target.result;
    };
    fr.readAsDataURL(file);
  }

  /* 个人中心：头像 / 昵称 / 改密码 / 退出 */
  function openProfile() {
    if (document.getElementById('gzProf')) return;
    var u = getUser() || {};
    var box = document.createElement('div');
    box.id = 'gzProf';
    box.innerHTML = ''
      + '<div class="gzpbox">'
      + '<div class="gzph">我的资料</div>'
      + '<div class="gzpavwrap">'
      + '<div class="gzpav" id="gzPav">' + (u.avatar ? '<img src="' + u.avatar + '">' : escH(shortName(u.name))) + '</div>'
      + '<div><div style="font-size:14px;font-weight:700;color:#1a2438">' + escH(u.name || '') + '</div>'
      + '<div style="font-size:12px;color:#8a94a8;margin-top:2px">' + escH((u.phone || '').replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2')) + '</div>'
      + '<button class="gzpsmall" id="gzPick" style="margin-top:6px">换个头像</button></div>'
      + '</div>'
      + '<label class="gzplb">昵称</label>'
      + '<input class="gzpin" id="gzPname" value="' + escH(u.name || '') + '" maxlength="20">'
      + '<label class="gzplb">原密码</label>'
      + '<input class="gzpin" id="gzPo" type="password" placeholder="修改密码时才填">'
      + '<label class="gzplb">新密码</label>'
      + '<input class="gzpin" id="gzPn" type="password" placeholder="至少 6 位">'
      + '<div class="gzerr" id="gzPmsg"></div>'
      + '<button class="gzbtn" id="gzPsave">保存资料</button>'
      + '<button class="gzpgray" id="gzPpwd">修改密码</button>'
      + '<button class="gzpgray" id="gzPout">退出登录</button>'
      + '<button class="gzpgray" id="gzPclose">关闭</button>'
      + '</div>';
    document.body.appendChild(box);
    box.addEventListener('click', function (e) { if (e.target === box) box.remove(); });

    var pending = null;
    var msg = function (t, bad) {
      var m = document.getElementById('gzPmsg');
      if (m) { m.textContent = t; m.style.color = bad ? '#d93f3f' : '#2a9d5c'; }
    };

    document.getElementById('gzPick').onclick = function () {
      var f = document.createElement('input');
      f.type = 'file'; f.accept = 'image/*';
      f.onchange = function () {
        var file = f.files && f.files[0];
        if (!file) return;
        if (file.size > 8 * 1024 * 1024) { msg('图片太大了，选 8MB 以内的', true); return; }
        shrinkImg(file, function (data) {
          if (!data) { msg('这张图读不出来', true); return; }
          pending = data;
          document.getElementById('gzPav').innerHTML = '<img src="' + data + '">';
          msg('头像已选好，点「保存资料」上传');
        });
      };
      f.click();
    };

    document.getElementById('gzPsave').onclick = function () {
      var btn = this;
      var name = (document.getElementById('gzPname').value || '').trim();
      if (!name) { msg('昵称不能空', true); return; }
      var body = { token: getToken(), name: name };
      if (pending) body.avatar = pending;
      btn.disabled = true; btn.textContent = '保存中…';
      post('/api/profile', body).then(function (r) { return r.json(); }).then(function (d) {
        btn.disabled = false; btn.textContent = '保存资料';
        if (!d || !d.ok) { msg((d && d.msg) || '保存失败', true); return; }
        var u2 = getUser() || {};
        u2.name = d.user.name; u2.avatar = d.user.avatar;
        try { localStorage.setItem(UK, JSON.stringify(u2)); } catch (e) {}
        pending = null;
        paintUser();
        msg('已保存');
      }).catch(function () {
        btn.disabled = false; btn.textContent = '保存资料';
        msg('网络不通，保存失败', true);
      });
    };

    document.getElementById('gzPpwd').onclick = function () {
      var btn = this;
      var o = document.getElementById('gzPo').value || '';
      var n = document.getElementById('gzPn').value || '';
      if (!o || !n) { msg('原密码和新密码都要填', true); return; }
      if (n.length < 6) { msg('新密码至少 6 位', true); return; }
      btn.disabled = true; btn.textContent = '提交中…';
      post('/api/pwd', { token: getToken(), old: o, new: n }).then(function (r) { return r.json(); }).then(function (d) {
        btn.disabled = false; btn.textContent = '修改密码';
        if (!d || !d.ok) { msg((d && d.msg) || '修改失败', true); return; }
        document.getElementById('gzPo').value = '';
        document.getElementById('gzPn').value = '';
        var u3 = getUser() || {};
        if (u3.pwd) { u3.pwd = n; try { localStorage.setItem(UK, JSON.stringify(u3)); } catch (e) {} }
        msg('密码已修改，下次用新密码登录');
      }).catch(function () {
        btn.disabled = false; btn.textContent = '修改密码';
        msg('网络不通，改密码失败', true);
      });
    };

    document.getElementById('gzPout').onclick = function () {
      if (!W.confirm('退出登录？')) return;
      box.remove();
      clearLogin(); paintUser(); showMask();
    };
    document.getElementById('gzPclose').onclick = function () { box.remove(); };
  }

  /* ---------------- 5.5 我的其他站点（只在「说明」页出现） ---------------- */
  var SITES = [];   /* 网页版就是本站，不再给自己导流 */
  function sitesHTML() {
    if (!SITES.length) return '';
    var h = '<div id="gzSites"><div class="gzt">我的其他站点</div>';
    SITES.forEach(function (s) {
      h += '<a class="gza" href="' + s.url + '" target="_blank" rel="noopener">'
        + '<span class="gzn">' + s.name + '</span>'
        + '<span class="gzd">' + s.desc + '</span>'
        + '<span class="gzr">\u2192</span></a>';
    });
    return h + '</div>';
  }
  function mountSites() {
    var app = document.getElementById('app');
    if (!app) return;
    var on = document.querySelector('#nav button.on');
    var isAbout = !!(on && on.dataset && on.dataset.v === 'about');
    var box = document.getElementById('gzSites');
    if (isAbout) {
      if (box) return;
      app.insertAdjacentHTML('afterbegin', sitesHTML());
    } else if (box) {
      box.parentNode.removeChild(box);
    }
  }
  function watchSites() {
    mountSites();
    var app = document.getElementById('app');
    var nav = document.getElementById('nav');
    if (!app || !window.MutationObserver) return;
    var mo = new MutationObserver(function () { mountSites(); });
    mo.observe(app, { childList: true, subtree: false });
    if (nav) mo.observe(nav, { attributes: true, subtree: true, attributeFilter: ['class'] });
  }

  /* ---------------- 6. 启动 ---------------- */
  /* 从 App「同步到网页版」带过来的授权码：#lic=XXXXX-... */
  function syncLicFromUrl() {
    var m = location.hash.match(/lic=([0-9A-Za-z%-]+)/);
    if (!m) return;
    var code = decodeURIComponent(m[1]);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    var r = null;
    try { r = window.LIC && LIC.activate ? LIC.activate(code) : null; } catch (e2) { r = null; }
    if (r && r.ok) {
      try { render(); } catch (e3) {}
      setTimeout(function () {
        if (W.toastMsg) { try { W.toastMsg('已从 App 同步授权，完整功能已开放'); return; } catch (e) {} }
      }, 400);
    }
  }

  /* 登录后把云端绑定的卡密带过来（本机没激活时才拉） */
  /* 手动刷新授权：按登录手机号从云端把卡拉回来（网页版「刷新授权」按钮用） */
  function pullLicNow() {
    try { if (window.LIC && LIC.clearOff) LIC.clearOff(); } catch (e0) {}
    /* 登录凭证的键是 gdzk_token（TK）；以前这里读的是 gzw_tk，
       永远读不到登录态，所以每次点「刷新授权」都判成未登录、弹出登录框 */
    var tk = getToken();
    if (!tk || tk === 'guest' || tk === 'local') {
      return Promise.resolve({ ok: false, needLogin: true, msg: '请先用手机号登录，授权是跟着账号走的' });
    }
    var dv = 'web|' + (navigator.userAgent || '').slice(0, 40);
    return apiGet('/api/mylic?token=' + encodeURIComponent(tk) + '&dev=' + encodeURIComponent(dv))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) {
          if (d && d.code === 'NEED_LOGIN') return { ok: false, needLogin: true, msg: '登录已失效，请重新登录一次' };
          return { ok: false, msg: (d && d.msg) || '服务器没有正常返回' };
        }
        var list = d.list || [];
        if (!list.length) {
          /* 云端确实没有卡：本机若还留着授权，说明卡已被管理员移除，立刻清掉 */
          try {
            var st0 = (typeof LIC !== 'undefined' && LIC.status) ? LIC.status() : null;
            if (st0 && st0.active) {
              try { LIC.clear(); } catch (e0) {}
              try { localStorage.removeItem('gzw_lic_owner'); } catch (e1) {}
              try { if (W.refresh) W.refresh(); else render(); } catch (e2) {}
              return { ok: false, removed: true, msg: '管理员已经把这张卡移除了，本机已回到免费版' };
            }
          } catch (e9) {}
          return { ok: false, msg: '这个账号名下还没有授权码' };
        }
        var pick = (d.best && d.best.code) ? d.best.code : list[0].code;
        var res = null;
        /* 账号直通优先：服务端都已经确认这个号名下有这张卡了，本机直接放行，不再触发票清单校验和上报 */
        try { res = LIC.acctActivate ? LIC.acctActivate(pick) : null; } catch (e2) { res = null; }
        if (!res || !res.ok) { try { res = LIC.activate(pick); } catch (e) { res = null; } }
        if (!res || !res.ok) return { ok: false, msg: '云端有这张卡，但本机校验没通过，请联系管理员' };
        try { if (W.refresh) W.refresh(); else render(); } catch (e3) {}
        /* 这里刻意不再调 /api/activate：换设备号会让服务端认为换机，
           把这次登录顶掉（表现就是刷新完授权被退出登录）。卡本来就在账号名下，不需要再激活。 */
        return { ok: true, code: pick };
      })
      .catch(function (e) {
        return { ok: false, net: true, msg: '连不上服务器（' + ((e && e.message) || '网络不通') + '），换网络再试一次' };
      });
  }
  window.__pullLic = pullLicNow;

  function syncLic(tk, skipReport) {
    try { if (window.LIC && LIC.isOff && LIC.isOff()) return; } catch (e0) {}
    /* 本机已有授权：顺手把它绑到账号上，换设备时能带过去（不阻塞后面拉云端） */
    /* 网页端刻意不上报 /api/activate：授权跟着账号走，网页与 App 共用同一张卡，
       上报反而可能把账号名下的记录改写成本机残留的旧卡（历史事故），也会多打一次云端。 */
    /* 以账号为准：账号名下只要有一张能用的卡，直接授权，不用再输卡密 */
    try { trialSync(); } catch (e8) {}
    apiGet('/api/mylic?token=' + encodeURIComponent(tk))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) return;
        var list = d.list || [];
        if (!list.length) {
          try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e9) {}
          try { if (W.refresh) W.refresh(); else render(); } catch (e8) {}
          return;
        }
        var s1 = null;
        try { s1 = LIC.status(); } catch (e) { s1 = null; }
        var curCode = (s1 && s1.active && s1.code) ? LIC.norm(s1.code) : '';
        /* 本机当前的卡，是不是这个手机号名下的？不是就清掉（防止换账号白得会员） */
        var owned = false;
        if (curCode) {
          for (var i = 0; i < list.length; i++) {
            if (LIC.norm(list[i].code) === curCode) { owned = true; break; }
          }
        }
        if (curCode && !owned) {
          /* 只清本机卡，不删登录：清登录会让用户莫名被退出 */
          try { LIC.clear(); } catch (e5) {}
          try { localStorage.removeItem('gzw_lic_owner'); } catch (e6) {}
          s1 = null;
        }
        if (!list.length) {
          if (curCode && !owned) { try { if (W.refresh) W.refresh(); else render(); } catch (e7) {} }
          return;
        }
        var already = !!(s1 && s1.active);
        var pick = d.best && d.best.code ? d.best.code : list[0].code;
        if (already) return;
        var res = null;
        try { res = LIC.activate(pick); } catch (e) { res = null; }
        if (!res || !res.ok) {
          try { res = LIC.acctActivate ? LIC.acctActivate(pick) : null; } catch (e2) { res = null; }
        }
        if (res && res.ok) {
          try { if (W.refresh) W.refresh(); else render(); } catch (e3) {}
          try { if (W.toastMsg) W.toastMsg('已恢复你账号下的授权：' + pick.slice(-4)); } catch (e4) {}
        }
      })
      .catch(function () {});
  }

  function boot() {
    injectCss();
    /* 网页版没有安装包：去掉右上角「检测更新」转圈按钮 */
    var ub = document.getElementById('upbtn'); if (ub && ub.parentNode) ub.parentNode.removeChild(ub);
    watchSites();
    if (!getUser()) {
      saveLogin('guest', { name: '游客', phone: '' });   /* 默认直接进，不挡内容 */
    }
    paintUser();
    syncLicFromUrl();
    try { if (window.LIC && LIC.loadRemote) LIC.loadRemote(); } catch (e) {}
    try { if (window.LIC && LIC.checkRevoked) setTimeout(LIC.checkRevoked, 800); } catch (e) {}
    var tk = getToken();
    if (API_BASE && tk && tk !== 'local' && tk !== 'guest') {
      checkSession(tk, true);
    } else {
      /* 授权只认云端手机号：没登录就不该有授权，本机残留清掉 */
      try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e0) {}
      try { localStorage.removeItem('gzw_lic_owner'); } catch (e1) {}
      try { if (window.refresh) window.refresh(); else render(); } catch (e2) {}
    }
  }

  /* 密码强度：不少于 6 位，且含大写、小写、数字 */
  function pwdWeak(s) {
    s = String(s || '');
    if (s.length < 6) return '密码至少 6 位';
    if (!/[A-Z]/.test(s)) return '要带一个大写字母';
    if (!/[a-z]/.test(s)) return '要带一个小写字母';
    if (!/[0-9]/.test(s)) return '要带一个数字';
    return '';
  }
  W.__pwdWeak = pwdWeak;

  /* 强制改密：密码不合规，改完才能继续用 */
  function forcePwd(tk, knownOld) {
    if (document.getElementById('gdzk_forcepwd')) return;
    var d = document.createElement('div');
    d.id = 'gdzk_forcepwd';
    d.style.cssText = 'position:fixed;inset:0;z-index:99997;background:#f4f7fc;display:flex;align-items:center;'
      + 'justify-content:center;padding:20px;color-scheme:light only';
    d.innerHTML = '<div style="width:100%;max-width:348px;background:#fff;border-radius:18px;padding:20px 18px 16px;'
      + 'box-shadow:0 24px 60px rgba(10,25,60,.16)">'
      + '<div style="font-size:16.5px;font-weight:800;color:#17213a">先把密码改成安全密码</div>'
      + '<div style="font-size:12.8px;line-height:1.8;color:#5a6880;margin-top:8px">'
      + '为了账号安全，密码要求：<b>不少于 6 位，同时包含大写字母、小写字母和数字</b>。<br>'
      + '例如 <b>Gdzk2026</b>。改完就能继续用。</div>'
      + '<input id="fpOld" type="password" placeholder="当前密码" value="' + escH(knownOld || '') + '" autocomplete="off" '
      + 'style="width:100%;margin-top:12px;padding:11px 12px;border:1px solid #e2e9f5;border-radius:11px;'
      + 'background:#f7f9fd;font:inherit;font-size:14.5px;color:#17213a;outline:none">'
      + '<input id="fpNew" type="password" placeholder="新密码，如 Gdzk2026" autocomplete="off" '
      + 'style="width:100%;margin-top:8px;padding:11px 12px;border:1px solid #e2e9f5;border-radius:11px;'
      + 'background:#f7f9fd;font:inherit;font-size:14.5px;color:#17213a;outline:none">'
      + '<input id="fpNew2" type="password" placeholder="再输一次新密码" autocomplete="off" '
      + 'style="width:100%;margin-top:8px;padding:11px 12px;border:1px solid #e2e9f5;border-radius:11px;'
      + 'background:#f7f9fd;font:inherit;font-size:14.5px;color:#17213a;outline:none">'
      + '<div id="fpErr" style="min-height:17px;font-size:12px;color:#c53030;margin-top:7px"></div>'
      + '<button id="fpGo" style="width:100%;padding:12px;border:0;border-radius:12px;'
      + 'background:linear-gradient(135deg,#2f5cf6,#5b7cff);color:#fff;font:inherit;font-size:15px;font-weight:700">'
      + '确认修改并继续</button></div>';
    document.body.appendChild(d);
    try { document.body.style.overflow = 'hidden'; } catch (e) {}
    var oldI = d.querySelector('#fpOld'), n1 = d.querySelector('#fpNew'), n2 = d.querySelector('#fpNew2');
    var errB = d.querySelector('#fpErr'), goB = d.querySelector('#fpGo');
    goB.addEventListener('click', function () {
      var oldV = oldI.value || '', nv = n1.value || '', nv2 = n2.value || '';
      var w = pwdWeak(nv);
      if (!oldV) { errB.textContent = '请填当前密码'; return; }
      if (w) { errB.textContent = '新密码不合规：' + w; return; }
      if (nv !== nv2) { errB.textContent = '两次输入的新密码不一样'; return; }
      goB.disabled = true; goB.textContent = '提交中…';
      post('/api/pwd', { token: tk, old: oldV, new: nv }).then(function (r) {
        goB.disabled = false; goB.textContent = '确认修改并继续';
        if (!r || !r.ok) { errB.textContent = (r && r.msg) || '修改失败，稍后再试'; return; }
        d.remove();
        try { document.body.style.overflow = ''; } catch (e) {}
        if (W.toastMsg) { try { W.toastMsg('密码已更新'); } catch (e) {} }
      }).catch(function () {
        goB.disabled = false; goB.textContent = '确认修改并继续';
        errB.textContent = '连不上服务器，检查网络后重试';
      });
    });
  }
  W.__forcePwd = forcePwd;

  /* 账号被封禁：遮住整站，只留客服申诉入口 */
  var BAN_ID = 'gdzk_banmask';
  function hideBanOverlay() {
    var d = document.getElementById(BAN_ID);
    if (d) d.remove();
    try { document.body.style.overflow = ''; } catch (e) {}
  }
  /* ---- 内嵌客服面板：网页里没有原生客服页，就直接在本页开聊天窗，能实时对话 ---- */
  function chatPanel(firstLine) {
    var msg = String(firstLine || '');
    try {
      var old = document.getElementById('__chatFrame');
      if (old) old.parentNode.removeChild(old);
      var f = document.createElement('iframe');
      f.id = '__chatFrame';
      f.src = 'chat.html?v=93' + (msg ? ('&auto=' + encodeURIComponent(msg) + '&from=web') : '&from=web');
      f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:100001;background:#f5f8ff';
      document.body.appendChild(f);
      return true;
    } catch (e) {}
    return false;
  }
  window.__openChat = chatPanel;
  window.__showLogin = function () { try { showMask(); } catch (e) {} };

  function showBanOverlay(info) {
    if (document.getElementById(BAN_ID)) return;
    var at = '';
    try {
      var ts = Number((info && info.at) || 0);
      if (ts) {
        var dd = new Date(ts), pp = function (n) { return (n < 10 ? '0' : '') + n; };
        at = dd.getFullYear() + '-' + pp(dd.getMonth() + 1) + '-' + pp(dd.getDate()) + ' ' + pp(dd.getHours()) + ':' + pp(dd.getMinutes());
      }
    } catch (e) {}
    var why = String((info && info.reason) || '账号异常');
    var d = document.createElement('div');
    d.id = BAN_ID;
    d.style.cssText = 'position:fixed;inset:0;z-index:99998;background:#f4f7fc;display:flex;align-items:center;'
      + 'justify-content:center;padding:22px;color-scheme:light only';
    d.innerHTML = '<div style="width:100%;max-width:340px;background:#fff;border-radius:18px;padding:22px 20px 18px;'
      + 'box-shadow:0 24px 60px rgba(10,25,60,.16);text-align:center">'
      + '<div style="width:52px;height:52px;margin:0 auto 12px;border-radius:50%;background:#fdecec;'
      + 'display:flex;align-items:center;justify-content:center;font-size:26px;color:#d33;font-weight:800">!</div>'
      + '<div style="font-size:17px;font-weight:800;color:#17213a">账号已被封禁</div>'
      + '<div style="font-size:13.5px;line-height:1.85;color:#4a5872;margin-top:9px">'
      + '这个账号目前不能用查分数、看方案、导出等功能。<br>'
      + '封禁原因：<b style="color:#b91c1c">' + why + '</b>'
      + (at ? ('<br>封禁时间：' + at) : '')
      + '<br><br>如果是误封，点下面的「联系客服」申诉，管理员解封后这里会自动恢复。'
      + '</div>'
      + '<button id="banChat" style="width:100%;margin-top:16px;padding:12px;border:0;border-radius:12px;'
      + 'background:linear-gradient(135deg,#2f5cf6,#5b7cff);color:#fff;font:inherit;font-size:15px;font-weight:700">'
      + '联系客服申诉</button>'
      + '<div style="font-size:11.5px;color:#98a4b8;margin-top:10px">每分钟自动检查一次，解封后无需重新登录</div>'
      + '</div>';
    document.body.appendChild(d);
    try { document.body.style.overflow = 'hidden'; } catch (e) {}
    var btn = d.querySelector('#banChat');
    if (btn) btn.addEventListener('click', function () {
      var ph = '';
      try { ph = (getUser() || {}).phone || ''; } catch (x0) {}
      var line = '管理员你好，我的账号' + (ph ? ('（' + ph + '）') : '') + '被提示封禁，原因是「'
        + (why || '账号异常') + '」。我这边没有违规使用，麻烦帮忙核实一下能不能解封，谢谢。';
      try { if (window.Android && Android.openChatMsg) { Android.openChatMsg(line); return; } } catch (x) {}
      try { if (window.Android && Android.openChat) { Android.openChat(); return; } } catch (x) {}
      try { if (window.Native && Native.openChat) { Native.openChat(); return; } } catch (x) {}
      chatPanel(line);
    });
  }
  W.__ban = { show: showBanOverlay, hide: hideBanOverlay };

  /* 会话看守：同一账号在别的设备登录（管理员默认只允许一台），这里立刻退出 */
  var watchTimer = null;
  function checkSession(tk, first) {
    apiGet('/api/me?token=' + encodeURIComponent(tk))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.ok) {
          /* 只有「确实被别的设备顶掉」才退出登录。
             服务端临时出错、GitHub 限流、网络抖动都不能把人踢下线——
             以前这里一律 clearLogin，点一次刷新授权就被退出登录了。 */
          if (d && d.code === 'KICKED') {
            clearLogin(); showMask(); paintUser();
            if (W.toastMsg) { try { W.toastMsg('这个账号刚在另一台设备登录，这里已退出'); } catch (e) {} }
            return;
          }
          if (watchTimer) clearTimeout(watchTimer);
          watchTimer = setTimeout(function () {
            var c0 = getToken();
            if (c0 && c0 === tk) checkSession(c0, false);
          }, 30000);
          return;
        }
        if (d.banned) showBanOverlay(d.banned); else hideBanOverlay();
        if (d.needPwd) { try { forcePwd(tk, ''); } catch (e) {} }
        var u = getUser() || {};
        u.name = d.user.name; u.phone = d.user.phone;
        if (d.user.avatar !== undefined) u.avatar = d.user.avatar;
        try { localStorage.setItem(UK, JSON.stringify(u)); } catch (e) {}
        paintUser();
        syncLic(tk, !first);          /* 每次轮询都同步一次：管理员远程授权后 1 分钟内自动开通 */
        if (watchTimer) clearTimeout(watchTimer);
        watchTimer = setTimeout(function () {
          var cur = getToken();
          if (!cur || cur !== tk) return;
          checkSession(cur, false);
        }, 60000);
      })
      .catch(function () {
        if (watchTimer) clearTimeout(watchTimer);
        watchTimer = setTimeout(function () {
          var cur = getToken();
          if (cur && cur === tk) checkSession(cur, false);
        }, 60000);
      });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* 暴露给页面用 */
  W.__gz = { devId: devId, token: getToken, user: getUser, logout: clearLogin };
})();
