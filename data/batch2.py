#!/usr/bin/env python3
"""从各校官网首页出发，自动找招生计划页并解析，用官方计划数校验。"""
import re, json, os, subprocess, sys, concurrent.futures as cf

HERE = os.path.dirname(os.path.abspath(__file__))
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

def curl(url, out=None, timeout=12):
    cmd = ['curl', '-sL', '--http1.1', '--max-time', str(timeout), '-A', UA, url]
    if out:
        cmd += ['-o', out]
    r = subprocess.run(cmd, capture_output=True)
    return r.stdout

def text_of(b):
    for enc in ('utf-8', 'gb18030'):
        try:
            t = b.decode(enc)
            if '招生' in t or '计划' in t:
                return t
        except Exception:
            pass
    return b.decode('utf-8', 'ignore')

def load_data():
    s = open(os.path.join(HERE, '..', 'app/assets/data.js'), encoding='utf-8').read()
    return json.loads(s.split('=', 1)[1].rstrip().rstrip(';'))

def try_parse(html):
    import plan_fetch
    r = plan_fetch.parse(html)
    return {k: {'majors': v['majors'], 'plan': v['plan'], 'gn': ''} for k, v in r.items()}

def work(code, site, zk):
    import plan_fetch
    if not site:
        return code, {}, []
    base = site.rstrip('/')
    home = curl(base, timeout=10)
    t = text_of(home)
    links = re.findall(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', t, re.S)
    cands = []
    for h, x in links:
        xt = re.sub(r'<[^>]+>', '', x).strip()
        if re.search(r'(招生计划|分专业|计划表|招生信息)', xt) and len(xt) < 40:
            if h.startswith('//'):
                h = 'https:' + h
            elif h.startswith('/'):
                h = base + h
            elif not h.startswith('http'):
                continue
            cands.append(h)
    cands = list(dict.fromkeys(cands))[:4]
    for u in cands:
        if not u.startswith('http'):
            continue
        b = curl(u, timeout=12)
        if not b:
            continue
        html = text_of(b)
        try:
            res = try_parse(html)
        except Exception:
            res = {}
        good = {}
        for g, d in res.items():
            off = zk.get((code, g))
            if off is not None and off == d['plan'] and d['majors']:
                good[g] = d
        if good:
            return code, good, [u]
    return code, {}, cands[:2]

if __name__ == '__main__':
    D = load_data()
    zk = {(r[0], str(r[1])): r[2] for r in D['zk']['2026']}
    gm = D.get('gm') or {}
    todo = [(c, (D.get('meta') or {}).get(c, {}).get('w', '')) for c in D['schools']]
    todo = [x for x in todo if x[1]]
    # 已有很多组的学校跳过
    todo = [x for x in todo if len(gm.get(x[0], {})) < 2]
    only = sys.argv[1:]
    if only:
        todo = [x for x in todo if x[0] in only]
    print('待查', len(todo))
    out = {}
    with cf.ThreadPoolExecutor(max_workers=8) as ex:
        futs = [ex.submit(work, c, s, zk) for c, s in todo]
        for f in cf.as_completed(futs):
            code, good, urls = f.result()
            if good:
                out[code] = good
                print('OK', code, len(good), '组', (urls[0] if urls else '')[-45:])
            else:
                print('--', code, (urls[0][-40:] if urls else 'no-page'))
    json.dump(out, open(os.path.join(HERE, 'zsjh', 'batch2.json'), 'w'), ensure_ascii=False, indent=1)
    print('命中学校', len(out), '组数', sum(len(v) for v in out.values()))
