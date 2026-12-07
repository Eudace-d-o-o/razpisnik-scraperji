# razpisnik-scraperji

Skupni repozitorij za Apify scraperje, ki napajajo razpisnik-portal z razpisi/subvencijami.
Vsak scraper je v svoji podmapi in se v Apify Console poveže kot ločen Actor z ustrezno
nastavljeno "Base directory" (Git integration → Base directory = ime podmape).

## Scraperji

- **`borzen-scraper/`** — javni pozivi/subvencije Borzen (samo pravne osebe). Glej README v podmapi.
- SPS, ARIS, EU scraperji trenutno obstajajo samo kot že objavljeni Apify actorji
  (`enviable_motivation/sps-scraper`, `enviable_motivation/aris-scraper`,
  `enviable_motivation/eu-razpisi-scraper`) — njihova izvorna koda (še) ni v tem repoju.
  Če se doda, gre v ločeno podmapo po istem vzorcu kot `borzen-scraper/`.

## Povezava z Apify

V Apify Console pri ustvarjanju/urejanju Actorja izberi vir "Git repository", vnesi URL
tega repozitorija, in pod "Advanced" nastavi **Base directory** na ime ustrezne podmape
(npr. `borzen-scraper`). Apify bo ob vsakem pushu na `main` samodejno zgradil Actor iz te podmape.

## Mednarodni in dodatni viri (13. 10. 2026)

Vsak je samostojen actor v svoji podmapi, gradi se iz GitHuba (Base directory = ime podmape):
`eureka-scraper`, `interreg-keep-scraper` (javne strani keep.eu, s pripisom vira),
`evropskasredstva-scraper` (zbirnik, portal izloči že zajete), `eit-scraper`,
`partnerstva-obzorja-scraper` (DUT, Water4All, Biodiversa+, CETPartnership, M-ERA.NET), `jak-scraper`,
`nato-scraper` (SPS in DIANA; diana.nato.int je zaprt s preverbo Cloudflare, zato prek nato.int).
Angleški actorji si delijo `src/datumi-en.js`; izvirnik in preverba sta v `_skupno/`
(`node _skupno/preizkus-datumi-en.js`). Ob popravku popravi vse kopije.

## Nacionalni roki Erasmus+ (3. 11. 2026)

`cmepius-scraper` (Erasmus+ izobraževanje, usposabljanje in šport: KA1, KA2, KA240, akreditacije; letne strani
»Razpis Erasmus+ <leto>«) in `movit-scraper` (Erasmus+ Mladina in Evropska solidarnostna enota; strani »Prijavni
roki«). En zapis za vsak ukrep z enim rokom. Razčlemba je v `src/razclemba.js` brez omrežja, da jo je mogoče
preizkusiti na shranjeni strani. Centralizirane teme Erasmus+ zajema `eu-scraper`.

## ESA in EUIPO SME Fund (7. 12. 2026)

Viri, ki jih portal Funding & Tenders ne objavlja (naročnik 7. 12. 2026, izbira »Da, oba vira«):

- `esa-scraper` — ESA Business Applications (business.esa.int/funding): stalno odprti razpisi (Kick-starts,
  Growth Projects, Enabling/PoC/Pilot) in tematski razpisi z rokom. Rok in odprtje sta samo na strani razpisa
  (polja `.project-description-blocks`), zato actor prebere še vsako stran. Razpis brez datumov je stalno odprt.
- `euipo-scraper` — EUIPO SME Fund (vavčerji za zaščito znamk, modelov in patentov za MSP). En zapis na leto
  s strani `/en/sme-corner/sme-fund/<leto>` (lani, letos, naslednje leto); neobstoječe leto stran vrne s kodo 200
  in naslovom »404«. Uporablja kopijo `_skupno/datumi-en.js`.

Oba sta iz oblaka Claude zaprta (403), zato so vzorci v `preizkus/` shranjeni iz brskalnika 7. 12. 2026.
Preizkus razčlembe brez omrežja: `node esa-scraper/src/razclemba.test.js` in `node euipo-scraper/src/razclemba.test.js`.
