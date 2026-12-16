/* 网页版授权模块（安全版）
 * 只含「已发卡密的哈希清单」，不含密钥与发码算法：
 * 能验证卡密是不是我们发出的，但无法反推卡密、也无法自己造卡密。
 */
(function () {
  var TRIAL_KEY = 'gzw_trial_v1';
  var PRO_KEY = 'gzw_pro_v1';
  var TRIAL_MAX = 1;   /* 免费只给 1 次查询 */
  var RM = {};          /* 远程清单：指纹 -> 元信息（时间/设备等） */
  var rmReady = false;
  var H = ["01a028bad3e066a63506023ac70487bae622e4394fd982423868ca72ccaa5e6d", "02265f6ea2bc345dccf1b641344b805122253dd0a5bedbc11923ed3a1c6ed4d9", "07a30906a96a2f012e8470ee82e97966a2a3ffa83654f3e44a1f40318246289d", "0828683233713fc489bf73474582439f28d4242b33a766445cf8ee59af56f7a5", "0d154bdae50a191100579189b300328e6f839817b20980460d9d962889c9ab48", "20097b7214593d0439ca474e91597bf7b9dc4e588f6b904edfb9356f664e4a7c", "2251487409a0838aa4fae5e22d28a8a486070310ac6b31b2c6d0a04dfd613da0", "35d98131054b071569ec1d5dcc4234572dfbf0e13aa2e4caf35d4a6b9fc26832", "46e875650d1d4d7016fb1b24df08267e000e0445c3d1ade867fdbfecd9aa54ab", "47f96f1306d7b0af4913d169fe63e2294a33f4f7aef33773064e2ed89f291013", "4e62514f1513aa5f7f83d1bc0dff96a3b59a64892b733fba630ff9592e0d028c", "4f93c2195b24dce4efa485c91a156a294b65530f5ac255433ef906ba6f94bb87", "601be644303dc26ff0ce41eca4f5e9006ac3dd19c8d3a5473d59040be2d0aa8d", "6214bcaca16bc8874405618ddd892b150369282054a15b121ec06d56dbb1a9b9", "677ae962a90a92f3468dcfc713cf202bbcc06a94ca5291c934e714d0ee3b1f3d", "6cb76b5856978e777c9ecbc5dce07e8e09141631aacbfdb2362ba56abe10f6a4", "70a6ed71ee008a0ecb90c703ee4fb7301d859edcedcb41b02962aa4c81de2190", "714175deb394ff7211999ea7790dc624fa460a558f33e4d1ca3e755b6275c440", "7c220789b42a3bc433c80e6e61bfa97fab400cc02faf305f8f11cd30090899ca", "8187366dbb4101ef507c6ec846b6faea08e1ffbbd9c155aec277ec0792bdcc3e", "84cacc91340d4229a54c4be9e0791000ab19bea68178f1962b47550669a54bfa", "8b398f013c0cf334ffb55c6f4e641a867d3cc1ce406f1048f6014b1cd1ac07e2", "8f62d61ec7f2c989473d9f62fc982ac7bd9a11abfb446a4077389b5e5c8d6ff3", "940afd99d8774af642de4e9921f133ec22427aedf9dc5802606b26f02404f83c", "9632f19933de3d812338ea15f4832eb35342d603e3454e5f3da2d7d67e4373b7", "99dd2fe8f745b5cedfedaac10e7fd487524b1b65cc5521a7ad40a5a8e264e309", "99dd80e320f7b14e0f6306d934d9c2c0945a75c4361ce800db76741fe9280307", "9a077f1671b7d5e2af0977b1159cfd317fad5d1a9f8e2abb4027135f39852396", "9a7e45dfd261b218d76eef89248b3915427458b4674abd22829e48b2c8b6a589", "9d8f97fb6ffa189e5bff5d35f6c726c3be7744f657bed79c26b8ca8a942432c9", "a0c95267fae815a6c529fba0de54df4cd358bf9d4e3efb67cb0bfb4febee25fd", "a2250779789b324739c2ee9692aa5b81de7a211ee7afb7c3f7be4ea0b4003272", "a5300c4b5186ac2381566fe3f65a0ff6b38b650315ea06895f25ea7e0a697cae", "a6081a65ba8599e42511d22f1bfa0e5ae91d80abed59bf597105830e3a4ada4b", "a7119a71446dc2f5f7d601703910d68b74c7482c5f3cb73ff25befc2dbf48ca1", "aa90de7ef46e86c799d1b03ea39dbdd8888a3d9da2ae9bc62a27f6cf26391341", "ac2481b2d6ee22b5178a6c38c28c8d6c36077a9c0129afdc22e94f113125b785", "add2674678e8300a17b7b4bfa6e4d8715c5f06d032c3aca033481d2c2a89cf8f", "b4105bb8ced0408b546bd5e2ef59dc264623ddd07928303732247f579d69e066", "b6ec9513f5c9bd2228c32184c803e9f55d983273dd8451830f9369125f4ab4c4", "b82e5f40b1a3b5d0e733f6f99890f9203430c1dc902f430e3c57fd64121ddd38", "bfbd6381f67b3905aa0eef2250bfd72177490957ba92e1cb042595c721985d9d", "c260526eeba401f12c62a9d8ecd32999ca1206edc076cc1b85f5c5d0619753e1", "c71a1ca2ea3b2fb8be70a4c0051f23d56980aea3063051027bc8912d7739cbdf", "ca2626f41cf5f7f7b500b7fdbb1f2b5203dad1cc158bb36b171b36d10ac1a5bf", "ca3fef4756b7a8c6e5a374e8218583335d389e00fa71ee33a235e6f87544a20b", "cf3a681065d9c2248bc45596e453755edb39104621db62d9464186bde5e8bec9", "d0c4e98ab46149141c96414137a58ba6ddf03e045cc2ccc321f36124a1baffc5", "d2d35bb9a3f59f7a68f7606f580a54e5d10706f234ca7c539026fc1ed3400a63", "d590319cf30c2da5b3e008a3a629b2992402087399398e2aca257e67309261f8", "d7992e7b263bdff60248c42776e5df943f3b528d70520883c187350a4bab05e4", "dfdb452ba028a5fc37469c7df7aed33bec9fc8e012a1d0d7735aea1396ad564e", "e290ea5fe24d3c2d321a20db02d6d09880bd1b949158173cd51d475e7ad0d566", "e873b658ae2b58d23dc65a5a782d8ee089b806e9f1a55f79b1264d63f06a1683", "e9613fa72a6c20477d98e942259cfc091b166763842668bda7787a942039ffb6", "eb4a56156bf20d26ae80f231833af920cb94f4023b2891d2b5e3e6e1dcce34eb", "ed2a71fc4707dc995ffd154109f8f7ac6ca9109f145641e974cf3ba3e99ad5d5", "eeab58f20ac99161752c1fba6ce6b4c44d3764a911a5d8aa42fc334e9476baea", "f1817592febd19c5d75830c4b021f3373c3186936a7586f8d6115a62eea03014", "f7d503f411fdbde1c0cf734b3f8d1cb5d155ddd391413981ab41f989d043bc70", "fb11df1cc7be93f46e05020f7944214849dd5ce5ff05f4210ef61e19fa7d9827", "ffddfa1933967747166908aa50a3b5e60a0267d2edfb9cf957561f0e941b0da7"];

  /* ---- 纯 JS SHA-256 ---- */
  function sha256hex(msg) {
    function rr(v, n) { return (v >>> n) | (v << (32 - n)); }
    var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
      0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
      0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
      0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
      0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
      0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
      0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
      0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    var hh = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var bytes = [], i, c;
    msg = unescape(encodeURIComponent(msg));
    for (i = 0; i < msg.length; i++) bytes.push(msg.charCodeAt(i));
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (i = 7; i >= 0; i--) bytes.push((bitLen / Math.pow(2, i * 8)) & 0xff);
    var w = new Array(64);
    for (var off = 0; off < bytes.length; off += 64) {
      for (i = 0; i < 16; i++) {
        w[i] = (bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) | (bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3];
      }
      for (i = 16; i < 64; i++) {
        var s0 = rr(w[i-15],7) ^ rr(w[i-15],18) ^ (w[i-15] >>> 3);
        var s1 = rr(w[i-2],17) ^ rr(w[i-2],19) ^ (w[i-2] >>> 10);
        w[i] = (w[i-16] + s0 + w[i-7] + s1) | 0;
      }
      var a=hh[0],b=hh[1],cc=hh[2],d=hh[3],e=hh[4],f=hh[5],g=hh[6],h2=hh[7];
      for (i = 0; i < 64; i++) {
        var S1 = rr(e,6) ^ rr(e,11) ^ rr(e,25);
        var ch = (e & f) ^ ((~e) & g);
        var t1 = (h2 + S1 + ch + K[i] + w[i]) | 0;
        var S0 = rr(a,2) ^ rr(a,13) ^ rr(a,22);
        var mj = (a & b) ^ (a & cc) ^ (b & cc);
        var t2 = (S0 + mj) | 0;
        h2=g; g=f; f=e; e=(d+t1)|0; d=cc; cc=b; b=a; a=(t1+t2)|0;
      }
      hh[0]=(hh[0]+a)|0; hh[1]=(hh[1]+b)|0; hh[2]=(hh[2]+cc)|0; hh[3]=(hh[3]+d)|0;
      hh[4]=(hh[4]+e)|0; hh[5]=(hh[5]+f)|0; hh[6]=(hh[6]+g)|0; hh[7]=(hh[7]+h2)|0;
    }
    var out = '';
    for (i = 0; i < 8; i++) out += ('00000000' + (hh[i] >>> 0).toString(16)).slice(-8);
    return out;
  }

  /* 合并远程清单（卡密生成器发布到 /gdzk/lic.json） */
  function mergeRemote(list) {
    if (!list || !list.length) return;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c || !c.h) continue;
      if (H.indexOf(c.h) < 0) H.push(c.h);
      RM[c.h] = c;
    }
    rmReady = true;
  }
  function loadRemote() {
    try {
      if (typeof fetch !== 'function') return;
      fetch('/gdzk/lic.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (d && d.cards) mergeRemote(d.cards); })
        .catch(function () { rmReady = true; });
    } catch (e) { rmReady = true; }
  }
  /* 吊销清单：作者作废的卡，激活时挡住；已经激活的拉到之后自动失效 */
  var REV = [], revReady = false;
  function loadRevoked(cb) {
    try {
      if (typeof fetch !== 'function') { revReady = true; if (cb) cb(); return; }
      fetch('/gdzk/revoked.json?t=' + Date.now(), { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          REV = ((d && d.list) || []).map(function (x) { return x.h; });
          revReady = true; if (cb) cb();
        })
        .catch(function () { revReady = true; if (cb) cb(); });
    } catch (e) { revReady = true; if (cb) cb(); }
  }
  function checkRevoked() {
    var r0 = proRec();
    if (!r0 || !r0.h) return;
    loadRevoked(function () {
      if (REV.indexOf(r0.h) < 0) return;
      try { _rm(PRO_KEY); } catch (e) {}
      try { if (window.toastMsg) window.toastMsg('这张授权码已被作废，已退回免费版'); } catch (e) {}
      try { if (window.render) window.render(); } catch (e) {}
    });
  }
  function cardMeta(code) { return null; }

  /* 上报使用记录：谁用了哪张卡（存云端 usage.json，失败不影响激活） */
  function reportUse(code) {
    try {
      if (typeof fetch !== 'function') return;
      var api = window.__GDZK_API || 'https://api.xinyu828.asia';
      var tk = ''; try { tk = localStorage.getItem('gdzk_token') || ''; } catch (e) {}
      var u = null; try { u = JSON.parse(localStorage.getItem('gdzk_user') || 'null'); } catch (e) {}
      fetch(api + '/api/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code, token: (tk === 'local' || tk === 'guest') ? '' : tk, from: 'web', devName: uaName(),
          deviceId: ((navigator.userAgent || '') + '|web').slice(0, 60)
        })
      }).catch(function () {});
    } catch (e) {}
  }

  function fmtSec(ts) {
    var n = Number(ts) || 0; if (!n) return '';
    var d = new Date(n); if (isNaN(d.getTime())) return '';
    function p(x){ return (x < 10 ? '0' : '') + x; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' '
      + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  }
  function uaName() {
    try {
      var ua = navigator.userAgent || '';
      var os = /iPhone|iPad/.test(ua) ? 'iPhone' : (/Android/.test(ua) ? 'Android' : (/Windows/.test(ua) ? 'Windows' : (/Macintosh/.test(ua) ? 'Mac' : '')));
      var br = /Edg\//.test(ua) ? 'Edge' : (/MicroMessenger/.test(ua) ? '微信' : (/Firefox\//.test(ua) ? 'Firefox' : (/Chrome\//.test(ua) ? 'Chrome' : (/Safari/.test(ua) ? 'Safari' : ''))));
      var t = [os, br].filter(Boolean).join(' · ');
      return ((t || '浏览器') + ' 网页版').slice(0, 48);
    } catch (e) { return '网页版'; }
  }
  function norm(s) { return String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, ''); }
  var OFF_KEY = 'gdzk_lic_off';
