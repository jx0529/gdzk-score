#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
把卡密同步到网页版（网页版用哈希清单校验，不含密钥与算法，安全）
用法：
  python3 tools/sync-web-lic.py                # 扫描 卡密/*.csv 与 卡密/*.txt 里的全部卡密
  python3 tools/sync-web-lic.py CARD1 CARD2    # 额外追加指定卡密
做了什么：
  1. 收集所有 20 位卡密 -> 算 SHA256（大写去符号）作为指纹
  2. 重写网页版 license.js 里的指纹清单
  3. 重新合并成单文件 index.html，推到 jx0529/xinyu-notes 的根目录与 gdzk/
"""
import os, re, json, glob, base64, hashlib, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATIC = '/tmp/gdzk_static'          # 网页版素材目录
REPO = 'jx0529/xinyu-notes'
PAT = re.compile(r'[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}')
norm = lambda c: ''.join(ch for ch in c.upper() if ch.isalnum())


def collect(extra):
    codes = set(extra)
    for p in glob.glob(os.path.join(ROOT, '卡密', '*')):
        try:
            txt = open(p, encoding='utf-8', errors='ignore').read()
        except Exception:
            continue
        codes.update(PAT.findall(txt.upper()))
    return sorted({c for c in codes if len(norm(c)) == 20})


def gh_put(path, data, msg):
    api = 'repos/%s/contents/%s' % (REPO, path)
    r = subprocess.run(['gh', 'api', api], capture_output=True, text=True)
    sha = json.loads(r.stdout)['sha'] if r.returncode == 0 else None
    body = {'message': msg, 'content': base64.b64encode(data).decode(), 'branch': 'main'}
    if sha:
        body['sha'] = sha
    open('/tmp/_lic_push.json', 'w').write(json.dumps(body))
    w = subprocess.run(['gh', 'api', '-X', 'PUT', api, '--input', '/tmp/_lic_push.json'],
                       capture_output=True, text=True)
    print(('  %s -> ok' % path) if w.returncode == 0 else ('  %s -> 失败 %s' % (path, w.stderr[:120])))


def main():
    codes = collect(sys.argv[1:])
    if not codes:
        print('没找到任何卡密')
        return
    hs = sorted({hashlib.sha256(norm(c).encode()).hexdigest() for c in codes})

    lic = os.path.join(STATIC, 'license.js')
    s = open(lic, encoding='utf-8').read()
    s = re.sub(r'var H = \[.*?\];', 'var H = ' + json.dumps(hs) + ';', s, flags=re.S)
    open(lic, 'w', encoding='utf-8').write(s)

    # 合并成单文件
    h = open(os.path.join(ROOT, 'app/assets/index.html'), encoding='utf-8').read()
    i = h.lower().index('</head>')
    h = h[:i] + '<script src="site.js"></script>\n' + h[i:]
    for src in ['site.js', 'data.js', 'license.js']:
        h = h.replace('<script src="%s"></script>' % src,
                      '<script>\n' + open(os.path.join(STATIC, src), encoding='utf-8').read() + '\n</script>', 1)
    if '<script src=' in h:
        print('警告：还有外链脚本没合并')

    print('卡密 %d 张，指纹 %d 条，页面 %d 字节' % (len(codes), len(hs), len(h.encode())))
    d = h.encode('utf-8')
    gh_put('index.html', d, '网页版卡密清单更新（%d 条）' % len(hs))
    gh_put('gdzk/index.html', d, '网页版卡密清单更新（%d 条）' % len(hs))
    print('完成，等 1 分钟线上生效')


if __name__ == '__main__':
    main()
