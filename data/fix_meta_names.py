# -*- coding: utf-8 -*-
import json,difflib
d=json.load(open('dataset.json')); S=d['schools']
meta=json.load(open('school_meta_full.json'))
dsnames=list(S.values())+[{ 'n':k} for k in d.get('bkschools',{})]
dsnames=[x['n'] for x in dsnames]
# 过滤本科单独处理：只保留专科匹配
zknames=[v['n'] for v in S.values()]
new={}
used=set()
for site,nm in meta.items():
    cand=difflib.get_close_matches(site,zknames,n=1,cutoff=0.55)
    if cand and cand[0] not in used:
        new[cand[0]]=dict(nm); new[cand[0]]['site_name']=site; used.add(cand[0])
    else:
        new[site]=nm
json.dump(new,open('school_meta_full.json','w'),ensure_ascii=False,indent=1)
print('匹配到',len(used),'/',len(zknames))
print([k for k in new if k in zknames][:10])
