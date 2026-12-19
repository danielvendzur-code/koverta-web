# -*- coding: utf-8 -*-
"""Vygeneruje stránku pre každý katalógový rozmer.

Prečo to vôbec je: katalógová tabuľka viedla rovno do konfigurátora, teda na
jednu adresu s parametrami. Pre návštevníka to funguje, pre vyhľadávač nie —
„prístrešok pre auto 3×5,2 m cena“ nemá na čo priviesť. Každý rozmer preto
dostane vlastnú adresu s vlastným textom, cenou a štruktúrovanými dátami, a
z nej sa dá prejsť do konfigurátora aj do dopytu.

Zdrojom pravdy je cenník v konfigurátore (konfigurator/cfg-pages.js), nie
ručne prepísané čísla. Keď sa cena zmení tam, stačí spustiť tento skript.
"""
import io, json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import adresy

KOREN = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ZAKLAD = 'https://koverta.sk'

def katalog():
    src = io.open(os.path.join(KOREN, 'konfigurator/cfg-pages.js'), encoding='utf-8').read()
    pages = json.loads(re.search(r'^window\.KV_PAGES\s*=\s*(\{.*\});?\s*$', src, re.M).group(1))
    out = {}
    for kluc in ('koverta', 'zahrada'):
        data = json.loads(re.search(r'data-sp-bio-data>(.*?)</script>', pages[kluc], re.S).group(1))
        out[kluc] = list(data['models'].values())[0]
    return out

def produktova_url(kluc, w, l):
    prefix = 'zahradny-pristresok-koverta-' if kluc == 'zahrada' else 'pristresok-koverta-'
    return f'{ZAKLAD}/products/{prefix}{w}x{l}'

def obrazok(zaklad):
    """Rozmer fotografie z hlavičky súboru JPEG.

    Bez knižnice navyše: v behu kontrol nie je Pillow a nesmie od neho závisieť
    generovanie stránok. Hodnoty idú do `og:image:width` a `og:image:height`,
    podľa ktorých si sociálne siete vyhradia miesto na náhľad.
    """
    with io.open(os.path.join(KOREN, 'assets', zaklad + '.jpg'), 'rb') as f:
        b = f.read()
    i = 2
    while i + 9 < len(b):
        if b[i] != 0xFF:
            i += 1
            continue
        znacka = b[i + 1]
        if znacka == 0xD8 or znacka == 0x01 or 0xD0 <= znacka <= 0xD7:
            i += 2
            continue
        dlzka = (b[i + 2] << 8) | b[i + 3]
        if 0xC0 <= znacka <= 0xCF and znacka not in (0xC4, 0xC8, 0xCC):
            vyska = (b[i + 5] << 8) | b[i + 6]
            sirka = (b[i + 7] << 8) | b[i + 8]
            return sirka, vyska
        i += 2 + dlzka
    raise ValueError('rozmer sa v ' + zaklad + '.jpg nenašiel')

def medzery(n):
    return f'{n:,}'.replace(',', ' ')

def metre(n):
    return f'{n/1000:g}'.replace('.', ',')

def auta(sirka):
    """Koľko áut sa zmestí. Prah je z cenníka majiteľa (15. 12. 2026):
       tabuľka „pre 1 auto“ končí šírkou 5,4 m, „pre 2 autá“ začína 5,6 m."""
    return 1 if sirka <= 5400 else 2

def sklon(w, l):
    plocha = w * l / 1_000_000
    return round(plocha, 1)

SABLONY = {
 'koverta': dict(
    nadrad='Prístrešky pre autá', nadradUrl='pristresky-pre-auta',
    cfg='koverta', druh='Prístrešok Koverta',
    foto='koverta-pristresok-pre-auto-lucenec',
    fotoAlt='Antracitový prístrešok Koverta pre auto pri rodinnom dome'),
 'zahrada': dict(
    nadrad='Záhradné prístrešky', nadradUrl='zahradne-pristresky',
    cfg='zahrada', druh='Záhradný prístrešok Koverta',
    foto='koverta-zahradny-pristresok-bratislava-hero',
    fotoAlt='Záhradný prístrešok Koverta nad terasou'),
}

