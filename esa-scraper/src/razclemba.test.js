// Preizkus razčlembe na shranjenih straneh business.esa.int (7. 12. 2026). Brez omrežja: node src/razclemba.test.js
const fs = require('fs');
const path = require('path');
const { postavkeSeznama, podrobnostiStrani, zapis, stanje, datumEsa } = require('./razclemba');

let napak = 0;
const trdi = (pogoj, opis) => { console.log(`${pogoj ? '  OK  ' : '  NAPAKA'} ${opis}`); if (!pogoj) napak++; };
const beri = (ime) => fs.readFileSync(path.join(__dirname, '..', 'preizkus', ime), 'utf8');
const dan = new Date(2026, 11, 7);

const { postavke } = postavkeSeznama(beri('seznam.html'));
trdi(postavke.length === 8, `seznam: 8 razpisov (${postavke.length})`);
trdi(new Set(postavke.map((p) => p.url)).size === postavke.length, 'seznam: vsaka povezava enkrat (slika in naslov kažeta na isto stran)');
trdi(postavke.every((p) => p.url.startsWith('https://business.esa.int/funding/')), 'seznam: absolutne povezave');
trdi(postavke.some((p) => p.naziv === 'Open Call for Proposals: Kick-starts' && p.razdelek === 'Open Calls'), 'seznam: Kick-starts v razdelku Open Calls');

const tematski = podrobnostiStrani(beri('tematski.html'));
trdi(tematski.oznaka === '4-40057', 'tematski: oznaka ESA-STAR');
trdi(tematski.vrsta === 'Call for Proposals (Non-Competitive)', 'tematski: vrsta priložnosti');
trdi(datumEsa('19-10-2026').getTime() === tematski.zacetek.getTime() && datumEsa('25-06-2027').getTime() === tematski.konec.getTime(), 'tematski: odprtje 19. 10. 2026, rok 25. 6. 2027');
trdi(!/ESA-STAR REFERENCE/.test(tematski.opis) && tematski.opis.startsWith('The challenge'), 'tematski: opis brez glave in drobtin');
const z = zapis(postavke.find((p) => /Environmental/.test(p.naziv)), tematski, dan);
trdi(z.Status === 'Odprt' && z['Rok prijave'] === '25.06.2027' && z.Identifikator === 'ESA-STAR 4-40057', 'tematski: zapis odprt z rokom in oznako');

const stalni = podrobnostiStrani(beri('stalni.html'));
trdi(stalni.zacetek === null && stalni.konec === null && stalni.glavaNajdena, 'stalni: brez datumov, glava najdena');
const zs = zapis(postavke.find((p) => /Kick-starts/.test(p.naziv)), stalni, dan);
trdi(zs.Status === 'Odprt' && zs['Rok prijave'] === null && /Continuously open/.test(zs.Vsebina), 'stalni: odprt brez roka, izrecno »continuously open«');

const t2 = podrobnostiStrani(beri('tematski-2.html'));
trdi(t2.konec && t2.konec.getFullYear() === 2027 && t2.konec.getMonth() === 1 && t2.konec.getDate() === 4, 'tematski 2: rok 4. 2. 2027');
trdi(stanje(t2.zacetek, t2.konec, new Date(2026, 10, 20)) === 'Napovedan', 'stanje: pred odprtjem napovedan');
trdi(stanje(t2.zacetek, t2.konec, new Date(2027, 1, 5)) === 'Zaprt', 'stanje: po roku zaprt');
trdi(stanje(t2.zacetek, t2.konec, new Date(2027, 1, 4)) === 'Odprt', 'stanje: na dan roka še odprt');
trdi(datumEsa('31-02-2027') === null, 'datum: neobstoječ datum ne velja');

console.log(napak ? `\n${napak} napak.` : '\nVse v redu.');
process.exit(napak ? 1 : 0);
