/* ============================================================================
   KOVERTA · 3D VYKRESĽOVAČ SCÉNY (WebGL2)
   ============================================================================

   Prečo vznikol
   -------------
   Doterajší vykresľovač premietal model do 2D na procesore: každá plocha sa
   prepočítala na obrazovkové súradnice, farba sa jej vypočítala v JavaScripte
   a na grafickú kartu už išli len ploché trojuholníky s hotovou farbou.
   Z toho plynuli obe veci, ktoré na scéne vadili:

     · vyzerala ako kartón — jedna farba na plochu, žiadne odrazy, žiadny
       tvar na kove, tieň iba ako rozmazaná škvrna pod konštrukciou;
     · sekala — pri každom pootočení sa musela celá geometria premietnuť
       a pretriediť odznova, čo je pri tejto scéne takmer dvestotisíc čísel
       na snímok.

   Čo robí tento súbor
   -------------------
   Berie tie isté plochy, ale v svetových súradniciach (`face.w`), a postaví
   z nich skutočnú sieť na grafickej karte. Otočenie modelu je potom zmena
   jednej matice — geometria sa nedotkne. Tieňovanie beží vo fragmentovom
   shaderi podľa fyzikálneho modelu (GGX, kov/drsnosť), svetlo dodáva
   analytická obloha so slnkom, tiene kreslí tieňová mapa a priliehavé
   zatienenie v kútoch dopočíta SSAO.

   Poradie priechodov
   ------------------
     1. tieňová mapa      hĺbka scény z pohľadu slnka
     2. hlavný priechod   PBR do plávajúcej vyrovnávacej pamäte s MSAA
     3. rozlíšenie MSAA   viacvzorkový buffer → textúra
     4. SSAO              z hĺbky a normál, polovičné rozlíšenie
     5. rozostrenie AO    dvojpriechodové, hranovo citlivé
     6. tónovanie         ACES, jemný bloom, vinetácia → na plátno

   Súradnice
   ---------
   Scéna používa x = dĺžka, y = šírka, z = výška. Hore je +Z. Rovnaké ako
   v `soltec-premium.js`, aby sa dali plochy prevziať bez prepočtu.
   ============================================================================ */