def telo(kluc, w, l, cena, vsetky):
    t = SABLONY[kluc]
    plocha = str(sklon(w, l)).replace('.', ',')
    wm, lm = w / 1000, l / 1000
    wtxt, ltxt = str(wm).replace('.', ',').rstrip(',0') or str(wm), str(lm).replace('.', ',')
    wtxt = f'{wm:g}'.replace('.', ',')
    ltxt = f'{lm:g}'.replace('.', ',')
    if kluc == 'koverta':
        n = auta(w)
        kapacita = 'jedno auto' if n == 1 else 'dve autá'
        uvod = (f'Prístrešok so šírkou {wtxt} m a hĺbkou {ltxt} m zakryje {plocha} m² '
                f'a pohodlne pod ním zaparkujete {kapacita}. Je to katalógový rozmer so základnou '
                f'cenou; konečnú cenu potvrdíme podľa podkladu, farby a doplnkov.')
        detail = (f'Hĺbka {ltxt} m stačí na bežné osobné auto aj s priestorom na otvorenie dverí '
                  f'a obchôdzku okolo. Pri šírke {wtxt} m ' +
                  ('ostáva miesto aj na bicykle alebo smetné nádoby pri stĺpe.' if n == 1 else
                   'stoja autá vedľa seba a medzi nimi ostáva miesto na otvorenie dverí.'))
    else:
        uvod = (f'Záhradný prístrešok so šírkou {wtxt} m a hĺbkou {ltxt} m zakryje '
                f'{plocha} m² terasy alebo posedenia. Stĺpy stoja na kraji, takže plocha pod '
                f'ním ostáva celá voľná.')
        detail = (f'Pri hĺbke {ltxt} m sa pod strechu zmestí stôl so stoličkami aj priechod '
                  f'okolo neho. Strecha odvádza vodu do zvodu pri stĺpe, takže popri terase '
                  f'nevzniká mláka.')
    # vnútorné prelinkovanie: susedné rozmery
    idx = vsetky.index((w, l))
    okolie = [x for x in (vsetky[idx-1] if idx > 0 else None,
                          vsetky[idx+1] if idx+1 < len(vsetky) else None) if x]
    odkazy = ''.join(
        f'<li><a href="../{a}x{b}/">{metre(a)} × {metre(b)} m</a></li>'
        for a, b in okolie)
    return uvod, detail, odkazy, plocha

def skrutka(html, hlbka):
    """Prepíše relatívne cesty o `hlbka` úrovní nižšie.

    Jedným prechodom cez hodnoty atribútov, nie reťazcom replace-ov: `src="../`
    je podreťazcom `data-k-menu-src="../`, takže postupné náhrady prepísali tú
    istú cestu dvakrát a vznikli z nej päťúrovňové `../../../../../`.
    Absolútne cesty (/assets/...) a odkazy mimo webu sa nechávajú tak.
    """
    novy = '../' * hlbka
    ATR = ('href', 'src', 'srcset', 'poster', 'data-k-menu-src',
           'data-k-video', 'data-k-video-webm')

    def uprav(m):
        meno, hodnota = m.group(1), m.group(2)
        kusy = []
        # Iba srcset je zoznam oddelený čiarkou. Bežnú hodnotu URL
        # spracujeme ako jeden kus a nepremeníme ju na zoznam.
        for kus in (hodnota.split(',') if meno == 'srcset' else [hodnota]):
            hlava_, _, chvost = kus.strip().partition(' ')
            if hlava_.startswith('../'):
                hlava_ = novy + hlava_[3:]
            elif hlava_.startswith('./'):
                hlava_ = novy + hlava_[2:]
            kusy.append((hlava_ + (' ' + chvost if chvost else '')))
        return f'{meno}="' + ', '.join(kusy) + '"'

    return re.sub(r'\b(' + '|'.join(ATR) + r')="([^"]*)"', uprav, html)

