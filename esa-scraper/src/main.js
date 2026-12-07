/**
 * ESA Business Applications — scraper razpisov (Apify actor). Razčlemba in razlogi so v ./razclemba.js.
 *
 * Strani so strežniško izrisane (Drupal) -> fetch + cheerio. Iz oblaka Claude sta business.esa.int in
 * euipo.europa.eu zaprta, Apify pa ju bere kot vsak brskalnik.
 *
 * Izhod (pogodba polj za razpisi.js genericniMapper): Naziv razpisa, URL, Status, Rok prijave, Datum zaznave,
 * Datum objave, Identifikator, Programme, Tip financiranja, Vsebina, Izdajatelj, Izvorna domena.
 */
const { Actor } = require('apify');
const { BAZA, postavkeSeznama, podrobnostiStrani, zapis, danes, absolutno } = require('./razclemba');

const SEZNAM = '/funding';
const NAJVEC_STRANI = 5;     // 7. 12. 2026 je seznam ena stran z 8 razpisi
const ZAMIK_MS = 400;
const UA = 'Mozilla/5.0 (razpisnik-portal scraper)';

const pocakaj = (ms) => new Promise((r) => setTimeout(r, ms));

async function preberi(url) {
    const r = await fetch(url, { headers: { Accept: 'text/html', 'User-Agent': UA } });
    if (!r.ok) throw new Error(`HTTP ${r.status} pri ${url}`);
    return r.text();
}

Actor.main(async () => {
    const dan = danes();
    const vse = [];
    let naslov = `${BAZA}${SEZNAM}`;
    for (let i = 0; naslov && i < NAJVEC_STRANI; i++) {
        const { postavke, naslednja } = postavkeSeznama(await preberi(naslov));
        for (const p of postavke) if (!vse.some((v) => v.url === p.url)) vse.push(p);
        naslov = naslednja ? (naslednja.startsWith('?') ? `${BAZA}${SEZNAM}${naslednja}` : absolutno(naslednja)) : null;
        await pocakaj(ZAMIK_MS);
    }
    // Prazen seznam je sprememba strani, ne »ESA nima razpisov«: stalno odprta razpisa sta na njej vedno.
    // Napaka ustavi zagon, zajem portala jo javi in stari zapisi ostanejo.
    if (!vse.length) throw new Error('[ESA] seznam /funding brez razpisov — poglej izbirnike .pane-opportunity-view / .views-row / h3 a');

    const rezultati = [];
    let napak = 0;
    for (const p of vse) {
        let podrobnosti = { opis: '' };
        try {
            podrobnosti = podrobnostiStrani(await preberi(p.url));
            // Stran brez polj glave pomeni spremenjeno obliko: brez nje ne vemo za rok, zato napaka v dnevniku.
            if (!podrobnosti.glavaNajdena) { napak++; console.error(`[ESA] ${p.url}: ni polj .project-description-blocks — poglej obliko strani`); }
        } catch (e) {
            // Brez strani razpisa zapis še ima naziv in povezavo; rok manjka, zato ga štejemo kot napako v dnevniku.
            napak++;
            console.error(`[ESA] NAPAKA pri ${p.url}: ${e.message}`);
        }
        await pocakaj(ZAMIK_MS);
        rezultati.push(zapis(p, podrobnosti, dan));
    }

    const poStanju = {};
    for (const r of rezultati) poStanju[r.Status] = (poStanju[r.Status] || 0) + 1;
    console.log(`[ESA] zajetih ${rezultati.length}, po stanju ${JSON.stringify(poStanju)}, brez roka ${rezultati.filter((r) => !r['Rok prijave']).length}, napak ${napak}`);
    await Actor.pushData(rezultati);
});
