/**
 * Gov.si — javne objave ministrstev (javni razpisi) — scraper (Apify actor).
 *
 * Vir: https://www.gov.si/zbirke/javne-objave/?status=*&titleref=&type=2&year=0&nrOfItems=100&start=N
 *   type=2 = javni razpisi (potrjeno v izbirniku "Tip" — 1=Javni natečaji, 2=Javni razpisi,
 *   4=Javna naročila); status=* = vsi statusi. Stran je strežniško izrisana (plain fetch +
 *   cheerio, brez brskalnika). Paginacija prek 'start=' (0,100,200,...).
 *
 *   FILTER PO INSTITUCIJI (dogovor z uporabnikom 2026-07-22 — brez filtra je nabor prevelik in
 *   vsebuje veliko za Eudace nerelevantnih objav: štipendije, vrtci/šole, priznanja...). Ujema se
 *   z izbirnikom "Institucija" prek 'publisher[]=<ID>' (VEČ parametrov hkrati = OR, potrjeno):
 *     4452 Ministrstvo za gospodarstvo, delo in šport
 *     4450 Ministrstvo za infrastrukturo in energetiko
 *     4453 Ministrstvo za kmetijstvo (ID zajame TUDI stare vnose z nazivom "Ministrstvo za
 *          kmetijstvo, gozdarstvo in prehrano" — isti interni ID, potrjeno 2026-07-22)
 *     4447 Ministrstvo za notranje zadeve in javno upravo
 *       30 Ministrstvo za obrambo
 *       31 Ministrstvo za okolje in prostor
 *     3745 Ministrstvo za zunanje in evropske zadeve
 *   Samo DVA statusa obstajata na tej strani: "V teku" in "Zaključeno" (ni "Napovedano").
 *
 *   Vsaka vrstica (tr) v table.list-table.tender-list-table:
 *     td.td-id          -> Šifra (identifikator)
 *     td.td-title a     -> naziv + URL (relativen, dodaj https://www.gov.si)
 *     td.td-publisher   -> Institucija (ministrstvo) -> Programme
 *     td.td-published-date -> Datum objave
 *     td.td-due-date    -> Rok prijave
 *     td.td-status .label -> Status ("V teku" | "Zaključeno")
 *
 * Vsebina posameznega razpisa (pogoji, priloge) ostaja domena razpis-detail-scraper (kliče se
 * ločeno, ob generiranju povzetka/osnutka) — ta scraper samo pobere seznamsko vrstico, po
 * enakem vzorcu kot aris-scraper/srrs-scraper.
 *
 * Izhod (pogodba polj za razpisi.js genericniMapper): Naziv razpisa, URL, Status, Rok prijave,
 * Identifikator, Programme, Datum zaznave.
 */
const { Actor, log } = require('apify');
const cheerio = require('cheerio');
// Napovedani razpisi iz vladnih sporočil za javnost (20. 8. 2026) — glej src/napovedi.js, zakaj.
const { zajemiNapovedi } = require('./napovedi');
// Okvirni terminski načrt razpisov SKP (7. 12. 2026) — glej src/nacrt-skp.js, zakaj.
const { zajemiNacrtSkp } = require('./nacrt-skp');

const BAZA = 'https://www.gov.si';
const KORAK = 100;
const MAX_STRANI = 15; // varovalka

// Institucije, relevantne za Eudace (sofinanciranje/krediti za podjetja) — dogovor z
// uporabnikom 2026-07-22, glej komentar zgoraj za imena/ID-je.
const INSTITUCIJE = [4452, 4450, 4453, 4447, 30, 31, 3745];

const STATUS_MAPA = { 'v teku': 'Odprt', 'zaključeno': 'Zaprt' };

function danes() {
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}
const cist = (t) => String(t || '').replace(/\s+/g, ' ').trim();

async function preberiStran(start) {
    const publisherQS = INSTITUCIJE.map((id) => `publisher%5B%5D=${id}`).join('&');
    const url = `${BAZA}/zbirke/javne-objave/?status=*&titleref=&type=2&year=0&${publisherQS}&nrOfItems=${KORAK}&start=${start}`;
    const r = await fetch(url, { headers: { Accept: 'text/html', 'User-Agent': 'Mozilla/5.0 (razpisnik-portal scraper)' } });
    if (!r.ok) throw new Error(`gov.si HTTP ${r.status} (start=${start})`);
    return cheerio.load(await r.text());
}