def strankuj():
    kat = katalog()
    zdroj = io.open(os.path.join(KOREN, 'pristresky-pre-auta/index.html'), encoding='utf-8').read()
    # Kritický štýl patrí konkrétnej hlavnej stránke, nie rozmerovej šablóne.
    zdroj = re.sub(r'<!-- KOVERTA-KRITICKY-ZACIATOK -->.*?<!-- KOVERTA-KRITICKY-KONIEC -->\n?', '', zdroj, flags=re.S)
    zdroj = re.sub(r' media="print" onload="[^"]*"', '', zdroj)
    # Produktové rozmery majú vlastné sekcie: z kategórie preberáme hlavu,
    # ale naďalej celý spoločný štýl, nie menší štýl kategórie.
    styl = os.path.join(KOREN, 'assets', 'koverta-2026.css')
    import hashlib
    verzia = hashlib.sha1(io.open(styl, 'rb').read()).hexdigest()[:10]
    zdroj = re.sub(r'koverta-2026-pristresky-pre-auta\.css\?v=[^"\s]+',
                   'koverta-2026.css?v=' + verzia, zdroj)
    a = zdroj.find('<main'); b = zdroj.find('</main>') + len('</main>')
    hlava, pata = zdroj[:a], zdroj[b:]
    # hlava obsahuje SEO pre rodičovskú stránku — tie bloky nahradíme
    hlava = re.sub(r'<!-- KOVERTA-SEO -->.*?<!-- /KOVERTA-SEO -->', '<!--SEO-->', hlava, flags=re.S)
    hlava = re.sub(r'<title>.*?</title>', '<!--TITLE-->', hlava, flags=re.S)
    hlava = re.sub(r'<meta name="description"[^>]*>', '<!--DESC-->', hlava)
    # Produktová schéma rodičovskej stránky leží mimo SEO bloku. Na variante
    # rozmeru by vytvorila druhý, nesprávny produkt (a pri záhradnej verzii
    # dokonca produkt „Prístrešok pre auto“). Rozmer dostane vlastnú schému.
    def bez_rodicovskeho_produktu(m):
        return '' if re.search(r'"@type"\s*:\s*"Product"', m.group(1)) else m.group(0)
    hlava = re.sub(
        r'<script type="application/ld\+json">(.*?)</script>',
        bez_rodicovskeho_produktu, hlava, flags=re.S)
    pocet = 0
    for kluc, mo in kat.items():
        t = SABLONY[kluc]
        vsetky = [(w, l) for l in mo['lengths'] for w in mo['widths']]
        vsetky.sort()
        for li, l in enumerate(mo['lengths']):
            for wi, w in enumerate(mo['widths']):
                cena = mo['prices'][li][wi]
                uvod, detail, odkazy, plocha = telo(kluc, w, l, cena, vsetky)
                slug = f'{w}x{l}'
                rel = f'{t["nadradUrl"]}/rozmer/{slug}/'
                # Canonical smie ukazovať len na produkt, ktorý naozaj žije
                # (tools/produkty-zive.json). Kým nežije ani starý, stránka
                # je svojou vlastnou kanonickou adresou a ostáva v indexe.
                zivy, _ = adresy.produkt(rel.strip('/'))
                produkt = zivy or f'{adresy.PAGES}/{rel}'
                robots = 'noindex,follow' if zivy else 'index,follow'
                cta_produkt = (f'<a class="k-btn k-btn--primary" href="{zivy}">Kúpiť v e-shope</a>\n      ') if zivy else ''
                wtxt, ltxt = f'{w/1000:g}'.replace('.', ','), f'{l/1000:g}'.replace('.', ',')
                nazov = f'{t["druh"]} {wtxt} × {ltxt} m'
                popis = (f'{nazov} — cena od {medzery(cena)} € s DPH, dopravou aj montážou. '
                         f'Zakrytá plocha {str(plocha).replace(".", ",")} m². Konečná cena závisí od farby, podkladu a doplnkov.')
                # Rodičovská stránka má v sociálnych metadátach fotografiu
                # výrobku. Blok sa pri generovaní nahrádza celý, takže sa
                # fotografia musí doplniť späť — bez nej má zdieľaný odkaz
                # na ktorýkoľvek z rozmerov náhľad bez obrázka.
                foto = f'{adresy.PAGES}/assets/{t["foto"]}.jpg'
                fw, fh = obrazok(t['foto'])
                seo = f'''<title>{nazov} · od {medzery(cena)} € | Koverta</title>
<meta name="description" content="{popis}">
<meta name="robots" content="{robots}">
<link rel="canonical" href="{produkt}">
<meta property="og:type" content="product">
<meta property="og:title" content="{nazov}">
<meta property="og:description" content="{popis}">
<meta property="og:url" content="{produkt}">
<meta property="og:image" content="{foto}">
<meta property="og:image:width" content="{fw}">
<meta property="og:image:height" content="{fh}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:alt" content="{t['fotoAlt']}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{nazov}">
<meta name="twitter:description" content="{popis}">
<meta name="twitter:image" content="{foto}">
<script type="application/ld+json">{json.dumps({
  "@context":"https://schema.org","@type":"Product","name":nazov,
  "description":popis,"brand":{"@type":"Brand","name":"Koverta"},
  "image":foto,"category":t['nadrad'],
  "width":{"@type":"QuantitativeValue","value":w,"unitCode":"MMT"},
  "depth":{"@type":"QuantitativeValue","value":l,"unitCode":"MMT"},
  "offers":{"@type":"Offer","price":cena,"priceCurrency":"EUR",
            "availability":"https://schema.org/PreOrder",
            "url":produkt,
            "priceSpecification":{"@type":"PriceSpecification","price":cena,
              "priceCurrency":"EUR","valueAddedTaxIncluded":True}}
}, ensure_ascii=False)}</script>
<script type="application/ld+json">{json.dumps({
  "@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
   {"@type":"ListItem","position":1,"name":"Domov","item":adresy.DOMENA+"/"},
   {"@type":"ListItem","position":2,"name":t['nadrad'],"item":adresy.DOMENA+adresy.url_obchodu(t['nadradUrl'])},
   {"@type":"ListItem","position":3,"name":nazov}]
}, ensure_ascii=False)}</script>'''
                h = hlava.replace('<!--TITLE-->', '').replace('<!--DESC-->', '').replace('<!--SEO-->', seo)
                h = skrutka(h, 3)
                p = skrutka(pata, 3)
                # Pätička aj spodná lišta sú prevzaté z rodiča a mieria na
                # `#ponuka`. Na stránke rozmeru taká kotva nie je, takže obe
                # tlačidlá nerobili nič. Vedú preto na formulár rodiča a nesú
                # so sebou zvolený rozmer — rovnako ako tlačidlo v texte.
                dopyt = f'../../?w={w}&amp;l={l}#ponuka'
                h = h.replace('href="#ponuka"', f'href="{dopyt}"')
                p = p.replace('href="#ponuka"', f'href="{dopyt}"')
                cfg = f'../../../konfigurator/?page={t["cfg"]}&w={w}&l={l}'
                main = f'''<main class="k" id="obsah" data-k-root>
<section class="k-band">
  <div class="k-wrap">
    <nav class="k-eyebrow" aria-label="Omrvinky">
      <a href="../../../">Domov</a> · <a href="../../">{t['nadrad']}</a> · {nazov}
    </nav>
    <h1 class="k-display" style="margin:.4em 0 .3em">{nazov}</h1>
    <p class="k-lead" style="max-width:60ch">{uvod}</p>

    <ul class="kh-fakty__rad" style="margin:2.4rem 0">
      <li class="kh-fakty__polozka"><span class="kh-fakty__cislo">od {medzery(cena)} €</span>
        <span class="kh-fakty__co">Základná cena s DPH</span>
        <span class="kh-fakty__pod">Doprava aj montáž v cene.</span></li>
      <li class="kh-fakty__polozka"><span class="kh-fakty__cislo">{str(plocha).replace('.', ',')} m²</span>
        <span class="kh-fakty__co">Zakrytá plocha</span>
        <span class="kh-fakty__pod">{wtxt} m šírka × {ltxt} m hĺbka.</span></li>
      <li class="kh-fakty__polozka"><span class="kh-fakty__cislo">0 €</span>
        <span class="kh-fakty__co">Zameranie a ponuka</span>
        <span class="kh-fakty__pod">Nezáväzne, aj keď si vyberiete inak.</span></li>
      <li class="kh-fakty__polozka"><span class="kh-fakty__cislo">1 deň</span>
        <span class="kh-fakty__co">Montáž</span>
        <span class="kh-fakty__pod">Štandardný prístrešok stojí za deň.</span></li>
    </ul>

    <figure style="margin:0 0 2rem">
      <img src="../../../assets/{t['foto']}.jpg" width="1600" height="1200"
        alt="{t['fotoAlt']}" loading="lazy" decoding="async"
        srcset="../../../assets/{t['foto']}-w640.webp 640w, ../../../assets/{t['foto']}-w1000.webp 1000w, ../../../assets/{t['foto']}-w1600.webp 1600w"
        sizes="(max-width: 900px) 100vw, 900px" style="width:100%;height:auto;border-radius:4px">
    </figure>

    <p class="k-copy" style="max-width:62ch">{detail}</p>
    <p class="k-copy" style="max-width:62ch"><strong>Uvedená cena je cena základnej zostavy.</strong> Konečnú sumu ovplyvní zvolený odtieň, pripravenosť podkladu a doplnky; potvrdíme ju v nezáväznej ponuke.</p>

    <p class="k-copy" style="max-width:62ch"><strong>Kompletné riešenie na kľúč.</strong> Koverta je oceľový prístrešok vyrábaný na Slovensku. Súčasťou riešenia je nosná konštrukcia s povrchovou ochranou, strecha, integrované odvodnenie, doprava, odborná montáž a bezplatné zameranie. Rozmer upravíme podľa pozemku, parkovania alebo terasy a pripravíme cenovú ponuku pre realizáciu kdekoľvek na Slovensku.</p>

    <div class="kh-hero__actions" style="margin:2rem 0">
      {cta_produkt}<a class="k-btn k-btn--{'line' if zivy else 'primary'}" href="{cfg}">Konfigurovať</a>
      <!-- Rozmer ide do adresy, nie do data atribútu: formulár je na
           katalógovej stránke, takže kontext musí prežiť preklik. -->
      <a class="k-btn k-btn--line" href="../../?w={w}&amp;l={l}#ponuka">Nezáväzná cenová ponuka</a>
    </div>

    <h2 class="k-h3">Blízke rozmery</h2>
    <ul class="kv-related">{odkazy}<li><a href="../../">Celý katalóg rozmerov</a></li></ul>
  </div>
</section>
<script src="../../../assets/rozmer-produkt.js" defer></script>
</main>'''
                cesta = os.path.join(KOREN, rel)
                os.makedirs(cesta, exist_ok=True)
                io.open(os.path.join(cesta, 'index.html'), 'w', encoding='utf-8').write(h + main + p)
                pocet += 1
    # Primárny klik na rozmer vedie na jeho vysvetľujúcu stránku. Samostatný
    # odkaz „3D“ ostáva priamou skratkou do konfigurátora.
    for kluc, t in SABLONY.items():
        cesta = os.path.join(KOREN, t['nadradUrl'], 'index.html')
        html = io.open(cesta, encoding='utf-8').read()
        vzor = re.compile(
            r'(<a class="kh-size__chip" href=")\.\./konfigurator/\?page=' + re.escape(t['cfg']) +
            r'&amp;w=(\d+)&amp;l=(\d+)(" aria-label=")[^"]+("[^>]*>)')
        def prepoj(m):
            w, l = int(m.group(2)), int(m.group(3))
            label = f'Pozrieť rozmer {metre(w)} m × {metre(l)} m'
            return m.group(1) + f'./rozmer/{w}x{l}/' + m.group(4) + label + m.group(5)
        html, zmeny = vzor.subn(prepoj, html)
        if zmeny:
            io.open(cesta, 'w', encoding='utf-8').write(html)

    # Rozmerové HTML sú po prechode na Shopify iba legacy náhľady. Produkčné
    # /products/ URL vkladá do sitemap samotný Shopify; staré rozmerové URL
    # preto z repozitárovej mapy odstránime a znovu ich nepridávame.
    sitemap_cesta = os.path.join(KOREN, 'sitemap.xml')
    sitemap = io.open(sitemap_cesta, encoding='utf-8').read()
    sitemap = re.sub(r'\s*<url><loc>https://koverta\.sk/(?:pristresky-pre-auta|zahradne-pristresky)/rozmer/[^<]+</loc>.*?</url>', '', sitemap)
    io.open(sitemap_cesta, 'w', encoding='utf-8').write(sitemap)
    return pocet

