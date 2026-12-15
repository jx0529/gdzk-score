import json,os,subprocess,urllib.request,re,sys
from PIL import Image
arts=json.load(open('plan_articles.json'))
meta=json.load(open('school_meta_full.json'))
done=set(os.path.splitext(f)[0] for f in os.listdir('plans/ocr'))
def dl(u,p):
    r=urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0'})
    open(p,'wb').write(urllib.request.urlopen(r,timeout=40).read())
log=open('plans/ocr.log','a')
for name,v in arts.items():
    imgs=v.get('imgs') or []
    if not imgs: continue
    key=meta.get(name,{}).get('slug','x')
    if key in done: continue
    cands=[]
    for i,u in enumerate(imgs[:6]):
        p='plans/raw/%s_%d.img'%(key,i)
        try:
            if not os.path.exists(p): dl(u,p)
            im=Image.open(p); w,h=im.size
            if w>=520 and h>=300: cands.append((w*h,p,im.size))
        except Exception as e:
            log.write('dl-fail %s %s %s\n'%(name,u,e))
    if not cands: 
        log.write('no-cand %s\n'%name); log.flush(); continue
    cands.sort(reverse=True)
    w,h,p,_=cands[0][0],cands[0][2][1],cands[0][1],0
    im=Image.open(p).convert('RGB')
    W,H=im.size
    sc=min(1900/W, 2100/H)
    if sc>1: im=im.resize((int(W*sc),int(H*sc)),Image.LANCZOS)
    bp='plans/raw/%s_big.png'%key
    im.save(bp)
    try:
        r=subprocess.run(['mediakit-cli','image','image-ocr','--image-url',os.path.abspath(bp)],capture_output=True,text=True,timeout=180)
        out=r.stdout
        m=re.search(r'\{.*\}',out,re.S)
        json.loads(m.group(0))
        open('plans/ocr/%s.json'%key,'w').write(m.group(0))
        log.write('ok %s blocks=%d\n'%(name,len(json.loads(m.group(0)).get('ocr_result') or [])))
    except Exception as e:
        log.write('ocr-fail %s %s %s\n'%(name,e,(r.stderr[-200:] if 'r' in dir() else '')))
    log.flush()
log.write('ALL DONE\n'); log.close()
