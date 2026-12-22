#!/usr/bin/env python3
"""Zoznam pre vyhľadávanie v hlavičke (assets/hladanie.json) zo skutočných stránok.
Vzniklo po chybe: zoznam bol písaný ručne a ponúkal názvy a otázky, ktoré na webe už neboli.
  python3 tools/hladanie.py             -> prepíše zoznam podľa stránok
  python3 tools/hladanie.py --kontrola  -> kód 1, ak zoznam nesedí so stránkami
Potrebuje balík beautifulsoup4. Po prepísaní spustiť tools/shopify-tema.js."""
import json,os,re,sys,unicodedata
from bs4 import BeautifulSoup
KOREN=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CIEL=os.path.join(KOREN,'assets','hladanie.json')
F='/assets/foto/'
STRANKY=[('','/assets/koverta-og.jpg'),('pristresky-pre-auta/','/assets/koverta-pristresok-vahovce-upscaled-w1000.webp'),
 ('carport-soltec/','/assets/soltec-carport-sl240-real-w1000.webp'),('zahradne-pristresky/','/assets/koverta-zahradny-pristresok-bratislava-hero-w1000.webp'),
 ('pevne-prestresenia/','/assets/soltec-canopy-hero-w1000.webp'),('bioklimaticke-pergoly/','/assets/soltec-bio-hero-2026-w1000.webp'),
 ('tienenie/','/assets/soltec-tienenie-posuvne-panely-h50.jpg'),('outdoor-kuchyne/','/assets/soltec-outdoor-kuchyna-graz-w1000.webp'),
 ('konfigurator/','/assets/koverta-og.jpg'),('produkty/',F+'20250522_144729-w1200.jpg'),('realizacie/',F+'img_5269-w1200-w1000.webp'),
 ('kontakt/','/assets/koverta-pristresok-garaz-w1000.webp'),('stavebny-zakon/',F+'20250522_144729-w1200.jpg'),
 ('obchodne-podmienky/',F+'03-w1200-w1000.webp'),('ochrana-sukromia/',F+'03-w1200-w1000.webp'),('reklamacie/',F+'03-w1200-w1000.webp')]
# Slová, na ktoré má byť stránka prvým výsledkom (bez diakritiky).
HLAVNE={'pristresky-pre-auta/':'pristresok pristresky garaz auto auta carport','carport-soltec/':'carport carporty hlinik hlinikovy soltec',
 'zahradne-pristresky/':'zahrada zahradny altanok terasa','pevne-prestresenia/':'terasa zastresenie prestresenie strecha sklo',
 'bioklimaticke-pergoly/':'pergola pergoly bioklimaticka bioklimaticke lamely','tienenie/':'tienenie zaluzie roleta rolety screen markiza zip',
 'outdoor-kuchyne/':'kuchyna kuchyne gril','konfigurator/':'konfigurator cena ceny cennik 3d kalkulacka',
 'realizacie/':'realizacie realizacia fotky galeria referencie mapa','kontakt/':'kontakt telefon adresa email mail',
 'stavebny-zakon/':'povolenie stavebne ohlasenie zakon urad'}
def text(e): return re.sub(r'\s+',' ',e.get_text(' ')).strip()
def norm(s):
  s=unicodedata.normalize('NFD',s.lower()); s=''.join(c for c in s if not unicodedata.combining(c)).replace('×','x').replace('²','2').replace('³','3')
  return re.sub(r'[^a-z0-9]+',' ',re.sub(r'(\d)\s*x\s*(?=\d)',r'\1 x ',s)).strip()
def skrat(s,n=150): return s if len(s)<=n else s[:n].rsplit(' ',1)[0].rstrip(' ,.;:')+'…'
def zloz():
  out=[];videne=set()
  def pridaj(t,p,u,k,h,o='',z=''):
    if t and (t,u) not in videne:
      videne.add((t,u)); x={'t':t,'p':skrat(p),'u':u,'k':k,'o':o,'h':' '.join(dict.fromkeys(norm(t+' '+h).split()))}
      if z: x['z']=z
      out.append(x)
  for cesta,obr in STRANKY:
    s=BeautifulSoup(open(os.path.join(KOREN,cesta,'index.html'),encoding='utf8'),'html.parser')
    for x in s.select('script,style,svg,noscript,template,form,dialog,#ponuka,.kh-dakujem'): x.decompose()
    m=s.find('main'); popis=s.find('meta',attrs={'name':'description'})['content']; u=cesta or './'
    nazov='Úvod: prístrešky a pergoly Koverta' if not cesta else re.split(r'\s*\|\s*',s.title.text)[0].strip()
    pravne=cesta in ('obchodne-podmienky/','ochrana-sukromia/','reklamacie/')
    # Právne texty obsahujú všetky slová webu; hľadajú sa len podľa názvu a nadpisov.
    pridaj(nazov,popis,u,'Stránka',popis+' '+(' '.join(text(x) for x in m.select('h2,h3')) if pravne else text(m)),obr,HLAVNE.get(cesta,''))
    if pravne: continue
    for d in m.select('.kh-faq__item'):
      q=text(d.summary); d.summary.extract(); a=d; sek=d.find_parent('section')
      pridaj(q,text(a),u+'#'+sek['id'],'Otázka',text(a))
    for sek in m.select('section[id]'):
      h2=sek.find('h2')
      if h2 and sek['id']!='otazky':
        p=next((text(x) for x in sek.select('p') if len(text(x))>25),'')
        pridaj(text(h2).rstrip('.'),p,u+'#'+sek['id'],'Sekcia',text(sek))
    if cesta in ('tienenie/','outdoor-kuchyne/'):
      for h3 in m.select('h3:not([class])'):
        karta=h3.find_parent(['article','li']) or h3.parent; kotva=h3.find_parent(id=lambda i:i and i!='obsah')
        p=next((text(x) for x in karta.select('p') if len(text(x))>25),'')
        if cesta=='outdoor-kuchyne/' and not re.match('Chef|Station',text(h3)): continue
        if p: pridaj(text(h3),p,u+('#'+kotva['id'] if kotva else ''),'Produkt',text(karta))
  return out
nove={'v':6,'polozky':zloz()}
if '--kontrola' in sys.argv:
  if json.load(open(CIEL,encoding='utf8'))!=nove: print('hladanie.json nesedí so stránkami: spustite python3 tools/hladanie.py'); sys.exit(1)
  print('Vyhľadávanie sedí:',len(nove['polozky']),'položiek')
else:
  json.dump(nove,open(CIEL,'w',encoding='utf8'),ensure_ascii=False,separators=(',',':')); print('Zapísané:',len(nove['polozky']),'položiek')