# ---------------------------------------------------------------------------
# Katalóg rozmerov na stránke Prístrešky pre autá.
# Karty s produktovým renderom na bielom pozadí (pôvodné vizualizácie
# zo starého e-shopu, assets/rendery/). Pri prejdení myšou sa ukáže
# zostava s lamelovými stenami. Počet áut a hĺbka sú natívne rolovacie
# výbery bez JavaScriptu (CSS :has); bez podpory :has sa ukážu všetky karty.
# Ceny a rozmery sa berú z cenníka konfigurátora, nič sa neprepisuje ručne.

# Šírky 6,4 a 6,8 m nemajú render zo starého e-shopu. Ich obrázky sú
# vodorovne zúžené rendery 6,6 a 7 m (rovnaká konštrukcia, tri stĺpy na
# stranu), uložené pod vlastným názvom v assets/rendery/.
KATALOG_OD = '<!-- KATALOG-ROZMEROV -->'
KATALOG_DO = '<!-- /KATALOG-ROZMEROV -->'
VIAC_AUT_OD = 12490
# Ukážka odtieňov na karte (14 RAL bez príplatku podľa cenníka konfigurátora).
FARBY_HTML = ''.join(f'<i style="background:{h}"></i>' for h in ('#383e42', '#0e0e10', '#a5a8a6', '#f1ece1', '#45322e'))


