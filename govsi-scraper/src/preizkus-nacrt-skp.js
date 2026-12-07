/**
 * Preizkus razčlembe načrta SKP na shranjenem besedilu (brez omrežja): `node src/preizkus-nacrt-skp.js`.
 * Vrednosti so prebrane iz PDF-ja načrta z dne 29. 10. 2026 (17 vrstic, 144.755.000 EUR).
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { razclemba, najdiPdfNacrta, jeZeObjavljen, ponovljeneOznake, vZapis, kljucVrstice, izoDatum } = require('./nacrt-skp');

const besedilo = fs.readFileSync(path.join(__dirname, 'preizkus', 'nacrt-skp-2026-10-29.txt'), 'utf8');
const { datum, vrstice } = razclemba(besedilo);

assert.strictEqual(datum, '29.10.2026');
assert.strictEqual(vrstice.length, 17, 'število vrstic');
assert.strictEqual(vrstice.reduce((s, v) => s + v.znesek, 0), 144755000, 'vsota');
assert.deepStrictEqual(vrstice.map((v) => v.oznaka),
    ['IRP33', 'IRP44', 'IRP11', 'IRP02', 'IRP02', 'IRP02', 'IRP25', 'IRP35', 'IRP45', 'IRP22', 'IRP35', 'IRP09', 'IRP24', 'IRP30', 'IRP29', 'IRP36', 'IRP06']);
assert.deepStrictEqual(vrstice.map((v) => v.znesek),
    [830000, 6000000, 300000, 10000000, 6000000, 4000000, 8000000, 8500000, 2700000, 1000000, 30000000, 300000, 20000000, 1500000, 35000000, 10000000, 625000]);

const po = (i) => vrstice[i];
assert.strictEqual(po(0).objava, 'november 2026'); assert.strictEqual(po(0).zaprtje, 'december 2026');
assert.strictEqual(po(14).objava, 'februar/marec 2027');                     // dvojni mesec
assert.ok(/gorskih območjih/.test(po(3).podint), 'IRP02 gorska: ' + po(3).podint);
assert.ok(/podintervencija B/.test(po(4).podint) && !/gorskih/.test(po(4).podint), po(4).podint);
assert.ok(/podintervencija C: Naložbe pravnih oseb in samostojnih podjetnikov posameznikov/.test(po(5).podint), 'preliv na naslednjo stran: ' + po(5).podint);
assert.ok(/podintervencija B: Naložbe kmetij/.test(po(7).podint), po(7).podint);
assert.ok(/podintervencija C: Naložbe pravnih oseb in s\.p\./.test(po(10).podint), 'IRP35 C: ' + po(10).podint);
assert.strictEqual(po(8).upravicenci, null, 'IRP45: upravičenci so prelomljeni, ne zapišemo odrezanega stavka');
assert.ok(po(0).upravicenci && /zavarovanih območij\.$/.test(po(0).upravicenci), po(0).upravicenci);
assert.ok(!/12\.000 EUR SO/.test(po(15).objava), 'znesek v upravičencih ni konec vrstice');
assert.strictEqual(po(15).objava, 'marec 2027');

// Povezava do PDF-ja iz shranjene strani Javni razpisi.
const pdf = najdiPdfNacrta(fs.readFileSync(path.join(__dirname, 'preizkus', 'skp-javni-razpisi.html'), 'utf8'));
assert.ok(/^https:\/\/www\.gov\.si\/assets\/.*Okvirni-terminski-nacrt.*\.pdf$/.test(pdf), String(pdf));

// Zapisi: unikatna povezava, status, brez roka prijave.
const zapisi = vrstice.map((v) => vZapis(v, datum, pdf));
assert.strictEqual(new Set(zapisi.map((z) => z.URL)).size, 17, 'povezave so unikatne');
assert.ok(zapisi.every((z) => z.Status === 'Napovedan' && z['Rok prijave'] === null && z.Identifikator));
assert.ok(new Set(zapisi.map((z) => z['Naziv razpisa'])).size === 17, 'nazivi so unikatni: ' + zapisi.map((z) => z['Naziv razpisa']).join(' | '));

// Nazivi ne smejo vsebovati besedila specifičnega cilja ali upravičencev.
assert.strictEqual(zapisi[0]['Naziv razpisa'], 'IRP33 - Testiranje naravovarstvenih ukrepov na zavarovanih območjih');
assert.ok(zapisi[9]['Naziv razpisa'].endsWith('pred napadi velikih zveri'), zapisi[9]['Naziv razpisa']);
assert.ok(/slabih vremenskih …$/.test(zapisi[8]['Naziv razpisa']), 'odrezan naziv je označen');
assert.ok(/vključno z digitalizacijo – podintervencija C/.test(zapisi[10]['Naziv razpisa']), zapisi[10]['Naziv razpisa']);

// Napačno prebrana tabela ne sme tiho dati napačnih zneskov: vsaka sprememba oblike mora zavrniti VSE.
const mutacije = {
    'znesek z decimalko': (t) => t.replace('6.000.000 EUR', '6.000.000,00 EUR'),
    'znesek brez pik': (t) => t.replace('300.000 EUR', '300000 EUR'),
    'znak € namesto EUR': (t) => t.replace('1.000.000 EUR', '1.000.000 €'),
    'datum namesto meseca': (t) => t.replace('november 2026 december 2026 830.000 EUR', '15. 11. 2026 december 2026 830.000 EUR'),
    'četrtletje namesto meseca': (t) => t.replace('marec 2027 maj 2027 10.000.000 EUR', '1. četrtletje 2027 maj 2027 10.000.000 EUR'),
    'IRP s presledkom': (t) => t.replace('IRP24 Podpora', 'IRP 24 Podpora'),
    'šifra, ki ni IRP': (t) => t.replace('IRP24 Podpora', 'IRD24 Podpora'),
};
for (const [ime, f] of Object.entries(mutacije)) {
    const sprememba = f(besedilo);
    assert.notStrictEqual(sprememba, besedilo, 'mutacija se ni uporabila: ' + ime);
    assert.throws(() => razclemba(sprememba), /razčlemba načrta/, 'mora zavrniti: ' + ime);
}
// Pomišljaj v dvojnem mesecu se prebere v celoti.
assert.strictEqual(razclemba(besedilo.split('februar/marec').join('februar–marec')).vrstice[14].objava, 'februar–marec 2027');

// Ključ vrstice je stalen (brez zneska) in loči podintervencije.
assert.deepStrictEqual(vrstice.map(kljucVrstice).slice(3, 6), ['SKP IRP02-B-gorska', 'SKP IRP02-B', 'SKP IRP02-C']);
assert.ok(zapisi.every((z) => z.JePlanObjav === true && z.PlanOznaka && z.PlanSredstva && z.PlanTermin));
assert.strictEqual(new Set(zapisi.map((z) => z.PlanOznaka)).size, 17, 'ključi so unikatni');
assert.ok(zapisi.every((z) => z.PlanOznaka.length <= 100));

// Že objavljen razpis: samo za oznako, ki je v načrtu enkrat, in samo od datuma načrta naprej.
const pon = ponovljeneOznake(vrstice);
assert.ok(pon.has('IRP02') && pon.has('IRP35') && !pon.has('IRP24'));
const iso = izoDatum(datum);
const objave = [{ naziv: 'Javni razpis za intervencijo IRP24 podpora za vzpostavitev gospodarstev mladih kmetov', datumObjave: '2027-02-10' }];
assert.ok(jeZeObjavljen(po(12), pon, objave, iso), 'IRP24 objavljen po načrtu');
assert.ok(!jeZeObjavljen(po(12), pon, [{ naziv: objave[0].naziv, datumObjave: '2026-07-09' }], iso), 'stari krog ne šteje');
assert.ok(!jeZeObjavljen(po(3), pon, [{ naziv: 'IRP02 podintervencija B', datumObjave: '2027-01-10' }], iso), 'več vrstic z isto oznako: ne odločamo');
assert.ok(!jeZeObjavljen(po(13), pon, [{ naziv: 'Razpis IRP300 nekaj', datumObjave: '2027-03-01' }], iso), 'IRP30 ni IRP300');

console.log('Preizkus načrta SKP: vse preverbe ustrezajo.');
for (const z of zapisi) console.log(` - ${z['Naziv razpisa']} | ${z.Sredstva} | ${z['Predviden datum objave']}`);
