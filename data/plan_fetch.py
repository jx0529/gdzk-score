#!/usr/bin/env python3
"""从学校官网「2026 春季高考招生计划表」中提取 3+证书 专业组↔专业，并用计划数交叉校验。"""
import re, json, sys, os, subprocess
from bs4 import BeautifulSoup

BAD = ('元', '校区', '学院', '学年', '代码', '计划', '备注', '专业名称', '合计', '/')

def parse(html):
    s = BeautifulSoup(html, 'html.parser')
    state = None
    out = {}          # group -> {'m': set, 'p': int}
    prev = None
    for tr in s.find_all('tr'):
        cs = [td.get_text(' ', strip=True) for td in tr.find_all(['td', 'th'])]
        if not cs:
            continue
        line = ' '.join(cs)
        if re.match(r'^[一二三四五六七八九十]、', line):
            state = None
        if '3+证书' in line and len(line) < 80:
            state = 'zk'
        if state != 'zk':
            continue
        if cs[0] and re.fullmatch(r'8\d{2}', cs[0]):
            g = cs[0]; prev = g; rest = cs[1:]
        elif '证书' in (cs[0] or '') and len(cs) > 1 and re.fullmatch(r'8\d{2}', (cs[1] or '').strip()):
            g = cs[1].strip(); prev = g; rest = cs[2:]
        else:
            g = prev; rest = cs
        if not g:
            continue
        name = None
        for c in rest[:3]:
            c = c.strip()
            if re.match(r'^[一二三四五六七八九十]、', c):
                continue
            if 2 <= len(c) <= 20 and re.search(r'[\u4e00-\u9fa5]{2,}', c) and not any(b in c for b in BAD):
                name = c; break
        if not name:
            continue
        plan = 0
        for c in rest:
            c = c.strip()
            if re.fullmatch(r'\d{1,4}', c):
                v = int(c)
                if 1 <= v <= 900:
                    plan = v; break
        d = out.setdefault(g, {'m': set(), 'p': 0})
        if name not in d['m']:
            d['m'].add(name); d['p'] += plan
    return {k: {'majors': sorted(v['m']), 'plan': v['p']} for k, v in out.items()}

def check(code, res, zk):
    """用官方投档表里该校各组的计划数核对解析结果"""
    rep = []
    for g, d in sorted(res.items()):
        off = zk.get((code, g))
        if off is None:
            rep.append((g, '组号不在官方投档表', d['plan'], None, d['majors'][:3]))
        else:
            ok = (off == d['plan'])
            rep.append((g, 'OK' if ok else '计划不符', d['plan'], off, d['majors'][:3]))
    return rep

if __name__ == '__main__':
    html = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
    print(json.dumps(parse(html), ensure_ascii=False, indent=1))
