/**
 * OKVIRNI TERMINSKI NAČRT JAVNIH RAZPISOV SKUPNE KMETIJSKE POLITIKE → NAPOVEDANI RAZPISI (7. 12. 2026).
 *
 * ═══ ZAKAJ TA VEJA OBSTAJA ═══════════════════════════════════════════════════════════════════
 * Ministrstvo za kmetijstvo je 19. 11. 2026 objavilo načrt za 17 razpisov (dokument št.
 * 330-44/2023/12 z dne 29. 10. 2026, skupaj 144.755.000 EUR, objave od novembra 2026 do marca
 * 2027). V bazi ni bilo nobenega od njih. Izmerjeno:
 *   - vir SKP (skp-scraper) je izklopljen, ni dal nobenega zapisa, skp.si pa danes preusmeri na gov.si;
 *   - zajem napovedi iz novic (napovedi.js) zahteva formulo »odobrilo sredstva« ali »bo … objavilo«
 *     in znesek v besedilu; novica o načrtu nima ne enega ne drugega (zneski so samo v PDF);
 *   - dokumenta načrta ni bral nihče.
 *
 * ═══ KAJ TA ZAPIS SME IN ČESA NE SME TRDITI ═════════════════════════════════════════════════
 * Napoved je napoved. Zapis dobi status »Napovedan«, NIMA roka prijave (predviden datum zaprtja
 * ni rok) in o pogojih upravičenosti ne trdi nič več, kot piše v načrtu. Termini so po besedah
 * ministrstva informativni in se lahko spremenijo; to piše tudi v zapisu.
 *
 * ═══ PAST: DVOJNIK OB OBJAVI ═════════════════════════════════════════════════════════════════
 * Ko bo razpis res objavljen, pride po običajni poti (zbirka javnih objav) in v bazi bosta DVA
 * zapisa o isti stvari (lekcija Les KG, 4. 12. 2026). Zato `jeZeObjavljen` načrtovano vrstico
 * izpusti, če je od datuma načrta objavljen razpis z isto oznako intervencije. To velja SAMO za
 * oznake, ki se v načrtu pojavijo enkrat; IRP02 in IRP35 imata več vrstic (podintervencije) in
 * ju samodejno ne moremo ločiti, zato ostaneta, dokler ju človek ne skrije.
 * Zapisi so vrste »plan objav« (JePlanObjav, kot SPS): portal jih ne šteje za nove razpise, ne
 * pripravlja povzetkov zanje in vrstico, ki je načrt ne vsebuje več, skrije (plan_skrit).
 *
 * ═══ OBLIKA DOKUMENTA ════════════════════════════════════════════════════════════════════════
 * PDF s tabelo; besedilni sloj da vsako celico v svoji vrstici, vrstica tabele pa se vedno konča
 * z »<mesec leto> <mesec leto> <znesek> EUR«. Po tem koncu se vrstice tudi ločijo. Del besedila
 * vrstice, ki se prelomi na naslednjo stran, pride pred šifro naslednje vrstice (»preliv«).
 * Razčlemba je brez omrežja, da jo je mogoče preizkusiti na shranjenem besedilu
 * (`node src/preizkus-nacrt-skp.js`).
 */
const cheerio = require('cheerio');

const STRAN_JAVNI_RAZPISI = 'https://www.gov.si/zbirke/projekti-in-programi/skupna-kmetijska-politika/javni-razpisi/';
const BAZA = 'https://www.gov.si';

const MESEC = '(?:januar|februar|marec|april|maj|junij|julij|avgust|september|oktober|november|december)';
const TERMIN = `${MESEC}(?:\\s*[\\/–-]\\s*${MESEC})?\\s+\\d{4}`;
// Konec vrstice tabele: dva termina in znesek. Sam »12.000 EUR SO« v upravičencih ne ustreza,
// ker pred njim ni dveh terminov.
const KONEC_VRSTICE = new RegExp(`(${TERMIN})\\s+(${TERMIN})\\s+(\\d{1,3}(?:\\.\\d{3})+)\\s*EUR`, 'gi');

// Najmanj toliko vrstic mora dati razčlemba, sicer dokument ni v pričakovani obliki in raje
// ne zapišemo nič, kot da zapišemo napol prebrano tabelo.
const NAJMANJ_VRSTIC = 5;

const cist = (t) => String(t || '').replace(/\s+/g, ' ').trim();

