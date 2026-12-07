// Preizkus razčlembe strani EUIPO SME Fund. Brez omrežja: node src/razclemba.test.js
// Vzorci v preizkus/ so skrajšani prepisi strani z 7. 12. 2026 (besedilo dobesedno, oblika MUI: bloki brez presledkov).
const fs = require('fs');
const path = require('path');
const { letnaStran, stanje, zapis } = require('./razclemba');

let napak = 0;
const trdi = (pogoj, opis) => { console.log(`${pogoj ? '  OK  ' : '  NAPAKA'} ${opis}`); if (!pogoj) napak++; };
const beri = (ime) => fs.readFileSync(path.join(__dirname, '..', 'preizkus', ime), 'utf8');
const dan = new Date(2026, 11, 7);

trdi(letnaStran(beri('404.html'), 2027) === null, '404: stran brez leta vrne null (koda je 200, odloči naslov)');

const s25 = letnaStran(beri('sme-fund-2025.html'), 2025);
trdi(s25.zacetek.getTime() === new Date(2025, 1, 3).getTime() && s25.konec.getTime() === new Date(2025, 11, 5).getTime(), '2025: obdobje 3. 2.–5. 12. 2025 (ne datum iz skripte)');
trdi(s25.zaprt === true && stanje(s25, dan) === 'Zaprt', '2025: zaprt');
trdi(/^The Ideas Powered for business SME Fund is a grant scheme/.test(s25.opis), '2025: opis se začne pri opisu sheme, brez menija');
trdi(!/display:flex/.test(s25.opis), '2025: brez vgrajenih slogov');

const s26 = letnaStran(beri('sme-fund-2026-odprt.html'), 2026);
trdi(stanje(s26, new Date(2026, 5, 1)) === 'Odprt', '2026: junija odprt');
trdi(stanje(s26, new Date(2026, 0, 15)) === 'Napovedan', '2026: januarja napovedan');
trdi(stanje(s26, new Date(2026, 11, 5)) === 'Zaprt', '2026: po 4. 12. zaprt');
const z = zapis(2026, s26, new Date(2026, 5, 1));
trdi(z['Rok prijave'] === '04.12.2026' && z['Datum objave'] === '02.02.2026' && z.Identifikator === 'EUIPO-SME-FUND-2026', '2026: zapis z rokom, odprtjem in oznako');
trdi(z.URL === 'https://www.euipo.europa.eu/en/sme-corner/sme-fund/2026', '2026: povezava na stran leta');

console.log(napak ? `\n${napak} napak.` : '\nVse v redu.');
process.exit(napak ? 1 : 0);
