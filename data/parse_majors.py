# -*- coding: utf-8 -*-
import json,os,collections,itertools,re
d=json.load(open('dataset.json'))
S=d['schools']; meta=json.load(open('school_meta_full.json'))
by_slug={v['slug']:k for k,v in meta.items()}
name2code={v['n']:c for c,v in S.items()}
tot=collections.Counter()
for r in d['zk']['2026']: tot[r[0]]+=r[2]
BAD=('合计','总计','小计','合 计','说明','备注','注：','招生计划','专业代码','学费','办学地点','学制')
def rows_of(blocks):
    ys=sorted(b['top_left_y'] for b in blocks)
    # 动态行高
    rows=[];cur=[];last=None
    for b in sorted(blocks,key=lambda x:(x['top_left_y'],x['top_left_x'])):
        c=b['content'].strip()
        if not c: continue
        cy=(b['top_left_y']+b['bottom_right_y'])/2
        h=b['bottom_right_y']-b['top_left_y']
        if last is None or abs(cy-last)<=max(8,h*0.6):
            cur.append(b)
        else:
            rows.append(cur); cur=[b]
        last=cy
    if cur: rows.append(cur)
    return rows
def analyze(slug,blocks):
    rows=rows_of(blocks)
    # 列聚类
    xs=sorted(b['top_left_x'] for b in blocks if b['content'].strip().isdigit())
    cols=[]
    for x in xs:
        if cols and x-cols[-1][-1]<=45: cols[-1].append(x)
        else: cols.append([x])
    cen=[sum(c)/len(c) for c in cols]
    colsum=collections.Counter(); colcnt=collections.Counter()
    majors=[]
    for r in rows:
        txt=''.join(b['content'] for b in r)
        if any(k in txt for k in ('合计','总计','小计')): continue
        for b in r:
            c=b['content'].strip()
            if c.isdigit():
                i=min(range(len(cen)),key=lambda i:abs(cen[i]-b['top_left_x']))
                v=int(c)
                if 100000<=v<=999999: continue   # 专业代码
                colsum[i]+=v; colcnt[i]+=1
        # 专业名：最长中文串
        cand=[b['content'].strip() for b in r if re.fullmatch(r'[\u4e00-\u9fa5（）()·A-Za-z0-9]{4,20}',b['content'].strip() or 'x') and len(re.findall(r'[\u4e00-\u9fa5]',b['content']))>=3]
        cand=[c for c in cand if not any(k in c for k in BAD)]
        if cand:
            m=max(cand,key=lambda c:len(re.findall(r'[\u4e00-\u9fa5]',c)))
            if m not in majors: majors.append(m)
    return colsum,colcnt,majors
res={}
ocrdir='plans/ocr'
files=[f for f in os.listdir(ocrdir) if f.endswith('.json')]
for f in files:
    slug=f[:-5]; name=by_slug.get(slug)
    if not name or name not in name2code: continue
    exp=tot[name2code[name]]
    blocks=json.load(open(os.path.join(ocrdir,f))).get('ocr_result') or []
    if len(blocks)<20: continue
    colsum,colcnt,majors=analyze(slug,blocks)
    keys=[k for k in colsum if colcnt[k]>=3]
    hit=None
    for n in (1,2,3):
        for comb in itertools.combinations(keys,n):
            s=sum(colsum[k] for k in comb)
            if s==exp: hit=comb;break
        if hit:break
    res[name]={'slug':slug,'exp':exp,'hit':hit,'majors':majors,'cols':{k:colsum[k] for k in keys}}
    print(name,'exp',exp,'hit',bool(hit),'专业',len(majors))
json.dump(res,open('majors_probe.json','w'),ensure_ascii=False,indent=1)
ok=[k for k,v in res.items() if v['hit']]
print('校验通过',len(ok),'/',len(res))