(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ MATEMATIKA */

  const mat4 = {
    identity() { return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); },

    /* Všeobecný zrezaný ihlan. Nie symetrický `perspective`, lebo doterajšia
       kamera vie posunúť stred obrazu (`ox`, `oy`) — model sa tým usádza do
       záberu vedľa panelu s voľbami. Symetrická matica by ten posun zahodila
       a model by pri otváraní panelu skákal. */
    frustum(l, r, b, t, n, f) {
      const m = new Float32Array(16);
      m[0] = 2 * n / (r - l);
      m[5] = 2 * n / (t - b);
      m[8] = (r + l) / (r - l);
      m[9] = (t + b) / (t - b);
      m[10] = -(f + n) / (f - n);
      m[11] = -1;
      m[14] = -2 * f * n / (f - n);
      return m;
    },

    ortho(l, r, b, t, n, f) {
      const m = mat4.identity();
      m[0] = 2 / (r - l);
      m[5] = 2 / (t - b);
      m[10] = -2 / (f - n);
      m[12] = -(r + l) / (r - l);
      m[13] = -(t + b) / (t - b);
      m[14] = -(f + n) / (f - n);
      return m;
    },

    lookAt(eye, at, up) {
      const z = vec3.norm(vec3.sub(eye, at));
      let x = vec3.cross(up, z);
      /* Keď kamera stúpne priamo nad model, `up` a pohľad splynú a vektorový
         súčin je nulový. Bez tejto poistky sa matica rozsype na NaN a scéna
         zmizne — stačí kolmý pohľad zhora, ktorý si používateľ vyrolovaním
         ľahko nastaví. */
      if (vec3.len(x) < 1e-6) x = vec3.cross([0, 1, 0], z);
      x = vec3.norm(x);
      const y = vec3.cross(z, x);
      return new Float32Array([
        x[0], y[0], z[0], 0,
        x[1], y[1], z[1], 0,
        x[2], y[2], z[2], 0,
        -vec3.dot(x, eye), -vec3.dot(y, eye), -vec3.dot(z, eye), 1
      ]);
    },

    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
        o[c * 4 + r] = s;
      }
      return o;
    }
  };

  const vec3 = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    norm(a) { const m = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / m, a[1] / m, a[2] / m]; }
  };

  /* --------------------------------------------------------------- MATERIÁLY */

  /* Kov a drsnosť pre každý druh povrchu v scéne. Čísla nie sú odhad: sú to
     bežné hodnoty pre tieto materiály vo fyzikálnom modeli a overili sa na
     zábere proti fotografii hotovej montáže.

       kov      0 = náter a plast, 1 = holý kov
       drsnosť  0 = zrkadlo, 1 = úplne matný povrch

     Prášková farba nie je holý kov: pod lakom je hliník, ale vidno lak.
     Preto nízky kov a stredná drsnosť — má sheen, nie zrkadlo. */
  /* `odraz` je oprava, bez ktorej by scéna vybledla. Farby v geometrii
     pochádzajú z doterajšieho vykresľovača, ktorý svetlo nepočítal — sú to
     teda farby už nasvietené, nie odrazivosť materiálu. Keby sa vo
     fyzikálnom modeli použili tak, ako sú, svetlo by sa započítalo druhý
     raz. Najviac to bolo vidieť na dlažbe: zadaná ako 0,72, hoci betón
     odráža okolo 0,35, a scéna z nej mala bielu podlahu bez tieňov.
     Čísla nižšie sú skutočné odrazivosti tých materiálov. */
  const MATERIALY = {
    /* Prášková farba je dielektrikum s jemne zrnitým povrchom, nie lesklý
       lak. Pri drsnosti 0,33 pribral tmavý antracit toľko odrazu oblohy, že
       z neho bola stredná sivá — výrobok pritom predáva práve tá tmavá.
       0,50 je hodnota, pri ktorej má profil stále lesklú hranu, ale plocha
       ostane taká tmavá, ako je v skutočnosti. */
    /* 0,42 nie je odhad. Doterajší vykresľovač násobil zadanú farbu
       súčiniteľom okolo 0,4 a až to bol vzhľad, ktorý si dizajnér schválil —
       zadaná farba teda nie je odrazivosť, ale hotový obraz. Keby sa použila
       tak, ako je, antracit na stĺpe vyjde o dve tretiny svetlejší. Odmerané
       na tom istom zábere oboma vykresľovačmi. */
    lak:      { kov: 0.02, drsnost: 0.53, odraz: 0.80 },
    /* Ten istý lak na dlhej zvislej ploche (lemovanie): matnejší, aby
       nezrkadlil opar oblohy ako závoj. */
    lakMat:   { kov: 0.00, drsnost: 0.86, odraz: 0.80 },
    /* Pozinkovaný plech podhľadu je zdola jediné, čo z konštrukcie vidno,
       a je celý v tieni. Odrazivosť je vyššia než u hliníka zámerne: zinok
       je svetlý a matný, hliník tmavší a zrkadlivý — kým mali obe rovnakú,
       vyšiel podhľad Koverty tmavý a hliníkový rám Soltecu zdola prepálený
       do biela. */
    zinok:    { kov: 0.72, drsnost: 0.40, odraz: 1.35 },  /* žiarový zinok */
    /* Podhľad Koverta má na pozinku matnú antikondenzačnú vrstvu. */
    zinokMat: { kov: 0.10, drsnost: 0.88, odraz: 1.05 },
    hlinik:   { kov: 0.88, drsnost: 0.28, odraz: 0.44 },  /* holý hliník, lemovanie */
    /* Sklo sa nesvieti ako plocha. Nemá takmer žiadne rozptýlené svetlo:
       čo naň dopadne, buď sa odrazí, alebo prejde. Kým sa počítalo ako
       biely plech s priehľadnosťou, vyzerala zasklená strecha ako doska
       z bieleho plastu. */
    sklo:     { kov: 0.00, drsnost: 0.04, odraz: 1.00, sklo: 1 },
    elox:     { kov: 0.23, drsnost: 0.48, odraz: 0.80 },
    panel:    { kov: 0.04, drsnost: 0.55, odraz: 0.68 },
    drevo:    { kov: 0.00, drsnost: 0.72, odraz: 0.62 },
    /* Tkanina ZIP rolety: nepriehľadná, s jemným leskom PVC povlaku
       vlákien. Pri drsnosti 0,92 a odraze 0,58 vyšla tmavšia než antracitový
       rám okolo nej a na obraze to bola čierna doska bez materiálu —
       skutočný screen je tmavosivý a v šikmom svetle sa jemne leskne. */
    latka:    { kov: 0.00, drsnost: 0.74, odraz: 0.92 },
    polykarb: { kov: 0.00, drsnost: 0.18, odraz: 1.00 },
    /* Odmerané: pri 0,66 mala podlaha jas 208 a pozadie 213 — na obraze
       splynuli a model vyzeral, akoby stál v prázdne. Podlaha musí byť
       zreteľne tmavšia než stena za ňou, inak nie je vidieť, na čom stavba
       stojí. To isté robí fotograf v štúdiu: podlahu dá tmavšiu než
       horizont. */
    dlazba:   { kov: 0.00, drsnost: 0.84, odraz: 0.62 },  /* betón na slnku */
    trava:    { kov: 0.00, drsnost: 0.95, odraz: 0.55 },
    auto:     { kov: 0.35, drsnost: 0.25, odraz: 0.95 },
    guma:     { kov: 0.00, drsnost: 0.88, odraz: 0.70 },
    zakladny: { kov: 0.04, drsnost: 0.50, odraz: 0.50 },
    /* Kulisy reálnej scény (dom, garáž). Nie sú výrobok — sú len okolie,
       podľa ktorého sa zákazník zorientuje. Omietka je matná a svetlá,
       okno je tmavé hladké sklo, ktoré odráža oblohu. */
    omietka:  { kov: 0.00, drsnost: 0.92, odraz: 0.86, omietka: 1 },
    /* Dvojsklo s tmavým interiérom za ním: odráža ako tmavé zrkadlo.
       Holý Fresnel skla (4 %) dal na fasáde čierne diery bez oblohy. */
    okno:     { kov: 0.72, drsnost: 0.05, odraz: 1.00 },
    /* Izba za oknom: svetlo do nej ide len oknom, takže cez sklo pôsobí
       šero. Odrazivosť je preto zámerne nízka — nahrádza tieň fasády,
       ktorý kulisy nevrhajú. */
    /* Okno fasády s izbou dopočítanou v shaderi (FS_HLAVNY, príznak 512). */
    oknoIzba: { kov: 0.00, drsnost: 0.05, odraz: 1.00, oknoIzba: 1 },
    brana:    { kov: 0.10, drsnost: 0.55, odraz: 0.80 },
    plot:     { kov: 0.00, drsnost: 0.92, odraz: 0.85, listie: 1 },
    listie:   { kov: 0.00, drsnost: 0.86, odraz: 0.85, listie: 1 },
    kmen:     { kov: 0.00, drsnost: 0.92, odraz: 0.75 },
    tien:     { kov: 0.00, drsnost: 1.00, odraz: 0.00 },
    karta:    { kov: 0.00, drsnost: 0.62, odraz: 0.85, karta: 1 },
    asfalt:   { kov: 0.00, drsnost: 0.90, odraz: 0.80 }
  };

  /* --------------------------------------------------------------- SHADERY */

  const HLAVICKA = `#version 300 es
precision highp float;
precision highp int;
`;

  /* Analytická obloha. Namiesto načítanej HDR mapy sa farba oblohy počíta
     priamo zo smeru — je to jedna funkcia, nepotrebuje ani bajt navyše a pre
     vonkajšiu scénu s jednou oblohou dá presne to, čo treba: jasný pás pri
     horizonte, tmavší zenit, slnko a odraz zeme zdola. */
  /* Tie isté čísla potrebuje shader aj procesor: shader na pozadie, procesor
     na rozptýlené svetlo, ktoré doň ide ako uniforma. Preto sú na jednom
     mieste a do shadera sa dosadia. */
  const NEBO = {
    zenitJasno:  [0.640, 0.668, 0.706],
    horizJasno:  [0.925, 0.938, 0.952],
    zenitZamrac: [0.700, 0.722, 0.752],
    horizZamrac: [0.900, 0.912, 0.926]
  };

  const OBLOHA = `
uniform vec3 uOdrazZeme;
uniform float uPozadie;
/* Reálna scéna: obloha z fotografie (Poly Haven, CC0) namiesto štúdia.
   Mapa je uložená ako x/(1+x) s gamou, teda tým istým vratným kódovaním,
   aké používa vyhladzovanie hrán — v obyčajnom JPG sa tak zmestí aj jas
   oblohy nad bielou. uProstredie = 0 je štúdio a vtedy sa nič z toho
   nepoužije. */
/* Štúdio sa prekladá bez reálnej scény: uProstredie je tam konštanta 0
   a prekladač celý kód scény vyhodí. Softvérové kreslenie (testy, slabé
   stroje bez GPU) by inak platilo za obe vetvy v každom pixeli. */
#ifdef PROSTREDIE
uniform float uProstredie;
#else
const float uProstredie = 0.0;
#endif
uniform sampler2D uOblohaMapa;
uniform float uOblohaOtoc;
/* Aká časť zvislej osi mapy je v textúre (1 = celá guľa, 0,5625 = horná
   pologuľa a kúsok pod horizont) a o koľko úrovní je mapa ostrejšia než
   pôvodná 2K — aby rozmazané odrazy ostali rozmazané rovnako. */
uniform float uOblohaV;
uniform float uOblohaLod;
uniform float uOblohaJas;
uniform vec3 uZemDalka;

/* Hodnotový šum 3D (0..1) pre zrno omietky. */
float hashO(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float sumOmietky(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hashO(i), hashO(i + vec3(1, 0, 0)), f.x), mix(hashO(i + vec3(0, 1, 0)), hashO(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hashO(i + vec3(0, 0, 1)), hashO(i + vec3(1, 0, 1)), f.x), mix(hashO(i + vec3(0, 1, 1)), hashO(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
vec3 oblohaZMapy(vec3 dir, float lod) {
  float u = atan(dir.y, dir.x) * 0.15915494 + 0.5 + uOblohaOtoc;
  float v = min(acos(clamp(dir.z, -1.0, 1.0)) * 0.31830989 / max(uOblohaV, 0.05), 1.0);
  vec3 e = textureLod(uOblohaMapa, vec2(u, v), lod + min(lod, uOblohaLod)).rgb;
  vec3 y = pow(clamp(e, 0.0, 0.9995), vec3(2.2));
  return y / (1.0 - y) * uOblohaJas;
}

/* Okolie reálnej scény v danom smere: nad horizontom obloha z mapy, pod
   ním vzdialená zem. Pri horizonte sa zem rozplynie do oparu oblohy — tak,
   ako to vidí fotoaparát. */
/* Výška obrysu korún nad horizontom (v radiánoch) pre daný azimut. Koruny
   sú oblúky rôznej šírky a výšky; prekrývajú sa a vyhráva vyššia. */
float korunyObzoru(float az, float hustota, float seed, float zaklad, float amp) {
  float u = az * hustota * 0.15915494 + seed;
  float i = floor(u), f = fract(u);
  float h = zaklad;
  for (int k = -1; k <= 1; k++) {
    float bunka = mod(i + float(k), hustota);   /* bez švu pri ±π */
    float r = fract(sin(bunka * 12.9898 + seed * 78.233) * 43758.5453);
    float x = (f - float(k) - 0.5) / (0.42 + 0.38 * r);
    float tvar = sqrt(max(1.0 - x * x, 0.0));
    h = max(h, zaklad + amp * (0.5 + 0.5 * r) * tvar);
  }
  return h;
}
/* Okolie pre odrazy: lacná verzia bez korún a kresby lúk. V odraze
   (navyše rozmazanom podľa drsnosti) ich nevidno, a počítala by sa pre
   každý pixel každej plochy — snímok bol potom dvakrát drahší. */
vec3 farbaProstredia(vec3 dir, float lod, float strop) {
  vec3 nebo = min(oblohaZMapy(vec3(dir.xy, max(dir.z, 0.015)), lod), vec3(strop));
  vec3 opar = oblohaZMapy(normalize(vec3(dir.xy, 0.03)), max(lod, 4.0));
  vec3 zem = mix(uZemDalka, opar * 0.78, exp(-max(-dir.z, 0.0) * 45.0) * 0.55);
  float az = atan(dir.y, dir.x);
  float hs = 0.034 + 0.016 * (sin(az * 7.0) + 0.6 * sin(az * 13.7 + 1.3) + 0.35 * sin(az * 31.0 + 2.1)
                             + 0.2 * sin(az * 67.0 + 0.4) + 0.25 * sin(az * 151.0 + 0.9)
                             + 0.15 * sin(az * 293.0 + 2.6)) / 2.55;
  vec3 stromy = mix(vec3(0.020, 0.036, 0.016), opar, 0.24);
  vec3 c = mix(zem, nebo, smoothstep(-0.006, 0.006, dir.z));
  return mix(c, stromy, (1.0 - smoothstep(hs - 0.003, hs + 0.003, dir.z)) * smoothstep(-0.010, 0.0, dir.z));
}

/* Len vzdialená zem (trávnik, ktorý sa stráca do diaľky): lúky s kresbou
   a opar. Bez oblohy a korún — tie sú nad horizontom, trávnik pod ním. */
vec3 farbaZemeDetail(vec3 dir, float stopaG) {
  vec3 opar = oblohaZMapy(normalize(vec3(dir.xy, 0.03)), 4.0);
  vec2 g = dir.xy / max(-dir.z, 0.004);
  float pole = sumOmietky(vec3(g * 0.035, 1.7)) * 0.65 + sumOmietky(vec3(g * 0.11, 4.2)) * 0.35;
  float detailZ = 1.0 - smoothstep(4.0, 16.0, stopaG);
  vec3 zemZaklad = uZemDalka * mix(vec3(1.0), mix(vec3(0.80, 0.85, 0.83), vec3(1.24, 1.15, 0.82), pole), detailZ);
  return mix(zemZaklad, opar * 0.78, exp(-max(-dir.z, 0.0) * 45.0) * 0.55);
}

/* Okolie tak, ako ho vidno priamo: pozadie a vzdialená zem. */
vec3 farbaProstrediaDetail(vec3 dir, float lod, float strop) {
  vec3 nebo = min(oblohaZMapy(vec3(dir.xy, max(dir.z, 0.015)), lod), vec3(strop));
  vec3 opar = oblohaZMapy(normalize(vec3(dir.xy, 0.03)), max(lod, 4.0));
  /* Derivácie sa berú mimo vetiev (v nerovnomernom vetvení nie sú
     definované). */
  vec2 g = dir.xy / max(-dir.z, 0.004);
  float stopaG = length(fwidth(g));
  float aa = max(fwidth(dir.z), 2e-4);
  /* Vzdialená zem nie je jednoliata zelená: sú to lúky a polia, miestami
     suššie a svetlejšie, miestami tmavšie. Bod na zemi sa odhadne z uhla
     pod horizontom (v násobkoch výšky oka) a kresba sa utlmí, kým by bola
     jemnejšia než pixel. */
  vec3 zemZaklad = uZemDalka;
  /* Len v páse pod horizontom. Pozadie sa kreslí cez celú obrazovku ešte
     pred geometriou a nižšie ho vždy prekryje trávnik — kresba sa tam
     rátala zbytočne a bola to väčšina ceny celého snímku. */
  if (dir.z < 0.0 && dir.z > -0.22) {
    float pole = sumOmietky(vec3(g * 0.035, 1.7)) * 0.65 + sumOmietky(vec3(g * 0.11, 4.2)) * 0.35;
    float detailZ = 1.0 - smoothstep(4.0, 16.0, stopaG);
    zemZaklad = uZemDalka * mix(vec3(1.0), mix(vec3(0.80, 0.85, 0.83), vec3(1.24, 1.15, 0.82), pole), detailZ);
  }
  /* Vzdialená zem sa k horizontu stráca v opare. */
  vec3 zem = mix(zemZaklad, opar * 0.78, exp(-max(-dir.z, 0.0) * 45.0) * 0.55);
  vec3 c = mix(zem, nebo, smoothstep(-0.006, 0.006, dir.z));
  /* Dve vrstvy korún namiesto jednej hladkej vlnovky — tá pôsobila ako
     plochá silueta kopcov. Zadná vrstva: husté malé koruny ďaleko v opare.
     Predná: skupiny väčších stromov s medzerami, tmavšie a sýtejšie.
     Koruna je oblúk; vrch je na svetle svetlejší, spodok v tieni, a cez
     korunu ide jemná kresba listov. Okraj sa vyhladí podľa veľkosti pixela.
     Počíta sa len v úzkom páse pri obzore, kde koruny môžu byť. */
  if (dir.z > -0.012 && dir.z < 0.07) {
    float az = atan(dir.y, dir.x);
    /* Zadná vrstva: základňa sa pomaly vlní (terén, rôzne vzdialené rady),
       na nej väčšie koruny a cez ne drobné — obrys tak nie je pravidelný. */
    float zakl = 0.013 + 0.005 * (sin(az * 5.0 + 0.3) * 0.6 + sin(az * 11.7 + 2.0) * 0.4);
    float h1 = max(korunyObzoru(az, 230.0, 3.7, zakl, 0.013),
                   korunyObzoru(az, 610.0, 8.1, zakl + 0.003, 0.0075));
    float skupina = smoothstep(0.42, 0.62, 0.5 + 0.30 * sin(az * 3.0 + 1.1) + 0.20 * sin(az * 7.3 + 0.4));
    float h2 = mix(zakl - 0.004, max(korunyObzoru(az, 95.0, 11.3, zakl, 0.026),
                                     korunyObzoru(az, 300.0, 2.9, zakl + 0.006, 0.012)), skupina);
    float kresba = sumOmietky(vec3(az * 140.0, dir.z * 900.0, 0.0)) * 0.6 + sumOmietky(vec3(az * 420.0, dir.z * 2600.0, 5.0)) * 0.4;
    float t1 = clamp(dir.z / max(h1, 1e-3), 0.0, 1.0), t2 = clamp(dir.z / max(h2, 1e-3), 0.0, 1.0);
    vec3 zadne = mix(vec3(0.022, 0.040, 0.020), opar, 0.34) * mix(0.80, 1.10, t1) * (0.90 + 0.20 * kresba);
    vec3 predne = mix(vec3(0.018, 0.034, 0.014), opar, 0.20) * mix(0.70, 1.22, t2) * (0.86 + 0.28 * kresba);
    float pod = smoothstep(-0.010, 0.0, dir.z);
    c = mix(c, zadne, (1.0 - smoothstep(h1 - aa, h1 + aa, dir.z)) * pod);
    c = mix(c, predne, (1.0 - smoothstep(h2 - aa, h2 + aa, dir.z)) * pod);
  }
  return c;
}

vec3 farbaOblohy(vec3 dir, vec3 slnko, float zamracene) {
  /* Lacná verzia — farbaOblohy sa volá aj v odrazoch na každej ploche
     a podmienený výraz sa často vyhodnotí v oboch vetvách. Pozadie si
     podrobnú verziu volá samo (FS_POZADIE). */
  if (uProstredie > 0.5) return farbaProstredia(dir, 0.0, uPozadie > 0.5 ? 1e4 : 40.0);
  float h = clamp(dir.z * 0.5 + 0.5, 0.0, 1.0);

  /* Zenit, horizont a zem. Pri zamračení sa obloha zbaví modrej a celá
     sa vyrovná do svietivej bielej — to je to, čo robí mäkké svetlo. */
  /* Toto nie je obloha z pohľadnice. Konfigurátor nepredáva počasie, ale
     výrobok: sýto modré pozadie mu ukradne pozornosť a tieň naň hodí modrú,
     ktorú zákazník na svojom dvore neuvidí. Je to štúdiové prostredie —
     chladnejšie hore, svetlejšie pri horizonte, takmer bez sýtosti. Hliník
     z neho dostane presne ten prechod, po ktorom vyzerá ako kov. */
  /* Pozadie je stena štúdia, nie obloha. Fotograf ju svieti tak, aby bola
     takmer biela s jemným prechodom — výrobok potom na nej stojí a nič
     mu neuberá pozornosť. Kým mal zenit hodnotu skutočnej oblohy, vyšla
     stena o tridsať jasových stupňov tmavšia než na doterajšom zábere a
     celý obraz pôsobil zašedene. */
  vec3 zenitJasno   = vec3(${NEBO.zenitJasno});
  vec3 horizJasno   = vec3(${NEBO.horizJasno});
  vec3 zenitZamrac  = vec3(${NEBO.zenitZamrac});
  vec3 horizZamrac  = vec3(${NEBO.horizZamrac});

  vec3 zenit  = mix(zenitJasno,  zenitZamrac,  zamracene);
  vec3 horiz  = mix(horizJasno,  horizZamrac,  zamracene);

  /* Prechod nie je lineárny: pás pri horizonte je úzky a rýchlo prejde do
     zenitu, presne ako na fotografii. */
  float t = pow(clamp(dir.z, 0.0, 1.0), 0.42);
  vec3 c = mix(horiz, zenit, t);

  /* Pod horizontom je zem. Jej odrazené svetlo je to, čo zospodu zosvetlí
     podhľad strechy — a nie je to konštanta: dlažba na poludňajšom slnku
     odrazí niekoľkonásobne viac než tá istá dlažba pod mrakmi. Hodnota sa
     preto počíta z odrazivosti podkladu a zo sily slnka a prichádza sem
     hotová. Bez nej ostal celý spodok konštrukcie tmavý a drobné kotvenia
     na ňom vyskočili ako svetlé bodky. */
  /* Pod horizontom je zem. Do obrazu ide ako svetlá stena štúdia, do
     zrkadlenia ako skutočná dlažba — a to nie je to isté: keď sa svetlé
     pozadie premietlo aj do odrazov, tmavý antracit na stĺpe vyšiel o dve
     tretiny svetlejší, než v skutočnosti je. Prepínač uPozadie rozhodne,
     ktorá z dvoch úloh sa práve počíta. */
  vec3 zem = mix(uOdrazZeme, vec3(1.02, 1.015, 1.000), uPozadie * 0.72);
  c = mix(zem, c, smoothstep(-0.055, 0.035, dir.z));

  /* Slnečný kotúč a jeho halo. Pri zamračení sa kotúč stratí a ostane len
     svetlejšie miesto na oblohe. */
  float ds = max(dot(dir, slnko), 0.0);
  float kotuc = smoothstep(0.9993, 0.99975, ds) * (1.0 - zamracene) * 42.0;
  float halo  = pow(ds, mix(320.0, 22.0, zamracene)) * mix(2.4, 0.55, zamracene);
  float zar   = pow(ds, mix(7.0, 3.0, zamracene)) * mix(0.14, 0.10, zamracene);
  c += vec3(1.0, 0.958, 0.882) * (kotuc + halo + zar);

  return c;
}

/* Rozptýlené svetlo z oblohy pre danú normálu. Presný integrál cez pologuľu
   by potreboval mapu; toto je jeho lacná a v tejto scéne nerozoznateľná
   náhrada: priemer oblohy nad normálou a zeme pod ňou, vážený tým, koľko
   pologule normála vidí. */
/* Tri smery oblohy — hore, do boku a dole — sa v jednom snímku nemenia,
   tak sa počítajú raz na procesore a prídu ako uniformy. Ušetrí to tri
   vyhodnotenia oblohy na každý pixel; a keďže ich má fragment ďalšie tri
   (odraz, závoj, zánik podkladu), je to polovica celej práce shadera.
   Obloha je navyše okolo zvislej osi rovnaká, takže na smere do boku
   nezáleží — jediné, čo tam záviselo od azimutu, bol slnečný kotúč, ktorý
   do rozptýleného svetla aj tak nepatrí. */
uniform vec3 uOzarHore;
uniform vec3 uOzarBok;
uniform vec3 uOzarDole;

vec3 ozarenie(vec3 n, vec3 slnko, float zamracene) {
  vec3 hore = uOzarHore;
  vec3 bok  = uOzarBok;
  vec3 dole = uOzarDole;
  float k = n.z * 0.5 + 0.5;
  vec3 c = mix(dole, hore, k * k);
  c = mix(c, bok, 0.40);
  /* Jas oblohy v jednom smere nie je ožiarenie plochy. Integrál cez pologuľu
     dá zlomok z neho — bez tohto delenia je obloha silnejšia než poludňajšie
     slnko a scéna je celá modrá bez tieňov. */
  /* Obloha nie je rovnomerná kupola. Pri 0,74 dostával tmavý antracit toľko
     rozptýleného svetla, že z neho bola stredná sivá — a práve tá tmavá je
     to, čo výrobok predáva. Nižšia hodnota prehĺbi tiene aj tmavé materiály;
     stratené svetlo sa vracia v slnku, takže osvetlené plochy ostanú rovnako
     jasné a obraz dostane kontrast. */
  c *= 0.70;
  /* Tieň vonku nie je modrý tak, ako je modrá obloha: než svetlo dopadne,
     odrazí sa od zeme, od steny, od auta. Každý odraz uberie sýtosť. Toto
     je jeden krok toho premiešania — bez neho vyzerá tieň ako fotomontáž. */
  float seda = dot(c, vec3(0.2126, 0.7152, 0.0722));
  return mix(c, vec3(seda), 0.30);
}
`;

  /* Vratné kódovanie farby pre vyhladzovanie hrán.

     Štvornásobné MSAA zlučuje vzorky pixela priemerom — a doteraz ho robilo
     v lineárnom svetle ešte pred filmovou krivkou. Pre tmavý profil na
     svetlom pozadí je to zlé miesto: pixel, ktorý profil pokrýva zo štvrtiny,
     vyjde po krivke takmer taký svetlý ako pozadie, zo štyroch úrovní
     prechodu ostanú na obrazovke dve a hrana stĺpa aj rámu sa láme do
     schodov. To isté so slnečným odleskom na hrane: jedna presvetlená vzorka
     prebije tri tmavé a z hrany je svetlá bodka.

     Konštrukcia sa preto zapíše zakódovaná krivkou blízkou tomu, ako farbu
     vníma oko (x/(1+x), potom gama), zlúčenie prebehne v nej a hneď potom sa
     farba presne dekóduje späť. Plocha, na ktorej je v pixeli všade to isté,
     vyjde bit po bite rovnaká — mení sa len to, ako sa zmiešajú hrany. Je to
     ten istý postup, akým hrany zlučujú herné enginy s HDR. */
  const KODOVANIE = `
vec3 zakoduj(vec3 c) {
  c = max(c, vec3(0.0));
  return pow(c / (1.0 + c), vec3(1.0 / 2.2));
}
vec3 odkoduj(vec3 u) {
  vec3 y = pow(clamp(u, 0.0, 0.9995), vec3(2.2));
  return y / (1.0 - y);
}
`;

  /* Fyzikálne tieňovanie. GGX pre zrkadlovú zložku, Lambert pre rozptýlenú,
     Smithova viditeľnosť a Schlickov Fresnel. Je to ten istý model, ktorý
     používajú Blender, Unreal aj každý poriadny konfigurátor — preto to
     vyzerá ako materiál, nie ako farba. */
  const PBR = `
const float PI = 3.14159265359;

float rozdelenieGGX(float ndh, float a) {
  float a2 = a * a;
  float d = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(PI * d * d, 1e-7);
}

float viditelnostSmith(float ndv, float ndl, float a) {
  float a2 = a * a;
  float v = ndl * sqrt(ndv * ndv * (1.0 - a2) + a2);
  float l = ndv * sqrt(ndl * ndl * (1.0 - a2) + a2);
  return 0.5 / max(v + l, 1e-6);
}

vec3 fresnel(vec3 f0, float u) {
  float f = pow(1.0 - u, 5.0);
  return f0 + (vec3(1.0) - f0) * f;
}

/* Analytická aproximácia environmentálneho BRDF (Karis). Nahrádza načítanú
   LUT textúru — rozdiel je pod hranicou viditeľnosti a ušetrí to jednu
   textúru aj jedno sťahovanie. */
vec3 envBRDF(vec3 f0, float drsnost, float ndv) {
  const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022);
  const vec4 c1 = vec4( 1.0,  0.0425,  1.040, -0.040);
  vec4 r = drsnost * c0 + c1;
  float a004 = min(r.x * r.x, exp2(-9.28 * ndv)) * r.x + r.y;
  vec2 ab = vec2(-1.04, 1.04) * a004 + r.zw;
  return f0 * ab.x + ab.y;
}
`;

  const VS_HLAVNY = HLAVICKA + `
layout(location = 0) in vec3 aPoz;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aFarba;
layout(location = 3) in vec4 aParam;   /* kov, drsnosť, priehľadnosť, príznak */
layout(location = 4) in float aPoradie; /* náskok v hĺbke, ktorý si pýta geometria */
layout(location = 5) in vec2 aUV;       /* len kulisy s textúrou (listy) */

uniform mat4 uPohladProjekcia;
uniform mat4 uSlnkoMatica;
uniform vec3 uSlnko;
uniform float uPosunPoNormale;
uniform float uKrokPoradia;

out vec3 vPoz;
out vec3 vNorm;
out vec3 vFarba;
flat out vec4 vParam;
out vec4 vTien;
out vec2 vUV;

void main() {
  vUV = aUV;
  vec3 poz = aPoz;
  vPoz = poz;
  vNorm = aNorm;
  vFarba = aFarba;
  vParam = aParam;
  /* Posun po normále namiesto posunu v hĺbke. Hĺbkový posun treba
     nastaviť podľa sklonu plochy a rozsahu scény a vždy je buď malý (akné)
     alebo veľký (tieň odlepený od predmetu). Posun o niekoľko svetových
     texelov tieňovej mapy von z plochy tento kompromis nemá: je v tých
     istých jednotkách, v akých vzniká chyba. */
  /* Pri kolmom dopade netreba odlepiť tieň päty od zeme.
     Plný odstup potrebujú až plochy pri skoro rovnobežnom svetle. */
  float sklon = 1.0 - abs(dot(aNorm, uSlnko));
  vTien = uSlnkoMatica * vec4(poz + aNorm * uPosunPoNormale * mix(0.32, 1.0, sklon), 1.0);
  gl_Position = uPohladProjekcia * vec4(poz, 1.0);
  /* Detail, ktorý si geometria pýta navrch, dostane nepatrný náskok. Je to
     to isté, čo robil doterajší maliar poradím kreslenia — len vyjadrené
     tak, aby tomu rozumel hĺbkový test. */
  if (aPoradie != 0.0) gl_Position.z -= uKrokPoradia * aPoradie * gl_Position.w;

}
`;

  const FS_HLAVNY = HLAVICKA + OBLOHA + PBR + KODOVANIE + `
in vec3 vPoz;
in vec3 vNorm;
in vec3 vFarba;
flat in vec4 vParam;
in vec4 vTien;
in vec2 vUV;

uniform vec3 uOko;
uniform vec3 uSlnko;
uniform vec3 uSvetloSlnka;
uniform float uZamracene;
uniform sampler2D uTienMapa;
#ifdef PROSTREDIE
/* Strecha ako obdĺžnik (spodok vo výške uStrechaZ.x) a koľko z neho je
   naozaj plné (uStrechaZ.y: plech 1, lamely podľa medzier, sklo takmer 0).
   Koľko oblohy bodu zakrýva, sa počíta presne Lambertovým vzorcom pre
   mnohouholník — hladko, bez šumu a bez ďalšieho priechodu. */
uniform vec4 uStrecha;     /* x0, y0, x1, y1 */
uniform vec2 uStrechaZ;    /* výška spodku, krytie 0..1 */
float zakrytieStrechou(vec3 p, vec3 n) {
  if (uStrechaZ.y < 0.01 || p.z > uStrechaZ.x - 15.0) return 0.0;
  vec3 v[4];
  v[0] = vec3(uStrecha.x, uStrecha.y, uStrechaZ.x) - p;
  v[1] = vec3(uStrecha.z, uStrecha.y, uStrechaZ.x) - p;
  v[2] = vec3(uStrecha.z, uStrecha.w, uStrechaZ.x) - p;
  v[3] = vec3(uStrecha.x, uStrecha.w, uStrechaZ.x) - p;
  /* Orezanie rovinou plochy: čo je za ňou, plocha nevidí. */
  vec3 c[5];
  int m = 0;
  for (int i = 0; i < 4; i++) {
    vec3 a = v[i], b = v[(i + 1) & 3];
    float da = dot(n, a), db = dot(n, b);
    if (da >= 0.0) { c[m] = a; m++; }
    if ((da >= 0.0) != (db >= 0.0) && m < 5) { c[m] = a + (b - a) * (da / (da - db)); m++; }
  }
  if (m < 3) return 0.0;
  float sucet = 0.0;
  for (int i = 0; i < 5; i++) {
    if (i >= m) break;
    vec3 a = normalize(c[i]), b = normalize(c[i + 1 < m ? i + 1 : 0]);
    vec3 kr = cross(a, b);
    float dl = length(kr);
    if (dl > 1e-6) sucet += acos(clamp(dot(a, b), -1.0, 1.0)) * dot(kr / dl, n);
  }
  return clamp(abs(sucet) * 0.15915494, 0.0, 1.0) * uStrechaZ.y;
}
#endif
/* Tá istá tieňová mapa, ale čítaná porovnávacím vzorkovačom s lineárnym
   filtrom: každé čítanie vráti podiel osvetlenia zo štyroch susedných
   texelov, nie tvrdé áno/nie. Okraj tieňa je preto hladký už pri ôsmich
   vzorkách a pri otáčaní nezrní. */
uniform highp sampler2DShadow uTienPorov;
uniform vec2 uTienKrok;
uniform int uTienVzoriek;
uniform bool uPohyb;
uniform float uSnimok;     /* poradie vzorky doostrenia, mení šum tieňa */
uniform float uOrezavat;
uniform vec3 uStred;
uniform float uDosah;
/* Steny, za ktorými je kamera (vnútorná normála +x, -x, +y, -y): 1 = skryť. */
uniform vec4 uSkryStenu;
uniform int uLadenie;   /* 0 hotový obraz, 1 tieň, 2 NdotL, 3 normála, 4 albedo */
uniform float uPodkladDetail;
uniform float uPodkladSkryt;
uniform float uKodovat;   /* 1 = nepriehľadná konštrukcia, zapisuje sa zakódovaná */
uniform sampler2D uTrava;
uniform vec4 uDlazba;      /* spevnená plocha reálnej scény: x0, y0, x1, y1 v mm */
uniform float uTravaJas;
uniform sampler2D uTrava2;
uniform sampler2D uTravaN;
uniform sampler2D uListy;
uniform sampler2D uDlazbaTex;
uniform sampler2D uDlazbaN;
uniform float uPolomerStavby;

layout(location = 0) out vec4 oFarba;
layout(location = 1) out vec4 oNormHlbka;

/* Poissonov kotúč na mäkký okraj tieňa. Šestnásť vzoriek pootočených podľa
   pozície na obrazovke — bez otáčania by na okraji tieňa boli viditeľné
   pásy, s ním je tam jemný šum, ktorý oko číta ako mäkký prechod. */
const vec2 KOTUC[16] = vec2[16](
  vec2(-0.94201624, -0.39906216), vec2( 0.94558609, -0.76890725),
  vec2(-0.09418410, -0.92938870), vec2( 0.34495938,  0.29387760),
  vec2(-0.91588581,  0.45771432), vec2(-0.81544232, -0.87912464),
  vec2(-0.38277543,  0.27676845), vec2( 0.97484398,  0.75648379),
  vec2( 0.44323325, -0.97511554), vec2( 0.53742981, -0.47373420),
  vec2(-0.26496911, -0.41893023), vec2( 0.79197514,  0.19090188),
  vec2(-0.24188840,  0.99706507), vec2(-0.81409955,  0.91437590),
  vec2( 0.19984126,  0.78641367), vec2( 0.14383161, -0.14100790)
);

float sum(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

/* Ladenie: rozdiel medzi hĺbkou plochy a hĺbkou v tieňovej mape. Nula
   znamená, že plocha je presne tá, ktorú slnko vidí; kladné číslo, že je
   za niečím. Bez tohto pohľadu sa akné v tieni hľadá naslepo. */
float rozdielHlbky() {
  vec3 s = vTien.xyz / vTien.w;
  s = s * 0.5 + 0.5;
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) return -1.0;
  return s.z - texture(uTienMapa, s.xy).r;
}

/* Mäkkosť okraja nie je konštanta. Tieň päty stĺpa je ostrý, tieň strechy
   na zemi o dva a pol metra nižšie je rozmazaný — a práve ten rozdiel
   prezradí, že sa scéna deje v priestore. Postup je dvojkrokový: najprv sa
   niekoľkými vzorkami nájde, ako ďaleko pred plochou stojí to, čo ju tieni,
   a z tej vzdialenosti sa určí polomer rozostrenia. */
float vTieni(vec3 n) {
  vec3 s = vTien.xyz / vTien.w;
  if (s.z > 1.0) return 1.0;
  s = s * 0.5 + 0.5;
  if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) return 1.0;

  /* Hlavný posun spravil vrcholový shader po normále. Tu ostáva len
     drobnosť proti zaokrúhľovaniu v 24-bitovej hĺbke. */
  float posun = 0.00008;

  /* Na rovnej ploche majú susedné pixely ten istý kotúč. Pootočíme ho
     až pri ďalšej vzorke v pokoji, aby sa na plechu neobjavila šachovnica. */
  float uhol = uPohyb ? 0.0 : uSnimok * 2.39996323;
  float c = cos(uhol), si = sin(uhol);
  mat2 rot = mat2(c, -si, si, c);

  /* Hľadanie tieniaceho telesa. Päť vzoriek v malom okolí stačí: potrebujeme
     len priemernú hĺbku toho, čo je pred nami, nie jeho tvar.

     Pri pomalom otáčaní na slabom stroji sa ušetrí päť čítaní;
     mäkkosť vtedy určí stály polomer. */
  if (uTienVzoriek <= 2) return texture(uTienPorov, vec3(s.xy, s.z - posun));
  float blokHlbka = 0.0; float blokPocet = 0.0;
  bool lacny = uPohyb && uTienVzoriek <= 8;
  if (!lacny) for (int i = 0; i < 5; i++) {
    vec2 o = rot * KOTUC[i * 3] * uTienKrok * 3.2;
    float d = texture(uTienMapa, s.xy + o).r;
    if (d < s.z - posun) { blokHlbka += d; blokPocet += 1.0; }
  }
  /* Medzi piatimi bodmi môže zostať tenká lamela. Stredové
     porovnanie s bilineárnym filtrom ju zachytí aj pri malom posune. */
  if (!lacny && blokPocet < 0.5) return texture(uTienPorov, vec3(s.xy, s.z - posun));
  blokHlbka = lacny ? s.z - 0.004 : blokHlbka / blokPocet;

  /* Polomer rastie so vzdialenosťou medzi plochou a tým, čo ju tieni.
     Konštanta zodpovedá uhlovej veľkosti slnka (pol stupňa) prepočítanej na
     túto scénu — preto tieň stĺpa pri päte drží tvar a tieň strechy sa
     na zemi rozplýva. */
  float rozostup = clamp((s.z - blokHlbka) * 42.0, 0.0, 1.0);
  vec2 krok = uTienKrok * mix(1.2, 8.0, rozostup);

  /* Počet vzoriek sa mení podľa toho, či sa model práve otáča. V pohybe
     oko mäkkosť okraja nestihne prečítať a osem vzoriek je polovičná cena;
     po zastavení sa dokreslí plných šestnásť. */
  float suma = 0.0;
  int pocet = uTienVzoriek;
  for (int i = 0; i < 16; i++) {
    if (i >= pocet) break;
    vec2 o = rot * KOTUC[i] * krok;
    suma += texture(uTienPorov, vec3(s.xy + o, s.z - posun));
  }
  return suma / float(pocet);
}

void main() {
  /* Dve normály, nie jedna.

     nGeo je skutočná normála plochy tak, ako ju má geometria; n je tá
     istá normála otočená k oku, keď sa naň plocha pozerá chrbtom — v scéne
     je veľa jednostranných plechov hrúbky pol milimetra a bez otočenia by sa
     podhľad strechy pri pohľade zdola prepadol do čierna.

     Rozdelené musia byť preto, že otočená normála smie svietiť len z oblohy.
     Keď sa použila aj na priame slnko, slnko „presvitalo" cez strechu na
     podhľad — a keďže tieňová mapa mu v tom čiastočne bránila, vznikla na
     podhľade bodkovaná mriežka. Priame svetlo preto počíta s tým, ako plocha
     naozaj stojí; rozptýlené z oblohy s tým, ktorú stranu vidíme. */
  vec3 nGeo = normalize(vNorm);
  vec3 v = normalize(uOko - vPoz);

  /* Jednostranná plocha sa odzadu nekreslí vôbec.

     Plechy v tejto scéne majú nulovú hrúbku: horná a spodná strana ležia na
     tej istej rovine. Keď sa kreslia obe, hĺbkový test medzi nimi rozhoduje
     pixel po pixeli a z podhľadu je bodkovaná mriežka — raz vyhrá spodok,
     raz vrch, a ten druhý dostane slnko, ktoré by cez strechu nikdy
     neprešlo. Orezanie tu, vo fragmente, je presné a nezávisí od kamery,
     takže geometria môže ostať na karte bez prestavby. */
  /* Príznaky sú bity, nie čísla: 1 podklad, 2 jednostranná plocha, 4 sklo. */
  int priznakyBit = int(vParam.w + 0.5);
  bool jeSklo = (priznakyBit & 4) != 0;
  bool jeListie = uProstredie > 0.5 && (priznakyBit & 16) != 0;
  /* Karta s listami: štvorec s textúrou vetvičky, priehľadné miesta sa
     vyrežú. Takto robia zeleň hry aj offline renderery pri stromoch
     v pozadí — tisíce listov za cenu pár stoviek trojuholníkov. */
  bool jeKarta = uProstredie > 0.5 && (priznakyBit & 32) != 0;
#ifdef PROSTREDIE
  /* Kulisy nesmú zakryť výrobok ani sa ocitnúť v kamere.
     Čo stojí medzi okom a stavbou (v kuželi okolo osi pohľadu) alebo
     je bližšie než pár metrov od oka, sa rozplynie rastrom — ako v hrách,
     keď sa kamera otočí za strom. Raster sa každý snímok posúva, takže ho
     časové vyhladzovanie zloží do plynulej priehľadnosti. Dom ani strom
     tak pri otáčaní neprebliknú a kamera nikdy neskončí v listoch. */
  /* Kamera pod zemou (pohľad na spodok strechy): okolie aj tiene
     kríkov na tráve (1024) sa nekreslia spolu so zemou. */
  /* Dom (65536) ostáva: prístrešok je k nemu pripevnený a bez neho visel
     pri pohľade zdola vo vzduchu (pokyn majiteľa 19. 12. 2026). */
  if ((priznakyBit & (64 | 1024)) != 0 && (priznakyBit & 65536) == 0 && uPodkladSkryt > 0.5) discard;
  if ((priznakyBit & 64) != 0) {
    /* Poistka: kulisa tesne pri oku sa rozplynie, aby kamera nikdy
       neskončila v listoch alebo v stene. Rozmiestnenie scény to má
       zabrániť samo (stromy stoja za polomerom obletu). */
    float blizko = 1.0 - smoothstep(1200.0, 2600.0, length(vPoz - uOko));
    float prah = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 5.588238 * uSnimok, vec2(0.06711056, 0.00583715))));
    if (blizko > 0.02 && blizko * 1.02 > prah) discard;
  }
  /* Stena, na ktorú je stavba pripevnená: keď kamera prejde za ňu,
     zmizne celá naraz, aby nezakryla výrobok. Vnútornú normálu steny nesie
     uv. O skrytí rozhodne procesor raz na snímok, s hysterézou (pozri
     uSkryStenu v kresli). Doteraz sa rozplývala rastrom, ktorý sa každý
     snímok posúval — pri otáčaní stena blikala a za kamerou sa ťahala,
     a spodný kúsok (sokel), ktorý ostal, vyzeral ako otvorené koryto. */
  if ((priznakyBit & 128) != 0) {
    float skry = vUV.x > 0.5 ? uSkryStenu.x : (vUV.x < -0.5 ? uSkryStenu.y
      : (vUV.y > 0.5 ? uSkryStenu.z : uSkryStenu.w));
    if (skry > 0.5) discard;
  }
#endif
  vec4 karta = vec4(1.0);
  float pokrytie = 1.0;
  if (jeKarta) {
    karta = texture(uListy, vUV);
    float hr = max(fwidth(karta.a), 1e-3);
    pokrytie = clamp((karta.a - 0.5) / hr + 0.5, 0.0, 1.0);
    if (pokrytie <= 0.0) discard;
  }
  /* Jednostranná plocha sa odzadu nekreslí — tak, ako to robila aj doterajšia
     geometria. Ostatné sa kreslia z oboch strán; po rozostúpení o hrúbku
     plechu si už neprekážajú. */
  if (uOrezavat > 0.5 && (priznakyBit & 2) != 0 && dot(nGeo, v) < 0.0) discard;

  vec3 n = dot(nGeo, v) < 0.0 ? -nGeo : nGeo;

  float kov = vParam.x;
  float drsnost = clamp(vParam.y, 0.035, 1.0);

  /* Podklad nie je jednofarebná doska. Bez povrchu je to najväčšia plocha
     v zábere a práve ona prezradí, že ide o render. Škáry dlažby, zrnitosť
     a mierna zmena drsnosti stačia — ostatné dorobí svetlo. */
  vec3 podkladFarba = vFarba;
  vec2 podkladLad = vec2(0.0);
  float priehladnostSkla = -1.0;
  bool jePodklad = (priznakyBit & 1) != 0;
  /* Pod horizontom sa podklad nekreslí: kamera je vtedy pod rovinou zeme a
     dlažba, stokrát väčšia než stavba, by vyplnila celý záber. Rieši sa to
     tu, nie vynechaním z geometrie — inak by sa pri každom prechode cez
     horizont musela sieť prestavať a otáčanie by sa zaseklo. */
  if (jePodklad && uPodkladSkryt > 0.5) discard;
#ifdef PROSTREDIE
  /* Smer k bodu zeme a veľkosť jeho stopy — mimo vetiev, kde sú derivácie
     definované. Potrebuje ich vzdialená zem (farbaZemeDetail). */
  vec3 smerD = normalize(vPoz - uOko);
  float stopaD = length(fwidth(smerD.xy / max(-smerD.z, 0.004)));
  /* Derivácie polohy pre lístie na jadre kríka (nižšie, vo vetve). */
  vec3 dPozX = dFdx(vPoz), dPozY = dFdy(vPoz);
  /* Trávnik za koncom zániku je celý nahradený vzdialenou zemou —
     osvetlenie, textúry ani tieň sa preň nemusia počítať. Výsledok je ten
     istý, len bez práce: pri nízkom pohľade je to tretina obrazu. */
  if (jePodklad && uProstredie > 0.5 && length(vPoz.xy - uStred.xy) / max(1.0, uDosah) > 4.2) {
    vec3 dalka0 = farbaZemeDetail(smerD, stopaD);
    oFarba = vec4(uKodovat > 0.5 ? zakoduj(dalka0) : dalka0, 1.0);
    oNormHlbka = vec4(0.5, 0.5, 1.0, 0.75);
    return;
  }
  /* Okno fasády: izba za sklom dopočítaná lúčom (interior mapping).
     Lokálne osi okna: x pozdĺž fasády (svet x), y hore (svet z), z do domu
     (svet −y). Lúč od oka cez bod skla sa pretne so škatuľou izby; čo
     zasiahne prvé — záclonu, zadnú stenu, bok, podlahu, strop —, to je
     farba. Na to sa podľa Fresnela položí odraz oblohy a slnka. */
  if ((priznakyBit & 512) != 0) {
    float sirkaO = floor(vUV.x) * 10.0;
    float uO = clamp((fract(vUV.x) - 0.001) / 0.998, 0.0, 1.0);
    float kodV = floor(vUV.y);
    bool parapet = mod(kodV, 2.0) > 0.5;
    float vyskaO = floor(kodV * 0.5) * 20.0;
    float vO = clamp((fract(vUV.y) - 0.001) / 0.998, 0.0, 1.0);
    vec3 dS = normalize(vPoz - uOko);
    vec3 dO = vec3(dS.x, dS.z, max(-dS.y, 1e-3));
    vec3 pO = vec3(uO * sirkaO, vO * vyskaO, 0.0);
    float hlbkaIzby = 3400.0;
    float podlaha = parapet ? -970.0 : -30.0;
    float strop = max(vyskaO + 420.0, podlaha + 2650.0);
    /* Každé okno má trocha inú izbu: šírka záclon a tón stien podľa
       polohy okna (ľavý okraj skla v svete je pre okno stály). */
    float idO = fract(sin(floor((vPoz.x - pO.x) / 10.0) * 12.9898 + vyskaO * 0.0137) * 43758.5453);
    float tz = hlbkaIzby / dO.z;
    float tx = dO.x > 0.0 ? (sirkaO + 1400.0 - pO.x) / max(dO.x, 1e-5) : (-1400.0 - pO.x) / min(dO.x, -1e-5);
    float ty = dO.y > 0.0 ? (strop - pO.y) / max(dO.y, 1e-5) : (podlaha - pO.y) / min(dO.y, -1e-5);
    float tI = min(tz, min(tx, ty));
    vec3 hI = pO + dO * tI;
    float vzad = clamp(hI.z / hlbkaIzby, 0.0, 1.0);
    vec3 izba;
    if (tI == tz) izba = mix(vec3(0.62, 0.58, 0.52), vec3(0.58, 0.60, 0.62), idO);
    else if (tI == ty && dO.y < 0.0) {
      /* Parkety: dosky 18 cm široké, 1,2 m dlhé, spoje posunuté; každá
         doska o odtieň iná. */
      float pas = floor(hI.x / 180.0);
      float posun = fract(sin(pas * 7.13) * 4375.85) * 1200.0;
      float doska = floor((hI.z + posun) / 1200.0);
      float ton = 0.78 + 0.34 * fract(sin(pas * 12.97 + doska * 3.31) * 4375.85);
      izba = vec3(0.30, 0.20, 0.12) * ton;
    }
    else if (tI == ty) izba = vec3(0.72, 0.71, 0.68);
    else izba = mix(vec3(0.56, 0.53, 0.48), vec3(0.52, 0.54, 0.56), idO);
    /* Svetlo prichádza oknom: pri okne je izba svetlejšia, vzadu šerá. */
    izba *= mix(1.0, 0.55, vzad) * 0.20;
    /* Záclony 14 cm za sklom po oboch krajoch, zvlnené do záhybov. */
    vec3 hZ = pO + dO * (140.0 / dO.z);
    float sirkaZ = min(700.0, sirkaO * (0.18 + 0.12 * idO));
    if ((hZ.x < sirkaZ || hZ.x > sirkaO - sirkaZ) && hZ.y > 30.0 && hZ.y < vyskaO) {
      float okraj = hZ.x < sirkaZ ? hZ.x : sirkaO - hZ.x;
      float zahyb = 0.5 + 0.5 * sin(okraj / max(sirkaZ, 1.0) * 31.4159);
      izba = vec3(0.92, 0.87, 0.80) * mix(0.72, 1.0, zahyb) * 0.15;
    }
    vec3 nO = normalize(vNorm);
    vec3 vO3 = normalize(uOko - vPoz);
    float fresO = 0.04 + 0.96 * pow(1.0 - max(dot(nO, vO3), 0.0), 5.0);
    vec3 rO = reflect(-vO3, nO);
    vec3 odrazO = farbaProstredia(rO, 0.0, 40.0);
    float leskO = pow(max(dot(rO, uSlnko), 0.0), 900.0) * vTieni(nO);
    vec3 cO = izba * vec3(0.90, 0.93, 0.92) * (1.0 - fresO) + odrazO * fresO + uSvetloSlnka * leskO * 1.6;
    oFarba = vec4(uKodovat > 0.5 ? zakoduj(cO) : cO, 1.0);
    oNormHlbka = vec4(nO * 0.5 + 0.5, 0.75);
    return;
  }
#endif
  /* Reálna scéna: mimo spevnenej plochy je trávnik. Obrubník je úzky pás
     svetlejšieho betónu po obvode dlažby — práve ten oddelí dvor od trávy
     tak, ako na skutočnom pozemku. */
  bool travnik = false;
  if (jePodklad && uProstredie > 0.5) {
    vec2 dd = max(uDlazba.xy - vPoz.xy, vPoz.xy - uDlazba.zw);
    float von = max(dd.x, dd.y);
    if (von > 0.0) {
      travnik = true;
      vec3 t1 = texture(uTrava, vPoz.xy / 2300.0).rgb;
      vec3 t2 = texture(uTrava, vPoz.xy / 8900.0 + vec2(0.37, 0.71)).rgb;
      vec3 tr = mix(pow(t1, vec3(2.2)), pow(t2, vec3(2.2)), 0.42);
      /* Skutočný trávnik nie je jednoliaty: miestami je sušší a žltší,
         miestami hustejší a tmavší. Druhá textúra (suchšia tráva) sa
         primieša podľa veľkých, pomaly sa meniacich škvŕn. */
      vec3 d1 = pow(texture(uTrava2, vPoz.xy / 2700.0 + vec2(0.11, 0.53)).rgb, vec3(2.2));
      float skv = sin(vPoz.x * 0.00021 + sin(vPoz.y * 0.00017) * 2.1) * sin(vPoz.y * 0.00026 + 1.7)
                + 0.5 * sin(vPoz.x * 0.00061 - vPoz.y * 0.00047);
      tr = mix(tr, d1, smoothstep(-0.2, 0.9, skv) * 0.55);
      /* Reliéf trávy z normálovej mapy: steblá chytia svetlo a medzi nimi
         ostane tieň — bez toho je trávnik zelený koberec. */
      vec3 nm = texture(uTravaN, vPoz.xy / 2300.0).xyz * 2.0 - 1.0;
      n = normalize(vec3(nm.xy * 0.6, max(nm.z, 0.3)));
      nGeo = n;
      float vlnaT = sin(vPoz.x * 0.00031 + vPoz.y * 0.00023) * 0.5 + 0.5;
      tr = mix(tr, vec3(dot(tr, vec3(0.2126, 0.7152, 0.0722))), 0.30);
      /* Pásy po kosení: susedné pruhy trávy sú sklonené na opačnú stranu
         a odrážajú svetlo inak. Na každom udržiavanom trávniku je to prvé,
         čo oko spozná, a hneď z plochy spraví trávnik, nie zelený koberec.
         Rozdiel je malý (± 6 %) a hrana pásu mäkká. */
      float pas = smoothstep(-0.35, 0.35, sin(vPoz.x * 3.14159 / 1500.0));
      /* Trsy v strednej mierke (30 cm až 1,2 m). Textúra sa pri pohľade
         pod uhlom spriemeruje do jednej farby a trávnik do desiatich metrov
         splynul s plochou zelenou. Táto kresba je počítaná, nie čítaná,
         takže prežije aj tam — a utlmí sa až vtedy, keď by bola jemnejšia
         než pixel. */
      float stopaT = max(length(dFdx(vPoz.xy)), length(dFdy(vPoz.xy)));
      float trsy = (sumOmietky(vec3(vPoz.xy / 330.0, 2.3)) - 0.5) * (1.0 - smoothstep(110.0, 220.0, stopaT))
                 + (sumOmietky(vec3(vPoz.xy / 1250.0, 6.1)) - 0.5) * (1.0 - smoothstep(420.0, 840.0, stopaT));
      podkladFarba = tr * uTravaJas * (0.90 + vlnaT * 0.12) * mix(0.94, 1.06, pas) * (1.0 + trsy * 0.16);
      drsnost = 0.96;
    } else if (von > -120.0) {
      /* Okraj z dlažby, nie betónový pás: rad kociek uložených naprieč
         (tá istá dlažba otočená o 90°, o odtieň tmavšia), ako sa na terase
         ukladá obrubník z dlažby. */
      travnik = true;
      bool pozdlzX = dd.y > dd.x;
      vec2 uvO = (pozdlzX ? vPoz.yx : vPoz.xy) / 2000.0 + vec2(0.31, 0.0);
      podkladFarba = pow(texture(uDlazbaTex, uvO).rgb, vec3(2.2)) * vec3(0.86, 0.86, 0.85);
      vec3 nmO = texture(uDlazbaN, uvO).xyz * 2.0 - 1.0;
      if (pozdlzX) nmO.xy = nmO.yx;
      n = normalize(vec3(nmO.xy * 0.8, max(nmO.z, 0.2)));
      nGeo = n;
      drsnost = 0.84;
    }
  }
  /* Dlažba v reálnej scéne je betón, nie svetlá podlaha štúdia — tá by
     vedľa trávy vyzerala ako sneh. */
  /* Dlažba z fotografie (Poly Haven „Concrete Tiles 02“, CC0): betónové
     dlaždice s naozajstnými škárami a odreninami, dlaždica 2 × 2 m mapy. */
  bool dlazbaFoto = false;
  if (jePodklad && uProstredie > 0.5 && !travnik) {
    dlazbaFoto = true;
    vec2 uvD = vPoz.xy / 2000.0;
    vec3 cD = pow(texture(uDlazbaTex, uvD).rgb, vec3(2.2));
    /* Mapa má 2 × 2 m a na terase by sa jej vzor opakoval. Veľké pomalé
       škvrny jasu (vlhkosť, opotrebenie) opakovanie rozbijú. */
    float skvD = sin(vPoz.x * 0.00037 + 1.3) * sin(vPoz.y * 0.00029 + 0.4)
               + 0.5 * sin((vPoz.x + vPoz.y) * 0.00071);
    float lum = dot(cD, vec3(0.2126, 0.7152, 0.0722));
    cD = mix(cD, vec3(lum), 0.86);
    /* Na fotkách dvorov je dlažba sivá a každý kameň má iný odtieň. Tón
       kameňa je v textúre samej (jej zmenšená úroveň je priemer kameňa);
       tu sa len rozdiel od priemeru plochy zosilní. */
    float tonK = dot(pow(textureLod(uDlazbaTex, uvD, log2(float(textureSize(uDlazbaTex, 0).x)) - 5.0).rgb, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722));
    float tonP = dot(pow(textureLod(uDlazbaTex, uvD, 12.0).rgb, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722));
    podkladFarba = cD * vec3(1.17, 1.12, 1.03) * clamp(pow(tonK / max(tonP, 1e-3), 1.6), 0.6, 1.5) * (1.0 + skvD * 0.07);
    vec3 nmD = texture(uDlazbaN, uvD).xyz * 2.0 - 1.0;
    n = normalize(vec3(nmD.xy * 0.8, max(nmD.z, 0.2)));
    nGeo = n;
    drsnost = 0.82;
  }
  if (jePodklad && uPodkladDetail > 0.5 && !travnik && !dlazbaFoto) {
    /* Dlažba 90 × 90 cm — rovnaký raster, aký kreslila doterajšia scéna. Predchádzajúca verzia kreslila pravidelnú mriežku
       a vyzerala ako milimetrový papier: každá dlaždica rovnaká, každá škára
       rovnako tmavá. Skutočný betón je na každej doske o kúsok inak svetlý,
       škára je úzka a miestami zanesená a cez celú plochu ide pomalá vlna
       vlhkosti. To je všetko, čo treba — zvyšok dorobí svetlo. */
    vec2 uv = vPoz.xy / 900.0;

    /* Útlm kresby do diaľky — dva, lebo dlaždica a jej škára majú celkom
       iné rozmery. Doska má 90 cm a na tridsiatich metroch má ešte tridsať
       pixelov; škára má dva centimetre a na tej istej vzdialenosti nemá ani
       jeden. Kým sa útlm počítal z dosky, škáry sa do diaľky rozsypali na
       tmavé bodky — presne to, čo na zábere rušilo pri horizonte. Každá
       zložka sa preto utlmí podľa vlastnej šírky, tak ako by to spravilo
       filtrovanie textúry. */
    /* Útlm sa počíta pre každú os zvlášť, nie z tej horšej.

       Zem sa vidí takmer sponad — do hĺbky pripadne na pixel aj tridsať
       milimetrov, do šírky osem. Kým rozhodovala tá horšia os, vyšla škára
       pod prah a dlažba zmizla úplne: podlaha mala rovnaký jas ako stena za
       ňou (208 proti 213) a prístrešok sa v obraze vznášal. Pritom škára,
       ktorá vedie do hĺbky, je cez celý záber ostrá — rozmazaná je len tá
       priečna. Presne to robí anizotropné filtrovanie textúry a je to
       rozdiel medzi dvorom a bielym pozadím. */
    float sirkaX = length(vec2(dFdx(uv.x), dFdy(uv.x)));
    float sirkaY = length(vec2(dFdx(uv.y), dFdy(uv.y)));
    float naPixel = max(sirkaX, sirkaY);
    float ostrost = 1.0 - smoothstep(0.016, 0.075, min(sirkaX, sirkaY) * 0.5 + naPixel * 0.5);
    float ostrostZrna = 1.0 - smoothstep(0.006, 0.030, naPixel);
    vec2 bunka = floor(uv);
    /* Škára leží na hranici dosiek. Aj keď má len zlomok pixela,
       započítame presne tú časť jeho šírky, ktorú prekrýva.
       Z diaľky ostane rovnaký priemer bez mihotania. */
    vec2 stopa = max(vec2(sirkaX, sirkaY), vec2(0.0001));
    vec2 vzd = 0.5 - abs(fract(uv) - 0.5);
    vec2 pokrytieS = clamp((0.006 + 0.5 * stopa - vzd) / stopa, 0.0, 1.0)
                   - clamp((-0.006 + 0.5 * stopa - vzd) / stopa, 0.0, 1.0);
    vec2 detailS = 1.0 - smoothstep(vec2(0.12), vec2(0.5), stopa);
    pokrytieS = mix(vec2(0.012), pokrytieS, detailS);
    float skara = 1.0 - (1.0 - pokrytieS.x) * (1.0 - pokrytieS.y);
    float ostrostSkary = max(detailS.x, detailS.y);

    /* Tón dosky. Rozdiely sú malé — päť percent stačí, aby plocha prestala
       byť jedna doska a stala sa z nej dlažba. */
    float tonDosky = fract(sin(dot(bunka, vec2(41.7, 289.1))) * 43758.5453);
    /* Pomalá vlna cez celú plochu: mierne svetlejšie a tmavšie pásy, aké
       zanechá schnúca voda. */
    float vlna = sin(vPoz.x * 0.00019 + vPoz.y * 0.00014) * 0.5 + 0.5;
    /* Jemné zrno v mierke centimetrov. */
    float zrno = fract(sin(dot(floor(vPoz.xy / 18.0), vec2(12.99, 78.23))) * 43758.5453);

    /* Vlna je veľká a do diaľky sa nerozpadne, tak ostáva v plnej sile;
       všetko ostatné sa s dlaždicou zmenšuje, tak sa s ňou aj utlmí. */
    /* Každá zložka sa utlmí podľa vlastnej mierky a to, čo sa utlmí, sa
       nahradí svojou strednou hodnotou — inak by plocha do diaľky menila jas
       a vznikol by z toho pás. */
    /* Rozdiel medzi doskami je väčší, než sa zdá. Pri piatich percentách
       vyšla dlažba ako jedna liata plocha; betónová doska sa od susednej
       líši viac a práve to z plochy spraví dvor. */
    podkladFarba *= 0.946
                  + tonDosky * 0.062 * ostrost + (1.0 - ostrost) * 0.031
                  + zrno * 0.030 * ostrostZrna + (1.0 - ostrostZrna) * 0.015
                  + vlna * 0.036;
    /* Zachovať jas pôvodnej podlahy aj po zúžení škár. */
    /* Sila škáry ako pred vyhladením (0,84). Pri 0,86/0,52 stmavla celá
       dlažba o sedminu a škáry vyšli ako tmavá mriežka cez štúdio. */
    podkladFarba *= mix(1.0, 0.84, skara);
    /* Škára je matnejšia než doska, doska má miestami hladšie miesta. */
    drsnost = clamp(drsnost * (0.93 + zrno * 0.14 * ostrostZrna + (1.0 - ostrostZrna) * 0.07)
                  + skara * 0.05, 0.035, 1.0);
    podkladLad = vec2(skara, ostrostSkary);
  }
  /* Živý plot: textúra trávy premietnutá na zvislú plochu dá listiu zrno,
     bez ktorého je plot plastová doska. */
  if (jeListie) {
    vec2 uvL = (abs(nGeo.z) > 0.5 ? vPoz.xy : vec2(vPoz.x + vPoz.y, vPoz.z)) / 800.0;
    vec3 l1 = pow(texture(uTrava, uvL).rgb, vec3(2.2));
    vec3 l2 = pow(texture(uTrava, uvL * 0.31 + 0.5).rgb, vec3(2.2));
    /* Odtieň listu dáva farba plochy, zrno textúra — tak má každý strom
       vlastnú zeleň. Priemer textúry je okolo (0,057; 0,108; 0,019). */
    vec3 zrnoL = (l1 * 0.6 + l2 * 0.4) / vec3(0.057, 0.108, 0.019);
    podkladFarba = vFarba * mix(vec3(1.0), zrnoL, 0.55);
    podkladFarba = mix(podkladFarba, vec3(dot(podkladFarba, vec3(0.2126, 0.7152, 0.0722))), 0.18);
    /* Vnútro koruny a spodok zhlukov sú v tieni vlastných listov. */
    podkladFarba *= mix(0.42, 1.0, smoothstep(-0.75, 0.65, nGeo.z));
#ifdef PROSTREDIE
    /* Zblízka nie je jadro kríka hladká guľa. Medzi kartami bolo vidieť
       holé tmavé teleso, ktoré prezradilo render (buxus v kvetináči, kríky
       pri fasáde). Na jeho povrch sa premietnu lístky z textúry kariet —
       z troch smerov podľa normály, v troch posunutých vrstvách, nech
       nevznikne mriežka — a medzi nimi ostanú tmavé medzery. Gradienty
       idú z nezalomených súradníc, takže na hranách dlaždíc nie sú švy.
       Od zhruba 2 cm na pixel sa detail prelína späť do zrna vyššie:
       stromy v diaľke ostávajú, ako boli, a nič sa pri pohybe nemihá. */
    float stopaL = max(length(dPozX), length(dPozY));
    float blizkoL = 1.0 - smoothstep(14.0, 34.0, stopaL);
    if (blizkoL > 0.0) {
      /* Ostrá váha (8. mocnina): na väčšine povrchu stačí jeden smer
         premietania a prelína sa len v úzkom pásme okolo uhlopriečok —
         jedno čítanie textúry na vrstvu namiesto troch. */
      vec3 wL = abs(nGeo); wL *= wL; wL *= wL; wL *= wL;
      wL /= max(wL.x + wL.y + wL.z, 1e-4);
      float pokrL = 0.0;
      vec3 farbaL = vec3(0.0);
      for (int k = 0; k < 3; k++) {
        float mier = k == 0 ? 1.0 / 240.0 : (k == 1 ? 1.0 / 190.0 : 1.0 / 150.0);
        vec2 posun = k == 0 ? vec2(0.0) : (k == 1 ? vec2(0.5, 0.37) : vec2(0.23, 0.71));
        float uOff = k == 1 ? 0.5 : 0.0;
        for (int o = 0; o < 3; o++) {
          float w = o == 0 ? wL.x : (o == 1 ? wL.y : wL.z);
          if (w < 0.06) continue;
          vec2 c = (o == 0 ? vPoz.yz : (o == 1 ? vPoz.xz : vPoz.xy)) * mier + posun;
          vec2 gx = (o == 0 ? dPozX.yz : (o == 1 ? dPozX.xz : dPozX.xy)) * mier * 0.5;
          vec2 gy = (o == 0 ? dPozY.yz : (o == 1 ? dPozY.xz : dPozY.xy)) * mier * 0.5;
          vec4 t = textureGrad(uListy, vec2(uOff, 0.0) + fract(c) * 0.5, gx, gy);
          float a = smoothstep(0.35, 0.65, t.a) * w;
          farbaL += pow(t.rgb, vec3(2.2)) * a;
          pokrL += a;
        }
      }
      /* Vrstvy sa prekrývajú — pokrytie je spojenie, nie súčet. */
      float krytL = clamp(pokrL, 0.0, 1.0);
      vec3 listL = farbaL / max(pokrL, 1e-4);
      listL = mix(listL, vec3(dot(listL, vec3(0.2126, 0.7152, 0.0722))), 0.38);
      /* Odtieň ako karty kríka (#9aa77f), o kúsok tmavší — je to vnútro. */
      listL *= vec3(0.325, 0.386, 0.212) * 1.75 * 0.82 * mix(0.55, 1.0, smoothstep(-0.75, 0.65, nGeo.z));
      vec3 jadroL = mix(podkladFarba * 0.62, listL, krytL);
      podkladFarba = mix(podkladFarba, jadroL, blizkoL);
    }
#endif
  }
  if (jeKarta) {
    vec3 kl = pow(karta.rgb, vec3(2.2));
    /* Sýtosť ako na fotke: listy na slnku majú okolo 0,5, nie 0,7 —
       pri 0,22 odfarbenia pôsobil plot neónovo, ako plast. */
    kl = mix(kl, vec3(dot(kl, vec3(0.2126, 0.7152, 0.0722))), 0.38);
    podkladFarba = kl * vFarba * 1.75;
    /* Trs trávy (spodná polovica atlasu): pri zemi je hustý a v tieni
       vlastných stebiel, navrchu na svetle. */
    if (vUV.y > 0.5) podkladFarba *= mix(1.0, 0.72, smoothstep(0.62, 1.0, vUV.y));
    /* List je voskovitý, nie lesklý: pri 0,62 svietili karty natočené
       k slnku ako biele škvrny. */
    drsnost = 0.82;
  }
#ifdef PROSTREDIE
  /* Omietka reálnej scény: škrabaná fasádna omietka má zrno v mierke
     milimetrov a o kúsok väčšie hrudky. Hladká biela plocha je to prvé,
     čo prezradí render — zrno chytí šikmé slnko a dá stene materiál.
     Reliéf sa počíta z derivácií na obrazovke (bez textúry a bez
     dotyčníc), do diaľky sa utlmí, kým by z neho bol len šum. Pri zemi
     je stena o odtieň tmavšia — odstrek z dažďa, ako na každom dome. */
  if ((priznakyBit & 8) != 0 && !jePodklad) {
    vec3 dpx = dFdx(vPoz), dpy = dFdy(vPoz);
    float stopa = max(length(dpx), length(dpy));
    /* Zrno sa ukáže len vtedy, keď má na obrazovke aspoň tri pixely —
       jemnejšie by sa pri otáčaní mihalo (aliasing), nie tvorilo materiál. */
    float jemne = 1.0 - smoothstep(0.5, 0.9, stopa), hrube = 1.0 - smoothstep(2.4, 3.8, stopa);
    float utlmO = max(jemne, hrube);
    float hrb = 0.5;
    if (utlmO > 0.01) {
      hrb = (sumOmietky(vPoz / 2.6) - 0.5) * 0.5 * jemne + (sumOmietky(vPoz / 11.0 + 3.1) - 0.5) * 1.1 * hrube + 0.5;
      float bx = dFdx(hrb), by = dFdy(hrb);
      vec3 r1 = cross(dpy, nGeo), r2 = cross(nGeo, dpx);
      float det = dot(dpx, r1);
      vec3 grad = sign(det) * (bx * r1 + by * r2);
      vec3 nb = normalize(abs(det) * nGeo - grad * 0.9 * utlmO);
      if (dot(nb, nGeo) > 0.5) { n = dot(n, nGeo) < 0.0 ? -nb : nb; }
    }
    float flak = sumOmietky(vPoz / 1400.0 + 7.7);
    podkladFarba *= (0.985 + (hrb - 0.5) * 0.05 * utlmO) * (0.975 + flak * 0.05)
                  * mix(0.90, 1.0, smoothstep(60.0, 520.0, vPoz.z));
  }
#endif
  /* Všetky mierky sú v milimetroch. Pri oddialení sa drobná
     kresba stratí skôr, než sa z nej stane pohyblivá mriežka. */
  vec3 stopaP = fwidth(vPoz);
  float mm = length(stopaP);
  if ((priznakyBit & 2048) != 0) {
    float pozdlz = abs(nGeo.x) > abs(nGeo.y) ? vPoz.y : vPoz.x;
    float napriec = vPoz.z + 4.0 * sin(pozdlz * 0.004 + vPoz.z * 0.013);
    float vlakno = sin(napriec * 0.30 + sin(napriec * 0.08));
    float ton = sin(napriec * 0.071 + sin(pozdlz * 0.002));
    podkladFarba *= 1.0 + 0.085 * ton * (1.0 - smoothstep(12.0, 38.0, stopaP.z))
                        + 0.055 * vlakno * (1.0 - smoothstep(3.0, 9.0, stopaP.z));
  }
  if ((priznakyBit & 4096) != 0) {
    /* V smere valcovania je odlesk plechu užší. */
    drsnost += 0.065 * (abs(v.x) - abs(v.y));
  }
  if ((priznakyBit & 8192) != 0) {
    float tkanie = sin(vPoz.z * 2.1) * sin((vPoz.x + vPoz.y) * 2.1);
    podkladFarba *= 1.0 + 0.09 * tkanie * (1.0 - smoothstep(0.5, 1.5, mm));
  }
  if ((priznakyBit & 16384) != 0 && mm < 5.0) {
    drsnost += (hashO(floor(vPoz / 4.0)) - 0.5) * 0.055 * (1.0 - smoothstep(1.0, 5.0, mm));
  }
  /* Úzky odlesk na pozdĺžnej hrane. Normála sa ohne len pre
     odraz oblohy, takže svetlo nepresvitá cez profil. Šírka filtra
     sleduje pixel a pri vzdialenom profile úmerne zoslabne aj odlesk. */
  if ((priznakyBit & 32768) != 0) {
    float os = abs(vUV.y);
    vec3 smer = os < 1.5 ? vec3(1,0,0) : os < 2.5 ? vec3(0,1,0) : vec3(0,0,1);
    float stopa = max(0.001, fwidth(vUV.x));
    float okraj = 1.0 - smoothstep(0.0, max(0.025, stopa), 1.0 - abs(vUV.x));
    n = normalize(n + smer * sign(vUV.x * vUV.y) * okraj * min(0.45, 0.017 / stopa * (1.0 - smoothstep(0.08, 0.35, stopa))));
  }
  float a = drsnost * drsnost;

  vec3 albedo = podkladFarba;
  vec3 f0 = mix(vec3(0.04), albedo, kov);
  vec3 difAlbedo = albedo * (1.0 - kov);

  float ndv = max(dot(n, v), 1e-4);

  /* --- priame slnko --------------------------------------------------- */
  vec3 l = uSlnko;
  vec3 h = normalize(l + v);
  /* Priame slnko ide cez skutočnú normálu: chrbát plochy slnko nedostane. */
  float ndl = max(dot(nGeo, l), 0.0);
  float ndh = max(dot(nGeo, h), 0.0);
  float vdh = max(dot(v, h), 0.0);
  float ndvGeo = max(dot(nGeo, v), 1e-4);

  float tien = ndl > 0.0 ? vTieni(nGeo) : 1.0;

  vec3 spec = fresnel(f0, vdh) * rozdelenieGGX(ndh, a) * viditelnostSmith(ndvGeo, ndl, a);
  vec3 dif = difAlbedo / PI;
  vec3 priame = (dif + spec) * uSvetloSlnka * ndl * tien;
  /* List prepúšťa svetlo: zo strany od slnka presvitá žltozeleno. */
  if (jeKarta && vUV.y < 0.5) priame += difAlbedo * vec3(1.0, 1.05, 0.7) * uSvetloSlnka * max(dot(-nGeo, l), 0.0) * 0.12;

  /* --- obloha ---------------------------------------------------------- */
  vec3 ozar = ozarenie(n, uSlnko, uZamracene);
  vec3 difIbl = difAlbedo * ozar;

  vec3 r = reflect(-v, n);
  /* Drsný povrch neodráža ostrý obraz oblohy, ale jej priemer. Namiesto
     predfiltrovanej mapy sa smer odrazu ohne k normále a výsledok sa
     primieša k rozptýlenému ožiareniu — na tejto scéne je to na nerozoznanie
     a nestojí ani textúru, ani jej prípravu. */
  vec3 rOhnuty = normalize(mix(r, n, drsnost * drsnost * 0.82));
  /* Drsný povrch vracia namiesto obrazu oblohy jej priemer — a ten už máme
     spočítaný. Vyhodnotiť pre matný lak celú oblohu je zbytočná práca na
     každom pixeli, a práve matných plôch je v scéne najviac. */
  /* Hranica nesmie ležať na hodnote niektorého materiálu. Kým bola 0,58 —
     presne drsnosť laku —, rozhodovala o vetve chyba interpolácie: jeden
     pixel mal 0,5799999, susedný 0,5800001, a na ramene lemovania z toho
     v pohybe boli tmavé zrnká. Lak ide ďalej tou vetvou, ktorou išiel na
     drvivej väčšine plochy; medzi 0,58 a 0,65 nie je žiadny materiál. */
  vec3 odraz = uProstredie > 0.5
    ? mix(farbaProstredia(rOhnuty, drsnost * 7.0, 40.0), ozar, drsnost * 0.35)
    : drsnost > 0.65
    ? ozar
    : mix(farbaOblohy(rOhnuty, uSlnko, uZamracene), ozar, drsnost * 0.55);
  /* Drsný dielektrik nevracia toľko zrkadlového svetla, koľko mu prisúdi
     analytická aproximácia — jej zvyšková zložka je počítaná štedro a časť
     tej istej energie je už v rozptýlenom svetle. Na tmavom laku to bolo
     vidieť najviac: práve ona z antracitu spravila strednú sivú. */
  vec3 specIbl = odraz * envBRDF(f0, drsnost, ndv) * mix(1.0, 0.16, drsnost);

  /* Odraz sa nesmie kresliť pod horizont tam, kde je zem — inak sa v zvislom
     stĺpe zrkadlí obloha aj zospodu. */
  float podHorizont = smoothstep(-0.25, 0.02, rOhnuty.z);
  specIbl *= mix(0.32, 1.0, podHorizont);
  /* Saténový lak odráža oblohu rozptýlene — hrana rámu je na fotkách sivá,
     nie modrá. Čistá modrá oblohy z antracitu robila navy. */
  if (drsnost > 0.42 && drsnost < 0.60 && !jePodklad && !jeKarta) {
    const vec3 JAS = vec3(0.2126, 0.7152, 0.0722);
    specIbl = mix(specIbl, vec3(dot(specIbl, JAS)), 0.7);
    difIbl = mix(difIbl, difAlbedo * dot(ozar, JAS), 0.6);
  }
#ifdef PROSTREDIE
  /* Pod strechou vidí bod len časť oblohy — rozptýlené svetlo aj odraz
     oblohy sú tam slabšie. Podklad aj výrobok, steny aj dlažba. */
  if (uProstredie > 0.5) {
    float vidO = 1.0 - zakrytieStrechou(vPoz, n) * 0.40;
    difIbl *= vidO;
    /* Na fotkách realizácií je tieň pod strechou sivý a dlažba v ňom ostáva
       čitateľná: dopadá doň aj svetlo odrazené od dvora a fasády. Čisté
       svetlo oblohy ho farbilo do fialova a skoro do čiernej. */
    float vTieni = 1.0 - tien * smoothstep(0.0, 0.25, ndl);
    float jasIbl = dot(difIbl, vec3(0.2126, 0.7152, 0.0722));
    difIbl = mix(difIbl, vec3(1.03, 1.0, 0.96) * jasIbl * (difAlbedo / max(dot(difAlbedo, vec3(0.2126, 0.7152, 0.0722)), 1e-4)), 0.55 * vTieni);
    difIbl *= 1.0 + 0.38 * vTieni;
    specIbl *= mix(1.0, vidO, 0.7);
  }
#endif

  vec3 farba = priame + difIbl + specIbl;

  /* --- sklo ------------------------------------------------------------
     Tabuľa skla nemá rozptýlené svetlo. Svetlo sa na nej buď odrazí, alebo
     ňou prejde, a pomer medzi tým závisí od uhla: kolmo vidno cez sklo
     takmer všetko, pri šikmom pohľade sa z neho stane zrkadlo. Presne to
     robí na zasklenej streche dojem skla — plocha, ktorá je pri sebe číra
     a na druhom konci odráža oblohu.

     Priehľadnosť sa preto nepočíta zo zadanej farby, ale z Fresnelovho
     zákona, a farba tabule je farba jej odrazu. Zadaná farba ostáva ako
     zafarbenie skla: sklo pohltí zopár percent a mierne dozelena. */
  if (jeSklo) {
    float fres = 0.04 + 0.96 * pow(1.0 - ndv, 5.0);
    /* Ostrý odraz oblohy: sklo je hladké, jeho odraz sa nerozostruje. */
    vec3 zrkadlo = farbaOblohy(reflect(-v, n), uSlnko, uZamracene);
    /* Slnečný odlesk na tabuli — úzky, lebo hladké sklo ho nerozotrie. */
    float odlesk = pow(max(dot(reflect(-v, n), uSlnko), 0.0), 900.0);
    zrkadlo += uSvetloSlnka * odlesk * tien * 1.6;
    /* Pohltenie v hrúbke tabule. Šesť percent je bežné číslo pre číre sklo
       a je to práve to, čo z tabule spraví viditeľnú plochu aj tam, kde
       neodráža nič. */
    float pohltenie = 0.10;
    float alfa = fres + (1.0 - fres) * pohltenie;
    vec3 tonSkla = albedo * ozar;
    farba = (zrkadlo * fres + tonSkla * (1.0 - fres) * pohltenie) / max(alfa, 1e-3);
    priehladnostSkla = clamp(alfa, 0.0, 1.0);
  }

  if (uLadenie == 1) farba = vec3(tien);
  else if (uLadenie == 2) farba = vec3(ndl);
  else if (uLadenie == 3) farba = n * 0.5 + 0.5;
  else if (uLadenie == 4) farba = albedo;
  else if (uLadenie == 5) farba = priame;
  else if (uLadenie == 6) farba = difIbl + specIbl;
  else if (uLadenie == 7) { float r = rozdielHlbky(); farba = r < 0.0 ? vec3(0.0, 0.0, 1.0) : vec3(r * 900.0); }
  else if (uLadenie == 8) { vec3 s = vTien.xyz / vTien.w * 0.5 + 0.5; farba = vec3(s.z); }
  else if (uLadenie == 9) { vec3 s = vTien.xyz / vTien.w * 0.5 + 0.5; farba = vec3(texture(uTienMapa, s.xy).r); }
  else if (uLadenie == 10) { float d = dot(nGeo, v); farba = d < 0.0 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0); }
  else if (uLadenie == 11) farba = nGeo * 0.5 + 0.5;
  else if (uLadenie == 12) farba = jePodklad ? vec3(podkladLad, 0.0) : vec3(0.0, 0.0, 1.0);

  /* Tenký vzdušný závoj do hĺbky. Drží oddelenie predného a zadného stĺpa
     aj vtedy, keď majú rovnakú farbu. */
  float vzdial = length(uOko - vPoz);
  /* Závoj má dať hĺbku, nie hmlu. Kým miešal do jasnej oblohy silou 0,55,
     tvoril na tmavom ráme štyri pätiny jeho jasu — antracit sa cez celý
     záber rozplynul do svetlosivej a obraz vyzeral zahmlený. Odmerané:
     najtmavšie percentá obrazu mali 88 namiesto 46. Ostáva z neho toľko,
     aby vzdialenejší stĺp bol o kúsok bledší než bližší. */
  float mlha = 1.0 - exp(-vzdial * 1.1e-5);
  vec3 farbaMlhy = uProstredie > 0.5
    ? oblohaZMapy(normalize(vec3(normalize(vPoz.xy - uOko.xy + vec2(1e-3)), 0.05)), 5.0)
    : mix(uOzarDole, uOzarBok, 0.5);
  farba = mix(farba, farbaMlhy, mlha * (uProstredie > 0.5 ? 0.16 : 0.10));

  /* Podklad nekončí hranou. Doterajší okraj dlažby bol na zábere vidieť ako
     rovná čiara cez celú šírku — a nič tak spoľahlivo neprezradí, že model
     stojí na doske, nie na dvore. Plocha sa preto do diaľky rozplynie do
     farby prostredia. */
  float priehladnost = priehladnostSkla >= 0.0 ? priehladnostSkla : vParam.z;
  if (jePodklad) {
    float r = length(vPoz.xy - uStred.xy) / max(1.0, uDosah);
    /* Zánik začína skôr, než by sa dalo. Ďaleká dlažba už nemá čo ukázať:
       dlaždica má na obrazovke pár pixelov, kresba sa utlmila do hladkého
       tónu a zatienenie do šumu. Skorší prechod do prostredia to všetko
       schová a zároveň drží dojem otvoreného dvora. */
    /* Zánik začína až ďaleko za stavbou. Kým sa začínal v 0,42 dosahu,
       zmizla dlažba aj tam, kde ju bolo treba: záber mal podlahu bielu ako
       stenu za ňou a prístrešok sa v nej vznášal. */
    /* V reálnej scéne siaha trávnik až za stromy — zaniká oveľa ďalej. */
    float zanik = uProstredie > 0.5 ? 1.0 - smoothstep(2.4, 4.2, r) : 1.0 - smoothstep(0.72, 1.45, r);
    /* Aj tam, kde už dlažba nemá kresbu, ostáva podlahou — prechádza do
       tónu odrazu zeme, nie do farby steny. Práve ten rozdiel drží
       horizont. */
    /* V reálnej scéne prechádza do tej istej vzdialenej zeme, akú má
       pozadie (lúky s kresbou a opar), nie do jednej plochej zelenej. */
    /* Počíta sa len tam, kde sa naozaj použije — inak by sa obzor a kresba
       lúk rátali pre každý pixel dlažby a trávy pri stavbe. */
    if (zanik < 0.999) {
      vec3 dalka;
#ifdef PROSTREDIE
      if (uProstredie > 0.5) dalka = farbaZemeDetail(smerD, stopaD);
      else dalka = mix(uOzarDole, uOzarBok, 0.55) * 0.92;
#else
      dalka = mix(uOzarDole, uOzarBok, 0.55) * 0.92;
#endif
      farba = mix(dalka, farba, zanik);
    }
  }

  if (jeKarta) priehladnost = pokrytie;
  oFarba = vec4(uKodovat > 0.5 ? zakoduj(farba) : farba, priehladnost);
  /* Priehľadnosť mapy normál nesie, čo je výrobok (1) a čo okolie
     (podklad, kulisy: 0,75). Zatienenie berie oboje; zvýraznenie hrán
     v tónovaní len výrobok. */
  oNormHlbka = vec4(n * 0.5 + 0.5, (jePodklad || (priznakyBit & 64) != 0) ? 0.75 : 1.0);
}
`;

  const VS_TIEN = HLAVICKA + `
layout(location = 0) in vec3 aPoz;
uniform mat4 uSlnkoMatica;
void main() { gl_Position = uSlnkoMatica * vec4(aPoz, 1.0); }
`;

  const FS_TIEN = HLAVICKA + `
out vec4 oFarba;
void main() { oFarba = vec4(1.0); }
`;

  const VS_PLOCHA = HLAVICKA + `
out vec2 vUV;
void main() {
  /* Jeden veľký trojuholník namiesto dvoch — nemá uhlopriečny šev a je
     o vlások lacnejší. */
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUV = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

  /* To isté, ale na zadnej rovine hĺbky (z = w). Pozadie reálnej scény sa
     kreslí až po nepriehľadnej geometrii s hĺbkovým testom — len do pixelov,
     ktoré nič nezakrýva. Inak sa obloha, obzor a vzdialená zem počítali pre
     celú obrazovku a väčšinu z toho potom prekreslil trávnik. */
  const VS_POZADIE_ZA = HLAVICKA + `
