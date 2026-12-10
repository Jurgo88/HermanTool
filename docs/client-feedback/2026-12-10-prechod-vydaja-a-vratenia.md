# Prechod výdaja a vrátenia náradia s majiteľom — scenár

Podklad k #308 (spätná väzba 7. 12. 2026). Cieľ: pred spustením spolu
prejsť celý proces na pulte na skutočnom telefóne, so skutočným náradím
a testovacími rezerváciami, a zapísať všetko, čo nesedí s praxou.

## Príprava (vývojár, deň vopred)

- [ ] Telefón na pulte: prihlásenie oboch pracovníkov, nastavený PIN
      (Admin → PIN), Chrome s povoleným fotoaparátom.
- [ ] Vytlačené a nalepené štítky (QR) aspoň na 3 kusy náradia.
- [ ] Testovacie rezervácie na deň stretnutia (pod vlastným e-mailom):
  1. **Denná, osobný odber**, 1 kus, bez nahraného dokladu vopred.
  2. **Denná s príslušenstvom**, nahraný doklad cez odkaz v e-maile.
  3. **Hodinová**, 2 hodiny, koniec o 10 minút skôr než stretnutie skončí
     (aby sa dalo skúsiť neskoré vrátenie).
  4. **S dovozom a odvozom**, adresa v okolí Jacoviec.
  5. Náradie s vyplneným **upozornením** (napr. dvojtakt), pozri #304.
- [ ] Mapy.com kľúč nastavený (inak sa cena dovozu dohodne telefonicky).

## Scenáre na pulte

Pri každom kroku sa pýtať: *Robíte to v praxi takto? Čo chýba? Čo je
navyše? Koľko to trvá?*

### 1. Ranný prehľad (S-08)
- [ ] Zoznam „Dnešné vyzdvihnutia“ a „Dnešné vrátenia“: sedí poradie
      (najprv denné, potom hodinové podľa času)?
- [ ] Je pri náradí s upozornením vidieť červený pás „Upozornite
      zákazníka“?
- [ ] „Zavolať“ pri zákazníkovi, ktorý neprišiel.

### 2. Výdaj — rezervácia 1 (doklad na pulte)
- [ ] „Vydať“ → overenie totožnosti: odfotiť doklad, porovnať, „Zhoduje sa
      — overiť“ (PIN).
- [ ] Platba na mieste: zaznamenať zaplatenie (hotovosť / karta / QR),
      PIN. Skúsiť vydať **bez** zaplatenia — systém to musí odmietnuť.
- [ ] Fotky stavu pri vydaní: koľko fotiek je v praxi rozumné? Čo ak sa
      fotka nenahrá (slabý signál)?
- [ ] Záloha v hotovosti — kde sa zapisuje?
- [ ] „Potvrdiť vydanie“ (PIN). Prišiel zákazníkovi e-mail?

### 3. Výdaj — rezervácia 2 (doklad vopred, príslušenstvo)
- [ ] Doklad je už nahraný: stačí ho zobraziť a overiť?
- [ ] Vydáva sa hlavné náradie aj príslušenstvo naraz?

### 4. Vrátenie bez poškodenia
- [ ] Naskenovať štítok → systém sám spozná, že ide o vrátenie.
- [ ] Fotky pri vrátení, „Potvrdiť vrátenie“.
- [ ] Vyrovnanie zálohy: celá záloha späť, „Potvrdiť vyrovnanie“.

### 5. Vrátenie s poškodením
- [ ] Na fotke pri vrátení je poškodenie, ktoré pri vydaní nebolo.
- [ ] Strhnutie zo zálohy: ako sa zadá suma? Čo ak treba opravu najprv
      posúdiť (záloha sa podrží až 14 dní, čl. 5)?
- [ ] Skúsiť strhnúť bez fotky — systém to musí odmietnuť (FR-20).

### 6. Hodinová rezervácia — neskoré vrátenie
- [ ] Vrátiť po tolerancii 10 minút: zobrazí sa doplatok za začaté hodiny?
- [ ] Zaznamenať doplatok (PIN). Bez neho systém nedovolí vyrovnanie.

### 7. Dovoz a odvoz
- [ ] Kde vodič vidí adresu a požadovaný čas?
- [ ] Výdaj u zákazníka: robí sa na telefóne vodiča, alebo na pulte vopred?

### 8. Omeškané a nedostavení (S-08 → „Ďalšie zoznamy“)
- [ ] Omeškané vrátenie: je jasné, komu volať?
- [ ] Nedostavil sa: čo s tým v praxi robíte?

### 9. Dva telefóny / dvaja pracovníci
- [ ] Ten istý telefón, druhý pracovník: PIN pri každom potvrdení — nie je
      to otravné? Je jasné, kto čo potvrdil?

## Zápis zistení

| # | Krok | Čo sa stalo | Čo chce klient | Závažnosť (blokuje spustenie / neskôr) | Issue |
|---|---|---|---|---|---|
| 1 | | | | | |

Po stretnutí: z riadkov urobiť issues so štítkom `pilot-feedback`, súhrn
dopísať sem a do #308.
