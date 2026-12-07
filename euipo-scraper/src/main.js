/**
 * EUIPO SME Fund — scraper letnega razpisa (Apify actor). Razčlemba in razlogi so v ./razclemba.js.
 *
 * Beremo strani lani, letos in naslednje leto: razpis za novo leto se odpre v začetku februarja, stran zanj pa se
 * pojavi prej (2026: odprt 2. 2. 2026). Lansko stran beremo, da zapis ob prelomu leta ne izgine iz zajema
 * (nočni nadzor padec števila zapisov pri viru šteje za izgubo podatkov).
 *
 * Izhod (pogodba polj za razpisi.js genericniMapper): Naziv razpisa, URL, Status, Rok prijave, Datum zaznave,
 * Datum objave, Identifikator, Programme, Tip financiranja, Vsebina, Izdajatelj, Izvorna domena.
 */
const { Actor } = require('apify');
const { BAZA, potLeta, letnaStran, zapis } = require('./razclemba');
const { danes } = require('./datumi-en');

const ZAMIK_MS = 500;
const UA = 'Mozilla/5.0 (razpisnik-portal scraper)';

const pocakaj = (ms) => new Promise((r) => setTimeout(r, ms));

async function preberi(url) {
    const r = await fetch(url, { headers: { Accept: 'text/html', 'User-Agent': UA } });
    if (!r.ok) throw new Error(`HTTP ${r.status} pri ${url}`);
    return r.text();
}

Actor.main(async () => {
    const dan = danes();
    const leto = dan.getFullYear();
    const rezultati = [];
    for (const l of [leto - 1, leto, leto + 1]) {
        const podatki = letnaStran(await preberi(`${BAZA}${potLeta(l)}`), l);
        await pocakaj(ZAMIK_MS);
        if (!podatki) { console.log(`[EUIPO] SME Fund ${l}: strani ni (404)`); continue; }
        // Stran leta brez obdobja je sprememba besedila: brez roka zapisa ne damo, da ne nastane odprt razpis brez meje.
        if (!podatki.konec) { console.error(`[EUIPO] SME Fund ${l}: na strani ni stavka »will run from … to …« — poglej besedilo`); continue; }
        rezultati.push(zapis(l, podatki, dan));
    }
    // Vsaj letošnja ali lanska stran obstaja vedno; prazen izid je okvara razčlembe, ne »ni razpisa«.
    if (!rezultati.length) throw new Error('[EUIPO] nobena stran SME Fund ni dala obdobja razpisa — poglej strani /en/sme-corner/sme-fund/<leto>');
    console.log(`[EUIPO] zajetih ${rezultati.length}: ${rezultati.map((r) => `${r.Identifikator} ${r.Status} do ${r['Rok prijave']}`).join('; ')}`);
    await Actor.pushData(rezultati);
});