out vec2 vUV;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUV = p;
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
}
`;

  const FS_SSAO = HLAVICKA + `
in vec2 vUV;
uniform sampler2D uHlbka;
uniform sampler2D uNorm;
uniform mat4 uProjekcia;
uniform mat4 uProjekciaInv;
uniform vec2 uRozmer;
uniform float uPolomer;
uniform float uDosahAO;
uniform int uKrokAO;
uniform float uFazaAO;
out vec4 oFarba;

vec3 pozZHlbky(vec2 uv, float d) {
  vec4 k = uProjekciaInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return k.xyz / k.w;
}

const vec3 JADRO[16] = vec3[16](
  vec3( 0.5381,  0.1856, 0.4319), vec3( 0.1379,  0.2486, 0.4430),
  vec3( 0.3371,  0.5679, 0.0057), vec3(-0.6999, -0.0451, 0.0019),
  vec3( 0.0689, -0.1598, 0.8547), vec3( 0.0560,  0.0069, 0.1843),
  vec3(-0.0146,  0.1402, 0.0762), vec3( 0.0100, -0.1924, 0.0344),
  vec3(-0.3577, -0.5301, 0.4358), vec3(-0.3169,  0.1063, 0.0158),
  vec3( 0.0103, -0.5869, 0.0046), vec3(-0.0897, -0.4940, 0.3287),
  vec3( 0.7119, -0.0154, 0.0918), vec3(-0.0533,  0.0596, 0.5411),
  vec3( 0.0352, -0.0631, 0.5460), vec3(-0.4776,  0.2847, 0.0271)
);

