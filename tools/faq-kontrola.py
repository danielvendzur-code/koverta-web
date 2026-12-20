#!/usr/bin/env python3
"""Viditeľné FAQ sa musí zhodovať s FAQ v JSON-LD (pre Google).
Vzniklo po chybe: zmena cien prepísala JSON-LD, ale nie viditeľný text s nezlomiteľnými medzerami.
  python3 tools/faq-kontrola.py   -> vypíše rozdiely, kód 1 pri chybe"""
import re,json,glob,html,sys,os
KOREN=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def norm(s): return re.sub(r'\s+','',html.unescape(re.sub(r'<[^>]+>',' ',s)).replace('\u00a0',' '))
zle=0
for f in sorted(glob.glob(os.path.join(KOREN,'**','index.html'),recursive=True)):
  if 'shopify-tema' in f or 'node_modules' in f: continue
  t=open(f,encoding='utf8').read()
  ld={}
  for m in re.finditer(r'<script type="application/ld\+json">(.*?)</script>',t,re.S):
    try: d=json.loads(m.group(1))
    except Exception: continue
    for x in (d if isinstance(d,list) else [d]):
      if x.get('@type')=='FAQPage':
        for q in x['mainEntity']: ld[norm(q['name'])]=norm(q['acceptedAnswer']['text'])
  if not ld: continue
  vis={}
  for m in re.finditer(r'<summary>((?:(?!<summary>).)*?)</summary>\s*<div>(.*?)</div>\s*</details>',t,re.S):
    vis[norm(m.group(1))]=norm(m.group(2))
  for q,a in ld.items():
    v=vis.get(q)
    if v is None: print('CHÝBA viditeľne:',f,q); zle+=1
    elif v!=a:
      print('ROZDIEL:',os.path.relpath(f,KOREN),'|',q); print('   LD :',a[:220]); print('   WEB:',v[:220]); zle+=1
print('FAQ: rozdielov',zle); sys.exit(1 if zle else 0)