function licOff(){ try{ return localStorage.getItem(OFF_KEY)==='1'; }catch(e){ return false; } }
function setOff(){ try{ localStorage.setItem(OFF_KEY,'1'); }catch(e){} }
function clearOff(){ try{ localStorage.removeItem(OFF_KEY); }catch(e){} }
function isOff(){ return licOff(); }
function _get(k){ try{ return localStorage.getItem(k)||''; }catch(e){ return ''; } }
  function _set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }
  function _rm(k){ try{ localStorage.removeItem(k); }catch(e){} }

  function proRec() {
    var t = _get(PRO_KEY); if (!t) return null;
    var r = null;
    try { r = JSON.parse(t); } catch (e) { return null; }
    if (!r || !r.h) return r;
    /* 以云端指纹清单为准：纠正历史误标（永久卡被当成次卡等） */
    var mt = metaOf(r.h);
    if (mt) {
      r.ticket = mt.ticket; r.both = mt.both; r.total = mt.total;
      r.exp = mt.exp; r.forever = mt.forever; r.kind = mt.kind;
    } else if (r.forever === true) {
      /* 兜底：永久卡永远不带次数（清掉历史脏数据） */
      r.ticket = false; r.both = false; r.total = 0;
    }
    return r;
  }
  var TK_KEY = 'gzw_tk';   /* 次卡已用次数：{ 指纹: 次数 } */
  function tkMap() {
    try { var o = JSON.parse(_get(TK_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; }
  }
  function tkUsed(h) { var m = tkMap(); var n = parseInt(m[h], 10); return isNaN(n) || n < 0 ? 0 : n; }
  function tkSetUsed(h, n) { var m = tkMap(); m[h] = n; _set(TK_KEY, JSON.stringify(m)); }
  function isPro() {
    var r = proRec();
    if (!r || !r.h) return false;
    if (r.exp && expiredAt(r.exp)) return false;
    if (r.ticket) {
      if (((r.total || 0) - tkUsed(r.h)) <= 0) return false;
    }
    return true;
  }
  function tkLeft() { var r = proRec(); if (!r || !r.ticket) return 0; return Math.max(0, (r.total || 0) - tkUsed(r.h)); }
  function useOnce() { var r = proRec(); if (!r || !r.ticket) return 0; var n = tkUsed(r.h) + 1; tkSetUsed(r.h, n); return Math.max(0, (r.total || 0) - n); }
  /* 从远程清单里判断这张卡是不是次卡 */
  /* 卡型解析：k 是权威（p 永久 / d 限时 / k 限次 / b 限时+限次）。
     老记录没有 k 时才退回按文案 m 猜，且永久卡一律不带次数。 */
  function metaOf(h) {
    var c = RM[h];
    if (!c) return null;
    var exp = String(c.e || '').slice(0, 10);
    var total = parseInt(c.n, 10);
    if (isNaN(total) || total < 0) total = 0;
    var k = String(c.k || '');
    var txt = String(c.m || '');
    if (k !== 'p' && k !== 'd' && k !== 'k' && k !== 'b') {
      var m = /限次卡?\s*(\d+)\s*次|次卡\s*(\d+)\s*次/.exec(txt);
      if (m) total = parseInt(m[1] || m[2], 10) || total;
      if (/限时\s*\+\s*限次|限时＋限次/.test(txt)) k = 'b';
      else if (/限次|次卡/.test(txt)) k = 'k';
      else if (/永久/.test(txt)) k = 'p';
      else k = 'd';
    }
    if (k === 'p') return { ticket: false, both: false, total: 0, exp: '', forever: true, kind: 'p' };
    if (k === 'k') return { ticket: true, both: false, total: total, exp: '', forever: false, kind: 'k' };
    if (k === 'b') return { ticket: true, both: true, total: total, exp: exp, forever: false, kind: 'b' };
    return { ticket: false, both: false, total: 0, exp: exp, forever: false, kind: 'd' };
  }
  /* 限时是否已过期（exp 为 YYYY-MM-DD，当天有效） */
  function expiredAt(exp) {
    if (!exp) return false;
    var d = new Date(exp + 'T00:00:00+08:00').getTime();
    if (isNaN(d)) return false;
    return (Date.now() >= d + 86400000);
  }

  function activate(code) {
    var n = norm(code);
    if (n.length !== 20) return { ok: false, reason: '授权码是 20 位（4 组 × 5 位）' };
    var h = sha256hex(n);
    if (REV.indexOf(h) >= 0) return { ok: false, reason: '这张授权码已被作废，不能使用' };
    if (H.indexOf(h) < 0) {
      if (!rmReady) { loadRemote(); return { ok: false, reason: '正在下载卡密清单，暂停 2 秒再点一次' }; }
      return { ok: false, reason: '这张卡还没登记到网页版。App「说明」页点「同步授权码到网页版」即可，或把卡密发给作者开通' };
    }
    var at0 = Date.now();
    var mt = metaOf(h);
    _set(PRO_KEY, JSON.stringify({ h: h, code: n, at: at0, src: 'code',
      ticket: !!(mt && mt.ticket), both: !!(mt && mt.both), total: (mt && mt.total) || 0,
      exp: (mt && mt.exp) || '', forever: !(mt && mt.exp) }));
    reportUse(n);
    return { ok: true, forever: true, at: at0, atStr: fmtSec(at0) };
  }
  /* 账号直通：服务端已确认这个账号有可用授权，直接放行，不再校验本地卡清单 */
  function acctActivate(code, metaIn) {
    var n = norm(code);
    if (n.length !== 20) return { ok: false, reason: '卡号异常' };
    var h = sha256hex(n);
    if (REV.indexOf(h) >= 0) return { ok: false, reason: '这张授权码已被作废' };
    var at1 = Date.now();
    var mt1 = metaIn || metaOf(h);
    _set(PRO_KEY, JSON.stringify({ h: h, code: n, at: at1, src: 'acct',
      ticket: !!(mt1 && mt1.ticket), both: !!(mt1 && mt1.both), total: (mt1 && mt1.total) || 0,
      exp: (mt1 && mt1.exp) || '', forever: !(mt1 && mt1.exp) }));
    return { ok: true, forever: !(mt1 && mt1.exp), at: at1, atStr: fmtSec(at1) };
  }
  /* 只收授权，不动试用计数：否则退出登录就能刷新免费额度 */
  function clear() { _rm(PRO_KEY); }

  function tg() { var n = parseInt(_get(TRIAL_KEY), 10); return isNaN(n) || n < 0 ? 0 : n; }
  function trialGet() { return tg(); }
  function trialAdd() { var n = tg() + 1; _set(TRIAL_KEY, String(n)); return n; }
  /* 云端已用次数：只增不减 */
  function trialSet(n) {
    n = parseInt(n, 10);
    if (isNaN(n) || n < 0) return tg();
    if (n <= tg()) return tg();
    _set(TRIAL_KEY, String(Math.min(999, n)));
    return tg();
  }
  function trialLeft() { return Math.max(0, TRIAL_MAX - tg()); }
  function status() {
    var r = proRec();
    if (!r) return { active: false, reason: '未激活' };
    var expd = (r.exp && expiredAt(r.exp));
    if (expd) {
      return { active: false, forever: false, ticket: !!r.ticket, both: !!r.both, total: r.total || 0,
        left: 0, exp: r.exp, code: (r.code || ''), at: r.at || 0, atStr: fmtSec(r.at),
        reason: '已于 ' + r.exp + ' 到期' };
    }
    if (r.ticket) {
      var used = tkUsed(r.h), total = r.total || 0, left = Math.max(0, total - used);
      return { active: left > 0, forever: false, ticket: true, both: !!r.both, total: total, used: used, left: left,
        exp: r.exp || '', code: (r.code || ''), at: r.at || 0, atStr: fmtSec(r.at),
        reason: left > 0 ? '' : (r.both ? '次数已用完（共 ' + total + ' 次）' : '限次卡次数已用完') };
    }
    return { active: true, forever: !r.exp, ticket: false, both: false, exp: r.exp || '',
      code: (r.code || ''), at: r.at || 0, atStr: fmtSec(r.at) };
  }

  window.LIC = {
    TRIAL_MAX: TRIAL_MAX,
    isPro: isPro, canFull: function () { return isPro() || trialLeft() > 0; },
    trialLeft: trialLeft, trialGet: trialGet, trialAdd: trialAdd, trialSet: trialSet,
    useOnce: useOnce, tkLeft: tkLeft,
    activate: activate, acctActivate: acctActivate, status: status, clear: clear,
    setOff: setOff, clearOff: clearOff, isOff: isOff,
    norm: norm, sha256hex: sha256hex,
    loadRemote: loadRemote, checkRevoked: checkRevoked, cardMeta: cardMeta,
    parse: function (code) { return activate(code); },
    makeCode: function () { return ''; },
    sign: function () { return ''; }
  };
})();