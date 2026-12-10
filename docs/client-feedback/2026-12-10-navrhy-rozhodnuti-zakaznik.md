# Návrhy rozhodnutí: prihlásenie zákazníka a zľavy — 10. 12. 2026

Stav: **na výber pre klienta**. Nič z tohto zatiaľ nie je rozhodnuté.
Po výbere sa rozhodnutie zapíše ako ADR do Part 4 a rozdelí na úlohy.

Dve požiadavky zo spätnej väzby 7. 12. 2026: #306 (zákazník sa prihlási a
nevypĺňa údaje znova) a #307 (zľavy pre stálych zákazníkov).

Odhad: **S** = dni · **M** = 1–2 týždne · **L** = 2–4 týždne · **XL** = mení jadro systému

---

## Prečo to nie je len „pridať prihlásenie“

Systém je od začiatku postavený na **nákupe bez registrácie** (D-14):
zákaznícky záznam patrí k jednej rezervácii a nikdy sa nespája s inou.
Z toho vychádza aj mazanie údajov: 3 roky po vyrovnaní **tej** rezervácie
(D-69). Doklad totožnosti sa uchováva 365 dní (D-61).

„Stály zákazník“ dnes v systéme neexistuje. Systém nevie, že dve
rezervácie urobil ten istý človek. Toto je jadro oboch požiadaviek.

---

## Prehľad

| # | Požiadavka | Odporúčame | Náročnosť | Mení architektúru? |
|---|---|---|---|---|
| 1 | Nevypĺňať údaje znova (#306) | **A**: zapamätať údaje v telefóne zákazníka | **S** | Nie |
| 2 | Zľavy (#307) | **B**: zľavu dá pracovník pri platbe na mieste | **S–M** | Malé ADR |

Plné zákaznícke kontá (1C) a automatické zľavy (2C) odporúčame až po
pilote, keď bude jasné, koľko zákazníkov sa vracia.

---

## 1. Nevypĺňať údaje znova (#306)

**Čo klient chce:** stály zákazník sa prihlási a meno, e-mail, telefón
(prípadne adresu dovozu) už nevypĺňa.

**Možnosti**

- **A. Zapamätať údaje v tomto telefóne (odporúčame).** Pri rezervácii
  zaškrtávacie políčko „Zapamätať moje údaje na tomto zariadení“
  (predvolene vypnuté). Údaje zostanú len v prehliadači zákazníka; na
  serveri sa nič nemení a nič navyše neuchováva.
  - Plus: rýchle, bez hesiel, bez zmeny ochrany údajov (stačí veta do
    Ochrany súkromia, žiadna cookie lišta, D-42).
  - Mínus: na inom telefóne alebo počítači vypĺňa znova. Doklad
    totožnosti nahrá alebo ukáže znova, ako dnes.
- **B. Odkaz e-mailom „Rezervovať s mojimi údajmi“.** Zákazník zadá
  e-mail, príde mu odkaz, ktorý predvyplní údaje z jeho poslednej
  rezervácie.
  - Plus: funguje na každom zariadení, stále bez hesla.
  - Mínus: systém začne hľadať rezervácie podľa e-mailu, čiže prepájať
    rezervácie toho istého človeka. Čiastočne mení D-14, treba ADR. Po
    zmazaní údajov (3 roky) už nie je čo predvyplniť.
- **C. Zákaznícke konto.** Prihlásenie kódom z e-mailu (bez hesla),
  uložený profil, história rezervácií.
  - Plus: to, čo si klient pravdepodobne predstavuje; základ pre
    automatické zľavy (2C).
  - Mínus: mení jadro (D-14), nová lehota uchovávania (konto žije dlhšie
    ako jedna rezervácia), zmazanie konta na žiadosť, nové obrazovky,
    nová Ochrana súkromia a posúdenie právnikom. Ak by sa mal ukladať aj
    doklad totožnosti, je to ďalšia otázka pre právnika (D-61).

**Odporúčanie:** A teraz. Rieši 80 % problému za zlomok ceny a nič
nezatvára — C sa dá doplniť neskôr.

**Otázky pre klienta**
- Koľko zákazníkov sa podľa vás vracia (za mesiac)?
- Ide hlavne o to, aby nevypisovali údaje, alebo aj o to, aby videli
  svoje staré rezervácie?

---

## 2. Zľavy pre stálych zákazníkov (#307)

**Čo klient chce:** zvýhodniť zákazníkov, ktorí sa vracajú.

**Čo už je:** jedna zľava za platbu online (D-65), dnes nepoužitá, lebo
pilot ide bez online platby (D-73).

**Možnosti**

- **A. Zľavový kód.** V admine vytvoríte kód (napr. `STALY10`, percento,
  platnosť). Zákazník ho zadá pri rezervácii a hneď vidí nižšiu cenu.
  - Plus: nevyžaduje kontá; dá sa použiť aj na reklamu (leták, Facebook).
  - Mínus: kód sa môže šíriť; nový pojem v systéme (ADR), obrazovka v
    admine. **M**
- **B. Zľavu dá pracovník pri platbe na mieste (odporúčame na štart).**
  Pri zaznamenaní platby na pulte pracovník zadá zľavu (percento alebo
  sumu) a dôvod, potvrdí PIN-om. Na doklade a v štatistikách je vidno,
  kto akú zľavu dal.
  - Plus: sedí s tým, že všetko sa platí na mieste; dvaja ľudia na pulte
    stálych zákazníkov poznajú. **S–M**
  - Mínus: zákazník zľavu nevidí pri rezervácii, len na mieste.
- **C. Automatická zľava podľa počtu prenájmov** (napr. každý 5.
  prenájom −10 %).
  - Mínus: systém musí poznať zákazníka naprieč rezerváciami, teda
    potrebuje 1C (alebo aspoň 1B). **L**

**Pri všetkých:** cenu počíta server, každá suma s menou (D-21), zľava sa
nikdy netýka zálohy.

**Odporúčanie:** B teraz; A, ak chcete zľavy aj propagovať. C až s
kontami po pilote.

**Otázky pre klienta**
- Kto má dostať zľavu: každý, kto sa vráti, vybraní zákazníci (napr.
  firmy), alebo podľa počtu prenájmov?
- Koľko percent? Aj na dovoz a odvoz, alebo len na nájomné?
- Sčítava sa so zľavou za online platbu, keď ju zapnete?
