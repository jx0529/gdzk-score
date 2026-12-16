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
    try { localStorage.setItem(TK, tk); localStorage.setItem(UK, JSON.stringify(u || {})); } catch (e) {}
  }
  function clearLogin() {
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

  function get(path) {
    var br = null;
    try { br = window.Android || window.Native; } catch (e) { br = null; }
    if (br && br.httpGet) {
      try {
        var s = br.httpGet(API + path);
        if (s && s.length) return Promise.resolve(JSON.parse(s));
      } catch (e) { /* 落到 fetch */ }
    }
    return fetch(API + path).then(function (r) { return r.json(); });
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
    if (pwd.length < 6) { err.textContent = '密码至少 6 位'; return; }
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
        saveLogin(d.token, d.user || { name: name, phone: phone });
        close();
        paint();
        toast('已登录' + ((d.user && d.user.name) ? '：' + d.user.name : ''));
        syncLic(d.token);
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
  function syncLic(tk) {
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
    /* 账号名下任意一张能用的卡都算授权：本机已经能用就不动，否则从云端恢复 */
    get('/api/mylic?token=' + encodeURIComponent(tk)).then(function (d) {
      if (!d || !d.ok || !d.list || !d.list.length) return;
      try { var s0 = window.LIC.status(); if (s0 && s0.active) return; } catch (e) {}
      var i = 0;
      var tryNext = function () {
        if (i >= d.list.length) return;
        var c = d.list[i++];
        post('/api/activate', { code: c.code, token: tk, deviceId: devId(), devName: dname(), from: 'app' }).then(function (res) {
          if (res && res.code === 'BOUND_OTHER') { tryNext(); return; }
          var r = null;
          try { r = window.LIC.activate(c.code); } catch (e) { r = null; }
          if (r && r.ok) {
            toast('已恢复你的授权');
            try {
              if (window.__repaint) window.__repaint();
              else if (window.render) window.render();
            } catch (e) {}
            return;
          }
          tryNext();
        }).catch(function () {
          /* 没网时先按本机恢复 */
          var r2 = null;
          try { r2 = window.LIC.activate(c.code); } catch (e) { r2 = null; }
          if (r2 && r2.ok) { toast('已恢复你的授权'); try { if (window.render) window.render(); } catch (e) {} }
        });
      };
      tryNext();
    }).catch(function () {});
  }

  /* ---------------- 启动 ---------------- */
  function boot() {
    injectCss();
    paint();
    var tk = getToken();
    if (!tk || tk === 'guest' || tk === 'local') {
      if (!tk) saveLogin('guest', { name: '游客', phone: '' });
      return;
    }
    get('/api/me?token=' + encodeURIComponent(tk)).then(function (d) {
      if (d && d.ok && d.user) {
        saveLogin(tk, d.user);
        paint();
        syncLic(tk);
      } else if (d && d.ok === false) {
        clearLogin(); saveLogin('guest', { name: '游客', phone: '' }); paint();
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
    show: showMask, info: showInfo, boot: boot, paint: paint
  };
})();
