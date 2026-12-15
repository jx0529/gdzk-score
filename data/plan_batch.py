#!/usr/bin/env python3
"""批量抓取学校官网招生计划页，解析 专业组↔专业，并用官方投档计划数校验。"""
import re, json, sys, os, subprocess, io

HERE = os.path.dirname(os.path.abspath(__file__))
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

def fetch(url, out):
    cmd = ['curl', '-sL', '--http1.1', '--retry', '2', '-A', UA, '-H', 'Referer: ' + url.split('/')[0] + '//' + url.split('/')[2] + '/', url, '-o', out]
    for _ in range(3):
        subprocess.run(cmd)
        if os.path.getsize(out) > 5000:
            return True
    return False

def read_text(path):
    raw = open(path, 'rb').read()
    if raw[:4] == b'%PDF':
        return None
    for enc in ('utf-8', 'gb18030', 'big5'):
        try:
            t = raw.decode(enc)
            if '专业' in t or '招生' in t:
                return t
        except Exception:
            continue
    return raw.decode('utf-8', 'ignore')

def load_zk():
    s = open(os.path.join(HERE, '..', 'app/assets/data.js'), encoding='utf-8').read()
    D = json.loads(s.split('=', 1)[1].rstrip().rstrip(';'))
    return {(r[0], str(r[1])): r[2] for r in D['zk']['2026']}

def extract(path, url):
    import plan_fetch, plan_pdf
    raw = open(path, 'rb').read()
    if raw[:4] == b'%PDF':
        o, gn = plan_pdf.parse_pdf(path)
        return {k: {'majors': v['majors'], 'plan': v['plan'], 'gn': gn.get(k, '')} for k, v in o.items()}
    t = read_text(path)
    if t is None:
        return {}
    r = plan_fetch.parse(t)
    return {k: {'majors': v['majors'], 'plan': v['plan'], 'gn': ''} for k, v in r.items()}

def run(code, url, verbose=True):
    fn = os.path.join(HERE, 'zsjh', '%s_%s' % (code, re.sub(r'\W+', '_', url)[-40:]))
    if not os.path.exists(fn) or os.path.getsize(fn) < 5000:
        if not fetch(url, fn):
            return {'code': code, 'url': url, 'error': 'fetch failed'}
    res = extract(fn, url)
    zk = load_zk()
    good, bad = {}, {}
    for g, d in res.items():
        off = zk.get((code, g))
        if off is not None and off == d['plan'] and d['majors']:
            good[g] = d
        else:
            bad[g] = {'plan': d['plan'], 'off': off, 'n': len(d['majors'])}
    if verbose:
        print(code, url[-40:], '可信组', sorted(good), '剔除', {k: v for k, v in list(bad.items())[:4]})
    return {'code': code, 'url': url, 'good': good, 'bad': bad}

if __name__ == '__main__':
    args = sys.argv[1:]
    out = {}
    for i in range(0, len(args), 2):
        code, url = args[i], args[i + 1]
        r = run(code, url)
        if 'good' in r:
            out.setdefault(code, {})
            for g, d in r['good'].items():
                out[code][g] = d
    print(json.dumps(out, ensure_ascii=False))
