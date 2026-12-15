import re,json,urllib.request,concurrent.futures as cf
meta=json.load(open('school_meta_full.json'))
PAT=re.compile(r'href="(http://www\.gdgzgz\.cn/show-\d+-\d+-1\.html)"[^>]*>\s*(2026年[^<]{0,45}招生[^<]{0,10}计划)')
def fetch(u,t=25):
    r=urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'})
    return urllib.request.urlopen(r,timeout=t).read().decode('utf-8','ignore')
def work(item):
    name,info=item; out={'name':name}
    try: h=fetch('http://www.gdgzgz.cn/%s/'%info['slug'])
    except Exception as e: out['err']='ch:'+str(e); return name,out
    m=PAT.search(h)
    if not m:
        sub=re.search(r'<p>招生简章</p>\s*<a href="([^"]+)"',h)
        if sub:
            try:
                h2=fetch(sub.group(1)); m=PAT.search(h2)
                out['sub']=sub.group(1)
            except Exception as e: out['err']='sub:'+str(e)
        if not m:
            out['err']=out.get('err','no-article'); return name,out
    out['art']=m.group(1); out['title']=m.group(2).strip()
    try: a=fetch(out['art'])
    except Exception as e: out['err']='art:'+str(e); return name,out
    imgs=re.findall(r'<img[^>]+src="([^"]*uploadfile/[^"]+\.(?:jpg|jpeg|png))"',a)
    seen=[]
    for i in imgs:
        if i not in seen: seen.append(i)
    out['imgs']=[('http://www.gdgzgz.cn'+i if i.startswith('/') else i) for i in seen]
    # 只保留2026年的图
    y26=[u for u in out['imgs'] if '/uploadfile/2026/' in u]
    if y26: out['imgs']=y26
    return name,out
res={}
with cf.ThreadPoolExecutor(8) as ex:
    for n,v in ex.map(work,meta.items()): res[n]=v
json.dump(res,open('plan_articles.json','w'),ensure_ascii=False,indent=1)
ok=[k for k,v in res.items() if v.get('imgs')]
print('有文章+图:',len(ok),'/',len(res))
print('缺:',[k for k,v in res.items() if not v.get('imgs')])