void main() {
  float d = texture(uHlbka, vUV).r;
  if (d >= 1.0) { oFarba = vec4(1.0); return; }

  vec4 nv = texture(uNorm, vUV);
  /* Pixel, do ktorého normálu nikto nezapísal (obloha, autá, dážď), sa
     nezatieňuje — inak by sa na ňom počítalo s normálou oblohy. */
  if (nv.a < 0.5) { oFarba = vec4(1.0); return; }

  vec3 p = pozZHlbky(vUV, d);

  /* Zatienenie v kútoch je efekt dotyku dvoch plôch — na tridsiatich metroch
     nemá čo robiť. Pri horizonte navyše jedna vzorka preskočí desiatky metrov
     a z plochy sa stane blokový šum, ktorý rozostrenie roztiahne do
     obdĺžnikov. Za hranicou dosahu sa preto nepočíta vôbec. */
  float vzdial = -p.z;
  if (vzdial > uDosahAO) { oFarba = vec4(1.0); return; }
  float utlm = 1.0 - smoothstep(uDosahAO * 0.72, uDosahAO, vzdial);

  vec3 n = normalize(nv.xyz * 2.0 - 1.0);

  /* Smer jadra sa opakuje v mriežke 4 × 4, nie náhodne. Rozostrenie za
     týmto priechodom takú mriežku spriemeruje úplne; po náhodnom šume mu
     ostali fľaky, ktoré sa pri otáčaní hýbali po lemovaní. */
  ivec2 dlazdica = ivec2(gl_FragCoord.xy) & 3;
  int poradie = ((dlazdica.x ^ dlazdica.y) & 1) * 8 + (dlazdica.y & 1) * 4
              + (((dlazdica.x ^ dlazdica.y) >> 1) & 1) * 2 + ((dlazdica.y >> 1) & 1);
  float uhol = float(poradie) * 0.39269908 + uFazaAO;
  vec3 nahod = vec3(cos(uhol), sin(uhol), 0.0);
  vec3 t = normalize(nahod - n * dot(nahod, n));
  vec3 b = cross(n, t);
  mat3 tbn = mat3(t, b, n);

  float zatienenie = 0.0;
  for (int i = 0; i < 16; i += uKrokAO) {
    vec3 vzorka = p + tbn * JADRO[i] * uPolomer;
    vec4 o = uProjekcia * vec4(vzorka, 1.0);
    o.xyz /= o.w;
    vec2 uv = o.xy * 0.5 + 0.5;
    if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) continue;
    float dv = texture(uHlbka, uv).r;
    vec3 pv = pozZHlbky(uv, dv);
    float rozsah = smoothstep(0.0, 1.0, uPolomer / max(1e-4, abs(p.z - pv.z)));
    /* Predsudok musí byť v jednotkách scény, nie v abstraktných stotinách.
       Scéna je v milimetroch, takže 0,012 znamenalo dvanásť mikrometrov —
       hlboko pod presnosťou hĺbkovej pamäte. Každá vzorka na rovnej dlažbe
       tým vyšla náhodne a z celej plochy bol jemný šum, ktorý rozostrenie
       roztiahlo do fľakov. Teraz je viazaný na polomer vzorkovania aj na
       vzdialenosť od kamery, kde presnosť hĺbky prirodzene klesá. */
    float predsudok = max(uPolomer * 0.035, abs(p.z) * 0.0016);
    /* Tieni len to, čo vystupuje pred rovinu plochy. Rovné lemovanie
       pri šikmom pohľade inak zatieňovalo samo seba. */
    zatienenie += (pv.z >= vzorka.z + predsudok && dot(pv - p, n) > predsudok ? 1.0 : 0.0) * rozsah;
  }
  oFarba = vec4(vec3(1.0 - (zatienenie * float(uKrokAO) / 16.0) * utlm), 1.0);
}
`;

  const FS_ROZOSTRI = HLAVICKA + `