def karta(w, l, cena, n, kotva='', zahrada=False):
    zaklad = f'../assets/rendery/{"zahrada" if zahrada else "koverta"}-{w}x{l}'
    nazov = f'{metre(w)} × {metre(l)} m'
    plocha = str(round(w * l / 1e6, 1)).replace('.', ',')
    alt = f'{"Záhradný prístrešok" if zahrada else "Prístrešok"} Koverta {nazov}'

    def img(k, a):
        return (f'<img class="kh-karta__{k}" src="{zaklad}-{k}.webp" '
                f'srcset="{zaklad}-{k}-w640.webp 640w, {zaklad}-{k}.webp 1200w" '
                f'sizes="(max-width: 619px) 46vw, (max-width: 1099px) 31vw, 320px" '
                f'width="1200" height="900" alt="{a}" loading="lazy" decoding="async">')
    kapacita = '' if zahrada else (' · 1 auto' if n == 1 else ' · 2 autá')
    return (f'<li class="kh-karta" data-a="{n}" data-l="{l}"{kotva}>'
            f'<a class="kh-karta__odkaz" href="./rozmer/{w}x{l}/" aria-label="{nazov}, od {medzery(cena)} €">'
            f'<span class="kh-karta__foto">{img("a", alt)}{img("b", "")}</span>'
            f'<span class="kh-karta__text"><strong class="kh-karta__nazov">{nazov}</strong>'
            f'<span class="kh-karta__meta">{plocha} m²{kapacita}</span>'
            f'<span class="kh-karta__cena"><small>od</small> {medzery(cena)} €</span>'
            f'<span class="kh-karta__farby" aria-hidden="true">{FARBY_HTML}<em>14 farieb</em></span>'
            f'<span class="kh-karta__detail" aria-hidden="true">Detail</span></span></a>'
            f'<a class="kh-karta__3d" href="../konfigurator/?page={"zahrada" if zahrada else "koverta"}&amp;w={w}&amp;l={l}" '
            f'aria-label="Otvoriť {nazov} v 3D konfigurátore" title="Otvoriť v 3D konfigurátore">3D</a></li>')