function danes() {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

/** Povezava do PDF načrta na strani Javni razpisi SKP. Vrne absolutni URL ali null. */
function najdiPdfNacrta(html) {
    const $ = cheerio.load(String(html || ''));
    let najden = null;
    $('a[href]').each((_, a) => {
        if (najden) return;
        const href = cist($(a).attr('href'));
        if (!/\.pdf(\?|#|$)/i.test(href)) return;
        if (!/terminsk/i.test(href + ' ' + $(a).text())) return;
        najden = href.startsWith('http') ? href : `${BAZA}${href}`;
    });
    return najden;
}

/** Odstrani glavo tabele, številke strani in označbe strani, ki jih doda izvlek besedila. */
function ocistiBesedilo(surovo) {
    return String(surovo || '')
        .replace(/^-- \d+ of \d+ --$/gm, ' ')
        .replace(/^\d+\/\d+$/gm, ' ')
        .replace(/INTERVENCIJSKA\s+OZNAKA IN\s+INTERVENCIJA[\s\S]*?SKUPNI ZNESEK\s+PODPORE/g, ' ');
}

const BESEDE_PODINTERVENCIJE = new Set([
    'naložbe', 'kmetij', 'na', 'gorskih', 'območjih', '(mladi', 'kmetje)', 'pravnih', 'oseb', 'in',
    'samostojnih', 'podjetnikov', 'posameznikov', 's.p.',
]);

/** »Podintervencija C. Naložbe pravnih oseb in s.p.« iz besedila vrstice (ali prelivu). */
function podintervencija(besedilo) {
    const m = cist(besedilo).match(/Podintervencija\s+([A-C])[.:]?\s*(.*)$/);
    if (!m) return null;
    const besede = [];
    for (const b of m[2].split(' ')) {
        if (!BESEDE_PODINTERVENCIJE.has(b.toLowerCase())) break;
        besede.push(b);
    }
    return `podintervencija ${m[1]}${besede.length ? ': ' + besede.join(' ') : ''}`;
}

function znesekVStevilo(niz) {
    return parseInt(String(niz).replace(/\./g, ''), 10);
}

/**
 * Razčlemba besedila načrta. Vrne { datum, vrstice[] }; vsaka vrstica:
 * { oznaka, ime, podint, objava, zaprtje, znesek (število), zneskNiz, upravicenci | null }.
 */
function razclemba(surovo) {
    const besedilo = ocistiBesedilo(surovo);
    const datumM = String(surovo || '').match(/Datum:\s*(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
    const datum = datumM ? `${datumM[1].padStart(2, '0')}.${datumM[2].padStart(2, '0')}.${datumM[3]}` : null;

    // Odseki med konci vrstic; vsak se konča s svojim koncem.
    const odseki = [];
    let od = 0;
    let m;
    KONEC_VRSTICE.lastIndex = 0;
    while ((m = KONEC_VRSTICE.exec(besedilo)) !== null) {
        odseki.push({ tekst: besedilo.slice(od, m.index), objava: cist(m[1]), zaprtje: cist(m[2]), zneskNiz: m[3] });
        od = m.index + m[0].length;
    }

    // ZANESLJIVOST: napačno prebrana tabela ne sme tiho dati napačnih zneskov (nasprotni pregled,
    // 7. 12. 2026: znesek »6.000.000,00 EUR« je pri vrstici IRP44 zlil dva odseka in IRP44 je dobil
    // znesek IRP11). Vsak odsek mora imeti natanko eno šifro na začetku vrstice, po zadnjem koncu
    // vrstice pa je ne sme biti nobene; sicer dokument ni v pričakovani obliki in zavrnemo vse.
    const sifreNaZacetku = (t) => (t.match(/^IRP\d+\b/gm) || []);
    odseki.forEach((o, i) => {
        const n = sifreNaZacetku(o.tekst).length;
        if (n !== 1) throw new Error(`razčlemba načrta: odsek ${i + 1} ima ${n} šifer IRP na začetku vrstice (pričakovana 1) — vrstica tabele je verjetno drugačne oblike`);
    });
    if (sifreNaZacetku(besedilo.slice(od)).length) {
        throw new Error('razčlemba načrta: po zadnji vrstici z zneskom je še šifra IRP — vrstica brez prepoznanega zneska ali terminov');
    }

    const vrstice = [];
    for (const o of odseki) {
        const kodaM = o.tekst.match(/^IRP\d+\b/m);
        const preliv = o.tekst.slice(0, kodaM.index);
        const telo = o.tekst.slice(kodaM.index);
        // Preliv pripada PREJŠNJI vrstici (njeno besedilo se je preselilo na to stran).
        if (vrstice.length && cist(preliv)) {
            const prej = vrstice[vrstice.length - 1];
            prej.preliv = cist(preliv);
            prej.podint = prej.podint || podintervencija(preliv);
            // Konec naziva, ki se je prelomil na naslednjo stran (»… slabih vremenskih | razmerah ali …«).
            // Zanesljivo ga ločimo samo, kadar ga omejuje »Podintervencija«; sicer naziv označimo kot odrezan.
            const ostanek = cist(preliv.split('Podintervencija')[0]);
            if (preliv.includes('Podintervencija') && /^[a-zčšž]/.test(ostanek)) prej.ime = cist(`${prej.ime} ${ostanek}`).replace(/[,\s]+$/, '');
            else if (/^[a-zčšž]/.test(ostanek)) prej.imeOdrezano = true;
            prej.upravicenci = null; // besedilo upravičencev je prelomljeno, ne zapišemo odrezanega stavka
        }
        // Specifični cilj se začne z »SC<n>« (včasih brez presledka: »SC6Prispevanje«) ali »XCO«; pri IRP33
        // oznake ni, zato je zadnja možnost začetek njegovega besedila.
        const cilj = telo.search(/\b(?:SC\d|XCO)|Prispevanje k varstvu/);
        const imeSurovo = cilj >= 0 ? telo.slice(0, cilj) : telo;
        const podInt = podintervencija(imeSurovo);
        const ime = cist(imeSurovo.replace(/Podintervencija[\s\S]*$/, '')).replace(/[:\s]+$/, '');
        const upravM = telo.match(/Republika\s+Slovenija\s+([\s\S]*)$/);
        vrstice.push({
            oznaka: kodaM[0],
            ime,
            imeOdrezano: false,
            podint: podInt,
            objava: o.objava,
            zaprtje: o.zaprtje,
            znesek: znesekVStevilo(o.zneskNiz),
            zneskNiz: o.zneskNiz,
            upravicenci: upravM ? cist(upravM[1]) : null,
        });
    }
    return { datum, vrstice };
}

/** Katere vrstice so bile v načrtu več kot enkrat (oznaka intervencije). */
function ponovljeneOznake(vrstice) {
    const stevec = {};
    for (const v of vrstice) stevec[v.oznaka] = (stevec[v.oznaka] || 0) + 1;
    return new Set(Object.keys(stevec).filter((k) => stevec[k] > 1));
}

/**
 * Ali je razpis za to oznako že objavljen? `objave` so vrstice zbirke javnih objav iz ISTEGA zagona:
 * { naziv, datumObjave: 'YYYY-MM-DD' | null }. Zadostuje objava po datumu načrta, ki v nazivu
 * omenja oznako intervencije. Za več vrstic z isto oznako ne odločamo (glej zgoraj).
 */
function jeZeObjavljen(vrstica, ponovljene, objave, datumNacrtaIso) {
    if (ponovljene.has(vrstica.oznaka)) return false;
    const st = vrstica.oznaka.replace(/^IRP/, '').replace(/^0+/, '');
    const vzorec = new RegExp(`\\bIRP0*${st}(?!\\d)`, 'i');
    return objave.some((o) => vzorec.test(o.naziv || '')
        && o.datumObjave && datumNacrtaIso && o.datumObjave >= datumNacrtaIso);
}

/** DD.MM.YYYY → YYYY-MM-DD (za primerjavo datumov). */
function izoDatum(dmy) {
    const m = String(dmy || '').match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
    return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

function fmtEur(n) {
    return `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')} EUR`;
}

/** Vrstica načrta → zapis po pogodbi polj (genericniMapper v portalu). */
/** Stalen ključ vrstice: šifra + podintervencija (črka, »gorska«). Ne vsebuje zneska, da posodobitev zneska
 * posodobi isto vrstico in ne ustvari nove. */
function kljucVrstice(v) {
    const crka = (String(v.podint || '').match(/podintervencija ([A-C])/) || [])[1];
    const gorska = /gorskih/.test(v.podint || '') ? '-gorska' : '';
    return `SKP ${v.oznaka}${crka ? '-' + crka : ''}${gorska}`;
}

function vZapis(v, datum, pdfUrl, kljuc) {
    const naziv = cist(`${v.oznaka}${v.ime.replace(/^IRP\d+/, '')}${v.imeOdrezano ? ' …' : ''}${v.podint ? ' – ' + v.podint : ''}`);
    const kljucV = kljuc || kljucVrstice(v);
    const url = `${pdfUrl}#${kljucV.replace(/s+/g, '-')}`;
    const deli = [
        `Napoved iz okvirnega terminskega načrta ministrstva${datum ? ' z dne ' + datum : ''}: predvidena objava razpisa ${v.objava}, predvideno zaprtje ${v.zaprtje}, skupni znesek podpore ${fmtEur(v.znesek)}.`,
        v.upravicenci ? `Upravičenci po načrtu: ${v.upravicenci}` : 'Upravičenci: glej dokument načrta.',
        v.imeOdrezano ? 'Polni naziv intervencije je v dokumentu načrta.' : '',
        'Termini so informativni in se lahko spremenijo; razpisnih pogojev pred objavo ni.',
    ];
    return {
        'Naziv razpisa': naziv.slice(0, 480),
        'URL': url,
        'Status': 'Napovedan',
        'Rok prijave': null,
        'Identifikator': v.oznaka,
        'Programme': 'Strateški načrt SKP 2023–2027 (Ministrstvo za kmetijstvo)',
        'Datum zaznave': danes(),
        'Sredstva': fmtEur(v.znesek),
        'Vsebina': deli.filter(Boolean).join(' ').slice(0, 2000),
        'Vir napovedi': 'okvirni terminski načrt javnih razpisov',
        'Predviden datum objave': v.objava,
        // Zapis vrste »plan objav« (kot SPS): portal ga ne šteje za nov razpis, zanj ne pripravlja
        // povzetka in ga skrije, ko ga načrt ne vsebuje več. Glej vpisiPlanVnose v pages/api/razpisi.js.
        'JePlanObjav': true,
        'PlanOznaka': kljucV,
        'PlanSredstva': fmtEur(v.znesek),
        'PlanTermin': `objava ${v.objava}, zaprtje ${v.zaprtje}`,
        'PlanNamen': deli.filter(Boolean).join(' ').slice(0, 2000),
    };
}

/**
 * Glavna pot. `preberiPdf(buffer)` → besedilo (vbrizgano, da je razčlemba preizkusljiva brez
 * knjižnice). `objave` so že zajete objave iz istega zagona (glej jeZeObjavljen).
 */
async function zajemiNacrtSkp(log, preberiPdf, objave = []) {
    const r = await fetch(STRAN_JAVNI_RAZPISI, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'Mozilla/5.0 (razpisnik-portal scraper)' } });
    if (!r.ok) throw new Error(`stran Javni razpisi SKP: HTTP ${r.status}`);
    const pdfUrl = najdiPdfNacrta(await r.text());
    if (!pdfUrl) throw new Error('na strani Javni razpisi SKP ni povezave do PDF terminskega načrta (stran se je spremenila?)');

    const p = await fetch(pdfUrl, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'Mozilla/5.0 (razpisnik-portal scraper)' } });
    if (!p.ok) throw new Error(`PDF načrta: HTTP ${p.status}`);
    const besedilo = await preberiPdf(Buffer.from(await p.arrayBuffer()));

    const { datum, vrstice } = razclemba(besedilo);
    if (vrstice.length < NAJMANJ_VRSTIC) {
        throw new Error(`razčlemba je dala samo ${vrstice.length} vrstic (najmanj ${NAJMANJ_VRSTIC}) — dokument ni v pričakovani obliki, ne zapišem nič`);
    }
    const vsota = vrstice.reduce((s, v) => s + v.znesek, 0);
    log.info(`[SKP načrt] ${pdfUrl} (dokument z dne ${datum || '?'}): ${vrstice.length} vrstic, skupaj ${fmtEur(vsota)}`);

    const ponovljene = ponovljeneOznake(vrstice);
    const datumIso = izoDatum(datum);
    const zapisi = [];
    const uporabljeni = new Set();
    for (const v of vrstice) {
        if (jeZeObjavljen(v, ponovljene, objave, datumIso)) {
            log.info(`[SKP načrt] ${v.oznaka}: razpis je že objavljen v zbirki javnih objav — vrstice načrta ne zapišem.`);
            continue;
        }
        let kljuc = kljucVrstice(v);
        for (let n = 2; uporabljeni.has(kljuc); n++) {
            log.warning(`[SKP načrt] dve vrstici z ključem »${kljuc}« — drugi dodam številko; preveri dokument.`);
            kljuc = `${kljucVrstice(v)}-${n}`;
        }
        uporabljeni.add(kljuc);
        zapisi.push(vZapis(v, datum, pdfUrl, kljuc));
    }
    return zapisi;
}

module.exports = { zajemiNacrtSkp, razclemba, najdiPdfNacrta, jeZeObjavljen, ponovljeneOznake, vZapis, kljucVrstice, izoDatum };
