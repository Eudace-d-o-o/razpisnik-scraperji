/**
 * Razčlemba strani ESA Business Applications (brez omrežja in brez Apifyja, da jo preizkus požene na vzorcu).
 *
 * Naročnik 7. 12. 2026 (izbira »Da, oba vira«): ESA ni program EU in svojih razpisov ne objavlja na portalu
 * Funding & Tenders, zato jih Razpisnik doslej ni videl (iskanje »ESA« v bazi ni vrnilo nobenega razpisa z
 * business.esa.int).
 *
 * Seznam /funding ima razdelke (`.pane-opportunity-view`): »Open Calls« (stalno odprti razpisi, npr. Kick-starts,
 * in časovno omejeni tematski) in »Non-Competitive Thematic Calls for Proposals«. Vrstica razdelka je `.views-row`
 * z naslovom `h3.title a`. Rokov seznam ne kaže, zato beremo še stran razpisa, kjer so v glavi vrstice
 * »ESA-STAR REFERENCE 4-40057«, »Opportunity …«, »Activity …«, »Opening date 19-10-2026«, »Closing date 25-06-2027«
 * v `.project-description-blocks` (izmerjeno 7. 12. 2026 na štirih straneh; vzorci v preizkus/). Razpis brez obeh datumov je stalno odprt (Kick-starts, Growth Projects).
 */
const cheerio = require('cheerio');

const BAZA = 'https://business.esa.int';
const NAJVEC_ZNAKOV_VSEBINE = 2000;

const cist = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const dvomestno = (n) => String(n).padStart(2, '0');
const vNiz = (d) => (d ? `${dvomestno(d.getDate())}.${dvomestno(d.getMonth() + 1)}.${d.getFullYear()}` : null);

function danes() {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// ESA piše datume kot dan-mesec-leto z vezaji (»19-10-2026«). Neobstoječ datum ne velja.
function datumEsa(niz) {
    const m = /(\d{1,2})[-./](\d{1,2})[-./](20\d\d)/.exec(String(niz || ''));
    if (!m) return null;
    const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[1]) ? d : null;
}

const absolutno = (pot) => (pot.startsWith('http') ? pot : `${BAZA}${pot.startsWith('/') ? '' : '/'}${pot}`);

/** Postavke seznama: naziv, povezava, razdelek. Ista povezava se pojavi dvakrat (slika in naslov), vzamemo eno. */
function postavkeSeznama(html) {
    const $ = cheerio.load(html);
    const postavke = [];
    const videne = new Set();
    $('.pane-opportunity-view').each((_, razdelek) => {
        const imeRazdelka = cist($(razdelek).find('h2, .pane-title').first().text());
        $(razdelek).find('.views-row').each((__, vrstica) => {
            const a = $(vrstica).find('h3 a[href]').first();
            const pot = a.attr('href');
            const naziv = cist(a.text());
            if (!pot || !naziv) return;
            const url = absolutno(pot.split('?')[0]);
            if (videne.has(url)) return;
            videne.add(url);
            postavke.push({ url, naziv, razdelek: imeRazdelka });
        });
    });
    const naslednja = $('a[rel="next"], .pager__item--next a, .pager-next a').attr('href') || null;
    return { postavke, naslednja };
}

// Polja v glavi strani razpisa: `.project-description-blocks li` z `.label-description` (»ESA-STAR REFERENCE«,
// »Opportunity«, »Activity«, »Opening date«, »Closing date«) in `.text-description` (vrednost).
function poljaGlave($) {
    const polja = {};
    $('.project-description-blocks li').each((_, li) => {
        const oznaka = cist($(li).find('.label-description').first().text()).toLowerCase();
        const vrednost = cist($(li).find('.text-description').first().text());
        if (oznaka && vrednost && !(oznaka in polja)) polja[oznaka] = vrednost;
    });
    return polja;
}

/** Podatki s strani razpisa: polja glave in opis (besedilo vsebine brez menijev). */
function podrobnostiStrani(html) {
    const $ = cheerio.load(html);
    const polja = poljaGlave($);
    $('script, style, nav, header, footer, .breadcrumb, .project-description-blocks').remove();
    const telo = $('.region-content').first().length ? $('.region-content').first() : $('main').first().length ? $('main').first() : $('body');
    return {
        oznaka: polja['esa-star reference'] || null,
        vrsta: polja.opportunity || null,
        aktivnost: polja.activity || null,
        zacetek: datumEsa(polja['opening date']),
        konec: datumEsa(polja['closing date']),
        // Strani brez glave s polji ni bilo; če se oblika spremeni, main.js to javi (glavaNajdena).
        glavaNajdena: Object.keys(polja).length > 0,
        opis: cist(telo.text()).replace(/^Breadcrumb\s+/i, ''),
    };
}

function stanje(zacetek, konec, dan) {
    if (konec && konec < dan) return 'Zaprt';
    if (zacetek && zacetek > dan) return 'Napovedan';
    return 'Odprt';
}

/** Zapis po pogodbi polj portala (pages/api/razpisi.js genericniMapper). */
function zapis(postavka, podrobnosti, dan) {
    const { oznaka, vrsta, aktivnost, zacetek, konec, opis } = podrobnosti;
    const deli = [];
    if (postavka.razdelek) deli.push(`Section: ${postavka.razdelek}`);
    if (vrsta) deli.push(`Opportunity: ${vrsta}`);
    if (aktivnost) deli.push(`Activity: ${aktivnost}`);
    if (zacetek) deli.push(`Opening date: ${vNiz(zacetek)}`);
    if (konec) deli.push(`Closing date: ${vNiz(konec)}`);
    // Stalno odprt razpis nima roka; to povemo izrecno, da prazen rok ni videti kot manjkajoč podatek.
    if (!zacetek && !konec) deli.push('Continuously open (no closing date on the call page)');
    if (opis) deli.push(opis);
    return {
        'Naziv razpisa': postavka.naziv,
        'URL': postavka.url,
        'Status': stanje(zacetek, konec, dan),
        'Rok prijave': vNiz(konec),
        'Datum zaznave': vNiz(dan),
        'Datum objave': vNiz(zacetek),
        'Identifikator': oznaka ? `ESA-STAR ${oznaka}` : null,
        'Programme': 'ESA Business Applications and Space Solutions (BASS)',
        'Tip financiranja': 'Nepovratna sredstva',
        'Sredstva': null,
        'Vsebina': deli.join(' · ').substring(0, NAJVEC_ZNAKOV_VSEBINE),
        'Izdajatelj': 'European Space Agency (ESA)',
        'Izvorna domena': 'business.esa.int',
    };
}

module.exports = { BAZA, postavkeSeznama, podrobnostiStrani, zapis, stanje, datumEsa, danes, absolutno };
