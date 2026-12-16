/* ============================================================
 * 账号模块（App 与网页版共用）
 * 登录 / 注册 → 云端 Cloudflare Worker → 数据落在 GitHub 私有库
 * 本地只存 token 与昵称，键名与网页版一致：gdzk_token / gdzk_user
 * ============================================================ */
(function () {
  'use strict';

  var API = 'https://api.xinyu828.asia';
  var API_ALT = 'https://gdzk-cloud.qx13715318557.workers.dev';
  try { window.__GDZK_API = window.__GDZK_API || API; window.__GDZK_API_ALT = API_ALT; } catch (e) {}

  var TK = 'gdzk_token', UK = 'gdzk_user';
  function getToken() { try { return localStorage.getItem(TK) || ''; } catch (e) { return ''; } }
  function getUser() { try { return JSON.parse(localStorage.getItem(UK) || 'null'); } catch (e) { return null; } }
  function saveLogin(tk, u) {
    try {
      var ph = String((u && u.phone) || '');
      var owner = localStorage.getItem('gdzk_lic_owner') || '';
      /* 授权跟着账号走：换了手机号登录，先把上一个账号留在本机的授权清掉，
         再由服务端按这个手机号把属于他的卡带回来（不会继承别人的会员） */
      var hadLic = false;
      try { hadLic = !!(window.LIC && LIC.status && LIC.status().active); } catch (e3) {}
      /* 换号，或者本地授权根本说不清是谁的（老版本升级上来 owner 为空）→ 一律先清，
         随后由服务端按这个手机号把属于他的卡带回来 */
      if (ph && (owner !== ph) && (owner || hadLic)) {
        try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e0) {}
        try { localStorage.removeItem('gdzk_tk'); } catch (e1) {}
      }
      if (ph) localStorage.setItem('gdzk_lic_owner', ph);
      localStorage.setItem(TK, tk); localStorage.setItem(UK, JSON.stringify(u || {}));
    } catch (e) {}
  }
  function clearLogin() {
    /* 授权跟着账号走：退出登录就一起收回，换谁的号就用谁名下的卡 */
    try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e0) {}
    try { localStorage.removeItem('gdzk_tk'); } catch (e1) {}
    try { localStorage.removeItem('gdzk_lic_owner'); } catch (e2) {}
    try { localStorage.removeItem(TK); localStorage.removeItem(UK); } catch (e) {}
  }
  function bridge() {
    try { if (window.Android && window.Android.post) return window.Android; } catch (e) {}
    try { if (window.Native && window.Native.post) return window.Native; } catch (e) {}
    return null;
  }

  function devId() {
    try {
      var _b = bridge();
      if (!_b) { try { _b = window.Android || window.Native; } catch (e) { _b = null; } }
      if (_b && _b.devId) return String(_b.devId() || 'app');
    } catch (e) {}
    var s = '';
    try { s = localStorage.getItem('gdzk_dev') || ''; } catch (e) {}
    if (!s) {
      s = 'web-' + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem('gdzk_dev', s); } catch (e) {}
    }
    return s;
  }

  /* 设备名：以前只有 index.html 里有 devName()，account.js 里调用的 dname() 根本不存在，
     导致 /api/activate 每次都抛异常被吞掉（授权上报一直没成功过） */
  function dname() {
    try {
      var _b = bridge();
      if (!_b) { try { _b = window.Android || window.Native; } catch (e) { _b = null; } }
      if (_b && _b.devLabel) { var v = _b.devLabel(); if (v) return String(v).slice(0, 48); }
    } catch (e) {}
    try {
      var ua = navigator.userAgent || '';
      if (/Android/.test(ua)) return 'Android 设备';
      return String(ua).slice(0, 32) || '网页';
    } catch (e) {}
    return '';
  }

  /* 请求：App 内走原生 POST（不受 CORS 限制），网页走 fetch */
  var _cbSeq = 0;
  window.__acctCb = window.__acctCb || {};
  function nativePost(path, body, base) {
    return new Promise(function (resolve, reject) {
      var id = 'a' + (++_cbSeq);
      var t = setTimeout(function () {
        delete window.__acctCb[id];
        reject(new Error('timeout'));
      }, 20000);
      window.__acctCb[id] = function (code, text) {
        clearTimeout(t);
        delete window.__acctCb[id];
        try { resolve(JSON.parse(text)); } catch (e) { reject(new Error('bad json')); }
      };
      try {
        bridge().post((base || API) + path, JSON.stringify(body || {}), id);
      } catch (e) {
        clearTimeout(t);
        delete window.__acctCb[id];
        reject(e);
      }
    });
  }
  function webPost(path, body) {
    return fetch(API + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {})
    }).then(function (r) { return r.json(); });
  }
  function post(path, body) {
    if (bridge()) {
      return nativePost(path, body, API).catch(function () { return nativePost(path, body, API_ALT); });
    }
    return webPost(path, body).catch(function () {
      return fetch(API_ALT + path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body || {})
      }).then(function (r) { return r.json(); });
    });
  }

  /* 主域名连不上就换备用域名，再不行走原生桥；每次都不缓存 */
  function get(path) {
    var urls = [API + path, API_ALT + path, API + path];
    function one(i, lastErr) {
      if (i >= urls.length) {
        return Promise.reject(lastErr || new Error('连不上服务器'));
      }
      var u = urls[i];
      return fetch(u, { cache: 'no-store' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).catch(function (e) {
        var br = null;
        try { br = window.Android || window.Native; } catch (e2) { br = null; }
        if (br && br.httpGet) {
          try {
            var s = br.httpGet(u);
            if (s && s.length) return JSON.parse(s);
          } catch (e3) { /* 继续换线路 */ }
        }
        return one(i + 1, e);
      });
    }
    return one(0);
  }

  function isReal() {
    var tk = getToken();
    return !!(tk && tk !== 'guest' && tk !== 'local' && getUser());
  }

  /* ---------------- 样式 ---------------- */
  var CSS = ''
    + 'body.printing #acPill{display:none!important}'
    + '#acPill{position:absolute;right:56px;top:12px;width:34px;height:34px;padding:0;border-radius:50%;'
    + 'border:1px solid rgba(255,255,255,.4);background:rgba(255,255,255,.18);color:#fff;'
    + 'font:inherit;font-size:12.5px;font-weight:700;display:flex;align-items:center;justify-content:center;'
    + 'cursor:pointer;z-index:5;overflow:hidden;padding:0}'
    + '#acPill.wide{width:auto;padding:2px 3px 2px 12px;border-radius:19px;font-size:12px;gap:7px;max-width:78vw}'
    + '#acPill em.acg{display:none!important}'
    + '.acgreet{position:absolute;right:98px;top:19px;font-size:11.5px;color:rgba(255,255,255,.88);font-weight:600;max-width:40vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none;text-align:right}'
    + '#acPill img{width:30px;height:30px;border-radius:50%;object-fit:cover;display:block;flex:0 0 auto}'
    + '#acPill .acini{width:30px;height:30px;border-radius:50%;background:rgba(255,255,255,.24);display:flex;'
    + 'align-items:center;justify-content:center;font-size:12.5px;font-weight:800;flex:0 0 auto}'
    + '#acPill:active{background:rgba(255,255,255,.3)}'
    + '.acav{width:64px;height:64px;border-radius:50%;overflow:hidden;background:linear-gradient(135deg,#3f6fff,#6a8dff);'
    + 'color:#fff;display:flex;align-items:center;justify-content:center;font-size:23px;font-weight:800;flex:0 0 auto}'
    + '.acav img{width:100%;height:100%;object-fit:cover;display:block}'
    + '.acrow{display:flex;align-items:center;gap:12px;margin-bottom:14px}'
    + '.aclink{background:none;border:0;color:#3f6fff;font:inherit;font-size:12.5px;font-weight:700;padding:4px 0;cursor:pointer}'
    + '.acgreet{font-size:12.5px;color:rgba(255,255,255,.9);font-weight:700;margin:2px 0 0;letter-spacing:.2px}'
    + '#acMask{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;'
    + 'padding:20px;background:linear-gradient(160deg,#1b3f8f 0%,#2f5cf6 55%,#4a7cff 100%);overflow:auto}'
    + '#acMask .accard{width:100%;max-width:360px;background:#fff;border-radius:18px;padding:22px 20px 18px;'
    + 'box-shadow:0 24px 60px rgba(8,22,60,.35)}'
    + '.ach1{font-size:18px;font-weight:800;color:#131a26;margin:0 0 5px}'
    + '.acsub{font-size:12.5px;color:#6b7688;margin:0 0 16px;line-height:1.6}'
    + '.actabs{display:flex;background:#f2f5fa;border-radius:10px;padding:3px;margin-bottom:14px}'
    + '.actabs button{flex:1;border:0;background:none;padding:8px 0;border-radius:8px;font:inherit;'
    + 'font-size:13.5px;color:#6b7688;cursor:pointer}'
    + '.actabs button.on{background:#fff;color:#1b3f8f;font-weight:700;box-shadow:0 2px 8px rgba(20,40,90,.1)}'
    + '.acfield{margin-bottom:11px}'
    + '.acfield label{display:block;font-size:12px;color:#6b7688;margin-bottom:5px}'
    + '.acfield input{width:100%;box-sizing:border-box;border:1px solid #e2e8f3;border-radius:10px;'
    + 'padding:11px 12px;font:inherit;font-size:15px;background:#fbfcfe;color:#131a26;outline:none}'
    + '.acfield input:focus{border-color:#2f5cf6;background:#fff}'
    + '.acbtn{width:100%;border:0;border-radius:11px;padding:12px;background:linear-gradient(135deg,#2f5cf6,#1b3f8f);'
    + 'color:#fff;font:inherit;font-size:15px;font-weight:700;cursor:pointer;margin-top:4px}'
    + '.acbtn[disabled]{opacity:.6}'
    + '.acskip{width:100%;border:0;background:none;color:#8b95a6;font:inherit;font-size:12.5px;'
    + 'padding:10px 0 2px;cursor:pointer}'
    + '.acerr{min-height:17px;font-size:12.5px;color:#d93f3f;margin-top:8px;text-align:center}'
    + '.acfoot{font-size:11px;color:#9aa4b5;text-align:center;margin-top:10px;line-height:1.7}'
    + '.acinfo{background:#f6f9ff;border:1px solid #e2ebff;border-radius:11px;padding:12px 13px;margin-bottom:14px}'
    + '.acinfo div{font-size:13px;color:#33405a;line-height:1.9}'
    + '.acinfo b{color:#1b3f8f}'
    + '.acgray{background:#f6f7fa !important;color:#6b7688 !important;box-shadow:none !important}';

  function injectCss() {
    if (document.getElementById('acStyle')) return;
    var st = document.createElement('style');
    st.id = 'acStyle';
    st.textContent = CSS;
    document.head.appendChild(st);
  }

  /* ---------------- 胶囊 ---------------- */
  function pill() {
    var el = document.getElementById('acPill');
    if (el) return el;
    el = document.createElement('button');
    el.id = 'acPill';
    var h = document.querySelector('header');
    if (h) h.appendChild(el); else document.body.appendChild(el);
    el.addEventListener('click', function () {
      if (isReal()) showInfo(); else showMask('login');
    });
    return el;
  }
  function initial(nm) {
    nm = String(nm || '').trim();
    if (!nm) return '我';
    return nm.length > 1 ? nm.slice(-1) : nm;
  }
  function paint() {
    var el = pill();
    var u = getUser() || {};
    if (isReal()) {
      var nm = String(u.name || '').trim();
      el.className = '';
      el.title = nm;
      el.innerHTML = (u.avatar ? ('<img src="' + u.avatar + '">') : '<span class="acini">' + esc(initial(nm)) + '</span>');
    } else {
      el.className = '';
      el.innerHTML = '<span class="acini">登</span>';
    }
    paintGreet();
  }
  /* 头部问候：某某某同学，你好 */
  function paintGreet() {
    var hd = document.querySelector('header');
    if (!hd) return;
    var el = document.getElementById('acGreet');
    if (!el) {
      el = document.createElement('span');
      el.id = 'acGreet';
      el.className = 'acgreet';
      hd.appendChild(el);
    }
    var u = getUser() || {};
    var nm = String(u.name || '').trim();
    if (!isReal() || !nm) { el.style.display = 'none'; return; }
    el.style.display = 'block';
    el.textContent = nm + (/同学$/.test(nm) ? '' : '同学') + '，你好';
  }

  /* ---------------- 浮层 ---------------- */
  var mode = 'login';
  function close() {
    var m = document.getElementById('acMask');
    if (m) m.remove();
  }
  function showMask(m0) {
    injectCss();
    close();
    mode = m0 || 'login';
    var d = document.createElement('div');
    d.id = 'acMask';
    d.innerHTML = ''
      + '<div class="accard">'
      + '  <h2 class="ach1">账号</h2>'
      + '  <p class="acsub">登录后卡密、成绩可跨设备同步；忘记密码请联系作者</p>'
      + '  <div class="actabs">'
      + '    <button data-amt="login" class="' + (mode === 'login' ? 'on' : '') + '">登录</button>'
      + '    <button data-amt="reg" class="' + (mode === 'reg' ? 'on' : '') + '">注册</button>'
      + '  </div>'
      + '  <div class="acfield" id="acNameWrap" style="' + (mode === 'reg' ? '' : 'display:none') + '">'
      + '    <label>姓名</label><input id="acName" placeholder="填个称呼就行" autocomplete="off">'
      + '  </div>'
      + '  <div class="acfield"><label>手机号</label>'
      + '    <input id="acPhone" type="tel" inputmode="numeric" maxlength="11" placeholder="11 位手机号"></div>'
      + '  <div class="acfield"><label>密码</label>'
      + '    <input id="acPwd" type="password" placeholder="至少 6 位"></div>'
      + '  <div class="acfield"><label>特邀码（选填）</label>'
      + '    <input id="acInv" placeholder="有特邀码就填，登录后自动领授权" autocomplete="off" spellcheck="false" autocapitalize="characters"></div>'
      + '  <button class="acbtn" id="acGo">' + (mode === 'reg' ? '注册并登录' : '登录') + '</button>'
      + '  <button class="acskip" id="acSkip">以后再说</button>'
      + '  <div class="acerr" id="acErr"></div>'
      + '  <div class="acfoot">账号加密保存在作者自己的服务器<br>不会用于任何其他用途</div>'
      + '</div>';
    document.body.appendChild(d);

    d.addEventListener('click', function (e) {
      var t = e.target.closest('[data-amt]');
      if (!t) return;
      mode = t.getAttribute('data-amt');
      d.querySelectorAll('[data-amt]').forEach(function (b) { b.classList.toggle('on', b === t); });
      document.getElementById('acNameWrap').style.display = (mode === 'reg') ? '' : 'none';
      document.getElementById('acGo').textContent = (mode === 'reg') ? '注册并登录' : '登录';
      document.getElementById('acErr').textContent = '';
    });
    document.getElementById('acSkip').addEventListener('click', close);
    document.getElementById('acGo').addEventListener('click', submit);
    document.getElementById('acPwd').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') submit();
    });
  }

  function submit() {
    var err = document.getElementById('acErr');
    var go = document.getElementById('acGo');
    var name = (document.getElementById('acName').value || '').trim();
    var phone = (document.getElementById('acPhone').value || '').trim();
    var pwd = document.getElementById('acPwd').value || '';
    err.textContent = '';
    if (!/^1[3-9]\d{9}$/.test(phone)) { err.textContent = '手机号填 11 位数字'; return; }
    if (mode === 'reg') {
      var w0 = pwdWeak(pwd);
      if (w0) { err.textContent = '密码要' + w0 + '（不少于 6 位，含大写、小写、数字）'; return; }
    } else if (pwd.length < 6) { err.textContent = '密码至少 6 位'; return; }
    if (mode === 'reg' && !name) { err.textContent = '请填姓名'; return; }

    go.disabled = true;
    go.textContent = mode === 'reg' ? '注册中…' : '登录中…';
    post(mode === 'reg' ? '/api/reg' : '/api/auth',
      { name: name, phone: phone, password: pwd, deviceId: devId() })
      .then(function (d) {
        go.disabled = false;
        go.textContent = mode === 'reg' ? '注册并登录' : '登录';
        if (!d || !d.ok) {
          err.textContent = (d && d.msg) || '失败了，稍后再试';
          return;
        }
        var invv = (document.getElementById('acInv') ? document.getElementById('acInv').value : '') || '';
        saveLogin(d.token, d.user || { name: name, phone: phone });
        close();
        paint();
        toast('已登录' + ((d.user && d.user.name) ? '：' + d.user.name : ''));
        syncLic(d.token);
        watchSession(d.token);
        if (d.needPwd) setTimeout(function () { try { forcePwd(d.token, pwd); } catch (e) {} }, 400);
        if (invv.trim()) setTimeout(function () { toast('正在领取特邀码…'); redeemInvite(invv.trim(), d.token); }, 500);
      })
      .catch(function () {
        go.disabled = false;
        go.textContent = mode === 'reg' ? '注册并登录' : '登录';
        err.textContent = '连不上服务器，检查网络后重试';
      });
  }

  function showInfo() {
    injectCss();
    close();
    var u = getUser() || {};
    var d = document.createElement('div');
    d.id = 'acMask';
    d.innerHTML = ''
      + '<div class="accard">'
      + '  <h2 class="ach1">我的资料</h2>'
      + '  <p class="acsub">App 和网页版是同一个账号，改完两边都会变</p>'
      + '  <div class="acrow">'
      + '    <div class="acav" id="acAv">' + (u.avatar ? ('<img src="' + u.avatar + '">') : esc(initial(u.name))) + '</div>'
      + '    <div><div style="font-size:15px;font-weight:700;color:#131a26">' + esc(u.name || '') + '</div>'
      + '    <div style="font-size:12px;color:#8a94a8;margin-top:2px">' + esc(String(u.phone || '').replace(/^(\d{3})\d{4}(\d{4})$/, '$1****$2')) + '</div>'
      + '    <button class="aclink" id="acPick">换个头像</button></div>'
      + '  </div>'
      + '  <div class="acfield"><label>昵称</label><input id="acPn" maxlength="20" value="' + esc(u.name || '') + '"></div>'
      + '  <div class="acfield"><label>原密码</label><input id="acPo" type="password" placeholder="改密码时才填"></div>'
      + '  <div class="acfield"><label>新密码</label><input id="acPnw" type="password" placeholder="至少 6 位"></div>'
      + '  <button class="acbtn" id="acSave">保存资料</button>'
      + '  <button class="acbtn acgray" id="acPwd">修改密码</button>'
      + '  <button class="acbtn acgray" id="acOut">退出登录</button>'
      + '  <button class="acskip" id="acBack">关闭</button>'
      + '  <div class="acerr" id="acErr2"></div>'
      + '</div>';
    document.body.appendChild(d);

    var pending = null;
    var say = function (t, bad) {
      var e2 = document.getElementById('acErr2');
      if (e2) { e2.textContent = t; e2.style.color = bad ? '#d93f3f' : '#2a9d5c'; }
    };

    document.getElementById('acBack').addEventListener('click', close);

    document.getElementById('acPick').addEventListener('click', function () {
      var b2 = window.Android || window.Native;
      if (!b2 || !b2.pickImage) { say('这个版本不支持换头像，更新一下软件', true); return; }
      say('正在打开相册…');
      window.__pickCb = window.__pickCb || {};
      window.__pickCb['av1'] = function (data) {
        if (!data) { say('没选到图片', true); return; }
        pending = data;
        document.getElementById('acAv').innerHTML = '<img src="' + data + '">';
        say('头像选好了，点「保存资料」上传');
      };
      try { b2.pickImage('av1'); } catch (e) { say('打不开相册', true); }
    });

    document.getElementById('acSave').addEventListener('click', function () {
      var btn = this;
      var nm = (document.getElementById('acPn').value || '').trim();
      if (!nm) { say('昵称不能空', true); return; }
      var body = { token: getToken(), name: nm };
      if (pending) body.avatar = pending;
      btn.disabled = true; btn.textContent = '保存中…';
      post('/api/profile', body).then(function (d2) {
        btn.disabled = false; btn.textContent = '保存资料';
        if (!d2 || !d2.ok) { say((d2 && d2.msg) || '保存失败', true); return; }
        var u2 = getUser() || {};
        u2.name = d2.user.name;
        if (d2.user.avatar !== undefined) u2.avatar = d2.user.avatar;
        try { localStorage.setItem('gdzk_user', JSON.stringify(u2)); } catch (e) {}
        pending = null;
        paint();
        say('已保存');
      }).catch(function () {
        btn.disabled = false; btn.textContent = '保存资料';
        say('网络不通，保存失败', true);
      });
    });

    document.getElementById('acPwd').addEventListener('click', function () {
      var btn = this;
      var o = document.getElementById('acPo').value || '';
      var nw = document.getElementById('acPnw').value || '';
      if (!o || !nw) { say('原密码和新密码都要填', true); return; }
      if (nw.length < 6) { say('新密码至少 6 位', true); return; }
      btn.disabled = true; btn.textContent = '提交中…';
      post('/api/pwd', { token: getToken(), old: o, new: nw }).then(function (d2) {
        btn.disabled = false; btn.textContent = '修改密码';
        if (!d2 || !d2.ok) { say((d2 && d2.msg) || '修改失败', true); return; }
        document.getElementById('acPo').value = '';
        document.getElementById('acPnw').value = '';
        say('密码已改，下次用新密码登录');
      }).catch(function () {
        btn.disabled = false; btn.textContent = '修改密码';
        say('网络不通，改密码失败', true);
      });
    });

    document.getElementById('acOut').addEventListener('click', function () {
      clearLogin(); close(); paint(); toast('已退出登录');
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function toast(msg) {
    try {
      var _b2 = window.Android || window.Native;
      if (_b2 && _b2.toast) { _b2.toast(msg); return; }
    } catch (e) {}
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:88px;transform:translateX(-50%);z-index:99999;'
      + 'background:rgba(18,26,40,.92);color:#fff;font-size:13px;padding:9px 16px;border-radius:20px;max-width:80vw';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 1800);
  }

  /* 登录后把云端绑定的卡密带过来（本机没激活时才做） */
  /* 次卡已用次数上报：本地扣完就把累计值报上去，服务端只存最大值（换手机/清数据也不会把次数刷回来） */
  function syncTk(code, used) {
    try {
      if (!code) return Promise.resolve(null);
      var tk = getToken();
      if (!tk) return Promise.resolve(null);
      return post('/api/tkuse', { code: String(code), used: Math.max(0, Number(used) || 0), token: tk })
        .then(function (r) {
          try {
            if (r && r.ok && LIC && LIC.tkSetUsed) {
              var cloud = Number(r.used) || 0, loc = LIC.tkUsed ? Number(LIC.tkUsed(String(code))) || 0 : 0;
              if (cloud > loc) LIC.tkSetUsed(String(code), cloud);
            }
          } catch (e) {}
          return r;
        })
        .catch(function () { return null; });
    } catch (e) { return Promise.resolve(null); }
  }

  /* 特邀码：从卡池里领一张卡并绑到当前账号，成功后本机直接激活 */
  function redeemInvite(code, tk) {
    if (!code) return Promise.resolve({ ok: false, msg: '没填特邀码' });
    return post('/api/invite/redeem', { code: code, token: tk, deviceId: devId(), devName: dname(), from: 'app' })
      .then(function (r) {
        if (!r || !r.ok) { toast((r && r.msg) || '特邀码用不了'); return r || { ok: false, msg: '特邀码用不了' }; }
        var act = null;
        try { act = window.LIC.activate(r.code); } catch (e) { act = null; }
        try { if (window.render) window.render(); } catch (e) {}
        toast('特邀码已生效：' + (r.forever ? '永久授权' : (r.exp ? ('到 ' + r.exp + ' 00:00') : (r.m || '已授权'))));
        return r;
      })
      .catch(function () { toast('特邀码领取失败，检查网络'); return { ok: false, msg: '网络不太好，再试一次' }; });
  }
  window.__redeemInvite = redeemInvite;

  function syncLic(tk) {
    if (noAutoLic()) return;
    if (!window.LIC || !window.LIC.status) return;
    /* 本机已有授权：先绑到账号上 */
    try {
      var st = window.LIC.status();
      if (st && st.active && st.code) {
        post('/api/activate', { code: st.code, token: tk, deviceId: devId(), devName: dname(), from: 'app' })
          .then(function (d) {
            if (d && d.code === 'BOUND_OTHER') {
              toast('这张卡绑在别的账号上，本机授权已收回');
              try { window.LIC.clear(); } catch (e) {}
              try { if (window.render) window.render(); } catch (e) {}
            }
          })
          .catch(function () {});
      }
    } catch (e) {}
    pullLic(tk);
  }

  /* 把云端给的卡列表尝试激活（本机已激活就不动） */
  function restore(list, tk, force) {
    /* 折中口径：远程授权对普通设备可以自动生效；
       但用户在本机主动点过「清除授权码」的，就永远不许自动回填，只能他自己点刷新授权 */
    if (noAutoLic()) return false;
    if (!list || !list.length) return false;
    /* 本机已经有卡，且这张卡还在云端清单里 → 什么都不用做。
       只有本机卡已经不在清单里（管理员升级换卡 / 移除）时才切换，避免两张卡来回跳。 */
    try {
      var s0 = window.LIC.status();
      if (s0 && s0.active && s0.code) {
        var n0 = String(s0.code).toUpperCase().replace(/[^0-9A-Z]/g, '');
        for (var q = 0; q < list.length; q++) {
          if (String(list[q].code || '').toUpperCase().replace(/[^0-9A-Z]/g, '') === n0) return true;
        }
      } else if (s0 && s0.active) {
        return true;
      }
    } catch (e) {}
    /* 云端把最好的那张排在前面 */
    try { list = list.slice().sort(function (x, y) { return (y.live ? 1 : 0) - (x.live ? 1 : 0); }); } catch (e8) {}
    var i = 0;
    var done = false;
    var go = function () {
      if (done || i >= list.length) return;
      var c = list[i++];
      var fin = function (res) {
        if (res && res.code === 'BOUND_OTHER') { go(); return; }
        var r = null;
        try { r = window.LIC.activate(c.code); } catch (e) { r = null; }
        if (r && r.ok) {
          done = true;
          try { if (window.__repaint) window.__repaint(); else if (window.render) window.render(); } catch (e) {}
          return;
        }
        go();
      };
      if (tk && tk !== 'guest' && tk !== 'local') {
        post('/api/activate', { code: c.code, token: tk, deviceId: devId(), devName: dname(), from: 'app' })
          .then(fin).catch(function () { fin(null); });
      } else {
        fin(null);
      }
    };
    go();
    return true;
  }

  /* 只从云端拉「名下可用的卡」并恢复授权；本机已激活就什么都不做。
     管理员远程授权后靠它自动开通，不用重装或重登。登录与未登录都跑。 */
  function pullLic(tk) {
    if (noAutoLic()) return Promise.resolve({ ok: false, msg: '本机已手动清除授权，点「刷新授权」再拉取' });
    var dev = devId();
    if (tk && tk !== 'guest' && tk !== 'local') {
      try { trialSync(); } catch (e9) {}
      get('/api/mylic?token=' + encodeURIComponent(tk) + '&dev=' + encodeURIComponent(dev))
        .then(function (d) {
          if (!d || !d.ok) return;
          var list = d.list || [];
          if (list.length) { restore(list, tk); return; }
          /* 这个手机号名下没有任何卡：本机若还留着授权，说明是别的账号留的，清掉 */
          try {
            var st = (window.LIC && LIC.status) ? LIC.status() : null;
            if (st && st.active) {
              try { LIC.clear(); } catch (e1) {}
              try { localStorage.removeItem('gdzk_tk'); } catch (e2) {}
              try { if (window.__repaint) window.__repaint(); else if (window.render) window.render(); } catch (e3) {}
            }
          } catch (e0) {}
        })
        .catch(function () {});
      return;
    }
    pullDev(true);
  }

  /* ---- 免费试用次数：本地扣、云端记，只增不减 ---- */
  function trialUp(step) {
    var dev = devId();
    var tk = getToken();
    var body = { dev: dev, add: step || 1 };
    if (tk) body.token = tk;
    return post('/api/trial', body).then(function (d) {
      if (d && d.ok && typeof d.used === 'number' && window.LIC && LIC.trialSet) {
        LIC.trialSet(d.used);
        try { if (window.__repaint) window.__repaint(); } catch (e) {}
      }
      return d;
    }).catch(function () { return null; });
  }
  function trialSync() {
    var dev = devId();
    var tk = getToken();
    var q = '/api/trial?dev=' + encodeURIComponent(dev || '') + (tk ? ('&token=' + encodeURIComponent(tk)) : '');
    return get(q).then(function (d) {
      if (d && d.ok && typeof d.used === 'number' && window.LIC && LIC.trialSet) LIC.trialSet(d.used);
      return d;
    }).catch(function () { return null; });
  }

  /* 设备通道：本机没登录也能领到「发给这台设备」的授权 */
  function pullDev(withClaim) {
    if (noAutoLic()) return;         /* 手动清除后设备通道也不许自动发卡 */
    var dev = devId();
    if (!dev) return;
    var ph = '';
    try { ph = localStorage.getItem('gdzk_claim_phone') || ''; } catch (e) {}
    if (ph && withClaim) {
      var k = 'gdzk_claim_at';
      var last = 0;
      try { last = +(localStorage.getItem(k) || 0); } catch (e) {}
      if (Date.now() - last > 180000) {
        try { localStorage.setItem(k, String(Date.now())); } catch (e) {}
        post('/api/devclaim', { dev: dev, phone: ph }).then(function (d) {
          if (d && d.ok && d.list && d.list.length) restore(d.list, '');
        }).catch(function () {});
      }
    }
    get('/api/mylic?dev=' + encodeURIComponent(dev)).then(function (d) {
      if (d && d.ok && d.list && d.list.length) restore(d.list, '');
    }).catch(function () {});
  }

  /* 主动刷新：立刻查一次云端是否有授权，查到就当场激活 */
  function refreshLic() {
    clearNoAutoLic();   /* 用户主动刷新，才允许重新拿授权 */
    var tk = getToken();
    var dev = devId();
    var ph = '';
    try { ph = localStorage.getItem('gdzk_claim_phone') || ''; } catch (e) {}
    /* 授权只存在云端、按手机号绑定：没登录就没有授权可刷 */
    if (!tk || tk === 'guest' || tk === 'local') {
      try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e1) {}
      try { if (window.__repaint) window.__repaint(); else if (window.render) window.render(); } catch (e2) {}
      return Promise.resolve({ ok: false, needLogin: true, msg: '授权只跟着手机号走，请先登录账号再刷新' });
    }
    var localAct = function (code) {
      var r = null;
      try { r = window.LIC.activate(code); } catch (e) { r = null; }
      return !!(r && r.ok);
    };
    var takeList = function (d) {
      if (!d || !d.ok || !d.list || !d.list.length) return null;
      return d.list;
    };
    var logged = !!(tk && tk !== 'guest' && tk !== 'local');

    var step = Promise.resolve(null);
    return step.then(function (pre) {
      if (pre && pre !== 'CLAIMED') return pre;
      if (logged) {
        return get('/api/mylic?token=' + encodeURIComponent(tk) + '&dev=' + encodeURIComponent(dev))
          .then(function (d) {
            if (d && d.ok === false && d.code === 'NEED_LOGIN') {
              var e1 = new Error('登录已失效');
              e1.needLogin = true;
              throw e1;
            }
            return takeList(d);
          });
      }
      return Promise.resolve(null);
    }).then(function (list) {
      if (!list || !list.length) {
        try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e9) {}
        try { if (window.__repaint) window.__repaint(); else if (window.render) window.render(); } catch (e8) {}
        return { ok: false, msg: '云端还没有给你开通，等管理员处理后再点一次' };
      }
      var cur = '';
      try { var sc = window.LIC.status(); if (sc && sc.active && sc.code) cur = String(sc.code).toUpperCase().replace(/[^0-9A-Z]/g, ''); } catch (e0) {}
      var order = list.slice();
      order.sort(function (x, y) { return (y.live ? 1 : 0) - (x.live ? 1 : 0); });
      var hit = '', hitInfo = null;
      for (var i = 0; i < order.length; i++) {
        var nm = String(order[i].code || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
        if (cur && nm === cur) { hit = order[i].code; hitInfo = order[i]; break; }
      }
      if (!hit) {
        for (var j = 0; j < order.length; j++) {
          if (localAct(order[j].code)) { hit = order[j].code; hitInfo = order[j]; break; }
        }
      }
      if (!hit) return { ok: false, msg: '查到了授权但本机校验不通过，请联系管理员' };
      if (logged) {
        post('/api/activate', { code: hit, token: tk, deviceId: dev, devName: dname(), from: 'app' }).catch(function () {});
      }
      try {
        if (window.__repaint) window.__repaint();
        else if (window.render) window.render();
      } catch (e) {}
      var changed = !!(cur && hit && String(hit).toUpperCase().replace(/[^0-9A-Z]/g, '') !== cur);
      return { ok: true, code: hit, changed: changed,
        same: !!(cur && hit && !changed),
        desc: (hitInfo && hitInfo.m) || '', exp: (hitInfo && hitInfo.exp) || '' };
    }).catch(function (e) {
      if (e && e.needLogin) {
        return { ok: false, needLogin: true,
          msg: '登录已失效（可能刚在别的设备登录过这个号），重新登录再刷新授权' };
      }
      /* 本机其实已经有生效授权：网络抖动但功能正常的，别再报「连不上」吓人 */
      var alive = null;
      try { alive = window.LIC && LIC.status ? LIC.status() : null; } catch (e3) { alive = null; }
      if (alive && alive.active) {
        return { ok: true, code: alive.code || '', same: true, changed: false,
          desc: alive.m || '', exp: alive.exp || '', msg: '网络不太稳，已继续使用本机授权' };
      }
      return { ok: false, net: true,
        msg: '连不上服务器（' + ((e && e.message) || '网络不通') + '），点重试，或换 Wi-Fi / 流量再试' };
    });
  }

  /* 本机清除卡密 → 同步云端解绑这台设备（卡仍留在账号名下，可随时选回来） */
  function unbindDevice(code) {
    var tk = getToken();
    if (!tk || tk === 'guest' || tk === 'local') return Promise.resolve({ ok: false, msg: '没登录，只清了本机' });
    return post('/api/unbind', { token: tk, code: code || '', deviceId: devId(), from: 'app' })
      .catch(function () { return { ok: false, msg: '云端没连上，本机已清除' }; });
  }

  /* 换绑：卡在别的手机号名下 → 申请绑到当前登录账号 */
  function rebindRequest(fromPhone, code) {
    var tk = getToken();
    if (!tk || tk === 'guest' || tk === 'local') {
      /* 授权只认云端手机号：没登录就不该有授权，本机残留一律清掉 */
      try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e0) {}
      try { localStorage.removeItem('gdzk_lic_owner'); } catch (e1) {}
      try { paint(); } catch (e2) {}
      return Promise.resolve({ ok: false, msg: '请先登录你要使用的账号，再申请换绑' });
    }
    return post('/api/rebindreq', { token: tk, fromPhone: String(fromPhone || '').replace(/\D/g, ''), code: String(code || '') })
      .then(function (d) {
        if (d && d.ok) return { ok: true };
        return { ok: false, msg: (d && d.msg) || '提交失败，稍后再试' };
      }).catch(function () { return { ok: false, msg: '网络不太好，稍后再试' }; });
  }

  /* 授权页「已购买未生效」→ 绑定手机号，立刻自助开通 */
  function claimPhone(ph) {
    /* 已停用：不需要登录就能按手机号拿卡，等于白送会员。现在必须登录后由账号决定授权。 */
    return Promise.resolve({ ok: false, needLogin: true, msg: '现在必须登录账号才能使用授权：用买卡时的手机号登录即可，换绑请用「申请换绑」' });
    /* eslint-disable no-unreachable */
    var p = String(ph || '').replace(/\D/g, '');
    if (!/^1\d{10}$/.test(p)) return Promise.resolve({ ok: false, msg: '手机号格式不对' });
    try { localStorage.setItem('gdzk_claim_phone', p); localStorage.removeItem('gdzk_claim_at'); } catch (e) {}
    return post('/api/devclaim', { dev: devId(), phone: p }).then(function (d) {
      if (d && d.ok && d.list && d.list.length) { restore(d.list, ''); return { ok: true, active: true }; }
      return { ok: true, active: false };
    }).catch(function () { return { ok: false, msg: '网络不太好，稍后再试' }; });
  }

  /* ---------------- 会话看守：同账号在别处登录，本机立刻退出 ---------------- */
  var watchTimer = null;
  function watchSession(tk) {
    if (watchTimer) { clearTimeout(watchTimer); watchTimer = null; }
    var tick = function () {
      var cur = getToken();
      if (!cur || cur !== tk) return;                  /* 已换号或登出，停 */
      try { pullLic(cur); } catch (e) {}          /* 授权/收回都能在 1 分钟内自动生效 */
      get('/api/me?token=' + encodeURIComponent(cur)).then(function (d) {
        if (d && d.ok && d.revoked) { try { showRevoked(d.revoked); } catch (e) {} }
        if (d && d.ok) {
          if (d.banned) { try { showBanned(d.banned); } catch (e) {} }
          else { try { hideBanned(); } catch (e) {} }
          if (d.needPwd) { try { forcePwd(cur, ''); } catch (e) {} }
        }
        if (d && d.ok === false && d.code === 'KICKED') {
          clearLogin(); saveLogin('guest', { name: '游客', phone: '' });
          paint();
          toast('这个账号刚在另一台设备登录，本机已退出');
          try { if (window.__repaint) window.__repaint(); else if (window.render) window.render(); } catch (e) {}
          return;
        }
        watchTimer = setTimeout(tick, 45000);
      }).catch(function () {
        watchTimer = setTimeout(tick, 45000);          /* 断网不退出，稍后再看 */
      });
    };
    watchTimer = setTimeout(tick, 8000);
  }

  /* ---------------- 密码强度：不少于 6 位，且含大写、小写、数字 ---------------- */
  function pwdWeak(s) {
    s = String(s || '');
    if (s.length < 6) return '密码至少 6 位';
    if (!/[A-Z]/.test(s)) return '要带一个大写字母';
    if (!/[a-z]/.test(s)) return '要带一个小写字母';
    if (!/[0-9]/.test(s)) return '要带一个数字';
    return '';
  }
  window.__pwdWeak = pwdWeak;

  /* ---------------- 强制改密：密码不合规，改完才能继续用 ---------------- */
  var FPW_ID = 'gdzk_forcepwd';
  function forcePwd(tk, knownOld) {
    if (document.getElementById(FPW_ID)) return;
    var d = document.createElement('div');
    d.id = FPW_ID;
    d.style.cssText = 'position:fixed;inset:0;z-index:99997;background:#f4f7fc;display:flex;'
      + 'align-items:center;justify-content:center;padding:20px';
    d.innerHTML = '<div style="width:100%;max-width:348px;background:#fff;border-radius:18px;padding:20px 18px 16px;'
      + 'box-shadow:0 24px 60px rgba(10,25,60,.16)">'
      + '<div style="font-size:16.5px;font-weight:800;color:#17213a">先把密码改成安全密码</div>'
      + '<div style="font-size:12.8px;line-height:1.8;color:#5a6880;margin-top:8px">'
      + '为了账号安全，密码要求：<b>不少于 6 位，同时包含大写字母、小写字母和数字</b>。<br>'
      + '例如 <b>Gdzk2026</b>。改完就能继续用。</div>'
      + '<input id="fpOld" placeholder="当前密码' + (knownOld ? '（已自动带入）' : '') + '" type="password" '
      + 'value="' + (knownOld ? String(knownOld).replace(/"/g, '&quot;') : '') + '" autocomplete="off" '
      + 'style="width:100%;margin-top:12px;padding:11px 12px;border:1px solid #e2e9f5;border-radius:11px;'
      + 'background:#f7f9fd;font:inherit;font-size:14.5px;color:#17213a;outline:none">'
      + '<input id="fpNew" placeholder="新密码，如 Gdzk2026" type="password" autocomplete="off" '
      + 'style="width:100%;margin-top:8px;padding:11px 12px;border:1px solid #e2e9f5;border-radius:11px;'
      + 'background:#f7f9fd;font:inherit;font-size:14.5px;color:#17213a;outline:none">'
      + '<input id="fpNew2" placeholder="再输一次新密码" type="password" autocomplete="off" '
      + 'style="width:100%;margin-top:8px;padding:11px 12px;border:1px solid #e2e9f5;border-radius:11px;'
      + 'background:#f7f9fd;font:inherit;font-size:14.5px;color:#17213a;outline:none">'
      + '<div id="fpErr" style="min-height:17px;font-size:12px;color:#c53030;margin-top:7px"></div>'
      + '<button id="fpGo" style="width:100%;padding:12px;border:0;border-radius:12px;'
      + 'background:linear-gradient(135deg,#2f5cf6,#5b7cff);color:#fff;font:inherit;font-size:15px;font-weight:700">'
      + '确认修改并继续</button>'
      + '</div>';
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
        toast('密码已更新');
      }).catch(function () {
        goB.disabled = false; goB.textContent = '确认修改并继续';
        errB.textContent = '连不上服务器，检查网络后重试';
      });
    });
  }
  window.__forcePwd = forcePwd;

  /* ---------------- 账号被封禁：全站停用，只留客服 ---------------- */
  var BAN_ID = 'gdzk_banmask';
  function hideBanned() {
    var d = document.getElementById(BAN_ID);
    if (d) d.remove();
    try { document.body.style.overflow = ''; } catch (e) {}
  }
  function showBanned(info) {
    if (document.getElementById(BAN_ID)) return;
    var at = '';
    try {
      var ts = Number((info && info.at) || 0);
      if (ts) {
        var dd = new Date(ts);
        var pp = function (n) { return (n < 10 ? '0' : '') + n; };
        at = dd.getFullYear() + '-' + pp(dd.getMonth() + 1) + '-' + pp(dd.getDate()) + ' ' + pp(dd.getHours()) + ':' + pp(dd.getMinutes());
      }
    } catch (e) {}
    var why = String((info && info.reason) || '账号异常');
    var d = document.createElement('div');
    d.id = BAN_ID;
    d.style.cssText = 'position:fixed;inset:0;z-index:99998;background:#f4f7fc;'
      + 'display:flex;align-items:center;justify-content:center;padding:22px';
    d.innerHTML = '<div style="width:100%;max-width:340px;background:#fff;border-radius:18px;padding:22px 20px 18px;'
      + 'box-shadow:0 24px 60px rgba(10,25,60,.16);text-align:center">'
      + '<div style="width:52px;height:52px;margin:0 auto 12px;border-radius:50%;background:#fdecec;'
      + 'display:flex;align-items:center;justify-content:center;font-size:26px;color:#d33">!</div>'
      + '<div style="font-size:17px;font-weight:800;color:#17213a">账号已被封禁</div>'
      + '<div style="font-size:13.5px;line-height:1.85;color:#4a5872;margin-top:9px">'
      + '这个账号目前不能使用查分数、看方案、导出等功能。<br>'
      + '封禁原因：<b style="color:#b91c1c">' + why + '</b>'
      + (at ? ('<br>封禁时间：' + at) : '')
      + '<br><br>如果觉得是误封，可以在下面联系客服申诉，管理员解封后这里会自动恢复。'
      + '</div>'
      + '<button data-chat="1" style="width:100%;margin-top:16px;padding:12px;border:0;border-radius:12px;'
      + 'background:linear-gradient(135deg,#2f5cf6,#5b7cff);color:#fff;font:inherit;font-size:15px;font-weight:700">'
      + '联系客服申诉</button>'
      + '<div style="font-size:11.5px;color:#98a4b8;margin-top:10px">每 45 秒自动检查一次，解封后无需重装</div>'
      + '</div>';
    document.body.appendChild(d);
    try { document.body.style.overflow = 'hidden'; } catch (e) {}
    d.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (b && b.hasAttribute('data-chat')) {
        var ph = '';
        try { ph = (getUser() || {}).phone || ''; } catch (x0) {}
        chatOpen('管理员你好，我的账号' + (ph ? ('（' + ph + '）') : '') + '被提示封禁，原因是「'
          + (why || '账号异常') + '」。我这边没有违规使用，麻烦帮忙核实一下能不能解封，谢谢。');
      }
    });
  }
  window.__showBanned = showBanned;
  window.__hideBanned = hideBanned;

  /* ---- 联系客服：优先原生客服页，带上首句，客服端立刻能收到会话 ---- */
  function chatOpen(firstLine) {
    var msg = String(firstLine || '');
    try { if (window.Android && Android.openChatMsg) { Android.openChatMsg(msg); return true; } } catch (x) {}
    try { if (window.Android && Android.openChat) { Android.openChat(); return true; } } catch (x) {}
    try { if (window.Native && Native.openChat) { Native.openChat(); return true; } } catch (x) {}
    /* 没有原生桥：本页内嵌客服页（assets 里的 chat.html） */
    try {
      var old = document.getElementById('__chatFrame');
      if (old) old.parentNode.removeChild(old);
      var f = document.createElement('iframe');
      f.id = '__chatFrame';
      f.src = 'chat.html?v=93' + (msg ? ('&auto=' + encodeURIComponent(msg)) : '');
      f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:100001;background:#f5f8ff';
      document.body.appendChild(f);
      return true;
    } catch (x) {}
    return false;
  }

  /* ---------------- 卡密被移除后的提示 ---------------- */
  function showRevoked(rev) {
    /* 管理员已把卡从账号移除：本机立刻回到免费版，不能还顶着「已授权」 */
    try { if (window.LIC && LIC.clear) LIC.clear(); } catch (e) {}
    try { localStorage.removeItem('gdzk_lic_owner'); } catch (e) {}
    try { if (window.__repaint) window.__repaint(); else if (window.render) window.render(); } catch (e) {}
    try {
      var sig = String((rev && rev.at) || '') + '|' + String((rev && rev.code) || '');
      if (localStorage.getItem('gdzk_revseen') === sig) return;
      localStorage.setItem('gdzk_revseen', sig);
    } catch (e) {}

    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(10,20,44,.45);'
      + 'display:flex;align-items:center;justify-content:center;padding:22px';
    d.innerHTML = '<div style="width:100%;max-width:336px;background:#fff;border-radius:18px;padding:20px 20px 16px;'
      + 'box-shadow:0 24px 60px rgba(10,25,60,.3)">'
      + '<div style="font-size:16px;font-weight:800;color:#17213a">卡密已被移除</div>'
      + '<div style="font-size:13.5px;line-height:1.8;color:#3c4a63;margin-top:9px">'
      + '你账号下的卡密已被管理员移除，本机已回到免费版。\n'
      + '如果这不是你自己操作的，或者想重新开通，请联系管理员。</div>'
      + '<button data-chat="1" style="width:100%;margin-top:16px;padding:12px;border:0;border-radius:12px;'
      + 'background:linear-gradient(135deg,#2f5cf6,#5b7cff);color:#fff;font:inherit;font-size:14.5px;font-weight:700">'
      + '联系管理员（在线客服）</button>'
      + '<button data-ok="1" style="width:100%;margin-top:9px;padding:11px;border:1px solid #e6ebf5;border-radius:12px;'
      + 'background:#fff;color:#5a6880;font:inherit;font-size:14px">知道了</button></div>';
    document.body.appendChild(d);
    d.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button') : null;
      if (b && b.hasAttribute('data-chat')) {
        d.remove();
        var ph2 = '';
        try { ph2 = (getUser() || {}).phone || ''; } catch (x0) {}
        chatOpen('管理员你好，我的账号' + (ph2 ? ('（' + ph2 + '）') : '') + '名下的卡密被移除了，'
          + '如果是误操作麻烦帮忙恢复一下，谢谢。');
        return;
      }
      if ((b && b.hasAttribute('data-ok')) || e.target === d) d.remove();
    });
  }

  /* ---------------- 启动 ---------------- */
  /* 用户手动清过卡密：除非他自己点「刷新授权」，否则启动时不再自动拉回 */
  function noAutoLic() { try { return localStorage.getItem('gdzk_nolic') === '1' || localStorage.getItem('gdzk_lic_off') === '1'; } catch (e) { return false; } }
  function clearNoAutoLic() {
    try { localStorage.removeItem('gdzk_nolic'); localStorage.removeItem('gdzk_lic_off'); } catch (e) {}
    try { if (window.LIC && LIC.clearOff) LIC.clearOff(); } catch (e) {}
  }
  function setNoAutoLic() {
    try { localStorage.setItem('gdzk_nolic', '1'); localStorage.setItem('gdzk_lic_off', '1'); } catch (e) {}
    try { if (window.LIC && LIC.setOff) LIC.setOff(); } catch (e) {}
  }

  function boot() {
    injectCss();
    paint();
    var tk = getToken();
    if (!tk || tk === 'guest' || tk === 'local') {
      if (!tk) saveLogin('guest', { name: '游客', phone: '' });
      /* 没登录：走设备通道，管理员把卡授权到这台设备后照样能开通 */
      setTimeout(function () { pullDev(true); }, 1500);
      if (!window.__devLicTimer) {
        window.__devLicTimer = setInterval(function () {
          try { if (document.visibilityState === 'hidden') return; } catch (e) {}
          pullDev(false);
        }, 60000);
      }
      return;
    }
    get('/api/me?token=' + encodeURIComponent(tk)).then(function (d) {
      if (d && d.ok && d.user) {
        saveLogin(tk, d.user);
        paint();
        /* 用户自己清过卡密就别再偷偷开通，等他点「刷新授权」 */
        if (!noAutoLic()) syncLic(tk);
        watchSession(tk);
        if (d.revoked) setTimeout(function () { showRevoked(d.revoked); }, 900);
      } else if (d && d.ok === false) {
        clearLogin(); saveLogin('guest', { name: '游客', phone: '' }); paint();
        if (d.code === 'KICKED') toast('这个账号刚在另一台设备登录，本机已退出');
      }
    }).catch(function () {});
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 120); });
  } else {
    setTimeout(boot, 120);
  }

  try { window.__acctPost = post; } catch (e) {}

  window.ACC = {
    api: API, getToken: getToken, getUser: getUser,
    show: showMask, info: showInfo, boot: boot, paint: paint,
    pullLic: pullLic, pullDev: pullDev, claimPhone: claimPhone, rebindRequest: rebindRequest, refreshLic: refreshLic, syncTk: syncTk,
    redeemInvite: redeemInvite, unbindDevice: unbindDevice,
    setNoAutoLic: setNoAutoLic, clearNoAutoLic: clearNoAutoLic
  };
})();
