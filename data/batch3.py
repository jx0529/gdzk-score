#!/usr/bin/env python3
"""全量抓取：对每所院校，从官网/招生网出发深度 2 抓取「2026 3+证书 招生计划」页，
解析专业组↔专业，并用省考试院投档表里该组的计划数校验，只有计划数完全相等才采信。"""
import re, json, os, subprocess, sys, concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'
KEY = re.compile(r'(招生计划|计划表|分专业|专业目录|招生简章)')
YEAR = re.compile(r'2026')

def curl(url, timeout=10):
    cmd = ['curl', '-sL', '--http1.1', '--max-time', str(timeout), '-A', UA, url]
    try:
        r = subprocess.run(cmd, capture_output=True, timeout=timeout + 4)
        return r.stdout or b''
    except Exception:
        return b''

def text_of(b):
    if b[:4] == b'%PDF':
        return None
    for enc in ('utf-8', 'gb18030'):
        try:
            t = b.decode(enc)
            if '招生' in t or '计划' in t:
                return t
        except Exception:
            pass
    return b.decode('utf-8', 'ignore')

def links_of(html, base):
    out = []
    for h, x in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', html, re.S):
        xt = re.sub(r'<[^>]+>', ' ', x)
        xt = re.sub(r'\s+', '', xt)
        if not xt or len(xt) > 50:
            continue
        if h.startswith('//'):
            h = 'https:' + h
        elif h.startswith('/'):
            m = re.match(r'(https?://[^/]+)', base)
            if not m:
                continue
            h = m.group(1) + h
        elif not h.startswith('http'):
            continue
        out.append((h, xt))
    return out

def scored(ls):
    """按标题相关度排序"""
    def sc(t):
        s = 0
        if KEY.search(t[1]):
            s += 2
        if '3+证书' in t[1] or '3＋证书' in t[1]:
            s += 3
        if YEAR.search(t[1]):
            s += 1
        if '计划' in t[1]:
            s += 1
        return -s
    return sorted(ls, key=sc)

def parse_any(b, url):
    import plan_fetch
    raw = b
    if raw[:4] == b'%PDF':
        return {}
    html = text_of(raw)
    if html is None:
        return {}
    try:
        r = plan_fetch.parse(html)
    except Exception:
        return {}
    return {k: {'majors': v['majors'], 'plan': v['plan'], 'gn': ''} for k, v in r.items()}

def work(code, site, zk):
    if not site:
        return code, {}, ''
    base = site.rstrip('/')
    home = curl(base, 8)
    t = text_of(home) or ''
    cand = scored(links_of(t, base))[:6]
    # 深度 2
    tried = 0
    for u, label in cand:
        if tried >= 5:
            break
        tried += 1
        b = curl(u, 10)
        if not b or len(b) < 3000:
            continue
        res = parse_any(b, u)
        good = {g: d for g, d in res.items() if zk.get((code, g)) is not None and zk[(code, g)] == d['plan'] and d['majors']}
        if good:
            return code, good, u
        # 再往下找一层的计划链接
        h2 = text_of(b)
        if not h2:
            continue
        sub = scored([x for x in links_of(h2, u) if KEY.search(x[1]) or '3+证书' in x[1]])[:4]
        for u2, _ in sub:
            b2 = curl(u2, 10)
            if not b2 or len(b2) < 3000:
                continue
            res2 = parse_any(b2, u2)
            good2 = {g: d for g, d in res2.items() if zk.get((code, g)) is not None and zk[(code, g)] == d['plan'] and d['majors']}
            if good2:
                return code, good2, u2
    return code, {}, ''

if __name__ == '__main__':
    s = open(os.path.join(HERE, '..', 'app/assets/data.js'), encoding='utf-8').read()
    D = json.loads(s.split('=', 1)[1].rstrip().rstrip(';'))
    zk = {(r[0], str(r[1])): r[2] for r in D['zk']['2026']}
    gm = D.get('gm') or {}
    meta = D.get('meta') or {}
    todo = [(c, meta.get(c, {}).get('w', '')) for c in D['schools']]
    todo = [x for x in todo if x[1] and len(gm.get(x[0], {})) < 2]
    only = sys.argv[1:]
    if only:
        todo = [x for x in todo if x[0] in only]
    print('待抓', len(todo), flush=True)
    out = {}
    with cf.ThreadPoolExecutor(max_workers=10) as ex:
        for code, good, u in [f.result() for f in cf.as_completed([ex.submit(work, c, s2, zk) for c, s2 in todo])]:
            if good:
                out[code] = good
                print('OK', code, len(good), '组', u[-50:], flush=True)
    json.dump(out, open(os.path.join(HERE, 'zsjh', 'batch3.json'), 'w'), ensure_ascii=False, indent=1)
    print('命中', len(out), '校', sum(len(v) for v in out.values()), '组', flush=True)
