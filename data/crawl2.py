# -*- coding: utf-8 -*-
import json,re,urllib.request,concurrent.futures as cf
meta=json.load(open('school_meta_full.json'))
d=json.load(open('dataset.json'))
cur=json.load(open('school_meta_full.json'))
try: probe=json.load(open('majors_probe.json'))
except: probe={}
cover={k for k,v in probe.items() if len(v.get('majors',[]))>=6}
dst={v['n'] for v in d['schools'].values()}
targets=[(n,v) for n,v in meta.items() if n in dst and n not in cover and v.get('slug')]
print('待补学校',len(targets))
def fetch(u,t=25):
    r=urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
    return urllib.request.urlopen(r,timeout=t).read().decode('utf-8','ignore')
PAT=re.compile(r'href="(http://www\.gdgzgz\.cn/show-\d+-\d+-1\.html)"[^>]*>\s*(2026[^<]{0,45}(?:计划|简章|专业)[^<]{0,10})')
def work(item):
    name,info=item; out={'name':name,'slug':info['slug']}
    try: h=fetch('http://www.gdgzgz.cn/%s/'%info['slug'])
    except Exception as e: out['err']='ch'; return out
    m=PAT.search(h)
    if not m:
        sub=re.search(r'<p>招生简章</p>\s*<a href="([^"]+)"',h)
        if sub:
            try: m=PAT.search(fetch(sub.group(1)))
            except: pass
    if not m: out['err']='no-article'; return out
    out['art']=m.group(1); out['title']=m.group(2)
    try: a=fetch(out['art'])
    except: out['err']='art'; return out
    imgs=re.findall(r'<img[^>]+src="([^"]*uploadfile/2026/[^"]+\.(?:jpg|jpeg|png))"',a)
    seen=[]
    for i in imgs:
        if i not in seen: seen.append(i)
    out['imgs']=[('http://www.gdgzgz.cn'+i if i.startswith('/') else i) for i in seen]
    return out
res=[]
with cf.ThreadPoolExecutor(8) as ex:
    res=list(ex.map(work,targets))
json.dump(res,open('plan_articles2.json','w'),ensure_ascii=False,indent=1)
print('拿到文章+图',sum(1 for r in res if r.get('imgs')))