def karta_viac():
    """Jeden prístrešok 9 × 6 m pre 3 autá (9 stĺpov, kalkulácia „9x6x6“,
    realizácia Klokočov). Statický web k nemu nemá stránku rozmeru, preto
    karta otvára dopyt; v obchode ju tools/shopify-tema.js presmeruje na
    produkt. V konfigurátore je (šírka 9 m), preto má aj tlačidlo 3D."""
    nazov = '9 × 6 m'
    return (f'<li class="kh-karta kh-karta--viac" data-a="3" data-l="6000" id="roz-3-auta">'
            f'<a class="kh-karta__odkaz" href="#ponuka" data-k-dopyt="Mám záujem o prístrešok {nazov} pre 3 autá: " '
            f'data-k-dopyt-kontext="Prístrešok pre 3 autá · {nazov} · od {medzery(VIAC_AUT_OD)} €" '
            f'aria-label="{nazov} pre 3 autá, od {medzery(VIAC_AUT_OD)} €, nezáväzná cenová ponuka">'
            f'<span class="kh-karta__foto"><img class="kh-karta__a" src="../assets/mapa/klokocov.jpg" '
            f'srcset="../assets/mapa/klokocov-w1000.webp 1000w, ../assets/mapa/klokocov.jpg 1280w" '
            f'sizes="(max-width: 619px) 92vw, (max-width: 1099px) 46vw, 640px" width="1280" height="960" '
            f'alt="Prístrešok Koverta 9 × 6 m pre tri autá, Klokočov" loading="lazy" decoding="async"></span>'
            f'<span class="kh-karta__text"><strong class="kh-karta__nazov">{nazov}</strong>'
            f'<span class="kh-karta__meta">54 m² · 3 autá · 9 stĺpov</span>'
            f'<span class="kh-karta__cena"><small>od</small> {medzery(VIAC_AUT_OD)} €</span>'
            f'<span class="kh-karta__farby" aria-hidden="true">{FARBY_HTML}<em>14 farieb</em></span>'
            f'<span class="kh-karta__detail" aria-hidden="true">Cenová ponuka</span></span></a>'
            f'<a class="kh-karta__3d" href="../konfigurator/?page=koverta&amp;w=9000&amp;l=6000" '
            f'aria-label="Otvoriť {nazov} pre 3 autá v 3D konfigurátore" title="Otvoriť v 3D konfigurátore">3D</a></li>')


def karta_spojene():
    """Prístrešok pre viac áut (pokyn majiteľa 18. 12. 2026: volá sa „pre viac
    áut“, nie „spojené“) — iný výrobok ako jeden prístrešok pre 3 autá.
    Cenu zatiaľ nemáme z cenníka, preto ide do ponuky."""
    return ('<li class="kh-karta kh-karta--viac" data-a="3" id="roz-viac-aut">'
            '<a class="kh-karta__odkaz" href="#ponuka" data-k-dopyt="Mám záujem o prístrešok pre viac áut: " '
            'data-k-dopyt-kontext="Prístrešok pre viac áut" '
            'aria-label="Prístrešok pre viac áut, cena v nezáväznej ponuke">'
            '<span class="kh-karta__foto"><img class="kh-karta__a" src="../assets/mapa/horne-saliby.jpg" '
            'srcset="../assets/mapa/horne-saliby-w640.webp 640w, ../assets/mapa/horne-saliby-w1000.webp 1000w, ../assets/mapa/horne-saliby.jpg 1280w" '
            'sizes="(max-width: 619px) 92vw, (max-width: 1099px) 46vw, 640px" width="1280" height="854" '
            'alt="Prístrešok Koverta pre viac áut, Horné Saliby" loading="lazy" decoding="async"></span>'
            '<span class="kh-karta__text"><strong class="kh-karta__nazov">Pre viac áut</strong>'
            '<span class="kh-karta__meta">rozmer na mieru podľa počtu áut</span>'
            '<span class="kh-karta__cena"><small>cena</small> v ponuke</span>'
            f'<span class="kh-karta__farby" aria-hidden="true">{FARBY_HTML}<em>14 farieb</em></span>'
            '<span class="kh-karta__detail" aria-hidden="true">Cenová ponuka</span></span></a></li>')


