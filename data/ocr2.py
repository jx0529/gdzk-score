import json,os,subprocess,urllib.request,re
from PIL import Image
arts=json.load(open('plan_articles2.json'))
def dl(u,p):
    r=urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'})
    open(p,'wb').write(urllib.request.urlopen(r,timeout=40).read())
for v in arts:
    if not v.get('imgs'): continue
    key=v['slug']
    if os.path.exists('plans/ocr/%s.json'%key): continue
    cands=[]
    for i,u in enumerate(v['imgs'][:6]):
        p='plans/raw/%s_%d.img'%(key,i)
        try:
            if not os.path.exists(p): dl(u,p)
            im=Image.open(p); w,h=im.size
            if w>=520 and h>=300: cands.append((w*h,p))
        except Exception: pass
    if not cands: continue
    cands.sort(reverse=True); p=cands[0][1]
    im=Image.open(p).convert('RGB'); W,H=im.size
    sc=min(1900/W,2100/H)
    if sc>1: im=im.resize((int(W*sc),int(H*sc)),Image.LANCZOS)
    bp='plans/raw/%s_big.png'%key; im.save(bp)
    try:
        r=subprocess.run(['mediakit-cli','image','image-ocr','--image-url',os.path.abspath(bp)],capture_output=True,text=True,timeout=180)
        m=re.search(r'\{.*\}',r.stdout,re.S); json.loads(m.group(0))
        open('plans/ocr/%s.json'%key,'w').write(m.group(0))
        print('ok',v['name'],len(json.loads(m.group(0)).get('ocr_result') or []))
    except Exception as e: print('fail',v['name'],e)
