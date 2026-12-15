#!/usr/bin/env python3
# 通用「2026 招生计划表」解析：从学校官网页面/表格中提取 3+证书 的专业组↔专业
import re, sys, json, os
from bs4 import BeautifulSoup

def cells(tr):
    return [td.get_text(' ', strip=True) for td in tr.find_all(['td', 'th'])]

def parse_html(html):
    soup = BeautifulSoup(html, 'html.parser')
    out = {}          # group -> set(专业)
    state = None      # 'zk' 当处于 3+证书 段
    for tb in soup.find_all('table'):
        prev_group = None
        for tr in tb.find_all('tr'):
            cs = cells(tr)
            line = ' '.join(cs)
            if not cs:
                continue
            # 段落切换
            if re.search(r'3\s*[+＋]\s*证书', line) and ('计划' in line or '专业' in line or len(line) < 40):
                if not re.search(r'^\d', cs[0] or '') or len(line) < 40:
                    state = 'zk'
                    continue
            if re.search(r'(依据|学考|学业水平|依学考)', line) and len(line) < 40:
                state = None
                continue
            if state != 'zk':
                continue
            # 组号：形如 80x（3+证书组号 8 开头）
            g = None
            if cs[0] and re.fullmatch(r'\d{3}', cs[0]) and cs[0].startswith('8'):
                g = cs[0]
                prev_group = g
                rest = cs[1:]
            else:
                g = prev_group
                rest = cs
            if not g:
                continue
            # 专业名：找一个非纯数字、字数 3~20 的中文串，优先第 2 列
            name = None
            for i, c in enumerate(rest[:4]):
                c = c.strip()
                if 3 <= len(c) <= 20 and re.fullmatch(r'[\u4e00-\u9fa5（）()A-Za-z0-9·\-]+', c) and not re.fullmatch(r'\d+', c) \
                        and ('元' not in c) and ('校区' not in c) and ('学院' not in c) and ('学年' not in c):
                    if re.search(r'[\u4e00-\u9fa5]{3,}', c):
                        name = c
                        break
            if not name:
                continue
            # 同名学院/校区误判过滤：需专业名不像"XX学院"
            if name.endswith('学院') or name.endswith('校区'):
                continue
            out.setdefault(g, set()).add(name)
    return {k: sorted(v) for k, v in out.items() if v}

if __name__ == '__main__':
    p = sys.argv[1]
    html = open(p, encoding='utf-8', errors='ignore').read()
    r = parse_html(html)
    print(json.dumps(r, ensure_ascii=False, indent=1))
