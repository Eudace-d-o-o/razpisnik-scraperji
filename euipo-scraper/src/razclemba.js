/**
 * Razčlemba strani EUIPO SME Fund (brez omrežja in brez Apifyja, da jo preizkus požene na vzorcu).
 *
 * Naročnik 7. 12. 2026 (izbira »Da, oba vira«): SME Fund (vavčerji za zaščito znamk, modelov in patentov za MSP iz EU)
 * izvaja EUIPO in ga ne objavlja na portalu Funding & Tenders; v Razpisniku ga ni bilo (SPS V2 ga omenja samo kot
 * prepoved dvojnega financiranja).
 *
 * EUIPO za vsako leto objavi stran /en/sme-corner/sme-fund/<leto> s stavkom »… will run from 2 February 2026 to
 * 4 December 2026« (izmerjeno 7. 12. 2026 na straneh 2025 in 2026). Stran izriše knjižnica MUI z vgrajenimi slogi,
 * zato razreda za datum ni: beremo besedilo brez <style> in <script>. Neobstoječe leto vrne stran »404 - EUIPO« s
 * kodo 200, zato prepoznamo naslov, ne kode.
 */
const cheerio = require('cheerio');
const { datumiIzBesedila, vNiz } = require('./datumi-en');

const BAZA = 'https://www.euipo.europa.eu';
const NAJVEC_ZNAKOV_VSEBINE = 2000;

const cist = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const potLeta = (leto) => `/en/sme-corner/sme-fund/${leto}`;

/** Razčlemba strani enega leta; null, kadar strani ni (404) ali na njej ni obdobja. */
function letnaStran(html, leto) {
    const $ = cheerio.load(html);
    const naslov = cist($('title').first().text());
    if (/\b404\b/.test(naslov)) return null;
    $('style, script, noscript, svg').remove();
    // Med bloki MUI ni presledkov (»…Cookiesarrow_forwardSME Fund 2025The 2025 …«), zato pred vsak blok vstavimo presledek.
    $('div, p, h1, h2, h3, li, span, a').each((_, el) => { $(el).prepend(' '); });
    const besedilo = cist($('body').text());
    const obdobje = /will run from\s+(.{6,30}?)\s+to\s+(.{6,30}?\b20\d\d)/i.exec(besedilo);
    if (!obdobje) return { naslov, zacetek: null, konec: null, opis: '' };
    const zacetek = datumiIzBesedila(obdobje[1].includes('20') ? obdobje[1] : `${obdobje[1]} ${leto}`)[0]?.datum || null;
    const konec = datumiIzBesedila(obdobje[2])[0]?.datum || null;
    // Opis: od stavka, ki shemo predstavi, naprej (pred njim so meni in noga strani).
    const zacetekOpisa = besedilo.search(/(The Ideas Powered for business SME Fund|The SME Fund) is a grant scheme/i);
    const opis = zacetekOpisa >= 0 ? besedilo.slice(zacetekOpisa) : besedilo.slice(Math.max(0, obdobje.index - 300));
    return { naslov, zacetek, konec, zaprt: new RegExp(`The ${leto} SME Fund has now closed`, 'i').test(besedilo), opis };
}

function stanje({ zacetek, konec, zaprt }, dan) {
    // Izrecna izjava »has now closed« velja pred datumom: sredstva se lahko porabijo pred koncem obdobja.
    if (zaprt || (konec && konec < dan)) return 'Zaprt';
    if (zacetek && zacetek > dan) return 'Napovedan';
    return 'Odprt';
}

/** Zapis po pogodbi polj portala (pages/api/razpisi.js genericniMapper). */
function zapis(leto, podatki, dan) {
    const deli = [];
    if (podatki.zacetek) deli.push(`Opening date: ${vNiz(podatki.zacetek)}`);
    if (podatki.konec) deli.push(`Closing date: ${vNiz(podatki.konec)}`);
    if (podatki.opis) deli.push(podatki.opis);
    return {
        'Naziv razpisa': `SME Fund ${leto} – vouchers for SMEs to protect intellectual property (trade marks, designs, patents)`,
        'URL': `${BAZA}${potLeta(leto)}`,
        'Status': stanje(podatki, dan),
        'Rok prijave': vNiz(podatki.konec),
        'Datum zaznave': vNiz(dan),
        'Datum objave': vNiz(podatki.zacetek),
        'Identifikator': `EUIPO-SME-FUND-${leto}`,
        'Programme': 'SME Fund (European Commission, implemented by EUIPO)',
        'Tip financiranja': 'Nepovratna sredstva',
        'Sredstva': null,
        'Vsebina': cist(deli.join(' · ')).substring(0, NAJVEC_ZNAKOV_VSEBINE),
        'Izdajatelj': 'European Union Intellectual Property Office (EUIPO)',
        'Izvorna domena': 'euipo.europa.eu',
    };
}

module.exports = { BAZA, potLeta, letnaStran, stanje, zapis };
