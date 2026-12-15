import pdfplumber, re, json, sys

def page_lines(page):
    chars=[c for c in page.chars if c['size']<20]
    if not chars: return []
    lines={}
    for c in chars:
        key=round(c['top']/5)
        lines.setdefault(key,[]).append(c)
    out=[]
    for k in sorted(lines):
        cs=sorted(lines[k],key=lambda c:c['x0'])
        out.append(cs)
    return out

def cells_of(cs, gap=5.5):
    cells=[]; cur=cs[0]['text']; x0=cs[0]['x0']; last=cs[0]
    for c in cs[1:]:
        if c['x0']-last['x1']>gap:
            cells.append((x0,cur.strip())); cur=c['text']; x0=c['x0']
        else:
            cur+=c['text']
        last=c
    cells.append((x0,cur.strip()))
    return [c for c in cells if c[1]]

def parse(path, ncol=7, name_col=1):
    recs=[]; lastname=''
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for cs in page_lines(page):
                cells=cells_of(cs)
                texts=[t for _,t in cells]
                joined=''.join(texts)
                if '院校代码' in joined or '投档情况' in joined or re.match(r'^第\s*\d+\s*页',joined): continue
                # numeric column positions
                # find code
                m=re.match(r'^(\d{5})$', texts[0]) if texts else None
                code = texts[0] if m else ''
                rest_start = 1 if m else 0
                # name = non-digit cells at beginning
                nameparts=[]; rest=[]
                for t in texts[rest_start:]:
                    if not rest and not re.match(r'^\d+$', t):
                        nameparts.append(t)
                    else:
                        rest.append(t)
                name=''.join(nameparts)
                if name and not re.match(r'^[（(]?原', name) and len(name)>3:
                    lastname=name
                elif name and not code:
                    # pure fragment
                    if name.startswith('院') or name.startswith('）') or name.startswith(')') or len(name)<4:
                        lastname=lastname+name
                    else:
                        lastname=name
                # numeric trailing values
                nums=re.findall(r'\d+', ' '.join(rest))
                if len(nums)>=5 and code:
                    recs.append([code, lastname, nums[0], nums[1], nums[2], nums[3], nums[4]])
    return recs

if __name__=='__main__':
    p=sys.argv[1]
    recs=parse(p)
    print(len(recs))
    for r in recs[:5]: print(r)
    print('...')
    for r in recs[-5:]: print(r)