Actor.main(async () => {
    const rezultati = [];
    const videni = new Set();
    const objave = []; // naziv + datum objave vsake vrstice zbirke; za izločitev že objavljenih vrstic načrta

    for (let stran = 0; stran < MAX_STRANI; stran++) {
        const start = stran * KORAK;
        const $ = await preberiStran(start);
        const vrstice = $('table.tender-list-table tbody tr');
        if (!vrstice.length) { log.info(`[gov.si] start=${start}: ni več vrstic — konec`); break; }

        vrstice.each((_, tr) => {
            const vrstica = $(tr);
            const a = vrstica.find('td.td-title a').first();
            const naziv = cist(a.text());
            const href = cist(a.attr('href'));
            if (!naziv || !href) return;
            const url = href.startsWith('http') ? href : `${BAZA}${href}`;
            if (videni.has(url)) return;
            videni.add(url);

            const datumObjaveStr = cist(vrstica.find('td.td-published-date').text());
            const dm = datumObjaveStr.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/);
            objave.push({ naziv, datumObjave: dm ? `${dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}` : null });

            const sifra = cist(vrstica.find('td.td-id').text());
            const institucija = cist(vrstica.find('td.td-publisher').text());
            const rokPrijave = cist(vrstica.find('td.td-due-date').text());
            const statusRaw = cist(vrstica.find('td.td-status .label').text()).toLowerCase();
            const status = STATUS_MAPA[statusRaw] || 'Ni razvidno';

            rezultati.push({
                'Naziv razpisa': naziv,
                'URL': url,
                'Status': status,
                'Rok prijave': rokPrijave || null,
                'Identifikator': sifra || null,
                'Programme': institucija || null,
                'Datum zaznave': danes(),
            });
        });

        log.info(`[gov.si] stran ${stran + 1} (start=${start}): +${vrstice.length} vrstic, skupaj ${rezultati.length}`);
        // vljudnostni premor med stranmi
        await new Promise((res) => setTimeout(res, 300));
    }

    log.info(`[gov.si] zajetih ${rezultati.length} javnih razpisov ministrstev`);

    // ── NAPOVEDI IZ VLADNIH SPOROČIL ────────────────────────────────────────────────────────
    // Ločena pot, ker bere DRUG vir (gov.si/novice) in daje zapise DRUGE vrste: napoved brez
    // roka in brez šifre. Neuspeh te poti NE sme podreti glavnega zajema — objavljeni razpisi so
    // produkt, napovedi so dodatek. Zakaj sploh obstaja, piše v src/napovedi.js.
    try {
        const napovedi = await zajemiNapovedi(log);
        for (const n of napovedi) {
            if (videni.has(n.URL)) continue;
            videni.add(n.URL);
            rezultati.push(n);
        }
    } catch (e) {
        log.warning(`[gov.si] Zajem napovedi ni uspel (${e.message}) — objavljeni razpisi ostanejo.`);
    }

    // ── NAČRT RAZPISOV SKP (ministrstvo za kmetijstvo) ───────────────────────────────────────
    // Dokument s tabelo načrtovanih razpisov, ne novica. Enako kot napovedi: neuspeh ne sme podreti
    // glavnega zajema, mora pa biti viden v dnevniku (ne tiho prazen izid).
    try {
        const preberiPdf = async (buf) => {
            // Knjižnica se naloži šele tu: če se ne naloži, pade samo pot načrta, ne cel zajem.
            const { PDFParse } = require('pdf-parse');
            const p = new PDFParse({ data: buf });
            return (await p.getText()).text;
        };
        const nacrt = await zajemiNacrtSkp(log, preberiPdf, objave);
        for (const n of nacrt) {
            if (videni.has(n.URL)) { log.warning(`[gov.si] Načrt SKP: povezava ${n.URL} je že zajeta, vrstico preskočim.`); continue; }
            videni.add(n.URL);
            rezultati.push(n);
        }
        log.info(`[gov.si] Načrt SKP: ${nacrt.length} napovedanih razpisov.`);
    } catch (e) {
        log.error(`[gov.si] ZAJEM NAČRTA SKP NI USPEL (${e.message}) — objavljeni razpisi ostanejo.`);
    }

    log.info(`[gov.si] skupaj za izvoz: ${rezultati.length}`);
    if (rezultati.length) await Actor.pushData(rezultati);
});
