# Kontrola podmienok prenájmu s klientom — 10. 12. 2026

Podklad k #305 (spätná väzba 7. 12. 2026). Na stretnutie s majiteľom. Ide
o návrh `/podmienky`, verzia `2026-12-navrh-5`. Od verzie 4 sa zmenilo len
toto: otváracie hodiny, telefón a e-mail sa berú z nastavení v admine (#303).

Pri každom bode je uvedené, či ho rozhodne **klient**, **právnik**, alebo
treba len **upraviť text** podľa už prijatého rozhodnutia.

## A. Text nesedí s tým, čo systém už robí (upraviť text)

Tieto rozhodnutia sú prijaté a postavené, podmienky ich ešte neopisujú.

| Čl. | Čo je v texte | Čo platí | Rozhodnutie |
|---|---|---|---|
| 2 | „vyberiete … dni prenájmu“ | Dá sa rezervovať aj na hodiny. | D-76 |
| 4 | Cena = denná sadzba × dni × kusy | Pri hodinovom prenájme: hodinová sadzba × začaté hodiny, najviac denná sadzba. Minimum 1 hodina. | D-76 |
| 6 | Dovoz v prvý deň, odvoz v posledný deň | Zákazník si vyberie čas dovozu a odvozu (8:00 – 17:00 po 30 min), potvrdí sa telefonicky. | D-75 |
| 8 | Omeškanie: každý začatý deň = denná sadzba | Hodinový prenájom: tolerancia 10 minút, potom každá začatá hodina, najviac denná sadzba za každý začatý deň. Nikdy nie zo zálohy. | D-77 |
| 10 | „Zaplatenú rezerváciu môžete zrušiť…“ | Pilot ide bez online platby, všetko sa platí na mieste. Vopred nie je nič zaplatené. | D-73 |
| 15 | „znenie, s ktorým ste súhlasili pri platbe“ | Súhlas sa zaznamená pri odoslaní rezervácie, nie pri platbe. | D-35 |

Návrh: tieto zmeny pripravím do verzie 6, keď klient odsúhlasí smer.

## B. Otázky pre klienta

1. **Nevrátené náradie (čl. 8).** Sedí lehota **3 dni** bez kontaktu, kým
   náradie považujete za nevrátené?
2. **Čistenie (čl. 8).** Platí sa výrazné znečistenie pri vrátení, alebo
   sa strhne zo zálohy? Dnes sa zo zálohy strhne len poškodenie, ktoré je
   na fotkách (FR-20). Ak zo zálohy, treba zmeniť aj systém.
3. **Začiatok prvého dňa pre storno (čl. 10).** O polnoci, alebo pri
   otvorení prevádzky?
4. **Storno pri platbe na mieste (čl. 10).** Vopred sa nič neplatí. Platí
   zákazník niečo, keď zruší neskoro alebo nepríde? Ak nič, čl. 10 sa
   výrazne skráti. (OQ #1 – rozhodnutie aj s právnikom.)
5. **Doklad o platbe (čl. 4).** Text hovorí „pošleme e-mailom“. Platí to
   pri eKase na mieste, alebo dostane zákazník bloček?
6. **Hodinový prenájom a strop (čl. 4, 8).** Potvrdiť: hodiny nikdy
   neprekročia cenu za deň.
7. **Účinnosť (čl. 15).** Od kedy podmienky platia — deň spustenia webu?
8. **Vek 18 rokov a doklad (čl. 6).** Stále platí? Prijímate aj vodičský
   preukaz alebo pas?

## C. Pre právnika (nemeniť bez neho)

Nadväzuje na [otázky z 27. 11.](2026-11-27-otazky-k-podmienkam.md), časť
„Pre právnika“, a [podklad z októbra](../legal/lawyer-brief-2026-10.md).

- **Čl. 11 – odstúpenie do 14 dní.** Platí na krátkodobý nájom, alebo
  výnimka? Od toho závisí aj čl. 10 a príloha.
- **Čl. 10 – storno pravidlá** (OQ #1).
- **Čl. 3 – obmedzenie zodpovednosti** voči spotrebiteľovi.
- **Čl. 13 – inšpektorát SOI.** Sídlo je v Bratislave, prevádzka v
  Jacovciach (Nitriansky kraj). Ktorý inšpektorát uviesť?
- **Zákaznícky profil (D-82, 11. 12.).** Ochrana súkromia potrebuje nový
  účel (profil, „Moje rezervácie“, uložené adresy) a jeho právny základ
  (zmluva? oprávnený záujem?). Klient chce profil uchovávať, kým ho
  zákazník sám nezmaže — obstojí to pri minimalizácii údajov, alebo treba
  pripomienku či zmazanie po dlhej nečinnosti? Tri nové nevyhnutné cookies
  (`ht_customer_at`, `ht_customer_rt`, `ht_customer_pkce`) do zoznamu.

## D. Po stretnutí

- [ ] Odpovede z časti B zapísať sem.
- [ ] Verzia 6 podmienok: časť A + odpovede z B, nová verzia v `sk.ts`
      (`draft.terms.version`), aby sa nový súhlas zaznamenal (D-35).
- [ ] Otázky z časti C doplniť do podkladu pre právnika.
