#!/usr/bin/env python3
"""从学校官网 PDF 招生计划表中提取 专业组↔专业（含计划数、组名）。"""
import re, sys, json
import pdfplumber

def norm(c):
    return re.sub(r'\s+', '', str(c or ''))

def parse_pdf(path):
    out = {}
    group_name = {}
    last_head = None
    prev = None
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for tb in (page.extract_tables() or []):
                if not tb:
                    continue
                cand = [norm(c) for c in (tb[0] or [])]
                if any('专业名称' in c for c in cand) and any('专业组' in c for c in cand):
                    head = cand; last_head = cand
                elif last_head is not None:
                    head = last_head
                else:
                    continue
                # 定位列
                def col(*keys):
                    for k in keys:
                        for i, h in enumerate(head):
                            if k in h:
                                return i
                    return None
                ig = col('专业组代')
                iname = col('专业名称')
                iplan = col('招生人数', '招生\n人数', '计划数', '计划')
                imaj = col('专业名称')
                igname = col('专业组名称')
                if ig is None or imaj is None:
                    continue
                for r in tb[1:]:
                    if not r:
                        continue
                    g = norm(r[ig]) if ig < len(r) else ''
                    if re.fullmatch(r'\d{3}', g) and g.startswith('8'):
                        prev = g
                    else:
                        g = prev
                    if not g:
                        continue
                    name = norm(r[imaj]) if imaj < len(r) else ''
                    if not name or len(name) < 2 or len(name) > 26:
                        continue
                    if any(b in name for b in ('专业名称', '合计', '小计')):
                        continue
                    plan = 0
                    if iplan is not None and iplan < len(r):
                        m = re.search(r'\d{1,4}', norm(r[iplan]))
                        if m:
                            plan = int(m.group(0))
                    if igname is not None and igname < len(r):
                        gn = norm(r[igname])
                        if gn and len(gn) <= 12:
                            group_name.setdefault(g, gn)
                    d = out.setdefault(g, {'majors': [], 'plan': 0})
                    if name not in d['majors']:
                        d['majors'].append(name)
                        d['plan'] += plan
    return out, group_name

if __name__ == '__main__':
    o, gn = parse_pdf(sys.argv[1])
    print(json.dumps({k: {'gn': gn.get(k, ''), **v} for k, v in o.items()}, ensure_ascii=False, indent=1))