in vec2 vUV;
uniform sampler2D uZdroj;
uniform vec2 uSmer;
out vec4 oFarba;
void main() {
  float s = 0.0, w = 0.0;
  for (int i = -3; i <= 3; i++) {
    float v = exp(-float(i * i) / 8.0);
    s += texture(uZdroj, vUV + uSmer * float(i)).r * v;
    w += v;
  }
  oFarba = vec4(vec3(s / w), 1.0);
}
`;

  const FS_TON = HLAVICKA + KODOVANIE + `
in vec2 vUV;
uniform float uKodovane;
uniform sampler2D uScena;
uniform sampler2D uAO;
uniform sampler2D uZiara;
uniform float uSilaAO;
uniform float uSilaZiary;
uniform float uVineta;
uniform float uExpozicia;
uniform float uKontrast;
uniform int uLadenieTon;   /* 1 = len zatienenie, 2 = len žiara */
uniform sampler2D uNormH;
uniform sampler2D uHlbkaH;
uniform mat3 uPohlad3;
uniform vec2 uTexelH;
uniform float uHrany;
out vec4 oFarba;

/* Hrany výrobku (ako „Cavity" v Blenderi). Skutočný hliníkový profil má
   hranu zaoblenú o milimeter či dva a tá chytí svetlo ako tenká svetlá
   linka; vnútorný kút je o odtieň tmavší. V sieti sú hrany ostré, takže
   sa to dopočíta z mapy normál: kde sa normály susedov rozchádzajú
   (vypuklá hrana), pridá sa trocha svetla, kde sa zbiehajú (kút), uberie.
   Len na výrobku a len kde je hĺbka spojitá — obrys proti pozadiu ani
   stĺp pred nosníkom hranou nie sú. */
float hranaVyrobku() {
  vec4 n0 = texture(uNormH, vUV);
  if (n0.a < 0.9) return 0.0;
  vec2 tx = uTexelH;
  vec4 nl = texture(uNormH, vUV - vec2(tx.x, 0.0)), nr = texture(uNormH, vUV + vec2(tx.x, 0.0));
  vec4 nd = texture(uNormH, vUV - vec2(0.0, tx.y)), nu = texture(uNormH, vUV + vec2(0.0, tx.y));
  if (min(min(nl.a, nr.a), min(nd.a, nu.a)) < 0.9) return 0.0;
  float d0 = texture(uHlbkaH, vUV).r;
  float dl = texture(uHlbkaH, vUV - vec2(tx.x, 0.0)).r, dr = texture(uHlbkaH, vUV + vec2(tx.x, 0.0)).r;
  float dd = texture(uHlbkaH, vUV - vec2(0.0, tx.y)).r, du = texture(uHlbkaH, vUV + vec2(0.0, tx.y)).r;
  /* Spojitosť: rozdiel oproti susedom nesmie byť väčší, než aký dá
     naklonená plocha (lineárny priebeh), inak je to skok na inú časť. */
  float skokX = abs(dl + dr - 2.0 * d0), skokY = abs(dd + du - 2.0 * d0);
  float spoj = 1.0 - smoothstep(0.0004, 0.0015, max(skokX, skokY));
  vec3 L = uPohlad3 * (nl.xyz * 2.0 - 1.0), R = uPohlad3 * (nr.xyz * 2.0 - 1.0);
  vec3 D = uPohlad3 * (nd.xyz * 2.0 - 1.0), U = uPohlad3 * (nu.xyz * 2.0 - 1.0);
  return spoj * clamp((R.x - L.x) + (U.y - D.y), -1.5, 1.5);
}

/* ACES filmic. Je to tá istá krivka, akú má film aj každý poriadny renderer:
   svetlá sa nezrezávajú do bielej plochy, ale plynule doň prechádzajú —
   presne to robí rozdiel medzi „render" a „fotka" na bielej streche proti
   oblohe. */
vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 c = texture(uScena, vUV).rgb;
  if (uKodovane > 0.5) c = odkoduj(c);
  float ao = mix(1.0, texture(uAO, vUV).r, uSilaAO);
  if (uLadenieTon == 1) { oFarba = vec4(vec3(ao), 1.0); return; }
  if (uLadenieTon == 2) { oFarba = vec4(texture(uZiara, vUV).rgb, 1.0); return; }
  c *= ao;
  if (uHrany > 0.0) {
    float h = hranaVyrobku();
    /* Vypuklá hrana: svetlo odrazené od zaoblenia (pridané, nie násobené —
       aj na antracite je hrana svetlá). Kút: o odtieň tmavší. */
    if (h > 0.0) c = c * (1.0 + 0.35 * h * uHrany) + vec3(0.020, 0.021, 0.023) * h * uHrany;
    else c *= 1.0 + 0.22 * h * uHrany;
  }
  c += texture(uZiara, vUV).rgb * uSilaZiary;
  c *= uExpozicia;
  c = aces(c);

  /* Do sRGB. Celý výpočet vyššie beží v lineárnom priestore, inak by sa
     svetlá sčítavali nesprávne a tiene by boli šedé. */
  c = pow(c, vec3(1.0 / 2.2));

  /* Filmová krivka ACES zdvihne tmavé tóny — je to jej účel, na fotografii
     to funguje. Na výrobku nie: antracitový profil z nej vyšiel ako stredná
     sivá, hoci práve tá tmavá je to, čo zákazník kupuje. Jemná S-krivka
     vráti tmavým tónom hĺbku a svetlým nechá roll-off, ktorý ACES dáva.
     Je to to isté, čo robí fotograf v úprave — nie zásah do fyziky. */
  vec3 s = c * c * (3.0 - 2.0 * c);
  c = mix(c, s, uKontrast);

  /* Vinetácia je jemná — má len usadiť pohľad do stredu, nie kresliť rám. */
  vec2 q = vUV - 0.5;
  c *= 1.0 - uVineta * dot(q, q) * 1.15;

  oFarba = vec4(c, 1.0);
}
`;

  const FS_POZADIE = HLAVICKA + OBLOHA + KODOVANIE + `
in vec2 vUV;
uniform mat4 uInvPohladProjekcia;
uniform vec3 uOko;
uniform vec3 uSlnko;
uniform float uZamracene;
uniform float uKodovat;
layout(location = 0) out vec4 oFarba;
layout(location = 1) out vec4 oNormHlbka;
void main() {
  /* Smer lúča cez pixel: rozbalí sa z inverznej matice, takže obloha sedí
     s perspektívou aj pri posunutom strede obrazu. */
  vec4 blizko = uInvPohladProjekcia * vec4(vUV * 2.0 - 1.0, -1.0, 1.0);
  vec4 daleko = uInvPohladProjekcia * vec4(vUV * 2.0 - 1.0,  1.0, 1.0);
  vec3 dir = normalize(daleko.xyz / daleko.w - blizko.xyz / blizko.w);
  vec3 c;
  if (uProstredie > 0.5) c = farbaProstrediaDetail(dir, 0.0, 1e4);
  else c = farbaOblohy(dir, uSlnko, uZamracene);
  oFarba = vec4(uKodovat > 0.5 ? zakoduj(c) : c, 1.0);
  oNormHlbka = vec4(0.5, 0.5, 1.0, 0.0);
}
`;

  const FS_ZIARA = HLAVICKA + KODOVANIE + `
in vec2 vUV;
uniform float uKodovane;
uniform sampler2D uZdroj;
uniform vec2 uKrok;
uniform float uPrah;
out vec4 oFarba;
void main() {
  vec3 s = vec3(0.0);
  float w = 0.0;
  for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++) {
    float v = exp(-float(x * x + y * y) / 10.0);
    vec3 c = texture(uZdroj, vUV + vec2(float(x), float(y)) * uKrok).rgb;
    /* Pod prahom 1,0 (zakódovane 0,7297) vzorka k žiare nič nepridá;
       dekódovať sa oplatí len tie nad ním — ušetrí to väčšinu mocnín. */
    if (uKodovane > 0.5) c = max(c.r, max(c.g, c.b)) > 0.7297 ? odkoduj(c) : vec3(0.0);
    s += max(c - vec3(uPrah), vec3(0.0)) * v;
    w += v;
  }
  oFarba = vec4(s / w, 1.0);
}
`;

  /* Dekódovanie späť do viacvzorkovej pamäte. Konštrukcia je už zlúčená vo
     vnímanom priestore; autá, dopadový tieň, sklo a dážď sa na ňu potom
     kreslia a miešajú v lineárnom svetle ako doteraz, takže ich vzhľad sa
     nemení. Hĺbka ostáva po vzorkách, auto sa za stĺp schová presne. */
  const FS_DEKODUJ = HLAVICKA + KODOVANIE + `
in vec2 vUV;
uniform sampler2D uZdroj;
layout(location = 0) out vec4 oFarba;
void main() {
  vec4 c = texture(uZdroj, vUV);
  oFarba = vec4(odkoduj(c.rgb), c.a);
}
`;

  /* Na tenkých profiloch sa aj po MSAA striedajú svetlé a tmavé body.
     Posledný filter pracuje až pri zobrazení, aby sa zmäkčenie pri
     každom ďalšom čítaní histórie nenabaľovalo. */
  const FS_KOPIA = HLAVICKA + `
in vec2 vUV;
uniform sampler2D uZdroj;
uniform vec2 uTexel;
uniform float uFilter;
out vec4 oFarba;
const vec3 JAS = vec3(0.299, 0.587, 0.114);
vec3 t(vec2 posun) { return texture(uZdroj, vUV + posun * uTexel).rgb; }
void main() {
  vec3 m = t(vec2(0.0));
  /* Štyri bilineárne čítania pokryjú okolie 3 × 3. Na ploche stačí
     krátky priemer, na hrane vzorkujeme aj pozdĺž profilu. */
  vec3 a = t(vec2(-0.5,-0.5)), b = t(vec2(0.5,-0.5));
  vec3 c = t(vec2(-0.5, 0.5)), d = t(vec2(0.5, 0.5));
  vec3 hladka = (a + b + c + d) * 0.25;
  vec2 smer = vec2(dot(a + b - c - d, JAS), dot(b + d - a - c, JAS));
  float sila = length(smer);
  if (sila > 0.018) {
    vec2 krok = smer * (1.05 / sila);
    vec3 pozdlz = (t(krok) + t(-krok)) * 0.5;
    hladka = mix(hladka, pozdlz, 0.82 * smoothstep(0.018, 0.11, sila));
  }
  oFarba = vec4(mix(m, hladka, uFilter), 1.0);
}
`;

  /* Časové vyhladzovanie (TAA) pre pohyb.

     V pokoji sa obraz zloží z dvanástich posunutých snímok toho istého
     pohľadu. Počas otáčania to nejde — každý snímok je iný pohľad — a jeden
     snímok so štyrmi vzorkami MSAA nestačí: rebro trapézu je užšie než pixel
     a pri otáčaní blikalo, hrany stĺpov a rámu sa schodovito lámali. FXAA
     to len rozmazalo pozdĺž hrany.

     Tu sa každý snímok v pohybe posunie o iný zlomok pixela a primieša sa
     k histórii — k tomu, čo bolo na tom istom mieste scény v predchádzajúcich
     snímkoch. Kde to miesto bolo, povie hĺbka: pixel sa rozbalí do sveta a
     premietne kamerou z minulého snímku. Scéna stojí, hýbe sa len kamera,
     takže také premietnutie je presné. Za desať snímok sa tak nazbiera
     približne toľko vzoriek ako v pokoji.

     Aby história neťahala za sebou šmuhy, orezáva sa rozptylom okolia
     aktuálneho snímku (farebný priestor YCoCg): čo sa od aktuálneho okolia
     líši viac, než sa v ňom farba mení, je zastarané a nahradí sa. História
     sa číta filtrom Catmull-Rom, nie bilineárne — bilineárne čítanie by
     obraz v pohybe každým snímkom o kúsok rozmazalo. */
  const FS_TAA = HLAVICKA + `
in vec2 vUV;
uniform sampler2D uAktualny;
uniform sampler2D uHistoria;
uniform sampler2D uHlbka;
uniform mat4 uSpat;          /* z aktuálneho posunutého priestoru do minulého snímku */
uniform vec2 uTexel;
uniform vec2 uRozmer;
uniform float uHistoriaPlatna;
out vec4 oFarba;

vec3 doYCoCg(vec3 c) {
  return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25)));
}
vec3 zYCoCg(vec3 c) {
  return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z);
}

/* Catmull-Rom z piatich bilineárnych čítaní (Jimenez). */
vec3 historia(vec2 uv) {
  vec2 p = uv * uRozmer;
  vec2 s = floor(p - 0.5) + 0.5;
  vec2 f = p - s;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 t0 = (s - 1.0) * uTexel;
  vec2 t3 = (s + 2.0) * uTexel;
  vec2 t12 = (s + w2 / w12) * uTexel;
  vec3 c = texture(uHistoria, vec2(t12.x, t0.y)).rgb * (w12.x * w0.y)
         + texture(uHistoria, vec2(t0.x, t12.y)).rgb * (w0.x * w12.y)
         + texture(uHistoria, t12).rgb * (w12.x * w12.y)
         + texture(uHistoria, vec2(t3.x, t12.y)).rgb * (w3.x * w12.y)
         + texture(uHistoria, vec2(t12.x, t3.y)).rgb * (w12.x * w3.y);
  float w = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(c / w, vec3(0.0));
}