def katalog_sekcia():
    mo = katalog()['koverta']
    W, L, P = mo['widths'], mo['lengths'], mo['prices']
    skup = {1: [w for w in W if auta(w) == 1], 2: [w for w in W if auta(w) == 2]}
    od = {n: min(P[li][W.index(w)] for w in ws for li in range(len(L))) for n, ws in skup.items()}
    pocet = {n: len(ws) * len(L) for n, ws in skup.items()}
    kotvy = {1: ' id="roz-1-auto"', 2: ' id="roz-2-auta"'}
    karty = ''
    # Poradie podľa šírky a pri nej všetky hĺbky — pri zobrazení všetkých
    # rozmerov sa tak zoznam „neopakuje“ od 2,5 m pre každú hĺbku.
    for n, ws in skup.items():
        for w in ws:
            for li, l in enumerate(L):
                karty += karta(w, l, P[li][W.index(w)], n, kotvy.pop(n, ''))
    karty += karta_viac()
    karty += karta_spojene()
    # Bez výberu majú byť vidno všetky rozmery (pokyn majiteľa, 18. 12. 2026).
    hlbky = '<option value="0" selected>Všetky</option>' + ''.join(f'<option value="{l}">{metre(l)} m</option>' for l in L)
    filtre = '\n  '.join(
        # Zvolená hĺbka platí pre všetky karty: 9 × 6 m je len v hĺbke 6 m
        # a prístrešok pre viac áut pevnú hĺbku nemá. Pri „3 a viac áut“ je výber
        # hĺbky skrytý, tak sa vtedy neuplatní.
        f'.kh-kat:has(#kat-l option[value="{l}"]:checked):not(:has(#kat-a option[value="3"]:checked)) .kh-karta:not([data-l="{l}"]) {{ display: none; }}'
        for l in L)
    return f'''{KATALOG_OD}
<section class="k-band k-bone kh-kat" id="rozmery" aria-labelledby="rozTitle">
  <style>
  .kh-kat:has(#kat-a option[value="1"]:checked) .kh-karta:not([data-a="1"]),
  .kh-kat:has(#kat-a option[value="2"]:checked) .kh-karta:not([data-a="2"]),
  .kh-kat:has(#kat-a option[value="3"]:checked) .kh-karta:not([data-a="3"]) {{ display: none; }}
  {filtre}
  .kh-kat:has(#kat-a option[value="3"]:checked) .kh-kat__pole--hlbka {{ visibility: hidden; }}
  </style>
  <div class="k-wrap">
    <header class="k-head k-head--split">
      <div class="k-head__title">
        <p class="k-eyebrow k-rise">Katalógové rozmery</p>
        <h2 id="rozTitle" class="k-h2 k-rise" data-k-headline data-k-delay="1">Vyberte si rozmer prístrešku</h2>
      </div>
      <div class="k-rise" data-k-delay="2"><p class="k-copy">{pocet[1] + pocet[2]} katalógových rozmerov pre 1 a 2 autá, väčšie zostavy na mieru. Ceny sú s DPH, dopravou aj montážou. Na počítači po prejdení myšou na obrázok uvidíte prístrešok s lamelovými stenami.</p></div>
    </header>
    <div class="kh-kat__ovl">
      <label class="kh-kat__pole"><span>Počet áut</span>
        <select id="kat-a" name="kat-a">
          <option value="0" selected>Všetky · od {medzery(min(od[1], od[2]))} €</option>
          <option value="1">Pre 1 auto · od {medzery(od[1])} €</option>
          <option value="2">Pre 2 autá · od {medzery(od[2])} €</option>
          <option value="3">Pre 3 a viac áut · od {medzery(VIAC_AUT_OD)} €</option>
        </select></label>
      <label class="kh-kat__pole kh-kat__pole--hlbka"><span>Hĺbka</span>
        <select id="kat-l" name="kat-l">{hlbky}</select></label>
    </div>
    <ul class="kh-kat__grid" role="list">{karty}</ul>
    <div class="kh-size-custom k-rise">
      <div>
        <p class="kh-size-custom__eyebrow">Nenašli ste presný rozmer?</p>
        <p class="kh-size-custom__text">Nevadí. Vyrobíme ho na mieru vášho miesta a cenu podľa rozmeru pošleme v ponuke.</p>
      </div>
      <a class="k-btn k-btn--primary" href="#ponuka" data-k-dopyt="Mám záujem o rozmer na mieru: ">Požiadať o rozmer na mieru <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
    </div>
  </div>
</section>
{KATALOG_DO}'''


def obnov_strukturovane_data(html):
    """Zoznam katalógových rozmerov v JSON-LD (ItemList) a AggregateOffer
    v schéme produktu sa skladajú z cenníka konfigurátora, aby sa ceny pre
    vyhľadávače nerozišli s tými na stránke."""
    mo = katalog()['koverta']
    W, L, P = mo['widths'], mo['lengths'], mo['prices']

    def uprav_zoznam(m):
        d = json.loads(m.group(1))
        zoz = next((g for g in d.get('@graph', []) if g.get('@type') == 'ItemList'), None)
        if not zoz:
            return m.group(0)
        stare = zoz['itemListElement']
        vzor, posledny = stare[0]['item'], stare[-1]['item']
        nove = []
        for w in W:
            for li, l in enumerate(L):
                it = json.loads(json.dumps(vzor))
                n = auta(w)
                it['name'] = f'Prístrešok pre {"1 auto" if n == 1 else "2 autá"} - {metre(w)} x {metre(l)}m'
                url = f'https://koverta.sk/pages/konfigurator?page=koverta&w={w}&l={l}'
                it['url'] = url
                it['offers']['price'] = f'{P[li][W.index(w)]}.00'
                it['offers']['url'] = url
                nove.append(it)
        # Jeden prístrešok 9 × 6 m pre 3 autá má fotku z Klokočova (9 stĺpov).
        posledny['image'] = 'https://danielvendzur-code.github.io/koverta-web/assets/mapa/klokocov.jpg'
        nove.append(posledny)
        zoz['itemListElement'] = [{'@type': 'ListItem', 'position': i + 1, 'item': it} for i, it in enumerate(nove)]
        zoz['numberOfItems'] = len(nove)
        return '<script type="application/ld+json">' + json.dumps(d, ensure_ascii=False) + '</script>'

    html = re.sub(r'<script type="application/ld\+json">(\{"@context": "https://schema.org", "@graph": .*?)</script>',
                  uprav_zoznam, html, count=1, flags=re.S)
    najnizsia = min(min(r) for r in P)
    html = re.sub(r'("@type": "AggregateOffer", "priceCurrency": "EUR", "lowPrice": )\d+', lambda m: m.group(1) + str(najnizsia), html)
    html = re.sub(r'("highPrice": 12490, "offerCount": )\d+', lambda m: m.group(1) + str(len(W) * len(L) + 1), html)
    return html


