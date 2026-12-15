#!/usr/bin/env bash
# 把 site.js / data.js / license.js 内联进 template.html，输出单文件
set -e
cd "$(dirname "$0")"
python3 - <<'PY'
h = open('template.html', encoding='utf-8').read()
for f in ['site.js', 'data.js', 'campus.js', 'license.js']:
    c = open('src/' + f, encoding='utf-8').read()
    tag = '<script src="%s"></script>' % f
    assert tag in h, f
    h = h.replace(tag, '<script>\n' + c + '\n</script>', 1)
open('index_merged.html', 'w', encoding='utf-8').write(h)
print('merged', len(h.encode()), 'bytes')
PY
