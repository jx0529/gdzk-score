import re,json,urllib.request,concurrent.futures as cf
slugs=json.load(open('/tmp/school_slugs.json'))
h=open('/tmp/yx.html',encoding='utf-8',errors='ignore').read()
# 每个院校块：name, level, type
blocks=re.split(r'<div class="cate_school_item">',h)[1:]
meta={}
for b in blocks:
    m=re.search(r'<a href="http://www\.gdgzgz\.cn/([a-z0-9]+)/" title="([^"]+)"',b)
    if not m: continue
    lv=re.search(r'<div class="school_level ">([^<]+)</div>',b)
    ty=re.search(r'院校类别：([^<|]+)',b)
    nm=re.search(r'办学性质：\s*([^<|]+)',b)
    meta[m.group(2)]={'slug':m.group(1),'level':lv.group(1) if lv else '','cat':ty.group(1).strip() if ty else '','nature':nm.group(1).strip() if nm else ''}
print('list',len(meta))
def get(item):
    name,info=item
    url='http://www.gdgzgz.cn/%s/'%info['slug']
    try:
        req=urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'})
        hh=urllib.request.urlopen(req,timeout=20).read().decode('utf-8','ignore')
    except Exception as e:
        info['err']=str(e); return name,info
    def g(p):
        m=re.search(p,hh)
        return m.group(1).strip() if m else ''
    info['addr']=re.sub(r'<[^>]+>','',g(r'官方地址：(.{0,80}?)</p>'))
    info['tel']=g(r'官方电话：([\d\-/,、\s]{6,40})</p>')
    info['web']=g(r'官方网址：\s*<a[^>]*href="([^"]+)"') or g(r'官方网址：\s*(https?://[^\s<]+)')
    return name,info
with cf.ThreadPoolExecutor(8) as ex:
    res=dict(ex.map(get,meta.items()))
json.dump(res,open('school_meta_full.json','w'),ensure_ascii=False,indent=1)
ok=sum(1 for v in res.values() if v.get('tel'))
print('有电话',ok,'/',len(res))
for k,v in list(res.items())[:3]: print(k,v)