def vloz_katalog():
    cesta = os.path.join(KOREN, 'pristresky-pre-auta', 'index.html')
    html = io.open(cesta, encoding='utf-8').read()
    if KATALOG_OD in html:
        a = html.index(KATALOG_OD)
        b = html.index(KATALOG_DO) + len(KATALOG_DO)
    else:
        # prvé vloženie: nahradí pôvodnú sekciu s maticou rozmerov
        i = html.index('id="rozTitle"')
        a = html.rindex('<section', 0, i)
        b = html.index('</section>', i) + len('</section>')
    nove = obnov_strukturovane_data(html[:a] + katalog_sekcia() + html[b:])
    if nove != html:
        io.open(cesta, 'w', encoding='utf-8').write(nove)


def katalog_zahrada_sekcia():
    """Rovnaký katalóg kariet ako pri autách: render zo starého e-shopu,
    pri prejdení myšou zostava s lamelovými stenami, výber hĺbky."""
    mo = katalog()['zahrada']
    W, L, P = mo['widths'], mo['lengths'], mo['prices']
    od = min(min(r) for r in P)
    karty = ''.join(karta(w, l, P[li][W.index(w)], 1, zahrada=True) for w in W for li, l in enumerate(L))
    # Bez výberu majú byť vidno všetky rozmery (pokyn majiteľa, 18. 12. 2026).
    hlbky = '<option value="0" selected>Všetky</option>' + ''.join(f'<option value="{l}">{metre(l)} m</option>' for l in L)
    filtre = '\n  '.join(
        f'.kh-kat:has(#kat-l option[value="{l}"]:checked) .kh-karta:not([data-l="{l}"]) {{ display: none; }}'
        for l in L)
    return f'''{KATALOG_OD}
<section class="k-band k-bone kh-kat" id="rozmery" aria-labelledby="rozTitle">
  <style>
  {filtre}
  </style>
  <div class="k-wrap">
    <header class="k-head k-head--split">
      <div class="k-head__title">
        <p class="k-eyebrow k-rise">Katalógové rozmery</p>
        <h2 id="rozTitle" class="k-h2 k-rise" data-k-headline data-k-delay="1">Vyberte si rozmer prístrešku</h2>
      </div>
      <div class="k-rise" data-k-delay="2"><p class="k-copy">{len(W) * len(L)} katalógových rozmerov od {metre(W[0])} × {metre(L[0])} do {metre(W[-1])} × {metre(L[-1])} m, väčšie zostavy na mieru. Ceny sú s DPH, dopravou aj montážou. Na počítači po prejdení myšou na obrázok uvidíte prístrešok s lamelovými stenami.</p></div>
    </header>
    <div class="kh-kat__ovl">
      <label class="kh-kat__pole kh-kat__pole--hlbka"><span>Hĺbka</span>
        <select id="kat-l" name="kat-l">{hlbky}</select></label>
      <p class="kh-kat__od">od <strong>{medzery(od)} €</strong></p>
    </div>
    <ul class="kh-kat__grid" role="list">{karty}</ul>
    <div class="kh-size-custom k-rise">
      <div>
        <p class="kh-size-custom__eyebrow">Nenašli ste presný rozmer?</p>
        <p class="kh-size-custom__text">Nevadí. Vyrobíme ho na mieru vášho miesta a cenu podľa rozmeru pošleme v ponuke.</p>
      </div>
      <a class="k-btn k-btn--primary" href="#ponuka" data-k-dopyt="Mám záujem o rozmer na mieru: ">Požiadať o rozmer na mieru <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
    </div>
  </div>
</section>
{KATALOG_DO}'''


def vloz_katalog_zahrada():
    cesta = os.path.join(KOREN, 'zahradne-pristresky', 'index.html')
    html = io.open(cesta, encoding='utf-8').read()
    if KATALOG_OD in html:
        a = html.index(KATALOG_OD)
        b = html.index(KATALOG_DO) + len(KATALOG_DO)
    else:
        i = html.index('id="rozTitle"')
        a = html.rindex('<section', 0, i)
        b = html.index('</section>', i) + len('</section>')
    nove = html[:a] + katalog_zahrada_sekcia() + html[b:]
    if nove != html:
        io.open(cesta, 'w', encoding='utf-8').write(nove)


if __name__ == '__main__':
    vloz_katalog()
    vloz_katalog_zahrada()
    print('vygenerovaných stránok:', strankuj())
