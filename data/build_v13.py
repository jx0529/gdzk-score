# -*- coding: utf-8 -*-
import json,re
d=json.load(open('dataset.json'))
meta=json.load(open('school_meta_full.json'))
probe=json.load(open('majors_probe.json')) if __import__('os').path.exists('majors_probe.json') else {}
S=d['schools']
name2code={v['n']:c for c,v in S.items()}
for k in d.get('bkschools',{}): name2code.setdefault(k,'BK:'+k)
ENDS=['技术','管理','工程','设计','教育','服务','艺术','学','工艺','应用','运营','营销','护理','制作','营养','乘务','策划','贸易','商务','语','软件','网络','智能','造价','环境','检测','安全','材料','能源','电力','自动化','机电','数控','模具','印刷','服装','旅游','酒店','烹饪','健康','康复','幼儿','体育','音乐','美术','动漫','摄影','表演','法律','行政','物流','会计','金融','统计','媒体','科学','生物','药','医','视光','口腔','影像','检验','绘画','造型','动画','数字','播音','主持','跨境','电商','餐饮','驾驶','维修','制造','装备','经理','营销','设计','技术','管理']
BADWORDS=["不招","排位","最低","分数","计划","组","考生","要求","条件","说明","人数","名称","色盲","色弱","色","电",] if False else ['学院','学校','合计','专业','序号','学费','计划','代码','备注','校区','考生','色盲','色弱','识别','名称','招生','年制','层次','说明','注：','条件','要求','对象','考试','证书','办学','全日制','录取','分数','人数','标准','身高','视力','男生','女生','历史','物理','普通','美术','退役','士兵','总数']
def clean(n):
    n=n.strip()
    n=re.sub(r'[\s\d\.·]+$','',n)
    n=n.replace('（','(').replace('）',')')
    if n.count('(')>n.count(')'): n=n+')'
    if n.count('(')<n.count(')'): n=n.rstrip(')')
    return n
META={}; MAJ={}
for name,m in meta.items():
    code=name2code.get(name)
    if not code: continue
    META[code]={'w':(m.get('web') or '').strip(),'p':re.sub(r'\s+','',m.get('tel') or ''),'a':m.get('addr') or '','k':m.get('nature') or ''}
    p=probe.get(name)
    if not p: continue
    out=[]
    for mm in p.get('majors',[]):
        c=clean(mm)
        if not (4<=len(c)<=22): continue
        if len(re.findall(r'[\u4e00-\u9fa5]',c))<4: continue
        if any(b in c for b in BADWORDS): continue
        if not any(c.endswith(e) for e in ENDS): continue
        if re.search(r'[A-Za-z]{4,}',c): continue
        if not c or c[0] in '(（': continue
        if c in out: continue
        out.append(c)
    # 去掉被更长名称包含的短名
    out=[c for c in out if not any(o!=c and o.startswith(c) for o in out)]
    if len(out)>=6: MAJ[code]=out
# 只保留专科院校（本科院校的专业名为中职对口专业，不属专科专业库）
MAJ={k:v for k,v in MAJ.items() if k in S}
# 二次清洗：出现≥2校，或在官方征集计划表出现过的名字
import collections
cnt=collections.Counter()
for v in MAJ.values():
    for m in set(v): cnt[m]+=1
zj={}
try: zj=json.load(open('maj_zj.json'))
except Exception: pass
DICT=set()
for v in zj.values():
    for m in v: DICT.add(m[0])
clean={}
for k,v in MAJ.items():
    keep=[m for m in v if cnt[m]>=2 or m in DICT]
    if len(keep)>=5: clean[k]=keep
MAJ=clean
# ---------- 专业名清洗：剔除 OCR 噪声 ----------
import collections as _c
freq=_c.Counter()
for v in MAJ.values():
    for n in set(v): freq[n]+=1
# 官方征集计划表中的专业名
try:
    zj=json.load(open('maj_zj.json'))
    for k,v in zj.items():
        for item in v:
            freq[item[0]]=max(freq[item[0]],2)
except Exception:
    pass
charfreq=_c.Counter()
for n,c in freq.items():
    if c>=3:
        for ch in set(n): charfreq[ch]+=1
common=set(ch for ch,c in charfreq.items() if c>=3)
drop=['大学','学院','学校','集团','分校','校区']
clean_maj={}
for code,v in MAJ.items():
    keep=[]
    for n in v:
        if any(d in n for d in drop): continue
        if freq[n]>=2: keep.append(n); continue
        if len(n)<4 or len(n)>16: continue
        if any(ch not in common for ch in n): continue
        keep.append(n)
    if len(keep)>=6: clean_maj[code]=keep
MAJ=clean_maj
out=dict(d); out['meta']=META; out['maj']=MAJ
js='var DATA='+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';'
open('../app/assets/data.js','w',encoding='utf-8').write(js)
print('meta',len(META),'maj学校',len(MAJ),'专业总数',sum(len(v) for v in MAJ.values()))