void main() {
  vec3 akt = texture(uAktualny, vUV).rgb;
  if (uHistoriaPlatna < 0.5) { oFarba = vec4(akt, 1.0); return; }

  /* Okolie 3 × 3: rozptyl farby na orezanie histórie a najbližšia hĺbka.
     Najbližšia preto, aby hrana stĺpa proti pozadiu vzala pohyb stĺpa,
     nie pozadia — inak by za ňou ostal lem. */
  vec3 m1 = vec3(0.0), m2 = vec3(0.0);
  vec3 mn = vec3(1e9), mx3 = vec3(-1e9);
  float hl = 1.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)) * uTexel;
    vec3 c = doYCoCg(texture(uAktualny, vUV + o).rgb);
    m1 += c; m2 += c * c;
    mn = min(mn, c); mx3 = max(mx3, c);
    /* Hĺbka stačí v kríži — päť čítaní namiesto deviatich. */
    if (x == 0 || y == 0) hl = min(hl, texture(uHlbka, vUV + o).r);
  }
  m1 /= 9.0; m2 /= 9.0;
  vec3 sigma = sqrt(max(m2 - m1 * m1, vec3(0.0)));

  /* Kde bol tento bod scény v minulom snímku. Posun sa berie z najbližšej
     hĺbky, poloha je stále tento pixel. */
  vec4 k = uSpat * vec4(vUV * 2.0 - 1.0, hl * 2.0 - 1.0, 1.0);
  vec2 predUV = (k.xy / k.w) * 0.5 + 0.5;
  if (k.w <= 0.0 || predUV.x < 0.0 || predUV.x > 1.0 || predUV.y < 0.0 || predUV.y > 1.0) {
    oFarba = vec4(akt, 1.0); return;
  }
  vec3 hist = doYCoCg(historia(predUV));

  /* Orezanie histórie do obalu aktuálneho okolia (variance clipping).
     Pri 1,0 sigma bol obal na hrane taký tesný, že história sa zahodila
     skoro celá a hrana ostala zrnitá ako jediný snímok. 1,25 je bežná
     hodnota; obal sa navyše nepustí za rozsah okolia (min/max), takže
     nevznikne svetlý ani tmavý lem. */
  vec3 lo = max(m1 - sigma * 1.25, mn), hi = min(m1 + sigma * 1.25, mx3);
  vec3 stred = 0.5 * (hi + lo), polo = 0.5 * (hi - lo) + 1e-4;
  vec3 v = hist - stred;
  vec3 a = abs(v / polo);
  float mx = max(a.x, max(a.y, a.z));
  if (mx > 1.0) hist = stred + v / mx;
  /* Catmull-Rom smie na hrane prestreliť; za rozsah okolia nie. */
  hist = clamp(hist, mn, mx3);

  /* Váha aktuálneho snímku. Desatina drží rebrá strechy pokojné; pri
     rýchlom pohybe sa zvýši, aby obraz neťahal. */
  float posunPx = length((predUV - vUV) * uRozmer);
  float alfa = mix(0.10, 0.28, clamp(posunPx / 24.0, 0.0, 1.0));
  /* Po skoku kamery alebo odkrytí úplne inej farby už starý
     pixel nepatrí tej istej ploche. Na tenkej hrane s veľkým
     rozptylom pritom necháme históriu pôsobiť ďalej. */
  alfa = max(alfa, smoothstep(28.0, 72.0, posunPx));
  alfa = max(alfa, smoothstep(0.04, 0.18, abs(v.x) - 2.0 * sigma.x));
  vec3 c = mix(hist, doYCoCg(akt), alfa);
  oFarba = vec4(zYCoCg(c), 1.0);
}
`;

  /* ------------------------------------------------------------- POMOCNÍCI */

  function shader(gl, typ, zdroj) {
    const s = gl.createShader(typ);
    gl.shaderSource(s, zdroj);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error('shader: ' + log);
    }
    return s;
  }

  function program(gl, vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl, gl.VERTEX_SHADER, vs));
    gl.attachShader(p, shader(gl, gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      gl.deleteProgram(p);
      throw new Error('program: ' + log);
    }
    /* Uniformy si vyhľadáme raz. `getUniformLocation` je v horúcej slučke
       prekvapivo drahý — pri šiestich priechodoch a dvadsiatich uniformoch
       to je stovka vyhľadaní na snímok. */
    p.u = new Proxy({}, {
      get(cache, meno) {
        if (!(meno in cache)) cache[meno] = gl.getUniformLocation(p, meno);
        return cache[meno];
      }
    });
    return p;
  }

  /* Farba z CSS reťazca do lineárneho priestoru. Všetky farby v geometrii sú
     v sRGB (tak ich zadal dizajnér aj výrobca), výpočet svetla musí bežať
     v lineárnom — inak sa dva zdroje svetla sčítajú nesprávne a scéna má
     vypláchnuté tiene. */
  const nalinearne = (c) => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);

  function rozlozFarbu(text) {
    let r = 0, g = 0, b = 0, a = 1;
    if (typeof text !== 'string') return [0.5, 0.5, 0.5, 1];
    if (text[0] === '#') {
      const h = text.length === 4
        ? text[1] + text[1] + text[2] + text[2] + text[3] + text[3]
        : text.slice(1, 7);
      const n = parseInt(h, 16);
      r = (n >> 16 & 255) / 255; g = (n >> 8 & 255) / 255; b = (n & 255) / 255;
    } else {
      const m = text.match(/[\d.]+/g);
      if (m) {
        r = (+m[0] || 0) / 255; g = (+m[1] || 0) / 255; b = (+m[2] || 0) / 255;
        if (m.length > 3) a = +m[3];
      }
    }
    return [nalinearne(r), nalinearne(g), nalinearne(b), a];
  }

  /* ------------------------------------------------------------ VYKRESĽOVAČ */

  function vytvor(canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,          /* MSAA si robíme sami vo vlastnom bufferi */
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      /* Zachovaná kresliaca pamäť: test aj export obrázka čítajú z plátna až
         po dokreslení snímku. Bez nej by dostali prázdno. Stojí to trochu
         pamäte navyše, nie výkon. */
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    if (!gl) return null;
    if (!gl.getExtension('EXT_color_buffer_float')) return null;

    let programy;
    try {
      programy = {
        hlavny: program(gl, VS_HLAVNY, FS_HLAVNY),
        tien: program(gl, VS_TIEN, FS_TIEN),
        ssao: program(gl, VS_PLOCHA, FS_SSAO),
        rozostri: program(gl, VS_PLOCHA, FS_ROZOSTRI),
        pozadie: program(gl, VS_PLOCHA, FS_POZADIE),
        ziara: program(gl, VS_PLOCHA, FS_ZIARA),
        ton: program(gl, VS_PLOCHA, FS_TON),
        kopia: program(gl, VS_PLOCHA, FS_KOPIA),
        taa: program(gl, VS_PLOCHA, FS_TAA),
        dekoduj: program(gl, VS_PLOCHA, FS_DEKODUJ)
      };
    } catch (e) {
      if (global.console && console.warn) console.warn('kv-render3d:', e.message);
      return null;
    }

    const maxVzoriek = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const TIEN_ROZMER = Math.min(2048, gl.getParameter(gl.MAX_TEXTURE_SIZE));

    const stav = {
      gl, canvas, programy, maxVzoriek,
      sirka: 0, vyska: 0,
      siet: null,              /* { vao, buffer, pocetNepriehl, pocetPriehl } */
      obal: null,              /* hranice scény */
      ciele: null,             /* vyrovnávacie pamäte */
      tien: null,
      kamera: null,
      slnko: vec3.norm([-0.30, 0.42, 0.86]),
      svetloSlnka: [2.95, 2.90, 2.80],
      zamracene: 0,
      silaAO: 0.62,
      silaZiary: 0.55,
      silaHran: 0.52,
      silaHranStudio: 0.42,
      /* Vinetácia sa na fotografii výrobku nerobí. Pri 0,24 ubrala v rohu
         záberu štrnásť percent jasu a zo svetlej steny štúdia bola sivá —
         práve to robilo z obrazu zašedený render namiesto fotky. Ostáva
         nepatrný zvyšok, ktorý usadí pohľad do stredu. */
      vineta: 0.06,
      /* Dve úrovne kvality. V pohybe ide o plynulosť: menej vzoriek tieňa,
         bez zatienenia v kútoch a bez žiary. Po zastavení sa scéna dokreslí
         naplno. Rozdiel v pohybe nie je vidieť, rozdiel v snímkoch áno. */
      kvalita: { tienVzoriek: 16, ssao: true, ziara: true },
      ladenie: 0,
      ladenieTon: 0,
      /* Slabšia S-krivka nechá na antracite viditeľný spoj stĺpa
         s nosníkom a na svetlom podhľade zachová rebrá. */
      expozicia: 1.04,
      kontrast: 0.62,
      /* Doostrovanie: koľko posunutých snímok sa najviac zbiera. Nula alebo
         jedna znamená jeden snímok, teda správanie bez doostrovania. */
      /* Šestnásť: s Gaussovým filtrom (vzorkaFiltra) je to hrana bez
         viditeľných stupňov aj na monitore s hustotou 1. */
      maxDoostrenia: 16,
      /* Vratné kódovanie konštrukcie pred zlúčením MSAA (KODOVANIE).
         `false` vráti zlučovanie v lineárnom svetle — na porovnanie. */
      kodovanie: true,
      /* Časové vyhladzovanie v pohybe. `false` ho vypne (porovnanie, ladenie). */
      taa: true,
      taaPlatna: false,        /* či história zodpovedá tomuto plátnu a scéne */
      taaIndex: 0,             /* poradie posunu v pohybe, dookola po šestnástich */
      taaPredVP: null,         /* kamera minulého snímku bez posunu */
      taaAktualna: 0,          /* ktorá z dvoch histórií je najnovšia */
      taaZPohybu: false,       /* posledný snímok bol snímok pohybu */
      taaDoostrenie: false,    /* toto doostrenie nadväzuje na pohyb */
      prazdnyVAO: gl.createVertexArray()
    };

    /* --- geometria ---------------------------------------------------- */

    /* Plochy prídu ako polygóny vo svetových súradniciach. Rozložíme ich na
       trojuholníky vejárom — polygóny sú konvexné (vznikajú ako obdĺžniky
       a rezy rovinou), takže vejár stačí a je najlacnejší. */
    stav.nastavScenu = function (plochy, klasifikuj, kluc) {
      stav.tienPlatny = false;
      const g = stav.gl;
      /* Zabalená sieť podľa kľúča. Koverta sa pri prechode cez os pohľadu
         stavia z iných plôch; pri návrate na známy uhol sa zabalené dáta
         len nahrajú na kartu — bez balenia, ktoré na telefóne trvalo desiatky
         milisekúnd a otáčanie v tých miestach trhlo. */
      const PLAVAKOV = 16;
      const zabal = () => {
        let pocetVrcholov = 0;
        for (const f of plochy) if (f.w && f.w.length > 2) pocetVrcholov += (f.w.length - 2) * 3;
        /* História časového vyhladzovania sa zahadzovala pri každej zmene
           siete. Pri otváraní lamiel alebo posúvaní krídel sa sieť mení
           v každom snímku, takže vyhladzovanie nikdy nemalo z čoho brať:
           každý snímok išiel na plátno sám, posunutý o iný zlomok pixela —
           obraz zrnil a po zastavení sa naraz vyhladil (trhnutie). Keď
           ostáva rovnaký počet vrcholov, je to tá istá zostava v inej polohe
           a história platí ďalej: pohnuté lamely z nej vyreže orezanie
           rozptylom okolia (FS_TAA), stojace časti ostanú vyhladené. Pri inej
           zostave (rozmer, doplnok) sa história zahodí ako doteraz. */
        if (!pocetVrcholov) return { pocetVrcholov: 0 };

        const data = new Float32Array(pocetVrcholov * PLAVAKOV);

        /* Nepriehľadné a priehľadné zvlášť: priehľadné sa musia kresliť
           po nepriehľadných a zozadu dopredu, inak sa sklo prekryje samo. */
        const nepriehl = [], priehl = [];
        for (const f of plochy) {
          if (!f.w || f.w.length < 3) continue;
          const farba = rozlozFarbu(f.sourceFill || f.fill);
          (farba[3] < 0.999 ? priehl : nepriehl).push({ f, farba });
        }
        priehl.sort((a, b) => b.f.depthAvg - a.f.depthAvg);

        /* Poradie, ktoré si geometria pýta, je poradie — nie vzdialenosť.
           Doteraz išlo na kartu tak, ako prišlo: čísla ako 50 000, ktoré po
           prenásobení krokom dali plechu takmer meter náskoku v hĺbke. Pri
           streche prístrešku to nebolo vidieť, ale skrutky na nej sa do toho
           metra stratili — na zábere z nich ostali kúsky, ktoré vyzerali ako
           zrno. Z rôznych čísel sa preto spraví rebríček a na kartu ide jeho
           stupeň. Jeden stupeň je pol milimetra hĺbky: dosť na to, aby dve
           plochy v jednej rovine nesúperili, a málo na to, aby detail
           predbehol niečo, čo je pred ním. */
        const stupne = new Map();
        for (const f of plochy) {
          if (!f.w || f.w.length < 3) continue;
          stupne.set((f.bias || 0), 0);
        }
        const kluce = [...stupne.keys()].sort((a, b) => a - b);
        kluce.forEach((k, i) => stupne.set(k, i));

        const hranice = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        const hraniceVrhacov = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        let at = 0;

        const zapis = (polozka) => {
          const { f, farba } = polozka;
          const w = f.w;
          const mat = klasifikuj ? klasifikuj(f) : MATERIALY.zakladny;
          /* Normála: ak ju geometria dodala, veríme jej — je presnejšia než
             dopočet z troch bodov, ktoré môžu byť po reze rovinou takmer
             kolineárne. */
          let n = f.normal;
          if (!n) {
            const a = w[0], b = w[1], c = w[2];
            const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
            const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
            n = vec3.norm(vec3.cross(u, v));
          }
          /* Na dlhom obdĺžnikovom profile stačí poznať vzdialenosť
             ku kraju. Dvojica voľných súradníc unesie polohu na ploche
             bez ďalších vrcholov či viditeľnej uhlopriečky. */
          const lak = mat === MATERIALY.lak || mat === MATERIALY.elox || mat === MATERIALY.lakMat;
          let povrch = mat === MATERIALY.drevo ? 2048 : mat === MATERIALY.zinok || mat === MATERIALY.zinokMat ? 4096
            : mat === MATERIALY.latka ? 8192 : lak ? 16384 : 0;
          /* Tmavé odtiene laku tónovacia krivka stlačí takmer do čiernej:
             antracit RAL 7016 (56, 62, 66) vychádzal na slnku (34, 38, 40) a
             hnedá RAL 8017 bola o polovicu tmavšia než na fotkách realizácií.
             Dorovnáva sa to tu, raz pri stavbe siete. Svetlé sa nemenia. */
          const zdvih = lak && !f.decal
            ? [0, 1, 2].map((k) => 1 + 1.05 * Math.exp(-farba[k] / 0.2)) : [1, 1, 1];
          let dlzka = 0, sirka = 0, os = 0;
          if (povrch === 16384 && w.length === 4 && !f.uv && !f.nv && !f.decal) {
            const a = vec3.sub(w[1], w[0]), b = vec3.sub(w[3], w[0]);
            dlzka = Math.hypot(...a); sirka = Math.hypot(...b);
            if (Math.min(dlzka, sirka) > 25 && Math.max(dlzka, sirka) > 400
              && Math.abs(vec3.dot(a, b)) < dlzka * sirka * 0.001
              && a.every((x, i) => Math.abs(x + w[3][i] - w[2][i]) < 0.1)) {
              const kratka = dlzka < sirka ? a : b;
              const k = kratka.findIndex(x => Math.abs(x) > 0.999 * Math.min(dlzka, sirka));
              if (k >= 0) { os = Math.sign(kratka[k]) * (k + 1); povrch += 32768; }
            }
          }
          const nv = f.nv && f.nv.length === w.length ? f.nv : null;
          for (let i = 1; i < w.length - 1; i++) {
            for (const j of [0, i, i + 1]) {
              const p = w[j], nn = nv ? nv[j] : n;
              data[at] = p[0]; data[at + 1] = p[1]; data[at + 2] = p[2];
              data[at + 3] = nn[0]; data[at + 4] = nn[1]; data[at + 5] = nn[2];
              const od = mat.odraz === undefined ? 1 : mat.odraz;
              data[at + 6] = farba[0] * od * zdvih[0]; data[at + 7] = farba[1] * od * zdvih[1]; data[at + 8] = farba[2] * od * zdvih[2];
              data[at + 9] = mat.kov; data[at + 10] = mat.drsnost;
              /* Príznaky: 1 = podklad, 2 = jednostranná plocha. Sčítané. */
              data[at + 11] = farba[3];
              data[at + 12] = povrch + (f.bg ? 1 : 0) + (f.cull ? 2 : 0) + (mat.sklo ? 4 : 0) + (mat.listie ? 16 : 0)
                + (mat.karta && f.uv ? 32 : 0) + (f.kulisa && !f.bg && f.mat3d !== 'tien' ? 64 : 0) + (f.kulisa && f.mat3d === 'tien' ? 1024 : 0)
                + (mat.omietka ? 8 : 0) + (f.stenaSkry && f.uv ? 128 : 0) + (mat.oknoIzba && f.uv ? 512 : 0)
                + (f.kulisa && f.domova && f.mat3d !== 'tien' ? 65536 : 0);
              /* Kulisa (dom reálnej scény) do hraníc nepatrí: posunula by stred
                 scény, dosah dlažby aj výrez tieňovej mapy. */
              data[at + 13] = (stupne.get(f.bias || 0) || 0) + (mat.poradie || 0);
              if (f.uv) { data[at + 14] = f.uv[j][0]; data[at + 15] = f.uv[j][1]; }
              else if (povrch & 32768) {
                const zaciatok = dlzka < sirka ? j === 0 || j === 3 : j < 2;
                data[at + 14] = zaciatok ? -1 : 1;
                data[at + 15] = os;
              }
              at += PLAVAKOV;
              if (!f.kulisa) for (let k = 0; k < 3; k++) {
                if (p[k] < hranice[k]) hranice[k] = p[k];
                if (p[k] > hranice[k + 3]) hranice[k + 3] = p[k];
                if (!f.bg) {
                  if (p[k] < hraniceVrhacov[k]) hraniceVrhacov[k] = p[k];
                  if (p[k] > hraniceVrhacov[k + 3]) hraniceVrhacov[k + 3] = p[k];
                }
              }
            }
          }
        };

        /* Poradie v buffri: najprv nepriehľadní vrhači, potom nepriehľadný
           podklad, nakoniec priehľadné. Vďaka tomu vie tieňový priechod
           nakresliť prvý úsek jedným `drawArrays` bez ďalšieho buffra. */
        for (const p of nepriehl) if (!p.f.bg && !p.f.kulisa) zapis(p);
        const pocetVrhacov = at / PLAVAKOV;
        for (const p of nepriehl) if (p.f.bg || p.f.kulisa) zapis(p);
        const deliaci = at / PLAVAKOV;
        for (const p of priehl) zapis(p);
        /* Strecha pre zakrytie oblohy: nepriehľadné plochy výrobku v hornej
           časti (do 40 cm pod vrchom). Obdĺžnik ich pôdorysu, výška spodku
           a krytie — podiel plochy, ktorú naozaj pokrývajú plochy hľadiace
           nahor (lamely s medzerami menej, plech celý, sklo takmer nič). */
        let strecha = null;
        {
          let zMax = -Infinity;
          for (const p of nepriehl) { const f = p.f; if (f.kulisa || f.bg || f.stena || f.houseWall) continue; for (const q of f.w) if (q[2] > zMax) zMax = q[2]; }
          if (Number.isFinite(zMax)) {
            const r = [Infinity, Infinity, -Infinity, -Infinity]; let zSpodok = Infinity, plocha = 0;
            for (const p of nepriehl) {
              const f = p.f; if (f.kulisa || f.bg || f.stena || f.houseWall) continue;
              if (!f.w.every((q) => q[2] >= zMax - 400)) continue;
              for (const q of f.w) { r[0] = Math.min(r[0], q[0]); r[1] = Math.min(r[1], q[1]); r[2] = Math.max(r[2], q[0]); r[3] = Math.max(r[3], q[1]); zSpodok = Math.min(zSpodok, q[2]); }
              const nz = f.normal ? f.normal[2] : 0;
              if (nz > 0.5) { let a2 = 0; for (let i = 0; i < f.w.length; i++) { const a = f.w[i], b = f.w[(i + 1) % f.w.length]; a2 += a[0] * b[1] - b[0] * a[1]; } plocha += Math.abs(a2) / 2; }
            }
            const pod = (r[2] - r[0]) * (r[3] - r[1]);
            if (pod > 1e5) strecha = [r[0], r[1], r[2], r[3], zSpodok, Math.max(0, Math.min(1, plocha / pod))];
          }
        }
        return { data, at, deliaci, pocetVrhacov, hranice, hraniceVrhacov, pocetVrcholov, strecha };
      };
      if (!stav.pamatSieti) stav.pamatSieti = new Map();
      let z = kluc ? stav.pamatSieti.get(kluc) : null;
      if (z) { stav.pamatSieti.delete(kluc); stav.pamatSieti.set(kluc, z); }
      else {
        z = zabal();
        if (kluc && z.pocetVrcholov) {
          stav.pamatSieti.set(kluc, z);
          while (stav.pamatSieti.size > 8) stav.pamatSieti.delete(stav.pamatSieti.keys().next().value);
        }
      }
      const pocetVrcholov = z.pocetVrcholov;
      if (pocetVrcholov !== stav.pocetVrcholovSiete) stav.taaPlatna = false;
      stav.pocetVrcholovSiete = pocetVrcholov;
      if (!pocetVrcholov) { stav.siet = null; return; }
      const { data, at, deliaci, pocetVrhacov, hranice, hraniceVrhacov } = z;
      stav.strecha = z.strecha || null;

      if (!stav.siet) {
        stav.siet = { vao: g.createVertexArray(), buffer: g.createBuffer(), kapacita: 0 };
      }
      const s = stav.siet;
      g.bindVertexArray(s.vao);
      g.bindBuffer(g.ARRAY_BUFFER, s.buffer);
      if (data.byteLength > s.kapacita) {
        g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW);
        s.kapacita = data.byteLength;
      } else {
        g.bufferSubData(g.ARRAY_BUFFER, 0, data);
      }
      const krok = PLAVAKOV * 4;
      g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 3, g.FLOAT, false, krok, 0);
      g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 3, g.FLOAT, false, krok, 12);
      g.enableVertexAttribArray(2); g.vertexAttribPointer(2, 3, g.FLOAT, false, krok, 24);
      g.enableVertexAttribArray(3); g.vertexAttribPointer(3, 4, g.FLOAT, false, krok, 36);
      g.enableVertexAttribArray(4); g.vertexAttribPointer(4, 1, g.FLOAT, false, krok, 52);
      g.enableVertexAttribArray(5); g.vertexAttribPointer(5, 2, g.FLOAT, false, krok, 56);
      g.bindVertexArray(null);

      s.pocetNepriehl = deliaci;
      s.pocetCelkom = at / PLAVAKOV;
      stav.obal = hranice;
      stav.obalVrhacov = Number.isFinite(hraniceVrhacov[0]) ? hraniceVrhacov : null;
      /* Do tieňovej mapy sa kreslia len vrhači. Podklad by do nej priniesol
         obrovskú plochu, ktorá tam nemá čo robiť, a v mieste dotyku stĺpa
         by so sebou súperil o hĺbku. */
      s.pocetVrhacov = pocetVrhacov;
    };

    /* --- kamera -------------------------------------------------------- */

    /* Kamera sa preberá presne z doterajšieho premietania, aby sa model
       usadil do záberu rovnako a všetka logika priblíženia a dosadenia
       ostala platná. `ox`/`oy` sú posun stredu obrazu, preto všeobecný
       zrezaný ihlan a nie symetrická matica. */
    stav.nastavKameru = function (k) {
      /* Kamera pre nahrávanie videa (zhoda s fotkou realizácie): presná
         poloha oka, bod, kam sa pozerá, a zvislý uhol záberu.
         window.KV_KAMERA = { oko: [x, y, z], ciel: [x, y, z], fov: stupne }
         v milimetroch scény. Na webe nie je nastavená a nič sa nemení. */
      let presna = null;
      try { presna = global.KV_KAMERA || null; } catch (e) {}
      if (presna && Array.isArray(presna.oko) && Array.isArray(presna.ciel) && presna.fov > 1) {
        const d = vec3.sub(presna.oko, presna.ciel);
        const dl = vec3.len(d) || 1;
        k = Object.assign({}, k, { target: presna.ciel.slice(), smer: vec3.mul(d, 1 / dl), DIST: dl, presnaFov: presna.fov, presnaRoll: Number(presna.roll) || 0 });
      }
      const { VW, VH, scale, ox, oy, DIST, target, smer } = k;
      const oko = vec3.add(target, vec3.mul(smer, DIST));

      /* Pohľadová matica sa neskladá cez `lookAt`, ale presne z tých osí,
         v ktorých premieta zvyšok konfigurátora.

         Dôvod je vážny: bežný `lookAt` má os doprava ako cross(hore, dozadu),
         čo je opačná strana, než akú používa doterajšie premietanie. Model sa
         tým zrkadlil — a na prístrešku, ktorý je skoro symetrický, to nie je
         na prvý pohľad vidieť. Vidieť to bolo až na aute: stálo na opačnej
         strane než v skutočnosti, rovnako box aj spád strechy. Osi preto
         vychádzajú z tých istých vzorcov ako `project`, ktorým merajú aj
         kontroly.

           doprava  ( cos az,  sin az, 0 )
           hore     ( sin az · sin el, −cos az · sin el, cos el )
           dozadu   (−sin az · cos el,  cos az · cos el, sin el )   = smer */
      const ce = Math.hypot(smer[0], smer[1]);          /* cos(el) */
      const se = smer[2];                                /* sin(el) */
      const ca = ce > 1e-9 ?  smer[1] / ce : 1;          /* cos(az) */
      const sa = ce > 1e-9 ? -smer[0] / ce : 0;          /* sin(az) */
      let doprava = [ca, sa, 0];
      let hore = [sa * se, -ca * se, ce];
      /* Náklon fotoaparátu (stupne) — len kamera pre video. */
      if (k.presnaRoll) {
        const rr = k.presnaRoll * Math.PI / 180, cr = Math.cos(rr), sr = Math.sin(rr);
        const d0 = doprava, h0 = hore;
        doprava = [d0[0] * cr + h0[0] * sr, d0[1] * cr + h0[1] * sr, d0[2] * cr + h0[2] * sr];
        hore = [h0[0] * cr - d0[0] * sr, h0[1] * cr - d0[1] * sr, h0[2] * cr - d0[2] * sr];
      }
      const dozadu = [smer[0], smer[1], smer[2]];
      const pohlad = new Float32Array([
        doprava[0], hore[0], dozadu[0], 0,
        doprava[1], hore[1], dozadu[1], 0,
        doprava[2], hore[2], dozadu[2], 0,
        -vec3.dot(doprava, oko), -vec3.dot(hore, oko), -vec3.dot(dozadu, oko), 1
      ]);

      /* Orezové roviny sa priložia tesne na scénu. Doterajších 2 % z
         vzdialenosti kamery dávalo pomer blízka : diaľka okolo 1 : 200 a pri
         takom rozsahu nezvládne ani 24-bitová hĺbka rozlíšiť dve strany
         plechu hrubého pol milimetra — na podhľade aj na streche z toho boli
         bodkované škvrny, kde si horná a spodná plocha vymieňali prvenstvo.
         Priložené roviny dajú pomer okolo 1 : 2 a súboj zmizne. */
      const o = stav.obal;
      const polomerScény = o
        ? Math.hypot(o[3] - o[0], o[4] - o[1], o[5] - o[2]) / 2
        : DIST * 0.5;
      const rezerva = Math.max(polomerScény * 1.25, DIST * 0.08);
      let near = Math.max(DIST - rezerva, DIST * 0.04, 1);
      let far = DIST + rezerva;
      /* Reálna scéna: veľký trávnik siaha ~400 m za obal obletu kamery.
         Kým ho orezávala zadná rovina, bola v tráve ostrá vodorovná čiara
         a za ňou len pozadie bez kresby. Blízka rovina ostáva, takže
         presnosť hĺbky pri stavbe sa nemení. */
      if (stav.prostredie) far = Math.max(far, DIST * 2.2 + 420000);
      /* Blízka kamera videa vidí aj dom a stromy ďaleko za stavbou. */
      if (k.presnaFov) { near = Math.max(400, Math.min(near, DIST * 0.35)); far = DIST + 90000; }
      const m = near / DIST;
      let l = (0 - ox) / scale * m;
      let r = (VW - ox) / scale * m;
      let t = (oy) / scale * m;
      let b = (oy - VH) / scale * m;
      if (k.presnaFov) {
        /* Symetrický záber so stredom v strede obrazu — tak fotí telefón. */
        t = near * Math.tan(k.presnaFov * Math.PI / 360); b = -t;
        r = t * (VW / VH); l = -r;
      }

      const projekcia = mat4.frustum(l, r, b, t, near, far);
      stav.kamera = {
        oko, target, projekcia, pohlad,
        pohladProjekcia: mat4.mul(projekcia, pohlad),
        near, far, DIST
      };
    };

    /* Prepnutie kvality. `pohyb` znamená, že používateľ práve ťahá modelom,
       `stupen` 0 až 2 je to, koľko toho stroj unesie.

       Podstatné je, čo sa pri slabšom stroji uberá: výpočet, nie rozlíšenie.
       Doteraz si vykresľovač v pohybe sám zmenšoval plátno až na 0,4 —
       a práve to divák vidí ako kockovanie, lebo hrany profilu prestanú byť
       hrany. Počet vzoriek tieňa, zatienenie v kútoch a žiara sú pritom veci,
       ktoré pri otáčaní nikto nerozozná. Kreslí sa preto vždy v plných
       pixeloch displeja a šetrí sa na tom, čo nevidieť. */
    stav.nastavKvalitu = function (pohyb, stupen) {
      const st = Math.max(0, Math.min(2, stupen === undefined ? 2 : stupen | 0));
      /* V pohybe a v pokoji musí byť obraz ten istý.

         Doteraz sa počas ťahania vypínalo zatienenie v kútoch, žiara aj
         kresba dlažby. Každá z nich mení tón celého záberu, takže po pustení
         myši obraz zmenil farbu a divák to videl ako skok. To je horšie než
         pár snímok navyše: kto model otáča, porovnáva tvar, a keď sa mu pod
         rukou mení aj farba, nevie, čo vlastne vidí.

         Pri otáčaní sa preto šetrí na počte vzoriek tieňa a zatienenia
         v kútoch. Obe vrstvy ostávajú zapnuté. */
      stav.kvalita = {
        /* Silný stroj (stupeň 2) má v pohybe 12 vzoriek tieňa: s ôsmimi bol
           okraj tieňa lamiel počas otvárania zrnitý a pri zastavení zmäkol. */
        /* Menej vzoriek v pohybe robilo na plochách (ZIP roleta, panely)
           fľaky, ktoré po pustení zmizli. Slabý stroj (stupeň 0) šetrí
           naďalej, ostatné kreslia v pohybe rovnako ako v pokoji. */
        tienVzoriek: pohyb ? (st === 0 ? 8 : 16) : (st === 0 ? 12 : 16),
        ssao: true, ziara: true, podkladDetail: true, stupen: st, pohyb: Boolean(pohyb),
        vzoriek: stav.maxVzoriek
      };
    };

    /* Koľko svetla vráti zem. Je to odrazivosť podkladu krát to, čo naň
       dopadne — priame slnko podľa jeho výšky plus obloha — delené π, lebo
       ide o jas, nie o ožiarenie. Súčiniteľ na konci je za viacnásobný
       odraz, ktorý sa inak nepočíta. */
    /* Tri smery oblohy pre rozptýlené svetlo — hore, do boku, dole.
       Počítajú sa tými istými číslami, aké má shader, len raz za snímok
       namiesto raz za pixel. Bok je pri dvadsiatich stupňoch nad horizontom:
       tam smeruje priemer pologule, ktorú vidí zvislá stena. */
    stav.ozarenieSmery = function () {
      if (stav.prostredie && stav.prostredie.ozarenie) {
        const o = stav.prostredie.ozarenie;
        return { hore: new Float32Array(o.hore), bok: new Float32Array(o.bok), dole: stav.odrazZeme() };
      }
      const z = stav.zamracene > 0.5 ? 1 : stav.zamracene;
      const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const zenit = mix3(NEBO.zenitJasno, NEBO.zenitZamrac, z);
      const horiz = mix3(NEBO.horizJasno, NEBO.horizZamrac, z);
      /* t = pow(dir.z, 0.42) pre dir.z = 0,2148, teda smer (1, 0, 0,22) */
      const tBok = Math.pow(0.21478, 0.42);
      return {
        hore: new Float32Array(zenit),
        bok: new Float32Array(mix3(horiz, zenit, tBok)),
        dole: stav.odrazZeme()
      };
    };

    stav.odrazZeme = function () {
      const s = stav.slnko, i = stav.svetloSlnka, z = Math.max(0, s[2]);
      const obloha = stav.zamracene > 0.5 ? 0.62 : 0.42;
      const odrazivost = (stav.prostredie && stav.prostredie.odrazivostZeme)
        || stav.odrazivostPodkladu || [0.34, 0.33, 0.31];
      /* Podhľad strechy je celý v tieni a svieti ho len to, čo sa odrazí
         od zeme. Jeden odraz je málo: svetlo sa medzi dlažbou, autom a
         podhľadom odrazí viackrát, a práve preto je pod skutočným
         prístreškom vidieť tvar profilu, nie čierna diera. Kým bol
         súčiniteľ 1,35, vychádzali kanály vlny na podhľade tmavé a plech
         medzi väznicami vyzeral, akoby tam chýbal. */
      const k = (x, j) => odrazivost[j] * (x * z + obloha) / Math.PI * 2.00;
      return new Float32Array([k(i[0], 0), k(i[1], 1), k(i[2], 2)]);
    };

    stav.nastavSvetlo = function (s) {
      if (s.odrazivostPodkladu) stav.odrazivostPodkladu = s.odrazivostPodkladu;
      if (s.slnko) {
        const novy = vec3.norm(s.slnko);
        if (Math.abs(novy[0] - stav.slnko[0]) + Math.abs(novy[1] - stav.slnko[1])
          + Math.abs(novy[2] - stav.slnko[2]) > 1e-6) stav.tienPlatny = false;
        stav.slnko = novy;
      }
      if (s.zamracene !== undefined) {
        if (s.zamracene !== stav.zamracene) stav.tienPlatny = false;
        stav.zamracene = s.zamracene;
      }
      if (s.svetloSlnka) stav.svetloSlnka = s.svetloSlnka;
    };

    /* --- reálna scéna ---------------------------------------------------

       Štúdio (biele pozadie) ostáva predvolené. Reálna scéna je voľba: obloha
       z fotografie, trávnik okolo spevnenej plochy a podľa scény dom. Mapa
       oblohy aj trávy prichádza ako obrázok; kým sa nenačíta, kreslí sa
       štúdio, takže sa nikdy nečaká na prázdne plátno.

       `nastavProstredie(null)` vráti štúdio. */
    stav.prostredie = null;
    function texturaZObrazka(obr, opakovat, alfa) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      /* Listy majú priehľadnosť; bez predvynásobenia, inak by okraj listu
         stmavol do čiernej. */
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, obr);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, opakovat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      /* Dlažba a tráva sa vidia skoro vždy pod ostrým uhlom; pri 8× sa
         v polovici dvora rozmazali. 16× je strop bežných kariet a stojí
         len pár čítaní navyše na tých plochách. */
      if (an && opakovat) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT,
        Math.min(16, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      gl.bindTexture(gl.TEXTURE_2D, null);
      return t;
    }
    stav.nastavProstredie = function (p) {
      /* Varianty shaderov s reálnou scénou sa preložia až pri prvom
         zapnutí scény — štúdio za ne neplatí ani pri načítaní. */
      if (p && !stav.programy.hlavnyP) {
        try {
          const sP = (zdroj) => zdroj.replace(HLAVICKA, HLAVICKA + '#define PROSTREDIE 1\n');
          stav.programy.hlavnyP = program(gl, VS_HLAVNY, sP(FS_HLAVNY));
          stav.programy.pozadieP = program(gl, VS_POZADIE_ZA, sP(FS_POZADIE));
        } catch (e) {
          if (global.console && console.warn) console.warn('kv-render3d prostredie:', e.message);
          p = null;
        }
      }
      const stare = stav.prostredie;
      if (stare) ['oblohaT', 'travaT', 'trava2T', 'travaNT', 'listyT', 'dlazbaT', 'dlazbaNT'].forEach((k) => stare[k] && gl.deleteTexture(stare[k]));
      stav.prostredie = null;
      stav.tienPlatny = false;
      stav.taaPlatna = false;
      if (!stav.slnkoStudia) stav.slnkoStudia = stav.slnko;
      stav.slnko = stav.slnkoStudia;
      if (!p || !p.obloha || !p.trava) return;
      /* Slnko stojí tam, kde je na fotografii oblohy — inak by tiene
         nesedeli so svetlom, ktoré vidno na oblohe. */
      if (p.slnko) stav.slnko = vec3.norm(p.slnko);
      stav.prostredie = Object.assign({}, p, {
        oblohaT: texturaZObrazka(p.obloha, false),
        travaT: texturaZObrazka(p.trava, true),
        trava2T: texturaZObrazka(p.trava2 || p.trava, true),
        travaNT: p.travaN ? texturaZObrazka(p.travaN, true) : null,
        listyT: p.listy ? texturaZObrazka(p.listy, false, true) : null,
        dlazbaT: p.dlazba ? texturaZObrazka(p.dlazba, true) : null,
        dlazbaNT: p.dlazbaN ? texturaZObrazka(p.dlazbaN, true) : null
      });
    };
    stav.vProstredi = () => Boolean(stav.prostredie);
    stav.uniformyProstredia = function (P, kresliZem) {
      const e = stav.prostredie;
      gl.uniform1f(P.u.uProstredie, e ? 1 : 0);
      if (!e) return;
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, e.oblohaT);
      gl.uniform1i(P.u.uOblohaMapa, 5);
      gl.uniform1f(P.u.uOblohaOtoc, e.otocenie || 0);
      gl.uniform1f(P.u.uOblohaV, e.oblohaV || 1);
      gl.uniform1f(P.u.uOblohaLod, e.oblohaLod || 0);
      gl.uniform1f(P.u.uOblohaJas, e.jas || 1);
      gl.uniform3fv(P.u.uZemDalka, e.zemDalka || [0.10, 0.13, 0.06]);
      if (kresliZem) {
        gl.activeTexture(gl.TEXTURE6);
        gl.bindTexture(gl.TEXTURE_2D, e.travaT);
        gl.uniform1i(P.u.uTrava, 6);
        gl.uniform1f(P.u.uTravaJas, e.travaJas || 1);
        const d = e.dlazba || [-1e9, -1e9, 1e9, 1e9];
        gl.uniform4f(P.u.uDlazba, d[0], d[1], d[2], d[3]);
        gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, e.trava2T); gl.uniform1i(P.u.uTrava2, 7);
        gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, e.travaNT || e.travaT); gl.uniform1i(P.u.uTravaN, 8);
        gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D, e.listyT || e.travaT); gl.uniform1i(P.u.uListy, 9);
        gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D, e.dlazbaT || e.travaT); gl.uniform1i(P.u.uDlazbaTex, 10);
        gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, e.dlazbaNT || e.travaNT || e.travaT); gl.uniform1i(P.u.uDlazbaN, 11);
      }
      gl.activeTexture(gl.TEXTURE0);
    };

    /* --- vyrovnávacie pamäte ------------------------------------------- */

    function textura(w, h, format, typ, filter) {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0,
        format === gl.RGBA16F ? gl.RGBA : (format === gl.DEPTH_COMPONENT24 ? gl.DEPTH_COMPONENT : gl.RGBA),
        typ, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter || gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter || gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    }

    function pripravCiele(w, h) {
      const vzoriek = Math.max(1, Math.min(stav.maxVzoriek,
        (stav.kvalita && stav.kvalita.vzoriek) || stav.maxVzoriek));
      const c = stav.ciele;
      if (c && c.w === w && c.h === h && c.vzoriek === vzoriek) return c;
      if (c) zrus(c);
      const msaa = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, msaa);
      const farbaRB = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, farbaRB);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, vzoriek, gl.RGBA16F, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, farbaRB);
      const normRB = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, normRB);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, vzoriek, gl.RGBA8, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.RENDERBUFFER, normRB);
      const hlbkaRB = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, hlbkaRB);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, vzoriek, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, hlbkaRB);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);

      const rozlisFB = gl.createFramebuffer();
      const farbaT = textura(w, h, gl.RGBA16F, gl.HALF_FLOAT);
      const normT = textura(w, h, gl.RGBA8, gl.UNSIGNED_BYTE);
      const hlbkaT = textura(w, h, gl.DEPTH_COMPONENT24, gl.UNSIGNED_INT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, rozlisFB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, farbaT, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, normT, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, hlbkaT, 0);

      const aw = Math.max(1, w >> 1), ah = Math.max(1, h >> 1);
      const aoFB = gl.createFramebuffer(), aoT = textura(aw, ah, gl.RGBA8, gl.UNSIGNED_BYTE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, aoFB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, aoT, 0);
      const ao2FB = gl.createFramebuffer(), ao2T = textura(aw, ah, gl.RGBA8, gl.UNSIGNED_BYTE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ao2FB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ao2T, 0);

      const zw = Math.max(1, w >> 2), zh = Math.max(1, h >> 2);
      const ziaraFB = gl.createFramebuffer(), ziaraT = textura(zw, zh, gl.RGBA16F, gl.HALF_FLOAT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, ziaraFB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ziaraT, 0);

      /* Zbierka doostrenia. Sčítavajú sa do nej hotové snímky toho istého
         pohľadu, každý posunutý o zlomok pixela. Šestnásťbitové plávajúce
         čísla preto, že priemer dvanástich snímok sa v ôsmich bitoch
         zaokrúhli na pásy. */
      const zbierFB = gl.createFramebuffer(), zbierT = textura(w, h, gl.RGBA16F, gl.HALF_FLOAT);
      gl.bindFramebuffer(gl.FRAMEBUFFER, zbierFB);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, zbierT, 0);

      /* Dve histórie časového vyhladzovania: z jednej sa číta minulý
         snímok, do druhej sa píše nový, a potom si úlohy vymenia. */
      const histFB = [], histT = [];
      for (let i = 0; i < 2; i++) {
        histFB.push(gl.createFramebuffer());
        histT.push(textura(w, h, gl.RGBA16F, gl.HALF_FLOAT));
        gl.bindFramebuffer(gl.FRAMEBUFFER, histFB[i]);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, histT[i], 0);
      }
      stav.taaPlatna = false;

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return (stav.ciele = {
        w, h, vzoriek, aw, ah, zw, zh,
        msaa, farbaRB, normRB, hlbkaRB,
        rozlisFB, farbaT, normT, hlbkaT,
        aoFB, aoT, ao2FB, ao2T, ziaraFB, ziaraT, zbierFB, zbierT, histFB, histT
      });
    }

    function zrus(c) {
      for (const k of ['msaa', 'rozlisFB', 'aoFB', 'ao2FB', 'ziaraFB', 'zbierFB']) if (c[k]) gl.deleteFramebuffer(c[k]);
      for (const k of ['farbaRB', 'normRB', 'hlbkaRB']) if (c[k]) gl.deleteRenderbuffer(c[k]);
      for (const k of ['farbaT', 'normT', 'hlbkaT', 'aoT', 'ao2T', 'ziaraT', 'zbierT']) if (c[k]) gl.deleteTexture(c[k]);
      for (const fb of c.histFB || []) gl.deleteFramebuffer(fb);
      for (const t of c.histT || []) gl.deleteTexture(t);
    }

    function pripravTien() {
      /* Rozmer mapy sa riadi tým, čo stroj unesie. Mapa sa prekresľuje len
         pri zmene modelu alebo slnka, ale práve vtedy je najdrahšia: dvadsať
         tisíc trojuholníkov cez celú jej plochu. Na slabšom stroji stačí
         polovičná — okraj tieňa je o vlások hrubší a nikto si to pri ťahaní
         posuvníka nevšimne. */
      /* Podľa stupňa stroja, nie podľa pohybu: prepnutie rozmeru znamená
         prekresliť celú mapu, a to práve v okamihu, keď sa model pohne
         alebo zastaví — divák to videl ako trhnutie a skok ostrosti tieňa. */
      const chcem = stav.kvalita && stav.kvalita.stupen === 0
        ? Math.min(1024, TIEN_ROZMER) : TIEN_ROZMER;
      if (stav.tien && stav.tien.rozmer !== chcem) {
        gl.deleteFramebuffer(stav.tien.fb);
        gl.deleteTexture(stav.tien.t);
        stav.tien = null;
        stav.tienPlatny = false;
      }
      if (stav.tien) return stav.tien;
      const fb = gl.createFramebuffer();
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, chcem, chcem, 0,
        gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      /* NEAREST, nie LINEAR. Hĺbková textúra v tomto formáte nie je vo WebGL2
         filtrovateľná bez porovnávacieho vzorkovača — s LINEAR je textúra
         neúplná a čítanie z nej vráti nulu. Na obraze to znamená, že celá
         scéna je „za niečím", teda celá v tieni. Mäkkosť okraja aj tak robí
         šestnásť pootočených vzoriek, nie filtrovanie. */
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return (stav.tien = { fb, t, rozmer: chcem });
    }

    /* Matica slnka. Ortografický pohľad presne na obal scény — keby bol
       väčší, tieňová mapa by plytvala rozlíšením na prázdno a okraj tieňa
       by bol hranatý. */
    function slnkoMatica() {
      /* Obal vrhačov, nie celej scény. Dlažba je stokrát väčšia než
         prístrešok a keby určovala rozmer tieňovej mapy, na stĺp by pripadli
         dva texely a jeho tieň by bol schodovitý. Dlažba tieň nevrhá, iba ho
         prijíma — a čo padne mimo mapy, je aj tak na slnku. */
      const o = stav.obalVrhacov || stav.obal;
      if (!o) return mat4.identity();
      const stred = [(o[0] + o[3]) / 2, (o[1] + o[4]) / 2, (o[2] + o[5]) / 2];
      const polomer = Math.hypot(o[3] - o[0], o[4] - o[1], o[5] - o[2]) / 2 * 1.06;
      stav.tienPolomer = polomer;
      const oko = vec3.add(stred, vec3.mul(stav.slnko, polomer * 2.4));
      const pohlad = mat4.lookAt(oko, stred, Math.abs(stav.slnko[2]) > 0.99 ? [0, 1, 0] : [0, 0, 1]);
      const proj = mat4.ortho(-polomer, polomer, -polomer, polomer, polomer * 0.2, polomer * 4.8);
      return mat4.mul(proj, pohlad);
    }

    /* --- kreslenie ------------------------------------------------------ */

    /* Haltonova postupnosť. Dvanásť bodov v štvorci pixela, rozložených tak,
       že žiadne dva nie sú blízko pri sebe — na rozdiel od náhodných čísel,
       ktoré sa zhlukujú a nechajú v pixeli diery. Základy 2 a 3 sú tá istá
       dvojica, akú používa každý renderer s progresívnym doostrovaním. */
    function halton(index, zaklad) {
      let v = 0, f = 1 / zaklad, i = index;
      while (i > 0) { v += (i % zaklad) * f; i = Math.floor(i / zaklad); f /= zaklad; }
      return v;
    }

    /* Kamera pre jeden snímok doostrovania. Celý obraz sa posunie o zlomok
       pixela — a keďže sa snímky spriemerujú, výsledok je taký, ako keby sa
       každý pixel vzorkoval na dvanástich miestach namiesto štyroch.

       Práve to je liek na to, čo na prístrešku najviac bilo do očí: vlna
       trapézového plechu má na obrazovke pri bežnom zábere menej než pixel
       na rebro. Štyri vzorky MSAA z nej nespravia hladký tón, ale bodky —
       raz sa trafí vrch rebra, raz jeho tmavý bok. Rovnaký problém má
       lemovanie, skrutky aj vzdialené mreže. */
    /* Posun a váha vzorky doostrenia v pokoji — rekonštrukčný filter.

       Doteraz mala každá z dvanástich vzoriek rovnakú váhu a ležala v tom
       istom pixeli: to je filter v tvare štvorca, ostrý ako pixel sám. Hrana
       z neho vyjde presne, ale so schodmi, ktoré oko pri tenkom profile na
       svetlom pozadí číta ako rastrovanie. Offline renderery (Cycles,
       Arnold, V-Ray) preto skladajú vzorky Gaussovým filtrom širokým
       jeden a pol pixela: vzorky siahajú kúsok do susedov a čím ďalej od
       stredu, tým menej vážia. Hrana je potom plynulá ako na fotografii
       a plocha ostáva ostrá — jej farba sa od suseda nelíši. */
    const FILTER_POLOMER = 0.85;   /* px, kam siahajú vzorky */
    const FILTER_SIGMA = 0.42;     /* px, šírka Gaussovho zvona */
    function vzorkaFiltra(n) {
      if (!n) return { dx: 0, dy: 0, vaha: 1 };
      const dx = (halton(n + 1, 2) - 0.5) * 2 * FILTER_POLOMER;
      const dy = (halton(n + 1, 3) - 0.5) * 2 * FILTER_POLOMER;
      return { dx, dy, vaha: Math.exp(-(dx * dx + dy * dy) / (2 * FILTER_SIGMA * FILTER_SIGMA)) };
    }

    /* Kamera posunutá o (dxPx, dyPx) pixelov. */
    function posunutaKamera(k, dxPx, dyPx, sirka, vyska) {
      if (!dxPx && !dyPx) return k;
      const dx = dxPx * 2 / sirka;
      const dy = dyPx * 2 / vyska;
      const pr = new Float32Array(k.projekcia);
      pr[8] += dx;
      pr[9] += dy;
      return {
        oko: k.oko, target: k.target, projekcia: pr, pohlad: k.pohlad,
        pohladProjekcia: mat4.mul(pr, k.pohlad),
        near: k.near, far: k.far, DIST: k.DIST
      };
    }

    function plocha(p, nastav) {
      gl.useProgram(p);
      if (nastav) nastav();
      gl.bindVertexArray(stav.prazdnyVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    /* `vzorka` je poradie snímku doostrovania. Nula je prvý — ten scénu
       nakreslí tak, ako ju vidí kamera, a zbierku ním prepíše. Každý ďalší
       pridá do priemeru jeden posunutý snímok. */
    stav.kresli = function (sirka, vyska, vzorka) {
      const s = stav.siet;
      if (!s || !stav.kamera) return false;
      const c = pripravCiele(sirka, vyska);
      const n = Math.max(0, vzorka | 0);
      const pohyb = Boolean(stav.kvalita && stav.kvalita.pohyb);
      /* Časové vyhladzovanie beží v pohybe a v prvých snímkoch pokoja. Tie
         majú v zbierke len pár vzoriek — menej, než už nazbierala história
         z pohybu —, takže by sa po pustení obraz na okamih zhoršil. Od
         ôsmej vzorky je zbierka rovnako hladká a presnejšia, ide na
         plátno ona. */
      /* V pokoji len hneď po pustení otáčania. Keď sa v pokoji zmení scéna
         bez pohybu kamery — pribudne auto, zmení sa farba —, história ju
         nepozná a nové auto by v nej na slabom stroji ostalo priesvitné.
         Taký snímok ide po starom cez zbierku a história sa zahodí. */
      if (pohyb) stav.taaZPohybu = true;
      else if (n === 0) {
        stav.taaDoostrenie = Boolean(stav.taaZPohybu && stav.taaPlatna);
        stav.taaZPohybu = false;
      }
      const taa = stav.taa !== false && (pohyb || (n < 8 && stav.taaDoostrenie));
      if (!taa && !pohyb && n === 0) stav.taaPlatna = false;
      /* V pohybe je každý snímok posunutý o iný zlomok pixela — z toho
         časové vyhladzovanie skladá vzorky. V pokoji posun určuje poradie
         vzorky doostrovania ako doteraz. */
      let posunX = 0, posunY = 0, vahaVzorky = 1;
      if (pohyb && stav.taa !== false) {
        /* Šestnásť posunov: pri ôsmich ostávali v pixeli miesta, kam
           žiadna vzorka nepadla, a šikmá hrana v pohybe jemne pulzovala. */
        const i = 2 + (stav.taaIndex++ % 16);
        posunX = halton(i, 2) - 0.5;
        posunY = halton(i, 3) - 0.5;
      } else if (!pohyb) {
        const v = vzorkaFiltra(n);
        posunX = v.dx; posunY = v.dy; vahaVzorky = v.vaha;
      }
      const kam = posunutaKamera(stav.kamera, posunX, posunY, sirka, vyska);
      const t = pripravTien();
      if (!stav.tienPolomer) slnkoMatica();
      const sm = slnkoMatica();
      /* Svetová veľkosť jedného texela tieňovej mapy — z nej vychádza posun
         po normále. Dva a pol texela stačia aj na plochu skoro rovnobežnú
         so slnkom a pritom neodlepia tieň od päty stĺpa. */
      stav.posunPoNormale = stav.tienPolomer ? (2.0 * stav.tienPolomer / t.rozmer) * 2.5 : 4;

      /* --- 1 · tieňová mapa -------------------------------------------- */
      /* Kreslí sa len vtedy, keď sa zmenila geometria alebo slnko. Pri
         otáčaní sa nemení ani jedno, takže by z nej vyšla tá istá mapa —
         a pritom je to najdrahší priechod celého snímku: dvadsaťštyri tisíc
         trojuholníkov a plocha dva tisíc krát dva tisíc pixelov. Za jedno
         ťahanie je to zopár stoviek zbytočných priechodov. */
      /* Autá v reálnej scéne vrhajú skutočný tieň. Mapa sa kreslí len pri
         zmene, takže keď sa auto pridá, presunie alebo zmizne, treba ju
         prekresliť — o to sa stará podpis vybavenia. */
      const vybavenieTien = stav.prostredie && stav.kresliNavyse && stav.kresliNavyse.tien
        && stav.kresliNavyse.aktivne !== false ? stav.kresliNavyse : null;
      const podpisVybavenia = vybavenieTien && vybavenieTien.tienPodpis ? vybavenieTien.tienPodpis() : '';
      if (podpisVybavenia !== (stav.podpisVybavenia || '')) { stav.podpisVybavenia = podpisVybavenia; stav.tienPlatny = false; stav.taaPlatna = false; }
      if (!stav.tienPlatny) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
      gl.viewport(0, 0, t.rozmer, t.rozmer);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      /* Žiadne orezávanie stien: geometria prístrešku nemá dôsledné
         navinutie — sú v nej obojstranné plechy hrúbky pol milimetra aj
         kusy vzniknuté rezom rovinou. Orezanie by z tieňovej mapy vymazalo
         polovicu strechy. Posun proti samotieneniu rieši normála v shaderi. */
      gl.disable(gl.CULL_FACE);
      gl.useProgram(stav.programy.tien);
      gl.uniformMatrix4fv(stav.programy.tien.u.uSlnkoMatica, false, sm);
      gl.uniform1f(stav.programy.tien.u.uPosunPoNormale, 0);
      gl.bindVertexArray(s.vao);
      gl.drawArrays(gl.TRIANGLES, 0, s.pocetVrhacov);
      if (vybavenieTien && podpisVybavenia) {
        gl.bindVertexArray(null);
        vybavenieTien.tien(gl, sm);
        gl.bindVertexArray(s.vao);
      }
      gl.disable(gl.CULL_FACE);
      stav.tienPlatny = true;
      stav.tienMatica = sm;
      }

      /* --- 2 · hlavný priechod ----------------------------------------- */
      /* `aktivne` povie vykresľovač vybavenia: keď v scéne nie je auto ani
         dážď, nemá čo kresliť a konštrukcia sa nemusí dekódovať uprostred
         snímku. Keď to nepovie, počíta sa s tým, že kreslí. */
      const navyse = Boolean(stav.kresliNavyse) && stav.kresliNavyse.aktivne !== false;
      const priehladne = s.pocetCelkom > s.pocetNepriehl;
      /* Len v pokoji. V pohybe skladá hranu časové vyhladzovanie zo
         snímok posunutých o zlomok pixela; kódované zlúčenie tam zväčšilo
         rozdiel medzi snímkami na hrane a TAA ho nestihlo zahladiť — hrana
         stĺpa pri otáčaní zrnila. Pri pustení sa oba spôsoby prelínajú
         cez históriu TAA, takže nevznikne skok. */
      const kodovat = stav.kodovanie !== false && !pohyb;
      let kodovane = kodovat;
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.msaa);
      gl.viewport(0, 0, sirka, vyska);
      gl.clearColor(0, 0, 0, 0);
      gl.clearDepth(1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      /* Obloha je nekonečne ďaleko a do hĺbky nezapisuje. V štúdiu ide prvá
         cez celú plochu; v reálnej scéne až po nepriehľadnej geometrii, len
         do voľných pixelov (pozri VS_POZADIE_ZA). */
      const kresliPozadie = () => {
        const progPozadie = stav.prostredie ? stav.programy.pozadieP : stav.programy.pozadie;
        plocha(progPozadie, () => {
          const p = progPozadie;
          gl.uniformMatrix4fv(p.u.uInvPohladProjekcia, false, invertuj(kam.pohladProjekcia));
          gl.uniform3fv(p.u.uOko, kam.oko);
          gl.uniform3fv(p.u.uSlnko, stav.slnko);
          gl.uniform1f(p.u.uZamracene, stav.zamracene);
          gl.uniform3fv(p.u.uOdrazZeme, stav.odrazZeme());
          gl.uniform1f(p.u.uPozadie, 1);
          /* Aktuálny stav, nie počiatočný: keď sa medzitým kreslilo
             vybavenie, obraz sa už odkódoval (pozri nižšie „kodovane"). */
          gl.uniform1f(p.u.uKodovat, kodovane ? 1 : 0);
          stav.uniformyProstredia(p, false);
        });
      };
      if (!stav.prostredie) {
        gl.depthMask(false);
        gl.disable(gl.DEPTH_TEST);
        kresliPozadie();
      }
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);

      const P = stav.prostredie ? stav.programy.hlavnyP : stav.programy.hlavny;
      gl.useProgram(P);
      gl.uniformMatrix4fv(P.u.uPohladProjekcia, false, kam.pohladProjekcia);
      gl.uniformMatrix4fv(P.u.uSlnkoMatica, false, sm);
      gl.uniform3fv(P.u.uOko, kam.oko);
      gl.uniform3fv(P.u.uSlnko, stav.slnko);
      gl.uniform3fv(P.u.uSvetloSlnka, stav.svetloSlnka);
      gl.uniform1f(P.u.uZamracene, stav.zamracene);
      gl.uniform3fv(P.u.uOdrazZeme, stav.odrazZeme());
      gl.uniform1f(P.u.uPozadie, 0);
      gl.uniform1f(P.u.uKodovat, kodovat ? 1 : 0);
      gl.uniform1i(P.u.uLadenie, stav.ladenie | 0);
      gl.uniform2f(P.u.uTienKrok, 2.2 / t.rozmer, 2.2 / t.rozmer);
      gl.uniform1f(P.u.uPosunPoNormale, stav.posunPoNormale);
      /* Náskok je v hĺbke po orezaní. Roviny sú priložené tesne na scénu, tak
         stačí zlomok promile — dosť na to, aby lemovanie vyhralo nad plechom,
         a málo na to, aby čokoľvek preplávalo cez susedný diel. */
      /* Jeden stupeň poradia. Musí byť menší než najtesnejšia skutočná
         vôľa v modeli, inak ju prekročí a rozhodne proti geometrii: rameno
         lemovania má nad hrebeňom vlny pol milimetra a pri kroku 0,46 mm
         začal plech cez rameno presvitať ako rad bielych zúbkov. Šesť
         milióntin je sedem stotín milimetra — dosť na rozsúdenie dvoch
         plôch v jednej rovine a dvadsaťkrát menej, než je tá vôľa. */
      gl.uniform1f(P.u.uKrokPoradia, 6.0e-6);

      gl.uniform1i(P.u.uTienVzoriek, stav.kvalita.tienVzoriek);
      gl.uniform1i(P.u.uPohyb, pohyb ? 1 : 0);
      gl.uniform1f(P.u.uSnimok, n);
      const oz = stav.ozarenieSmery();
      gl.uniform3fv(P.u.uOzarHore, oz.hore);
      gl.uniform3fv(P.u.uOzarBok, oz.bok);
      gl.uniform3fv(P.u.uOzarDole, oz.dole);
      gl.uniform1f(P.u.uPodkladDetail, stav.kvalita.podkladDetail === false ? 0 : 1);
      gl.uniform1f(P.u.uPodkladSkryt, stav.kresliPodklad === false ? 1 : 0);
      gl.uniform1f(P.u.uOrezavat, stav.orezavat === false ? 0 : 1);
      stav.uniformyProstredia(P, true);
      {
        const ov = stav.obalVrhacov || stav.obal || [0, 0, 0, 1, 1, 1];
        gl.uniform1f(P.u.uPolomerStavby, Math.max(1500, Math.hypot(ov[3] - ov[0], ov[4] - ov[1], ov[5] - ov[2]) / 2));
      }
      {
        const o = stav.obal || [0, 0, 0, 1, 1, 1];
        gl.uniform3f(P.u.uStred, (o[0] + o[3]) / 2, (o[1] + o[4]) / 2, (o[2] + o[5]) / 2);
        /* Stena za kamerou: smer od stredu stavby k oku proti vnútornej
           normále steny. Skryje sa pod −0,30 a ukáže až nad −0,26, takže
           na hranici pri drobnom pohybe neprebliká sem a tam. */
        {
          const ex = kam.oko[0] - (o[0] + o[3]) / 2, ey = kam.oko[1] - (o[1] + o[4]) / 2, ez = kam.oko[2] - (o[2] + o[5]) / 2;
          const d = Math.hypot(ex, ey, ez) || 1;
          const strany = [ex / d, -ex / d, ey / d, -ey / d];
          const sk = stav.skryStenu || (stav.skryStenu = [0, 0, 0, 0]);
          for (let k = 0; k < 4; k++) {
            if (sk[k]) { if (strany[k] > -0.26) sk[k] = 0; }
            else if (strany[k] < -0.30) sk[k] = 1;
          }
          gl.uniform4f(P.u.uSkryStenu, sk[0], sk[1], sk[2], sk[3]);
        }
        const ov = stav.obalVrhacov || o;
        /* Dosah, na ktorom sa podklad stratí: štvornásobok konštrukcie. Bližšie
           by sa dlažba končila v zábere, ďalej by sa švík vrátil. */
        gl.uniform1f(P.u.uDosah, Math.hypot(ov[3] - ov[0], ov[4] - ov[1]) * 2.6);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, t.t);
      gl.uniform1i(P.u.uTienMapa, 0);
      if (!stav.tienVzorkovac) {
        const v = gl.createSampler();
        gl.samplerParameteri(v, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
        gl.samplerParameteri(v, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
        gl.samplerParameteri(v, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.samplerParameteri(v, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.samplerParameteri(v, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.samplerParameteri(v, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        stav.tienVzorkovac = v;
      }
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, t.t);
      gl.bindSampler(3, stav.tienVzorkovac);
      gl.uniform1i(P.u.uTienPorov, 3);
      {
        const st = stav.strecha;
        gl.uniform4f(P.u.uStrecha, st ? st[0] : 0, st ? st[1] : 0, st ? st[2] : 0, st ? st[3] : 0);
        gl.uniform2f(P.u.uStrechaZ, st ? st[4] : 0, st && stav.prostredie ? st[5] : 0);
      }
      gl.activeTexture(gl.TEXTURE0);

      gl.bindVertexArray(s.vao);
      gl.disable(gl.BLEND);
      gl.depthMask(true);
      /* Okraje listov cez pokrytie MSAA: vyrezaná karta má hladký obrys
         namiesto zubov. Ostatná geometria má alfu 1, nič sa jej nemení. */
      if (stav.prostredie) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      gl.drawArrays(gl.TRIANGLES, 0, s.pocetNepriehl);
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);

      /* Konštrukcia je nakreslená zakódovaná. Ak sa na ňu bude ešte niečo
         miešať — autá s dopadovým tieňom, sklo, dážď —, zlúči sa a dekóduje
         späť do lineárneho svetla hneď teraz; to ostatné sa potom mieša
         presne ako doteraz. Bez nich ostane zakódovaná až do tónovania. */
      if (kodovane && (navyse || priehladne)) {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, c.msaa);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, c.rozlisFB);
        gl.readBuffer(gl.COLOR_ATTACHMENT0);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
        gl.blitFramebuffer(0, 0, sirka, vyska, 0, 0, sirka, vyska, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, c.msaa);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
        gl.disable(gl.DEPTH_TEST);
        gl.depthMask(false);
        plocha(stav.programy.dekoduj, () => {
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.farbaT);
          gl.uniform1i(stav.programy.dekoduj.u.uZdroj, 0);
        });
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        /* Späť stav hlavného priechodu: jednotka 0 nesie tieňovú mapu. */
        gl.useProgram(P);
        gl.uniform1f(P.u.uKodovat, 0);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, t.t);
        gl.bindVertexArray(s.vao);
        kodovane = false;
      }

      /* Sem sa vojde to, čo do scény patrí, ale nie je konštrukcia: autá,
         posedenie, dopadový tieň. Kreslí sa do tej istej vyrovnávacej pamäte,
         takže má rovnaké vyhladzovanie aj rovnakú hĺbku ako prístrešok. */
      if (navyse) {
        /* Cudzí vykresľovač píše len farbu, nie normály. Kým kreslí, druhý
           výstup sa musí odpojiť — inak WebGL2 kresbu odmietne s tým, že
           aktívnemu výstupu chýba zodpovedajúci výstup shadera. Jeho pixely
           preto ostanú v mape normál označené ako „bez normály" a zatienenie
           ich preskočí; vlastný dopadový tieň si kreslí sám. */
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
        gl.bindVertexArray(null);
        /* Vybavenie (autá) dostane oblohu scény a smer slnka, aby sa lak
           a sklo odrážali v tom istom okolí a svietilo na ne to isté slnko. */
        kam.obloha = stav.prostredie && stav.prostredie.oblohaT
          ? { tex: stav.prostredie.oblohaT, otoc: stav.prostredie.otocenie || 0, jas: stav.prostredie.jas || 1,
              v: stav.prostredie.oblohaV || 1 } : null;
        kam.slnko = stav.slnko;
        /* Tieňová mapa pre vybavenie: auto pod strechou je v jej tieni. */
        kam.tienMapa = stav.prostredie && stav.tien && stav.tienMatica
          ? { tex: stav.tien.t, matica: stav.tienMatica, rozmer: stav.tien.rozmer } : null;
        stav.kresliNavyse('nepriehladne', gl, kam);
        /* Mapa normál pod autom by inak držala stĺp alebo dlažbu za ním
           a zatienenie by ich obrys nakreslilo na karosériu. Vykresľovač
           vybavenia tu tie isté plochy zapíše len do druhého výstupu ako
           „bez normály“ (scene-life.js, drawNormalMask). */
        gl.drawBuffers([gl.NONE, gl.COLOR_ATTACHMENT1]);
        stav.kresliNavyse('normaly', gl, kam);
        gl.depthFunc(gl.LEQUAL);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.useProgram(P);
        gl.bindVertexArray(s.vao);
        gl.enable(gl.DEPTH_TEST);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      if (stav.prostredie) {
        gl.bindVertexArray(null);
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.depthMask(false);
        gl.disable(gl.BLEND);
        kresliPozadie();
        gl.depthMask(true);
        gl.useProgram(P);
        gl.bindVertexArray(s.vao);
      }

      if (priehladne) {
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.drawArrays(gl.TRIANGLES, s.pocetNepriehl, s.pocetCelkom - s.pocetNepriehl);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }

      /* Dážď, odtekajúca voda a všetko priesvitné ide až po skle. */
      if (navyse) {
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
        gl.bindVertexArray(null);
        stav.kresliNavyse('priehladne', gl, kam);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        gl.disable(gl.BLEND);
        gl.depthMask(true);
      }

      /* Porovnávací vzorkovač patrí len konštrukcii; ďalšie prechody
         s jednotkou 3 nerátajú. */
      gl.bindSampler(3, null);

      /* --- 3 · rozlíšenie MSAA ----------------------------------------- */
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, c.msaa);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, c.rozlisFB);
      gl.readBuffer(gl.COLOR_ATTACHMENT0);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
      gl.blitFramebuffer(0, 0, sirka, vyska, 0, 0, sirka, vyska, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.readBuffer(gl.COLOR_ATTACHMENT1);
      gl.drawBuffers([gl.NONE, gl.COLOR_ATTACHMENT1]);
      gl.blitFramebuffer(0, 0, sirka, vyska, 0, 0, sirka, vyska, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.blitFramebuffer(0, 0, sirka, vyska, 0, 0, sirka, vyska, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.rozlisFB);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);

      gl.disable(gl.DEPTH_TEST);

      /* --- 4 · SSAO ----------------------------------------------------- */
      if (!stav.kvalita.ssao) {
        /* Bez zatienenia sa jeho vyrovnávacia pamäť len vyplní bielou —
           tónovací priechod z nej potom nič neuberie. */
        gl.bindFramebuffer(gl.FRAMEBUFFER, c.aoFB);
        gl.viewport(0, 0, c.aw, c.ah);
        gl.clearColor(1, 1, 1, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.clearColor(0, 0, 0, 0);
      } else {
      const ov = stav.obalVrhacov || stav.obal;
      const rozmerScény = ov
        ? Math.hypot(ov[3] - ov[0], ov[4] - ov[1], ov[5] - ov[2])
        : 1000;
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.aoFB);
      gl.viewport(0, 0, c.aw, c.ah);
      plocha(stav.programy.ssao, () => {
        const p = stav.programy.ssao;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.hlbkaT);
        gl.uniform1i(p.u.uHlbka, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.normT);
        gl.uniform1i(p.u.uNorm, 1);
        gl.uniformMatrix4fv(p.u.uProjekcia, false, kam.projekcia);
        gl.uniformMatrix4fv(p.u.uProjekciaInv, false, invertuj(kam.projekcia));
        gl.uniform2f(p.u.uRozmer, c.aw, c.ah);
        /* V pohybe pri pomalom kreslení stačí každá druhá vzorka.
           V pokoji sa smer jadra medzi snímkami mení, aby sa šum vypriemeroval. */
        gl.uniform1i(p.u.uKrokAO, pohyb && stav.kvalita.stupen < 2 ? 2 : 1);
        gl.uniform1f(p.u.uFazaAO, n * 2.399963);
        gl.uniform1f(p.u.uPolomer, rozmerScény * 0.016);
        /* Dosah sa počíta od kamery a je to vzdialenosť ku stavbe plus jej
           veľkosť. Za ňou už zatienenie nemá čo hľadať: sú tam len rovné
           plochy bez kútov a jediné, čo by pridalo, je blokový šum — presne
           ten pás pri horizonte, ktorý sa na zábere ukázal. */
        gl.uniform1f(p.u.uDosahAO, kam.DIST + rozmerScény * 0.55);
      });
      }

      /* --- 5 · rozostrenie AO ------------------------------------------ */
      if (stav.kvalita.ssao) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, c.ao2FB);
        plocha(stav.programy.rozostri, () => {
          const p = stav.programy.rozostri;
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.aoT);
          gl.uniform1i(p.u.uZdroj, 0);
          gl.uniform2f(p.u.uSmer, 1 / c.aw, 0);
        });
        gl.bindFramebuffer(gl.FRAMEBUFFER, c.aoFB);
        plocha(stav.programy.rozostri, () => {
          const p = stav.programy.rozostri;
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.ao2T);
          gl.uniform1i(p.u.uZdroj, 0);
          gl.uniform2f(p.u.uSmer, 0, 1 / c.ah);
        });
      }

      /* --- 6 · žiara ---------------------------------------------------- */
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.ziaraFB);
      gl.viewport(0, 0, c.zw, c.zh);
      if (!stav.kvalita.ziara) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
      else plocha(stav.programy.ziara, () => {
        const p = stav.programy.ziara;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.farbaT);
        gl.uniform1i(p.u.uZdroj, 0);
        gl.uniform2f(p.u.uKrok, 1 / c.zw, 1 / c.zh);
        gl.uniform1f(p.u.uPrah, 1.0);
        gl.uniform1f(p.u.uKodovane, kodovane ? 1 : 0);
      });

      /* --- 7 · tónovanie do zbierky ------------------------------------- */
      /* Snímky sa priemerujú až po tónovaní, nie pred ním. Je to zámer:
         priemer jasov pred filmovou krivkou dá z jednej prepálenej vzorky
         svetlú bodku cez celý pixel, priemer hotových farieb nie. Tú istú
         vec robí každý renderer, ktorý vyhladzuje v čase. */
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.zbierFB);
      gl.viewport(0, 0, sirka, vyska);
      if (n > 0) {
        /* Vážený priemer: nový snímok dostane podiel svojej váhy na súčte
           všetkých doterajších, zvyšok ostane doterajšiemu priemeru. Pri
           rovnakých váhach je to presne 1/(n+1), ako bolo. */
        stav.vahaZbierky = (stav.vahaZbierky || 1) + vahaVzorky;
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
        gl.blendColor(0, 0, 0, vahaVzorky / stav.vahaZbierky);
      } else {
        stav.vahaZbierky = 1;
        gl.disable(gl.BLEND);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
      plocha(stav.programy.ton, () => {
        const p = stav.programy.ton;
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.farbaT);
        gl.uniform1i(p.u.uScena, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.aoT);
        gl.uniform1i(p.u.uAO, 1);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, c.ziaraT);
        gl.uniform1i(p.u.uZiara, 2);
        gl.uniform1f(p.u.uSilaAO, stav.silaAO);
        gl.uniform1f(p.u.uKodovane, kodovane ? 1 : 0);
        gl.uniform1f(p.u.uSilaZiary, stav.silaZiary);
        gl.uniform1f(p.u.uVineta, stav.vineta);
        gl.uniform1f(p.u.uExpozicia, stav.expozicia);
        gl.uniform1f(p.u.uKontrast, stav.kontrast);
        gl.uniform1i(p.u.uLadenieTon, stav.ladenieTon | 0);
        gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, c.normT);
        gl.uniform1i(p.u.uNormH, 3);
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, c.hlbkaT);
        gl.uniform1i(p.u.uHlbkaH, 4);
        const pv = kam.pohlad;
        gl.uniformMatrix3fv(p.u.uPohlad3, false, new Float32Array([pv[0], pv[1], pv[2], pv[4], pv[5], pv[6], pv[8], pv[9], pv[10]]));
        gl.uniform2f(p.u.uTexelH, 1 / sirka, 1 / vyska);
        gl.uniform1f(p.u.uHrany, stav.prostredie ? stav.silaHran : stav.silaHranStudio);
      });
      gl.disable(gl.BLEND);

      /* --- 8 · časové vyhladzovanie -------------------------------------- */
      let vystup = c.zbierT;
      if (taa) {
        const platna = stav.taaPlatna && stav.taaPredVP;
        const citaj = stav.taaAktualna, pis = 1 - citaj;
        gl.bindFramebuffer(gl.FRAMEBUFFER, c.histFB[pis]);
        gl.viewport(0, 0, sirka, vyska);
        plocha(stav.programy.taa, () => {
          const p = stav.programy.taa;
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c.zbierT);
          gl.uniform1i(p.u.uAktualny, 0);
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, c.histT[citaj]);
          gl.uniform1i(p.u.uHistoria, 1);
          gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, c.hlbkaT);
          gl.uniform1i(p.u.uHlbka, 2);
          /* História leží na pravidelnej mriežke. Ak sa z posunu vzorky
             spraví aj pohyb kamery, tenké lamely sa chvejú dokonca
             pri otáčaní o menej než pixel. Obe matice preto bez posunu. */
          gl.uniformMatrix4fv(p.u.uSpat, false,
            platna ? mat4.mul(stav.taaPredVP, invertuj(stav.kamera.pohladProjekcia)) : mat4.identity());
          gl.uniform2f(p.u.uTexel, 1 / sirka, 1 / vyska);
          gl.uniform2f(p.u.uRozmer, sirka, vyska);
          gl.uniform1f(p.u.uHistoriaPlatna, platna ? 1 : 0);
        });
        stav.taaAktualna = pis;
        stav.taaPredVP = stav.kamera.pohladProjekcia;
        stav.taaPlatna = true;
        vystup = c.histT[pis];
      }

      /* --- 9 · na plátno ------------------------------------------------ */
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, sirka, vyska);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      plocha(stav.programy.kopia, () => {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, vystup);
        gl.uniform1i(stav.programy.kopia.u.uZdroj, 0);
        gl.uniform2f(stav.programy.kopia.u.uTexel, 1 / sirka, 1 / vyska);
        /* Kým sa nazbierajú vzorky, hrana potrebuje silnejší filter. */
        gl.uniform1f(stav.programy.kopia.u.uFilter, pohyb ? 0.72 : 0.78 - 0.40 * Math.min(n / 6, 1));
      });

      gl.bindVertexArray(null);
      return true;
    };

    /* Inverzia 4×4. Používa sa raz za snímok na projekčnú maticu pri SSAO,
       takže priamočiary rozpis je lacnejší než akýkoľvek cyklus. */
    function invertuj(m) {
      const o = new Float32Array(16);
      const a00=m[0],a01=m[1],a02=m[2],a03=m[3], a10=m[4],a11=m[5],a12=m[6],a13=m[7],
            a20=m[8],a21=m[9],a22=m[10],a23=m[11], a30=m[12],a31=m[13],a32=m[14],a33=m[15];
      const b00=a00*a11-a01*a10, b01=a00*a12-a02*a10, b02=a00*a13-a03*a10,
            b03=a01*a12-a02*a11, b04=a01*a13-a03*a11, b05=a02*a13-a03*a12,
            b06=a20*a31-a21*a30, b07=a20*a32-a22*a30, b08=a20*a33-a23*a30,
            b09=a21*a32-a22*a31, b10=a21*a33-a23*a31, b11=a22*a33-a23*a32;
      let det = b00*b11-b01*b10+b02*b09+b03*b08-b04*b07+b05*b06;
      if (!det) return mat4.identity();
      det = 1 / det;
      o[0]=(a11*b11-a12*b10+a13*b09)*det;  o[1]=(a02*b10-a01*b11-a03*b09)*det;
      o[2]=(a31*b05-a32*b04+a33*b03)*det;  o[3]=(a22*b04-a21*b05-a23*b03)*det;
      o[4]=(a12*b08-a10*b11-a13*b07)*det;  o[5]=(a00*b11-a02*b08+a03*b07)*det;
      o[6]=(a32*b02-a30*b05-a33*b01)*det;  o[7]=(a20*b05-a22*b02+a23*b01)*det;
      o[8]=(a10*b10-a11*b08+a13*b06)*det;  o[9]=(a01*b08-a00*b10-a03*b06)*det;
      o[10]=(a30*b04-a31*b02+a33*b00)*det; o[11]=(a21*b02-a20*b04-a23*b00)*det;
      o[12]=(a11*b07-a10*b09-a12*b06)*det; o[13]=(a00*b09-a01*b07+a02*b06)*det;
      o[14]=(a31*b01-a30*b03-a32*b00)*det; o[15]=(a20*b03-a21*b01+a22*b00)*det;
      return o;
    }

    stav.zrusVsetko = function () {
      if (stav.ciele) zrus(stav.ciele);
      if (stav.tien) { gl.deleteFramebuffer(stav.tien.fb); gl.deleteTexture(stav.tien.t); }
      if (stav.siet) { gl.deleteBuffer(stav.siet.buffer); gl.deleteVertexArray(stav.siet.vao); }
    };

    return stav;
  }

  global.KvRender3D = { vytvor, MATERIALY, rozlozFarbu };

})(typeof window !== 'undefined' ? window : this);
