// UI string catalogue (D-20): every user-facing string goes through
// this lookup, never a literal in a component. Single-valued Slovak
// for the pilot — no locale switching, no per-locale routing. "The
// trigger: the first Tenant or market requiring a second locale"
// (D-20) is not this repo's problem yet; when it is, this file gets a
// sibling instead of a rewrite.
export const sk = {
  common: {
    somethingWentWrong: 'Niečo sa pokazilo.',
    backAction: 'Späť',
  },
  // NFR-12: the installed application's own labels. Read by the manifest
  // routes (server/routes/*.webmanifest.get.ts) rather than by a component,
  // but still user-facing — `name` is what a phone prints under the
  // home-screen icon — so D-20 applies and they live here like every other
  // string. `shortName` is what a home screen actually shows; keep it short
  // enough not to be truncated.
  pwa: {
    publicName: 'Rent Star — požičovňa náradia',
    publicShortName: 'Rent Star',
    publicDescription: 'Rezervácia náradia a strojov online.',
    operatorName: 'HermanTool — pult',
    operatorShortName: 'Pult',
    operatorDescription: 'Výdaj, príjem a evidencia náradia na pulte.',
  },
  // D-52 (UI-D-10): legally blocked copy — OQ #1 (cancellation, terms and
  // pre-contractual information), FR-38/D-42/IR-13 (privacy text) — lives
  // in this namespace specifically, wrapped in <DraftNotice> wherever it
  // is shown (the visible marker). `pnpm check:no-draft-copy` fails
  // while any key below this comment is still referenced anywhere in
  // app/ — not currently run as part of `pnpm build` (see that script's
  // own comment for why). Not the same "draft" as publicCatalog/
  // checkout's own pre-commitment reservation draft
  // (useReservationDraft.ts); the name collision is coincidental, the
  // two are unrelated concepts.
  draft: {
    checkoutTermsNotice:
      'Podmienky sú zatiaľ návrh — ich konečné znenie ešte čaká na právne schválenie.',
    checkoutTermsAcceptLabel: 'Súhlasím s podmienkami prenájmu (návrh)',
    termsPageBody:
      'Toto je návrh podmienok prenájmu. Kým ho neschváli právnik, nie je záväzný a údaje v hranatých zátvorkách sa ešte doplnia.',
    // OQ #1: the owner's draft of the rental terms, for legal review
    // (docs/legal/lawyer-brief-2026-10.md asks the questions section by
    // section). `version` is what D-35 records on the ReservationGroup
    // when a Customer accepts; change it with every change of the text.
    // A string is a paragraph, an array of strings a list, and
    // `{ emphasis }` a paragraph the owner wants to stand out (#248).
    terms: {
      version: '2026-12-navrh-5',
      dateLabel: 'Návrh zo dňa 10. 12. 2026',
      contentsHeading: 'Obsah',
      sections: [
        {
          heading: '1. Kto vám náradie prenajíma',
          body: [
            'Prenajímateľom je StarCompany s. r. o., so sídlom Cintorínska 12, 811 08 Bratislava – Staré Mesto, IČO: 52467694, DIČ: 2121065793, IČ DPH: SK2121065793, zapísaná v Obchodnom registri Mestského súdu Bratislava III, oddiel: Sro, vložka č. 139321/B, ktorá podniká pod označením Rent Star (ďalej „prenajímateľ“ alebo „my“).',
            'Prevádzka, kde náradie preberáte a vraciate: Májová 103, 956 21 Jacovce. Otváracie hodiny: {openingHours}.',
            'Kontakt: e-mail {email}, telefón {phone}.',
            'Tieto podmienky upravujú krátkodobý nájom náradia, ktoré si rezervujete na webovej stránke Rent Star. Nájomcom je fyzická osoba – spotrebiteľ, ktorá si náradie rezervuje (ďalej „vy“ alebo „nájomca“).',
          ],
        },
        {
          heading: '2. Ako vzniká zmluva',
          body: [
            'Na stránke si vyberiete náradie, dni prenájmu, prípadné príslušenstvo a dovoz. Pred odoslaním rezervácie uvidíte celkovú cenu prenájmu a dopravy, výšku zálohy a tieto podmienky, s ktorými musíte vyjadriť súhlas.',
            'Kliknutím na tlačidlo „Rezervovať s platbou na mieste“ odosielate záväznú objednávku nájmu. Na váš e-mail vám pošleme odkaz na jej potvrdenie. Zmluva o nájme vzniká, keď rezerváciu týmto odkazom potvrdíte; potvrdenie rezervácie vám potom pošleme e-mailom spolu s odkazom na vašu rezerváciu.',
            'Kým rezerváciu nepotvrdíte, náradie vám držíme 30 minút. Odkaz platí 24 hodín; po 30 minútach rezerváciu potvrdíte, len ak je náradie na zvolené dni stále voľné.',
            'Zmluva sa uzatvára v slovenskom jazyku. Znenie podmienok, s ktorým ste súhlasili, je uvedené v potvrdzujúcom e-maile.',
          ],
        },
        {
          heading: '3. Zodpovednosť a práva prenajímateľa',
          body: [
            'Náradie vám odovzdáme v riadnom, bezpečnom a funkčnom stave, pripravené na obvyklé používanie. Zodpovedáme za to, že pri odovzdaní nemá nám známe technické závady, ktoré by bránili jeho riadnemu používaniu.',
            'Prenájom môžeme zrušiť alebo odmietnuť z prevádzkových, technických alebo iných závažných dôvodov, a to aj pred dohodnutým začiatkom prenájmu.',
            'Ak zrušíme potvrdený prenájom, vrátime vám celú sumu, ktorú ste zaň zaplatili, bez zbytočného odkladu, najneskôr do 14 dní, rovnakým spôsobom, akým ste platili, alebo bankovým prevodom. Ako prejav ústretovosti vám môžeme poskytnúť zľavu alebo inú výhodu pri budúcom prenájme.',
            'Nezodpovedáme za to, že sa prenájom nemohol uskutočniť pre okolnosti, ktoré sme nemohli primerane predvídať ani ovplyvniť, v rozsahu, ktorý dovoľujú právne predpisy. Zaplatenú sumu vám vrátime aj v takom prípade.',
          ],
        },
        {
          heading: '4. Cena a platba',
          body: [
            'Cena prenájmu sa počíta ako denná sadzba náradia × počet dní prenájmu × počet kusov. Za deň prenájmu sa považuje každý kalendárny deň od prvého do posledného dňa vrátane.',
            'Všetky ceny sú konečné a vrátane DPH.',
            'Cenu prenájmu a dopravy zaplatíte pri prevzatí náradia v hotovosti, platobnou kartou alebo QR kódom.',
            'O prijatej platbe vám vystavíme doklad, ktorý vám pošleme e-mailom. Ak ho potrebujete v tlačenej podobe, vytlačíme vám ho.',
          ],
        },
        {
          heading: '5. Záloha',
          body: [
            'Pri prevzatí náradia zložíte zálohu v hotovosti. Jej výšku uvidíte pri rezervácii a v potvrdzujúcom e-maile. Záloha nie je súčasťou ceny prenájmu.',
            'Ak náradie vrátite kompletné a nepoškodené, zálohu vám vrátime v hotovosti hneď pri vrátení.',
            'Ak treba poškodenie alebo chýbajúce časti posúdiť alebo opraviť, zálohu môžeme podržať a jej zvyšok vám vrátime najneskôr do 14 dní od vrátenia náradia spolu s písomným vyúčtovaním.',
            'Zo zálohy môžeme započítať len náhradu za poškodenie, stratu alebo chýbajúce časti podľa článku 9, a to len vtedy, ak sú zaznamenané na fotografiách pri vrátení a nie sú zaznamenané na fotografiách pri vydaní. Iné sumy, napríklad za omeškanie, zo zálohy nezapočítavame.',
          ],
        },
        {
          heading: '6. Prevzatie náradia',
          body: [
            'Náradie si preberáte na prevádzke v prvý deň prenájmu počas otváracích hodín. Ak neprídete v prvý deň, náradie vám držíme počas celého obdobia prenájmu; koniec prenájmu sa tým neposúva a za nevyužité dni sa cena nevracia.',
            'Na požiadanie vám náradie privezieme v prvý deň prenájmu a odvezieme v posledný deň prenájmu; dovoz a odvoz sa objednávajú spolu. Cena dopravy je sadzba za kilometer uvedená na stránke, násobená vzdialenosťou po ceste z prevádzky k vám (jedným smerom). Zobrazí sa pred odoslaním rezervácie a platíte ju spolu s nájomným. Ak ju nemožno vypočítať, dohodneme ju telefonicky a zaplatíte ju vodičovi. Pri dovoze odovzdanie prebieha rovnako ako na prevádzke.',
            'Pri prevzatí je potrebné:',
            [
              'mať aspoň 18 rokov,',
              'predložiť platný doklad totožnosti; overíme, že náradie preberá osoba, ktorá ho rezervovala,',
              'zložiť zálohu v hotovosti.',
            ],
            'Ak ste fotografiu dokladu totožnosti nenahrali vopred cez odkaz z e-mailu, pri prevzatí ju odfotíme alebo naskenujeme. Ako dlho fotografiu dokladu uchovávame a kedy ju vymažeme, sa dozviete na stránke Ochrana súkromia. Zálohu vám vrátime pri vrátení náradia podľa článku 5.',
            'Pri vydaní spolu skontrolujeme stav a úplnosť náradia a odfotíme ho. Fotografie slúžia ako záznam o stave náradia pri vydaní. Na požiadanie vám ukážeme, ako sa náradie bezpečne používa.',
            'Ak niektorú z podmienok prevzatia nesplníte, náradie vám nemôžeme vydať.',
          ],
        },
        {
          heading: '7. Používanie náradia',
          body: [
            {
              emphasis:
                'S náradím zaobchádzajte tak, ako keby bolo vaše vlastné: šetrne, podľa návodu a s ohľadom na bezpečnosť svoju aj ľudí okolo vás. Vráťte ho v takom stave, v akom by ste si ho chceli požičať vy.',
            },
            'Náradie používajte len na účel, na ktorý je určené, podľa návodu a pokynov k obsluhe a s príslušnými ochrannými pomôckami.',
            'Počas prenájmu:',
            [
              'náradie nesmiete ďalej prenajať, požičať ani inak prenechať inej osobe mimo vašej domácnosti,',
              'náradie nesmiete vyviezť mimo územia Slovenskej republiky bez nášho súhlasu,',
              'náradie nesmiete rozoberať ani opravovať,',
              'chránite náradie pred poškodením, stratou a krádežou.',
            ],
            'Poruchu, poškodenie, stratu alebo krádež nám bezodkladne oznámte. Krádež oznámte aj polícii a predložte nám potvrdenie o oznámení.',
            'Za škodu, ktorú spôsobíte náradím tretím osobám alebo na majetku pri jeho používaní, zodpovedáte vy.',
          ],
        },
        {
          heading: '8. Vrátenie náradia a omeškanie',
          body: [
            'Náradie vrátite na prevádzke v posledný deň prenájmu počas otváracích hodín, kompletné, s príslušenstvom a primerane očistené.',
            'Pri vrátení spolu skontrolujeme stav náradia a odfotíme ho. Fotografie pri vydaní a pri vrátení sú podkladom na posúdenie prípadného poškodenia.',
            'Ak náradie vrátite neskôr, za každý začatý deň omeškania zaplatíte dennú sadzbu náradia. Túto sumu zaplatíte pri vrátení náradia; so zálohou ju nezapočítavame.',
            'Ak náradie nevrátite do [3] dní po poslednom dni prenájmu a nekontaktujete nás, považujeme ho za nevrátené. V takom prípade si uplatníme náhradu jeho hodnoty podľa článku 9 a môžeme podať trestné oznámenie.',
            'Ak je náradie pri vrátení výrazne znečistené, môžeme si účtovať skutočné náklady na jeho vyčistenie. [doplniť: či sa táto suma platí pri vrátení, alebo sa započíta so zálohou]',
          ],
        },
        {
          heading: '9. Poškodenie a strata',
          body: [
            'Bežné opotrebenie pri správnom používaní neplatíte.',
            'Ak je náradie poškodené, zaplatíte skutočné náklady na jeho opravu. Ak je náradie stratené, ukradnuté alebo zničené tak, že sa nedá opraviť, zaplatíte jeho časovú hodnotu ku dňu vzniku škody.',
            'Sumu najprv započítame so zálohou. Ak škoda zálohu presiahne, rozdiel vám vyúčtujeme a zaplatíte ho do 14 dní.',
            'Náhradu si uplatníme len vtedy, ak poškodenie alebo chýbajúca časť nie sú zaznamenané na fotografiách pri vydaní a sú zaznamenané pri vrátení.',
          ],
        },
        {
          heading: '10. Zrušenie rezervácie',
          body: [
            'Zaplatenú rezerváciu môžete zrušiť e-mailom alebo telefonicky. Podľa toho, kedy nám zrušenie oznámite pred začiatkom prvého dňa prenájmu, vám vrátime:',
            [
              'viac ako 48 hodín vopred: 100 % ceny prenájmu,',
              '24 až 48 hodín vopred: 70 % ceny prenájmu,',
              'menej ako 24 hodín vopred alebo neskôr: cena sa nevracia.',
            ],
            'Začiatkom prvého dňa prenájmu sa rozumie [doplniť: 00:00 / otvorenie prevádzky] v prvý deň prenájmu.',
            'Ak rezerváciu zrušíme my, napríklad pre poruchu náradia, postupujeme podľa článku 3.',
            '[doplniť: pri platbe na mieste sa vopred nič neplatí — či a aký storno poplatok sa platí pri neskorom zrušení alebo neprevzatí (OQ #1)]',
            'Peniaze vrátime rovnakým spôsobom, akým ste platili, alebo bankovým prevodom, do 14 dní od zrušenia.',
            'Tým nie je dotknuté vaše zákonné právo odstúpiť od zmluvy podľa článku 11.',
          ],
        },
        {
          heading: '11. Odstúpenie od zmluvy uzavretej na diaľku',
          body: [
            '[Znenie tohto článku závisí od posúdenia, či sa na krátkodobý nájom náradia vzťahuje právo spotrebiteľa odstúpiť od zmluvy uzavretej na diaľku do 14 dní, alebo niektorá zo zákonných výnimiek. Doplní sa po právnom posúdení.]',
            'Ak právo na odstúpenie máte, môžete od zmluvy odstúpiť bez uvedenia dôvodu do 14 dní odo dňa jej uzavretia, a to oznámením na e-mail greenstar@greenstar.sk alebo poštou na adresu sídla. Môžete použiť vzorový formulár v prílohe. Zaplatenú cenu vám vrátime do 14 dní od doručenia oznámenia.',
          ],
        },
        {
          heading: '12. Reklamácia',
          body: [
            'Ak má náradie pri prevzatí alebo počas prenájmu vadu, ktorú ste nespôsobili, oznámte nám to bez zbytočného odkladu e-mailom, telefonicky alebo na prevádzke.',
            'Ak je to možné, náradie vám vymeníme za iné rovnakého alebo podobného typu. Ak to možné nie je, vrátime vám pomernú časť ceny za dni, keď ste náradie nemohli používať.',
            'Reklamáciu vybavíme bez zbytočného odkladu, najneskôr do 30 dní od jej uplatnenia, a o vybavení vás informujeme e-mailom.',
          ],
        },
        {
          heading: '13. Riešenie sporov',
          body: [
            'Ak nie ste spokojní so spôsobom, ktorým sme vybavili vašu reklamáciu, alebo ak sa domnievate, že sme porušili vaše práva, môžete sa na nás obrátiť so žiadosťou o nápravu. Ak vašu žiadosť zamietneme alebo na ňu neodpovieme do 30 dní, môžete podať návrh na alternatívne riešenie sporu subjektu alternatívneho riešenia spotrebiteľských sporov, ktorým je napríklad Slovenská obchodná inšpekcia (www.soi.sk).',
            'Dozorným orgánom je Slovenská obchodná inšpekcia, Inšpektorát SOI pre [doplniť: kraj].',
          ],
        },
        {
          heading: '14. Osobné údaje',
          body: [
            'Ako spracúvame vaše osobné údaje vrátane údajov z dokladu totožnosti a fotografií náradia, sa dozviete na stránke Ochrana súkromia.',
          ],
        },
        {
          heading: '15. Záverečné ustanovenia',
          body: [
            'Vzťahy, ktoré tieto podmienky neupravujú, sa riadia právnym poriadkom Slovenskej republiky, najmä Občianskym zákonníkom a predpismi na ochranu spotrebiteľa.',
            'Podmienky môžeme meniť. Na vašu rezerváciu sa vždy vzťahuje znenie, s ktorým ste súhlasili pri platbe; jeho verzia je uvedená v potvrdzujúcom e-maile.',
            'Tieto podmienky sú účinné od [doplniť].',
          ],
        },
        {
          heading: 'Príloha: Vzorový formulár na odstúpenie od zmluvy',
          body: [
            'Vyplňte a pošlite tento formulár len v prípade, že si želáte odstúpiť od zmluvy.',
            [
              'Komu: StarCompany s. r. o., Cintorínska 12, 811 08 Bratislava, e-mail greenstar@greenstar.sk',
              'Týmto oznamujem, že odstupujem od zmluvy o nájme tohto náradia: …',
              'Dátum uzavretia zmluvy (rezervácie): …',
              'Meno a priezvisko: …',
              'Adresa: …',
              'Podpis (len ak sa formulár podáva v listinnej podobe): …',
              'Dátum: …',
            ],
          ],
        },
      ],
    },
    privacyPageBody:
      'Toto je návrh zásad ochrany súkromia. Kým ho neschváli právnik, nie je konečný a údaje v hranatých zátvorkách sa ešte doplnia.',
    // #247: the full privacy notice (GDPR Art. 13), drafted for counsel.
    // Retention periods are the decided ones: Customer records, Delivery
    // address and ConditionReport photos 3 years after Settlement, the
    // marketing-consent record 3 years after withdrawal (D-69), backups
    // 90 days (D-70, OQ #3), storage regions D-71. IdentityEvidence
    // states D-61 as decided; the client's "7 days" request is #246 and
    // must not appear here until it supersedes D-61. Processors are OQ #4;
    // the cookie list is D-42's inventory. Change `version` with the text.
    // A string is a paragraph, an array of strings a list.
    privacy: {
      version: '2026-12-navrh-3',
      dateLabel: 'Návrh zo dňa 23. 12. 2026',
      contentsHeading: 'Obsah',
      sections: [
        {
          heading: '1. Kto spracúva vaše údaje',
          body: [
            'Prevádzkovateľom vašich osobných údajov je StarCompany s. r. o., so sídlom Cintorínska 12, 811 08 Bratislava – Staré Mesto, IČO: 52467694, ktorá podniká pod označením Rent Star (ďalej „my“).',
            'S otázkami o vašich údajoch nám píšte na e-mail greenstar@greenstar.sk alebo nás kontaktujte na adrese sídla. Zodpovednú osobu sme neurčili, pretože nám to zákon neukladá.',
          ],
        },
        {
          heading: '2. Rezervácia a zmluva o nájme',
          body: [
            'Pri rezervácii od vás potrebujeme meno a priezvisko, e-mail a telefónne číslo. K nim si zaznamenáme rezervované náradie, termín prenájmu, zaplatené sumy, zálohu, verziu podmienok, s ktorými ste súhlasili, a čas súhlasu.',
            'Tieto údaje potrebujeme na uzavretie a plnenie zmluvy o nájme (čl. 6 ods. 1 písm. b) GDPR): aby sme vám náradie mohli rezervovať, vydať, prijať späť a poslať vám potvrdenie a pripomienky e-mailom. Bez nich rezerváciu nemôžeme prijať.',
            'Ostatné údaje o rezervácii uchovávame 3 roky od vyúčtovania prenájmu. Toľko trvá všeobecná premlčacia doba, počas ktorej môžete vy alebo my uplatniť nároky z nájmu, napríklad za nevrátené alebo poškodené náradie. Po skončení prenájmu ich preto uchovávame na základe nášho oprávneného záujmu brániť sa pri takých nárokoch (čl. 6 ods. 1 písm. f) GDPR).',
            'Účtovné doklady uchovávame 10 rokov, ako nám to ukladá zákon o účtovníctve (čl. 6 ods. 1 písm. c) GDPR).',
          ],
        },
        {
          heading: '3. Doklad totožnosti',
          body: [
            'Pred vydaním náradia potrebujeme overiť, že ho preberá osoba, ktorá ho rezervovala. Fotografiu vášho dokladu totožnosti nahráte vopred cez odkaz z e-mailu, alebo ju odfotíme pri prevzatí.',
            'Fotografiu uchovávame na základe nášho oprávneného záujmu (čl. 6 ods. 1 písm. f) GDPR) vedieť, komu sme náradie prenajali, kým nie sú vyrovnané nároky z prenájmu: nevrátené alebo poškodené náradie, spor o zrážku zo zálohy alebo spor o platbu kartou.',
            'Fotografiu vymažeme automaticky 365 dní po vyúčtovaní zálohy. Ak sa prenájom neuskutoční, plynie lehota od nahratia fotografie.',
            'Fotografia dokladu je uložená oddelene od ostatných údajov, nezálohuje sa a pozrieť si ju môžu len naši prihlásení pracovníci.',
          ],
        },
        {
          heading: '4. Fotografie stavu náradia',
          body: [
            'Pri vydaní a pri vrátení náradie odfotíme. Fotografie sú záznamom o stave náradia a podkladom na posúdenie prípadného poškodenia (čl. 6 ods. 1 písm. b) a f) GDPR). Fotíme náradie, nie vás.',
            'Fotografie uchovávame 3 roky od vyúčtovania prenájmu, rovnako dlho ako údaje o rezervácii, pretože sú dôkazom pri spore o stav náradia.',
          ],
        },
        {
          heading: '5. Platba',
          body: [
            'Platbu kartou spracúva spoločnosť Stripe. Údaje vašej karty zadávate priamo na jej stránke; my ich nevidíme ani neukladáme. Od spoločnosti Stripe dostaneme len informáciu, či a koľko ste zaplatili.',
            'Ak platíte na prevádzke, zaznamenáme si sumu, spôsob platby a pracovníka, ktorý platbu prijal.',
          ],
        },
        {
          heading: '6. Adresa pri dovoze a odvoze',
          body: [
            'Ak si objednáte dovoz a odvoz, adresu použijeme na doručenie a vyzdvihnutie náradia a na výpočet ceny dopravy (čl. 6 ods. 1 písm. b) GDPR). Pri písaní adresy vám ponúkame návrhy a na výpočet vzdialenosti po ceste ju odošleme mapovej službe Mapy.com spoločnosti Seznam.cz, a. s. (Česká republika), ktorá z nej vypočíta trasu z našej prevádzky. Uložíme si len vašu adresu a vypočítanú vzdialenosť.',
            'Adresu uchovávame spolu s údajmi o rezervácii, teda 3 roky od vyúčtovania prenájmu.',
          ],
        },
        {
          heading: '7. Ponuky a zľavy e-mailom',
          body: [
            'Ak v rezervácii zaškrtnete súhlas, budeme vám posielať ponuky a zľavy na váš e-mail (čl. 6 ods. 1 písm. a) GDPR). Súhlas je dobrovoľný a rezervácia od neho nezávisí. Zaznamenáme si jeho čas a znenie textu, ktorému ste ho dali.',
            'Súhlas môžete kedykoľvek odvolať odkazom v každom takom e-maile. Odvolanie nemá vplyv na zákonnosť spracúvania pred ním.',
            'Ponuky vám posielame, kým súhlas neodvoláte. Záznam o súhlase a jeho odvolaní potom uchovávame ešte 3 roky ako dôkaz, že sme vám e-maily posielali oprávnene (oprávnený záujem, čl. 6 ods. 1 písm. f) GDPR); na nič iné váš e-mail už nepoužijeme.',
          ],
        },
        {
          heading: '8. Odporúčanie náradia',
          body: [
            'Ak v katalógu opíšete, čo potrebujete urobiť, váš text pošleme spoločnosti Anthropic (sprostredkovateľ), ktorej model z našej ponuky vyberie vhodné náradie.',
            'Text si uložíme na 90 dní, aby sme vedeli, čo zákazníci hľadajú a čo v ponuke chýba (oprávnený záujem, čl. 6 ods. 1 písm. f) GDPR). Pred uložením z neho automaticky odstránime e-mailové adresy a telefónne čísla.',
            'Neukladáme vašu IP adresu ani text nespájame s vašou rezerváciou. Na obmedzenie počtu otázok používame len jednosmerný odtlačok IP adresy, ktorý po 24 hodinách zahodíme.',
            'Odporúčanie je len návrh. Nerobíme o vás žiadne automatizované rozhodnutia s právnymi alebo podobne závažnými účinkami.',
          ],
        },
        {
          heading: '9. Prevádzka a bezpečnosť stránky',
          body: [
            'Pri návšteve stránky náš poskytovateľ hostingu zaznamenáva technické údaje, napríklad IP adresu a čas požiadavky, na zabezpečenie a prevádzku stránky (oprávnený záujem, čl. 6 ods. 1 písm. f) GDPR).',
            'Chyby aplikácie posielame službe na sledovanie chýb, ktorá ich ukladá v EÚ. Osobné údaje z nich pred odoslaním odstránime. Záznamy o chybách sa mažú po 30 dňoch.',
            'Databázu každú noc zálohujeme, aby sme ju vedeli obnoviť po poruche. Zálohy uchovávame 90 dní, takže údaje, ktoré vymažeme, zaniknú najneskôr do 90 dní aj v zálohách. Zálohy nepoužívame na nič iné ako na obnovu. Fotografie dokladov totožnosti sa nezálohujú vôbec.',
          ],
        },
        {
          heading: '10. Cookies',
          body: [
            'Bez vášho súhlasu používame len cookies nevyhnutné na službu, ktorú ste si sami vyžiadali:',
            [
              'ht_checkout_group: prepája kroky jednej rezervácie (výber, súhlas s podmienkami, platba) vo vašom prehliadači,',
              'ht_operator_at a ht_operator_rt: prihlásenie našich pracovníkov; zákazníkov sa netýkajú.',
            ],
            'Rozpracovanú rezerváciu si pamätá váš prehliadač (úložisko localStorage), aby ste o ňu neprišli, keď stránku zatvoríte. Tento záznam zostáva len vo vašom zariadení, neposiela sa nám a zmažete ho vyprázdnením rezervácie.',
            'Iné cookies sa načítajú len s vaším súhlasom, ktorý dávate v lište pri prvej návšteve. Súhlas môžete kedykoľvek zmeniť alebo odvolať v pätičke cez „Nastavenia cookies“. Vašu voľbu (čo ste povolili a kedy) si pamätá len váš prehliadač (záznam ht_consent v úložisku localStorage) a neposiela sa nám.',
            [
              'Mapy: mapa našej prevádzky zo služby Google Maps (Google Ireland Limited). Pri jej načítaní môže Google vo vašom prehliadači nastaviť vlastné cookies podľa svojich pravidiel ochrany súkromia; tie spravuje Google, nie my. Bez súhlasu sa mapa nenačíta, kým nekliknete na „Zobraziť mapu“, čím súhlas dávate.',
            ],
            'Nepoužívame analytické ani reklamné cookies. Ak ich zavedieme, pribudnú v lište ako samostatná voľba a opýtame sa vás znova.',
          ],
        },
        {
          heading: '11. Komu údaje poskytujeme',
          body: [
            'Vaše údaje nepredávame. Spracúvajú ich za nás títo sprostredkovatelia, každý len v rozsahu svojej služby:',
            [
              'Supabase: databáza a prihlásenie pracovníkov, dáta uložené v EÚ (Frankfurt),',
              'Cloudflare: hosting webovej stránky a úložisko fotografií dokladov a stavu náradia a záloh databázy, uložené dáta v EÚ,',
              'Stripe: spracovanie platieb kartou,',
              'Resend: odosielanie e-mailov,',
              'Sentry: sledovanie chýb aplikácie, bez osobných údajov, dáta uložené v EÚ,',
              'Anthropic: odporúčanie náradia podľa článku 8,',
              'Seznam.cz (Mapy.com): návrhy adresy a výpočet vzdialenosti pri dovoze podľa článku 6, so sídlom v EÚ.',
            ],
            'Ak nám to ukladá zákon, poskytneme údaje orgánom verejnej moci, napríklad polícii pri trestnom oznámení o nevrátenom náradí.',
            'Cloudflare, Resend, Stripe a Anthropic majú sídlo v USA, takže sa k nim vaše údaje môžu dostať mimo EÚ. Prenos je zabezpečený rámcom EÚ – USA na ochranu údajov, ak je sprostredkovateľ v ňom certifikovaný, inak štandardnými zmluvnými doložkami Európskej komisie.',
          ],
        },
        {
          heading: '12. Vaše práva',
          body: [
            'Máte právo:',
            [
              'požiadať o prístup k svojim údajom a ich kópiu,',
              'požiadať o opravu nesprávnych údajov,',
              'požiadať o vymazanie údajov, ak ich už nepotrebujeme alebo ich nesmieme spracúvať,',
              'požiadať o obmedzenie spracúvania,',
              'na prenosnosť údajov, ktoré ste nám poskytli na základe zmluvy alebo súhlasu,',
              'namietať proti spracúvaniu na základe oprávneného záujmu,',
              'kedykoľvek odvolať súhlas.',
            ],
            'Žiadosť nám pošlite na e-mail greenstar@greenstar.sk. Odpovieme bez zbytočného odkladu, najneskôr do jedného mesiaca.',
            'Ak sa domnievate, že s vašimi údajmi zaobchádzame nezákonne, môžete podať návrh na začatie konania Úradu na ochranu osobných údajov Slovenskej republiky, Hraničná 12, 820 07 Bratislava (www.dataprotection.gov.sk).',
          ],
        },
        {
          heading: '13. Zmeny',
          body: [
            'Tieto zásady môžeme meniť, napríklad keď pridáme novú službu. Aktuálne znenie a jeho verzia sú vždy na tejto stránke.',
          ],
        },
      ],
    },
    // D-64 (#214): the Tenant's contact for "we will advise you in person".
    recommendationContact: 'Kontakt: e-mail greenstar@greenstar.sk.',
  },
  // D-50, UIF-03: domain errors carry a stable `code` (the throwing
  // class's own name, attached server-side by every translate*Error
  // function — see e.g. server/utils/asset-registry-deps.ts). Two
  // registers because the same failure needs different words for an
  // Operator (specific, actionable) than for a Customer (plain, never
  // technical) — see AppAlert (C-03). An unknown code falls back to
  // common.somethingWentWrong; the code itself goes to Sentry, never to
  // the screen. Seeded with the codes reachable from shipped surfaces
  // (admin/asset-registry.vue, admin/catalog.vue, admin/counter.vue) —
  // not every domain error in the codebase has a translation yet, and
  // that is fine, that is what the fallback is for.
  errors: {
    operator: {
      // D-92: resolving a NoShow.
      NoShowCancelNotAllowedError:
        'Túto rezerváciu nemožno zrušiť – bola zaplatená. Poznačte ju ako „Príde neskôr“.',
      NoShowAlreadyResolvedError: 'Túto neprevzatú rezerváciu už niekto vyriešil. Obnovte stránku.',
      ReservationGroupNotFoundError: 'Rezerváciu sa nepodarilo nájsť. Obnovte stránku.',
      NotANoShowError: 'Rezervácia už nie je neprevzatá – náradie bolo vydané alebo ešte nezačala.',
      // D-27, D-40: storage at the counter (identity document, condition photos).
      StorageNotConfiguredError:
        'Úložisko fotografií nie je nastavené, fotku sa nedá nahrať. Dajte vedieť správcovi systému.',
      StorageUploadFailedError:
        'Fotku sa nepodarilo nahrať do úložiska. Skontrolujte pripojenie a skúste to znova.',
      // S-30.
      InvalidReservationListQueryError:
        'Zvolený rozsah sa nedá zobraziť. Skontrolujte dátumy (najviac 92 dní).',
      // D-67, D-77 (#289).
      LateReturnSurchargeNotSettledError:
        'Najprv potvrďte prijatie doplatku za neskoré vrátenie, potom dokončite vyúčtovanie zálohy.',
      LateReturnSurchargeAlreadyAttestedError: 'Doplatok za neskoré vrátenie je už potvrdený.',
      LateReturnSurchargeNotDueError: 'Náradie bolo vrátené včas, doplatok sa neplatí.',
      // D-67, D-76 (#287).
      InvalidHourlyRentalSettingsError:
        'Nastavenia hodinového prenájmu sa nedajú uložiť. Skontrolujte otváracie hodiny, rezervu a najkratší prenájom.',
      InvalidHourlyRateError: 'Cena za hodinu musí byť kladná suma v eurách.',
      // D-59 (#301).
      InvalidPublicContactError:
        'Kontakt sa nedá uložiť. Telefón píšte len číslicami a medzerami (napr. +421 911 503 696), e-mail v tvare meno@domena.sk.',
      // D-65.
      RentalFeeNotSettledError:
        'Nájomné ešte nie je zaplatené. Prijmite platbu na mieste a potvrďte ju, až potom vydajte náradie.',
      OnSitePaymentAlreadyAttestedError: 'Platba na mieste je už potvrdená.',
      OnSitePaymentNotExpectedError:
        'Táto rezervácia je zaplatená online, na mieste sa nič neplatí.',
      OnSitePaymentCorrectionError:
        'Opravu platby sa nepodarilo uložiť. Uveďte dôvod a skúste to znova.',
      // D-66.
      DeliveryNotOfferedError:
        'Dovoz sa neponúka — najprv nastavte adresu prevádzky a sadzbu za km.',
      OutsideZonePricingError:
        'Cenu mimo zóny sa nepodarilo vypočítať. Skontrolujte km a sadzbu za km.',
      DeliveryFeeAlreadyAttestedError:
        'Platba za túto dopravu je už potvrdená. Ak je v nej chyba, použite Opraviť.',
      DeliveryFeeCorrectionError:
        'Opravu sa nepodarilo uložiť. Uveďte dôvod a skúste to znova — opraviť sa dá len platný záznam.',
      MunicipalityNameTakenError: 'Táto obec už v zóne je.',
      MunicipalityNameRequiredError: 'Zadajte názov obce.',
      MunicipalityNotInZoneError: 'Táto obec v zóne nie je.',
      // D-64.
      InvalidRecommendationCapError:
        'Strop musí byť od 0 do 1 000 €, najviac s dvomi desatinnými miestami.',
      DeliveryNotFoundError: 'Tento dovoz sa nenašiel.',
      AssetTypeNotFoundError: 'Tento typ náradia neexistuje.',
      AssetNotFoundError: 'Tento kus náradia neexistuje.',
      AssetTypeNameRequiredError: 'Zadajte názov typu náradia.',
      PowerSourceNotFoundError: 'Tento pohon neexistuje.',
      UseAreaNotFoundError: 'Táto oblasť použitia neexistuje.',
      ClassificationLabelRequiredError: 'Zadajte názov.',
      ClassificationLabelTakenError: 'Položka s týmto názvom už existuje.',
      ClassificationInUseError:
        'Túto položku ešte používa niektoré náradie. Najprv ju pri ňom zrušte.',
      ClassificationSequenceMismatchError:
        'Poradie sa medzičasom zmenilo. Obnovte stránku a skúste to znova.',
      InvalidSpecificationError: 'Každý parameter musí mať názov aj hodnotu.',
      CatalogImageNotFoundError: 'Táto fotka už neexistuje. Obnovte stránku.',
      CatalogImageLimitReachedError:
        'Typ náradia môže mať najviac 8 fotiek. Najprv niektorú odstráňte.',
      CatalogImageSequenceMismatchError:
        'Fotky sa medzičasom zmenili. Obnovte stránku a skúste to znova.',
      CatalogImageNotYetUploaded: 'Fotka sa nenahrala. Skúste to znova.',
      CatalogImageOversized: 'Fotka je po zmenšení stále väčšia ako 1 MB. Skúste inú fotku.',
      CatalogImageUnreadable: 'Tento súbor sa nedá otvoriť ako fotka. Skúste JPG, PNG alebo WebP.',
      CatalogImageUploadFailed:
        'Nahranie fotky zlyhalo. Skontrolujte pripojenie a skúste to znova.',
      AccessoryChainError: 'Doplnok nemôže mať vlastné doplnky a nemôže patriť k inému doplnku.',
      AccessoryOfItselfError: 'Náradie nemôže byť doplnkom samého seba.',
      CompatibleWithAccessoryError:
        'Doplnok nemôže byť označený ako kompatibilné náradie. Najprv zrušte väzbu na doplnok.',
      CompatibleWithItselfError: 'Náradie nemôže byť kompatibilné samo so sebou.',
      InvalidBulkRegistrationLineError:
        'Neplatný riadok v zozname — skontrolujte typ náradia a počet kusov.',
      EmptyBulkRegistrationError: 'Zoznam na registráciu je prázdny.',
      MalformedCsvRowError: 'Nesprávny formát CSV riadku.',
      TagAlreadyBoundError: 'Tento štítok je už priradený k inému kusu.',
      AssetRetiredError: 'Tento kus je vyradený z prevádzky.',
      AssetNotTaggedError: 'Tento kus nemá priradený štítok.',
      AssetAlreadyActivatedError: 'Tento kus už bol v prevádzke, jeho registráciu nemožno zrušiť.',
      InvalidPinError: 'Nesprávny PIN.',
      ScanEventTagNotBoundError: 'Tento štítok nie je priradený k žiadnemu kusu.',
      RentalAgreementNotFoundError: 'Táto zmluva o prenájme neexistuje.',
      ConditionReportNotFoundError: 'Fotodokumentácia stavu neexistuje.',
      EmptyConditionReportError: 'Priložte aspoň jednu fotografiu stavu.',
      DeductionReasonRequiredError: 'Zadajte dôvod zrážky.',
      DepositReturnExceedsTakenError: 'Vrátená suma nemôže presiahnuť vybratú zálohu.',
      BackdateReasonRequiredError: 'Zadajte dôvod dodatočného záznamu.',
      BackdateInFutureError: 'Čas dodatočného záznamu nemôže byť neskôr než teraz.',
      LostAssetReasonRequiredError: 'Zadajte dôvod straty.',
      ReservationNotConfirmedError: 'Táto rezervácia ešte nie je potvrdená.',
      CustomerReservationMismatchError: 'Táto rezervácia nepatrí tomuto zákazníkovi.',
      IdentityVerificationRequiredError: 'Najprv overte totožnosť zákazníka.',
      UnexpectedScanResolutionError: 'Naskenovaný štítok sa nedá priradiť k žiadnej akcii.',
      AssetTypeMismatchError: 'Naskenovaný kus nezodpovedá typu náradia z rezervácie.',
      NoOpenRentalAgreementError: 'Pre tento kus nie je otvorená žiadna zmluva o prenájme.',
      RentalAgreementNotHandedInError: 'Toto náradie ešte nebolo vrátené.',
      RentalAgreementAlreadySettledError: 'Táto zmluva je už vyrovnaná.',
      DeductionRequiresPairedConditionReportsError:
        'Zrážku nie je možné zapísať, kým nie sú potvrdené fotografie z oboch strán.',
      SettlementNotCompleteError: 'Vyrovnanie ešte nie je dokončené.',
      RentalAgreementAlreadyHandedInError: 'Toto náradie už bolo vrátené.',
      RentalAgreementAlreadyDeclaredLostError: 'Tento kus je už nahlásený ako stratený.',
      CustomerNotFoundError: 'Tento zákazník neexistuje.',
      IdentityEvidenceNotFoundError: 'Doklad totožnosti neexistuje.',
      InvalidCustomerDetailsError: 'Neplatné údaje zákazníka.',
      IdentityVerificationReasonRequiredError: 'Zadajte dôvod zamietnutia.',
      CustomerAlreadyExistsForGroupError: 'Pre túto rezerváciu už zákazník existuje.',
      ReservationGroupNotConfirmedError: 'Táto rezervácia ešte nie je potvrdená platbou.',
      RetentionWindowNotConfiguredError:
        'Nahratie dokladu momentálne nie je možné. Kontaktujte správcu.',
      IdentityEvidenceCustomerMismatchError: 'Tento doklad nepatrí tomuto zákazníkovi.',
      PinTooShortError: 'PIN musí mať aspoň 4 znaky.',
    },
    customer: {
      PaymentProviderUnavailableError:
        'Platbu sa momentálne nepodarilo spustiť. Skúste to prosím o chvíľu znova.',
      ReservationGroupAlreadyPaidError: 'Táto rezervácia je už zaplatená.',
      TermsNotAcceptedError: 'Najprv potvrďte podmienky prenájmu.',
      AccessoryWithoutPrincipalError:
        'Doplnok sa dá rezervovať len spolu s náradím, ku ktorému patrí, na rovnaký termín a v rovnakom počte.',
      ReservationGroupNotFoundError: 'Túto rezerváciu sa nepodarilo nájsť.',
      AssetTypeUnavailableError:
        'Niektoré náradie si na zvolené dni medzitým rezervoval niekto iný. Upravte výber a skúste to znova.',
      InvalidCustomerDetailsError: 'Skontrolujte, prosím, meno, e-mail a telefón.',
      RetentionWindowNotConfiguredError:
        'Nahratie dokladu momentálne nie je možné. Skúste to prosím neskôr.',
      // D-65, D-85.
      OnSitePaymentLimitReachedError:
        'Na tento e-mail alebo telefón už máte 3 rezervácie s platbou na mieste. Zaplaťte, prosím, online alebo nás kontaktujte.',
      // D-73.
      OnlinePaymentDisabledError:
        'Platba online momentálne nie je možná. Rezervujte, prosím, s platbou na mieste.',
      // #285: retrying sends a fresh link.
      NotificationSendFailedError:
        'Potvrdzovací e-mail sa nepodarilo odoslať. Skúste to prosím o chvíľu znova.',
      OnSiteConfirmationLinkInvalidError:
        'Tento odkaz už neplatí alebo bol použitý. Ak ste rezerváciu už potvrdili, potvrdenie máte v e-maile.',
      ReservationGroupReacquireFailedError:
        'Termín sa medzitým obsadil, rezerváciu sa už nedá potvrdiť. Vyberte si, prosím, náradie znova.',
      // D-66.
      DeliveryNotOfferedError: 'Dovoz momentálne neponúkame. Náradie si môžete vyzdvihnúť u nás.',
      MunicipalityNotInZoneError:
        'Vybraná obec nie je v našej oblasti. Zvoľte „dovoz mimo zóny“ a zavoláme vám.',
      DeliveryAddressRequiredError: 'Doplňte, prosím, adresu pre dovoz alebo odvoz.',
      // D-74.
      DeliveryServiceIncompleteError: 'Dovoz a odvoz sa objednávajú spolu, na jednu adresu.',
      // D-75.
      DeliveryTimeRequiredError: 'Vyberte, prosím, čas dovozu aj odvozu.',
      DeliveryTimeNotOfferedError: 'Zvolený čas dovozu alebo odvozu neponúkame. Vyberte iný.',
      DeliveryAddressNotFoundError:
        'Adresu sme na mape nenašli. Skontrolujte ju, alebo zvoľte „Zavolajte mi“.',
      DeliveryBeyondMaxDistanceError:
        'Na túto adresu dovážame len po telefonickej dohode. Zvoľte „Zavolajte mi“.',
      DeliveryDistanceUnavailableError:
        'Cenu dovozu teraz nevieme vypočítať. Skúste to o chvíľu, alebo zvoľte „Zavolajte mi“.',
      // #216.
      MarketingUnsubscribeLinkInvalidError: 'Tento odkaz na odhlásenie neplatí.',
      MarketingConsentVersionMismatchError:
        'Text súhlasu sa medzitým zmenil. Načítajte, prosím, stránku znova.',
    },
  },
  errorPage: {
    notFoundTitle: 'Stránka sa nenašla.',
    notFoundBody: 'Táto adresa neexistuje alebo bola presunutá.',
    genericTitle: 'Niečo sa pokazilo.',
    genericBody: 'Skúste to prosím znova. Ak problém pretrváva, kontaktujte nás.',
    homeAction: 'Späť na úvod',
  },
  adminPin: {
    title: 'Môj PIN',
    intro:
      'Tento PIN potvrdzuje, ktorý operátor fyzicky preberá alebo vydáva náradie na zdieľanom telefóne pri pulte. Nie je to prihlasovacie heslo.',
    pinLabel: 'Nový PIN (aspoň 4 znaky)',
    confirmLabel: 'Potvrdiť PIN',
    mismatchError: 'Zadané PIN sa nezhodujú.',
    submitAction: 'Uložiť PIN',
    submitting: 'Ukladám…',
    success: 'PIN bol uložený.',
  },
  operatorBar: {
    brandName: 'Rent Star',
    brandSuffix: 'Správa',
    navLabel: 'Správa',
    overviewLink: 'Prehľad',
    // D-88 (#353): Katalóg and Kusy a štítky, one section.
    naradieLink: 'Náradie',
    statisticsLink: 'Štatistiky',
    reservationsLink: 'Rezervácie',
    settingsLink: 'Nastavenia',
    statusLink: 'Stav systému',
    pinLink: 'Môj PIN',
    counterLink: 'Pult',
    // S-32 (#355): the counter entry reads as a way in — decorative only.
    counterGlyph: '▶',
    // The Operator menu behind the name (S-23): tenant set-up and the
    // Operator's own PIN and logout.
    menuToggleLabel: '{name} – nastavenia a odhlásenie',
    menuToggleLabelAnonymous: 'Nastavenia a odhlásenie',
    signedInCaption: 'Prihlásený',
    menuOperationsHeading: 'Prevádzka',
    // #317 (C-31): the admin sidebar from 1280 px.
    sidebar: {
      label: 'Správa – navigácia',
      groups: { operations: 'Prevádzka', offer: 'Ponuka', overview: 'Prehľady', system: 'Systém' },
    },
    // #318 (C-30): the admin quick search.
    search: {
      action: 'Hľadať',
      shortcut: 'Ctrl K',
      shortcutMac: '⌘ K',
      triggerLabel: 'Hľadať ({shortcut})',
      title: 'Hľadať',
      label: 'Zákazník, rezervácia, štítok alebo náradie',
      placeholder: 'Meno, telefón, e-mail, číslo rezervácie, kód štítku…',
      hint: 'Zadajte aspoň 2 znaky.',
      loading: 'Hľadám…',
      empty: 'Nič sa nenašlo.',
      error: 'Hľadanie sa nepodarilo. Skúste to znova.',
      groupNumber: 'rezervácia č. {id}',
      groups: { reservationGroups: 'Rezervácie', assets: 'Kusy', assetTypes: 'Náradie' },
    },
    // #315: the counts on the bar, spelled out for a screen reader.
    attention: {
      counterToday: 'dnes {count}',
      counterOverdue: 'po termíne {count}',
      waiting: 'čaká {count}',
      systemProblem: 'v stave systému je problém',
      systemProblemShort: 'Problém',
      overflow: '9+',
    },
    // The counter's own bar (S-08): the way back to the admin surface.
    counterSuffix: 'Pult',
    adminLink: 'Administrácia',
    signedInAs: 'Prihlásený: {name}',
    logoutAction: 'Odhlásiť sa',
    loggingOut: 'Odhlasujem…',
  },
  // S-23, #313: the sign-in ended mid-task; asked for again over the page.
  reauth: {
    title: 'Prihláste sa znova',
    lead: 'Vaše prihlásenie vypršalo. Rozpracovaná práca na tejto stránke zostane. Po prihlásení poslednú akciu zopakujte.',
    toLoginAction: 'Prejsť na prihlásenie',
  },
  login: {
    title: 'Prihlásenie operátora',
    email: 'Email',
    password: 'Heslo',
    submit: 'Prihlásiť sa',
    invalidCredentials: 'Nesprávny email alebo heslo.',
    returnNotice: 'Po prihlásení sa vrátite na stránku, ktorú ste otvárali.',
    backToCatalog: 'Späť do katalógu',
  },
  publicCatalog: {
    title: 'Požičovňa náradia',
    lead: 'Vyberte náradie a dni, zaplaťte online a vyzdvihnite si ho u nás. Zálohu nechávate v hotovosti pri prevzatí.',
    // D-73: while online payment is switched off.
    leadOnSiteOnly:
      'Vyberte náradie a dni, rezervujte a vyzdvihnite si ho u nás. Nájomné aj zálohu zaplatíte pri prevzatí.',
    filterHeading: 'Vyhľadajte podľa filtra',
    powerSourceGroup: 'Pohon',
    useAreaGroup: 'Oblasť použitia',
    clearFilters: 'Zrušiť filtre',
    loading: 'Načítavam katalóg…',
    // D-87: an AssetType with no unit to rent — a derived fact, not "taken".
    poolEmptyBadge: 'Momentálne nedostupné',
    loadError: 'Katalóg sa nepodarilo načítať.',
    retryAction: 'Skúsiť znova',
    empty: 'Zatiaľ nie je publikované žiadne náradie.',
    noMatch: 'Zvoleným filtrom nezodpovedá žiadne náradie.',
    imagePlaceholder: 'Fotku pripravujeme',
    galleryLabel: 'Fotky náradia',
    showImage: 'Zobraziť fotku {n}',
    imageOf: 'Fotka {n} z {total}',
    perDaySuffix: '/ deň',
  },
  // S-01 (D-59; #301, #302, #303): where to find the shop, its hours and
  // contact. The hours are also the pickup and return hours.
  shopInfo: {
    heading: 'Kde nás nájdete',
    hoursHeading: 'Otváracie hodiny',
    hoursNote: 'Náradie preberáte aj vraciate na prevádzke počas otváracích hodín.',
    contactHeading: 'Kontakt',
    addressLabel: 'Prevádzka',
    phoneLabel: 'Telefón',
    emailLabel: 'E-mail',
    mapTitle: 'Mapa s polohou prevádzky Rent Star: {address}',
    mapLink: 'Otvoriť v Google Maps',
    mapShowAction: 'Zobraziť mapu',
    mapConsentNote:
      'Mapa je zo služby Google Maps, ktorá nastavuje vlastné cookies. Zobrazením mapy s tým súhlasíte; voľbu zmeníte v pätičke cez „Nastavenia cookies“.',
    closed: 'zatvorené',
    weekdayShort: ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'],
  },
  // D-98 (#385): the cookie choice. Text names every optional category; a
  // new one (analytics) needs its own line in `categories` and in `text`.
  cookieConsent: {
    bannerLabel: 'Súhlas s cookies',
    text: 'Používame nevyhnutné cookies, bez ktorých stránka nefunguje. S vaším súhlasom načítame aj mapu prevádzky zo služby Google Maps, ktorá nastavuje vlastné cookies. Voľbu môžete kedykoľvek zmeniť v pätičke cez „Nastavenia cookies“.',
    privacyLink: 'Ochrana súkromia',
    acceptAll: 'Prijať všetko',
    rejectAll: 'Len nevyhnutné',
    settings: 'Nastavenia',
    settingsTitle: 'Nastavenia cookies',
    save: 'Uložiť voľbu',
    necessary: {
      label: 'Nevyhnutné',
      description: 'Rozpracovaná rezervácia a prihlásenie. Bez nich stránka nefunguje, preto sú vždy zapnuté.',
    },
    categories: {
      maps: {
        label: 'Mapy',
        description:
          'Mapa prevádzky zo služby Google Maps (Google Ireland Limited). Google pri jej načítaní nastavuje vlastné cookies.',
      },
    },
  },
  // S-01 AI recommendation (D-64; #214). No how-to, no availability.
  toolRecommendation: {
    heading: 'Neviete, aké náradie potrebujete?',
    label: 'Opíšte, čo potrebujete urobiť',
    hint: 'Napríklad: vyvŕtať dieru do betónu na poličku. Nepíšte meno, e-mail ani telefón.',
    counter: '{count} / {max}',
    tooLong: 'Text je príliš dlhý — skráťte ho, prosím.',
    submitAction: 'Poradiť',
    pending: 'Hľadám vhodné náradie…',
    resultHeading: 'Mohlo by sa vám hodiť',
    safetyLabel: 'Bezpečnosť:',
    noMatch: 'S týmto vám poradíme osobne.',
    disclaimer:
      'Výber pripravuje umelá inteligencia z našej ponuky. Pred rezerváciou si pozrite popis náradia; postup práce neradíme.',
    askAgainAction: 'Opýtať sa inak',
    error: 'Poradiť sa teraz nepodarilo. Skúste to znova alebo použite filtre nižšie.',
    limitHour:
      'Za poslednú hodinu ste sa pýtali už veľakrát. Skúste to neskôr alebo použite filtre nižšie.',
    limitDay: 'Dnes ste sa pýtali už veľakrát. Skúste to zajtra alebo použite filtre nižšie.',
    unavailable: 'Poradenstvo teraz nie je k dispozícii. Použite, prosím, filtre nižšie.',
  },
  // S-02 (D-55, D-57, D-58).
  // D-67, D-76 (#288): S-02 hourly time picker.
  hourlyPicker: {
    pickDay: 'Najprv vyberte deň v kalendári.',
    loading: 'Hľadám voľné časy…',
    loadError: 'Voľné časy sa nepodarilo načítať. Skúste vybrať deň znova.',
    closed: 'V tento deň máme zatvorené. Vyberte iný deň.',
    noTimes: 'V tento deň už nie je voľný čas. Vyberte iný deň.',
    openingHours: 'Otvorené {open} – {close}',
    rate: '{amount} / hod.',
    startLabel: 'Od',
    endLabel: 'Do',
    note: 'Ponúkame len časy, keď je náradie voľné. Po vrátení ho pripravujeme pre ďalšieho zákazníka.',
  },
  assetTypeDetail: {
    backToCatalog: '‹ Späť do katalógu',
    loading: 'Načítavam…',
    loadError: 'Náradie sa nepodarilo načítať.',
    includedHeading: 'Obsah balenia',
    specificationsHeading: 'Technické parametre',
    depositLabel: 'Záloha',
    depositInline: 'záloha {amount} v hotovosti pri prevzatí',
    reserveHeading: 'Kedy ho potrebujete?',
    // D-87: in place of the calendar when there is no unit to rent.
    poolEmptyHeading: 'Momentálne nedostupné',
    poolEmptyText:
      'Toto náradie teraz nemáme na požičanie. Ak ho potrebujete, ozvite sa nám – poradíme vám s náhradou alebo s termínom.',
    rateChip: '{amount} / deň',
    // D-65: shown only when the Tenant has set a discount for paying online.
    onlineRateChip: 'pri platbe online {amount}',
    depositChip: 'Záloha {amount} v hotovosti',
    paymentNote: 'Zaplatíte kartou, zálohu v hotovosti pri prevzatí.',
    paymentNoteOnSiteOnly: 'Nájomné zaplatíte pri prevzatí, zálohu v hotovosti.',
    pickStartHint: 'Vyberte v kalendári deň prenájmu.',
    extendPeriodHint: 'Na viac dní kliknite v kalendári na posledný deň prenájmu.',
    // D-67, D-76 (#288).
    hourlyRateChip: '{amount} / hod.',
    modeLabel: 'Prenájom',
    modeDays: 'Na dni',
    modeHours: 'Na hodiny',
    pickHourlyDayHint: 'Vyberte v kalendári deň a potom čas.',
    pickTimeHint: 'Vyberte, od kedy do kedy náradie potrebujete.',
    hourCount: { one: '{count} hodina', few: '{count} hodiny', many: '{count} hodín' },
    accessoryHourlyPrice: '+{amount} / hod.',
    accessoryDaysOnly: 'Toto príslušenstvo sa požičiava len na dni.',
    cappedAtDayRate: 'Za tento čas účtujeme cenu za deň, je nižšia.',
    hourlyNote:
      'Na hodiny len s osobným odberom. Nájomné zaplatíte pri prevzatí, zálohu v hotovosti.',
    quantityLabel: 'Počet kusov',
    quantityDecrease: 'Menej kusov',
    quantityIncrease: 'Viac kusov',
    accessoriesHeading: 'Doplnky k náradiu',
    accessoryPrice: '+{amount} / deň',
    accessoryUnavailable: 'V zvolenom termíne nie je voľný v tomto počte.',
    accessoryPickPeriodFirst: 'Najprv vyberte termín.',
    rangeChecking: 'Overujem dostupnosť…',
    rangeUnavailable:
      'V zvolenom termíne nie je voľný požadovaný počet kusov. Vyberte iný termín alebo menej kusov.',
    rangeError: 'Dostupnosť sa nepodarilo overiť. Skúste to prosím znova.',
    dayCount: { one: '{count} deň', few: '{count} dni', many: '{count} dní' },
    totalLabel: 'Spolu za prenájom',
    addAction: 'Pridať do rezervácie',
    addedTitle: 'Pridané do rezervácie',
    continueAction: 'Pokračovať',
    pickAnotherAction: 'Vybrať iný termín',
    termsLink: 'Podmienky prenájmu',
    perDaySuffix: '/ deň',
    // D-62: CompatibleAssetType — a suggestion, never a requirement.
    compatibleHeading: 'Hodí sa k tomu',
    compatibleLead: 'Samostatné náradie, ktoré sa k tomuto hodí. Ak ho máte, pokojne ho preskočte.',
    compatibleAddAction: 'Pridať na rovnaký termín',
    compatibleAdded: 'Pridané na rovnaký termín',
    compatibleRetry: 'Skúsiť znova',
    compatibleUnavailable: 'V zvolenom termíne nie je voľné.',
    compatibleSuggestionsLead: 'Obe náradia sú voľné v týchto najbližších termínoch:',
    compatibleMoveNote: 'Výberom termínu presuniete celý výber na tento termín.',
    compatibleNoSuggestions: 'V najbližších týždňoch nie sú voľné obe naraz.',
  },
  quantityStepper: {
    decreaseGlyph: '−',
    increaseGlyph: '+',
  },
  // C-29.
  sidePanel: {
    closeLabel: 'Zavrieť',
    closeGlyph: '×',
    editorLabel: 'Editor katalógu',
  },
  // C-21 (D-58): levels are derived facts, worded as such (D-47).
  availabilityCalendar: {
    previousMonth: 'Predchádzajúci mesiac',
    nextMonth: 'Nasledujúci mesiac',
    previousGlyph: '‹',
    nextGlyph: '›',
    weekdays: ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'],
    legendLabel: 'Význam označenia dní',
    levelFree: 'voľné',
    levelLast: 'posledný kus',
    levelNone: 'obsadené',
    levelPast: 'nedá sa vybrať',
    loading: 'Načítavam kalendár…',
    loadError: 'Kalendár sa nepodarilo načítať.',
  },
  checkout: {
    title: 'Dokončenie rezervácie',
    // D-67, D-76 (#288): why an hourly line cannot be booked.
    hourlyNotBookable: {
      default: 'Tento čas sa nedá rezervovať. Vyberte, prosím, iný.',
      closed: 'V tento deň máme zatvorené. Vyberte iný deň.',
      outside_opening_hours: 'Čas je mimo otváracích hodín. Vyberte iný.',
      too_short: 'Hodinový prenájom je kratší, ako je možné. Predĺžte ho.',
      in_past: 'Tento čas už začal. Odstráňte ho a vyberte nový.',
      not_offered: 'Toto náradie sa na hodiny nepožičiava. Vyberte prenájom na dni.',
      delivery_not_offered: 'Pri prenájme na hodiny nie je dovoz a odvoz.',
      online_payment_not_offered: 'Prenájom na hodiny sa platí pri prevzatí.',
    },
    lead: 'Skontrolujte náradie, zadajte svoje údaje a zaplaťte prenájom kartou.',
    leadOnSiteOnly:
      'Skontrolujte náradie, zadajte svoje údaje a rezervujte. Nájomné zaplatíte pri prevzatí.',
    restoring: 'Načítavam váš výber…',
    emptyDraft: 'Zatiaľ ste nepridali žiadne náradie.',
    backToCatalogAction: 'Vybrať náradie',
    toolsHeading: 'Náradie',
    addMoreAction: 'Pridať ďalšie náradie',
    accessoryLabel: 'príslušenstvo',
    dayCount: { one: '{count} deň', few: '{count} dni', many: '{count} dní' },
    unitCount: '{count} ks',
    removeLineGlyph: '×',
    addMoreGlyph: '+',
    removeLineLabel: 'Odstrániť {name} z rezervácie',
    lineInPast: 'Tento termín už začal. Odstráňte ho a vyberte nové dni.',
    linesInPastError: 'Niektorý termín už začal. Odstráňte ho, prosím, a vyberte nové dni.',
    quoteLoading: 'Počítam cenu…',
    quoteError: 'Cenu sa nepodarilo spočítať. Skúste stránku načítať znova.',
    customerDetailsHeading: 'Vaše údaje',
    nameLabel: 'Meno a priezvisko',
    emailLabel: 'E-mail',
    emailHint: 'Sem vám pošleme potvrdenie a odkaz na rezerváciu.',
    phoneLabel: 'Telefón',
    phoneHint: 'Ak by sme vás potrebovali zastihnúť pred prevzatím.',
    nameRequired: 'Zadajte meno a priezvisko.',
    emailRequired: 'Zadajte e-mail.',
    emailInvalid: 'Skontrolujte e-mail, napríklad jana@example.sk.',
    phoneRequired: 'Zadajte telefón.',
    paymentHeading: 'Platba',
    payNowLabel: 'Teraz kartou za prenájom',
    depositLabel: 'Pri prevzatí v hotovosti',
    depositSubLabel: 'záloha, nie je súčasťou platby kartou',
    // D-73: while online payment is switched off.
    depositSubLabelOnSiteOnly: 'vratná záloha, platí sa zvlášť od nájomného',
    termsAcceptRequired: 'Pred odoslaním rezervácie potvrďte podmienky prenájmu.',
    termsPageLinkAction: 'Prečítať podmienky prenájmu',
    payAction: 'Zaplatiť {amount} kartou',
    payActionNoAmount: 'Zaplatiť kartou',
    startingPayment: 'Presmerúvam na platbu…',
    paymentNote: 'Platbu kartou spracuje Stripe. Údaje vašej karty nevidíme.',
    paymentProviderError:
      'Platbu sa momentálne nepodarilo spustiť. Skúste to prosím o chvíľu znova.',
    conflictError: 'Túto akciu momentálne nie je možné dokončiť. Skúste stránku načítať znova.',
    pendingNotice: 'Máte rezerváciu, ktorú ste ešte nezaplatili. Náradie vám držíme do {time}.',
    pendingResumeAction: 'Dokončiť platbu',
    // #216: change MARKETING_CONSENT_TEXT_VERSION whenever this label changes.
    marketingConsentLabel: 'Chcem dostávať ponuky a zľavy e-mailom',
    marketingConsentNote:
      'Nepovinné. Súhlas môžete kedykoľvek odvolať odkazom v každom takom e-maile.',
    marketingConsentPrivacyLink: 'Ochrana súkromia',
    // D-65: online now (with the Tenant's discount, when set) or on site.
    paymentMethodLegend: 'Ako zaplatíte nájomné?',
    methodOnline: 'Teraz online kartou',
    methodOnSite: 'Pri prevzatí na mieste',
    methodOnSiteHint: 'Hotovosť, karta alebo QR kód. Rezerváciu potvrdíte odkazom v e-maile.',
    methodOnlineSaving: 'ušetríte {amount}',
    payOnSiteLabel: 'Pri prevzatí za prenájom',
    reserveOnSiteAction: 'Rezervovať s platbou na mieste',
    sendingConfirmation: 'Posielam potvrdzovací e-mail…',
    onSiteSentTitle: 'Skontrolujte si e-mail',
    onSiteSentBody:
      'Poslali sme vám odkaz na potvrdenie rezervácie. Kým naň nekliknete, náradie vám držíme len krátko.',
    onSiteNote: 'Nájomné zaplatíte pri prevzatí, nič sa teraz neplatí.',
    // D-73: the limit message without "pay online" while it is switched off.
    onSiteLimitContactUs:
      'Na tento e-mail alebo telefón už máte 3 rezervácie, ktoré ešte len zaplatíte na mieste. Ak potrebujete ďalšiu, kontaktujte nás.',
  },
  // S-26 (D-65, D-83): opening the e-mailed link confirms an on-site
  // ReservationGroup; the button is the fallback and the retry.
  onSiteConfirmation: {
    title: 'Potvrdenie rezervácie',
    lead: 'Rezervácia s platbou na mieste začne platiť, keď ju potvrdíte.',
    confirmAction: 'Potvrdiť rezerváciu',
    retryAction: 'Skúsiť znova',
    confirming: 'Potvrdzujem…',
    confirmedTitle: 'Rezervácia je potvrdená',
    confirmedBody:
      'Ďakujeme. Potvrdenie s prehľadom vám príde e-mailom. Nájomné zaplatíte pri prevzatí a prineste si doklad totožnosti.',
    alreadyConfirmedBody:
      'Táto rezervácia už je potvrdená. Prehľad ste dostali e-mailom. Nájomné zaplatíte pri prevzatí a prineste si doklad totožnosti.',
    backToCatalogAction: 'Späť do katalógu',
  },
  checkoutResult: {
    successTitle: 'Platba prijatá',
    successBody: 'Ďakujeme. Vašu rezerváciu čoskoro potvrdíme, potvrdenie dostanete e-mailom.',
    summaryHeading: 'Vaša rezervácia',
    nextHeading: 'Čo bude ďalej',
    nextSteps: [
      'Potvrdenie rezervácie vám príde e-mailom.',
      'Pri prevzatí budete potrebovať doklad totožnosti.',
      'Zálohu zaplatíte v hotovosti pri prevzatí, nie kartou.',
    ],
    backToCatalogAction: 'Späť do katalógu',
    statusLoading: 'Zisťujem stav rezervácie…',
    payableTitle: 'Platba nebola dokončená',
    payableBody:
      'Náradie vám držíme do {time}. Ak dovtedy nezaplatíte, rezervácia vyprší a náradie sa uvoľní.',
    payAgainAction: 'Zaplatiť znova',
    startingPayment: 'Presmerúvam na platbu…',
    editAction: 'Upraviť výber',
    editNote: 'Ak výber zmeníte, vytvorí sa nová rezervácia a táto vyprší sama.',
    expiredTitle: 'Rezervácia vypršala',
    expiredBody:
      'Platba nebola dokončená včas, preto sme náradie uvoľnili. Váš výber sme si zapamätali, môžete to skúsiť znova.',
    retryAction: 'Skúsiť znova',
    paidTitle: 'Rezervácia je už zaplatená',
    paidBody: 'Platbu sme prijali. Potvrdenie vám príde e-mailom.',
    unknownTitle: 'Platba nebola dokončená',
    unknownBody: 'Rezervácia nie je potvrdená. Náradie si môžete vybrať znova.',
  },
  customerAccess: {
    // D-65: a reservation paid on site.
    identityAtCounter:
      'Doklad totožnosti si prineste pri prevzatí, pracovník ho overí na mieste. Nič nemusíte nahrávať.',
    title: 'Vaša rezervácia',
    loading: 'Načítavam…',
    linkNotFound: 'Tento odkaz už nie je platný. Ak potrebujete pomoc, kontaktujte nás.',
    loadError: 'Rezerváciu sa nepodarilo načítať.',
    greeting: 'Dobrý deň, {name}.',
    reservationsHeading: 'Vaša rezervácia',
    stateLabels: {
      pending: 'čaká na platbu',
      confirmed: 'potvrdené',
      cancelled: 'zrušené',
      expired: 'vypršané',
    },
    uploadHeading: 'Doklad totožnosti',
    uploadIntro:
      'Nahrajte prosím fotografiu dokladu totožnosti — overíme ju pri vyzdvihnutí náradia.',
    uploadWhySentence:
      'Doklad potrebujeme, aby sme pri vyzdvihnutí overili, že náradie preberá skutočne ten, kto si ho rezervoval — bez tohto kroku vám ho na mieste nemôžeme vydať.',
    fileLabel: 'Súbor',
    uploadAction: 'Nahrať',
    uploading: 'Nahrávam…',
    uploadDone: 'Doklad bol úspešne nahraný.',
    uploadNotConfirmedError: 'Nahratie sa nepodarilo potvrdiť, skúste to prosím znova.',
    uploadUnavailableError:
      'Nahratie dokladu momentálne nie je možné. Skúste to prosím neskôr alebo nás kontaktujte.',
    uploadGenericError: 'Nahratie sa nepodarilo, skúste to prosím znova.',
  },
  // D-59: the Tenant's own identity on the public surface. The name is
  // copy, not configuration — per-Tenant branding stays [Future].
  publicHeader: {
    tagline: 'Vyberte · Rezervujte · Požičajte',
    homeLabel: 'Rent Star — na úvod',
    navLabel: 'Hlavná navigácia',
    termsLink: 'Podmienky požičania',
    draftLink: 'Rezervácia ({count})',
  },
  // D-82: the optional CustomerProfile — sign-in by an e-mail link, /profil.
  customerProfile: {
    headerSignIn: 'Prihlásiť sa',
    headerProfile: 'Môj profil',
    signIn: {
      title: 'Prihlásenie',
      lead: 'Zadajte e-mail a pošleme vám odkaz na prihlásenie. Heslo nepotrebujete.',
      voluntary: 'Profil je dobrovoľný — rezervovať môžete aj bez prihlásenia.',
      emailLabel: 'E-mail',
      action: 'Poslať odkaz',
      sentTitle: 'Skontrolujte si e-mail',
      sent: 'Ak je adresa {email} správna, o chvíľu vám príde odkaz na prihlásenie. Otvorte ho v tomto prehliadači do 10 minút.',
      sendAgainAction: 'Poslať znova',
      invalidEmail: 'Zadajte platnú e-mailovú adresu.',
      backToCatalogAction: 'Späť do katalógu',
    },
    verify: {
      title: 'Prihlasujem…',
      failedTitle: 'Odkaz už neplatí',
      failed:
        'Odkaz je už použitý, starší ako 10 minút alebo ste ho otvorili v inom prehliadači. Pošlite si nový.',
      retryAction: 'Poslať nový odkaz',
    },
    profile: {
      title: 'Môj profil',
      loading: 'Načítavam profil…',
      signedInAs: 'Prihlásený e-mail: {email}',
      linkedNotice: 'K profilu sme pripojili vaše staršie rezervácie s týmto e-mailom ({count}).',
      detailsHeading: 'Moje údaje',
      detailsLead:
        'Pri ďalšej rezervácii ich vyplníme za vás. Rezervácie, ktoré už máte, sa nezmenia.',
      nameLabel: 'Meno a priezvisko',
      phoneLabel: 'Telefón',
      saveAction: 'Uložiť',
      saved: 'Uložené.',
      reservationsHeading: 'Moje rezervácie',
      reservationsEmpty: 'Zatiaľ tu nemáte žiadnu rezerváciu.',
      groupTitle: 'Rezervácia č. {id}',
      physical: { notYet: 'ešte nevydané', handedOut: 'u vás', returned: 'vrátené' },
      addressesHeading: 'Adresy pre dovoz',
      addressesLead: 'Pri objednaní dovozu ich ponúkneme na výber.',
      addressesEmpty: 'Zatiaľ nemáte uloženú žiadnu adresu.',
      addressNameLabel: 'Názov (napr. Doma, Chata)',
      addressLabel: 'Adresa (ulica, číslo, obec)',
      addAddressAction: 'Pridať adresu',
      editAction: 'Upraviť',
      removeAction: 'Odstrániť',
      cancelAction: 'Zrušiť',
      marketingHeading: 'Ponuky e-mailom',
      marketingSaved: 'Vaša voľba je uložená.',
      signOutAction: 'Odhlásiť sa',
      deleteHeading: 'Zmazať profil',
      deleteLead:
        'Zmažeme profil, uložené adresy a prihlásenie. Záznamy o vašich rezerváciách uchovávame tak dlho, ako vyžaduje zákon (pozri Ochrana súkromia).',
      deleteAction: 'Zmazať profil',
      deleteConfirmTitle: 'Naozaj zmazať profil?',
      deleteConfirmBody:
        'Profil, uložené adresy a súhlas s ponukami sa zmažú a odhlásime vás. Rezervovať môžete aj naďalej, aj bez profilu.',
    },
    checkout: {
      prefilled: 'Údaje sme vyplnili z vášho profilu.',
      signInHint: 'Máte profil? Prihláste sa a údaje vyplníme za vás.',
      savedAddressesLabel: 'Uložené adresy',
    },
  },
  publicFooter: {
    termsLink: 'Podmienky prenájmu',
    privacyLink: 'Ochrana súkromia',
    staffLogin: 'Prihlásenie pre personál',
    // C-32: the footer's own lines.
    tagline:
      'Požičovňa náradia pre domácnosť aj remeselníkov. Rezervujte online, vyzdvihnite si u nás alebo si ho nechajte doviezť.',
    catalogAction: 'Prezrieť katalóg',
    catalogLink: 'Katalóg náradia',
    infoHeading: 'Informácie',
    mapAction: 'Ukázať na mape',
    cookieSettings: 'Nastavenia cookies',
    hoursNote: 'V tomto čase aj výdaj a vrátenie náradia.',
    operatorLine: 'Prevádzkovateľ: {company}',
    // D-59 (#301): the legal identity, as in the terms (section 1).
    company: 'StarCompany s. r. o. · IČO 52467694',
  },
  legalTerms: {
    title: 'Podmienky prenájmu',
    backToCatalogAction: 'Späť do katalógu',
    printAction: 'Vytlačiť alebo uložiť ako PDF',
    versionLabel: 'Verzia {version}',
    // #303: a shop detail the Tenant has not set in admin yet.
    notSet: '[doplniť]',
  },
  legalPrivacy: {
    title: 'Ochrana súkromia',
    backToCatalogAction: 'Späť do katalógu',
  },
  adminCatalog: {
    title: 'Správa katalógu',
    newAction: '+ Nové náradie',
    tabsLabel: 'Časti katalógu',
    tabs: { tools: 'Náradie', prices: 'Ceny', filters: 'Filtre katalógu' },
    searchLabel: 'Hľadať náradie',
    showLabel: 'Zobraziť',
    show: {
      all: 'Všetko',
      published: 'Publikované',
      unpublished: 'Nepublikované',
      accessories: 'Doplnky',
    },
    noMatch: 'Hľadaniu nezodpovedá žiadne náradie.',
    perDay: '{amount} / deň',
    depositMeta: 'záloha {amount}',
    editTitle: 'Upraviť: {name}',
    editActionFor: 'Upraviť: {name}',
    newHint:
      'Fotku, zatriedenie a obsah stránky doplníte po vytvorení cez Upraviť. Nové náradie je nepublikované, kým ho nepublikujete.',
    pricesIntro:
      'Upravte ceny a zálohy priamo v tabuľke. Náradie s cenou za hodinu sa dá požičať aj na hodiny; ak ju necháte prázdnu, požičiava sa len na dni. Zmenené riadky sa ukladajú postupne. Ak sa niektorý nepodarí uložiť, ostatné zmeny zostanú označené a môžete ich skúsiť znova.',
    pricesHeading: 'Cenník typov náradia',
    pricesShownLabel: 'Zobrazené',
    pricesChangedLabel: 'Na uloženie',
    priceDraftChanged: 'Neuložené zmeny',
    pricesChanged: 'Zmenené riadky: {count}',
    pricesSave: 'Uložiť ceny ({count})',
    pricesSaving: 'Ukladám ceny…',
    pricesSaved: 'Uložené ceny: {count}.',
    pricesPartiallySaved:
      'Uložených riadkov: {count}. Ostatné zmeny zostali zachované; skontrolujte chybu a skúste uloženie znova.',
    pricesReset: 'Zrušiť zmeny',
    pricesInvalid:
      'Niektorá suma nie je platná. Cena za deň a záloha sú 0 alebo viac, cena za hodinu je viac ako 0 alebo prázdna.',
    dayRateFor: 'Cena za deň: {name}',
    depositFor: 'Záloha: {name}',
    // D-67 (#287): empty = not rented by the hour.
    fieldHourlyRate: 'Cena/hod. (EUR)',
    hourlyRateFor: 'Cena za hodinu: {name}',
    hourlyRateNotOffered: 'len na dni',
    columnName: 'Názov',
    published: 'Publikované',
    unpublished: 'Nepublikované',
    publishAction: 'Publikovať',
    unpublishAction: 'Zrušiť publikáciu',
    unpublishConfirmTitle: 'Zrušiť publikáciu',
    unpublishConfirmBody:
      'Tento typ náradia prestane byť viditeľný v katalógu — návštevník, ktorý si ho práve prezerá, ho už nebude môcť rezervovať.',
    editAction: 'Upraviť',
    saveAction: 'Uložiť',
    cancelAction: 'Zrušiť',
    saving: 'Ukladám…',
    newHeading: 'Nový typ náradia',
    fieldName: 'Názov',
    fieldDescription: 'Popis',
    fieldDayRate: 'Cena/deň (EUR)',
    fieldDeposit: 'Záloha (EUR)',
    createAction: 'Vytvoriť',
    creating: 'Vytváram…',
    // D-60, OQ #29: the imported prices are placeholders until confirmed.
    provisionalPricesNotice:
      'Ceny a zálohy z importu sú dočasné (15 / 20 / 25 €). Skontrolujte a potvrďte ich pri každom type náradia skôr, než katalóg uvidí zákazník.',
    accessoryBadge: 'Doplnok',
    sectionBasics: 'Základné údaje',
    sectionClassification: 'Zatriedenie',
    sectionContent: 'Obsah stránky náradia',
    sectionImage: 'Fotky',
    sectionAccessory: 'Doplnok',
    editorIntro: 'Údaje sú rozdelené do krátkych sekcií. Zmeny sa prejavia po uložení.',
    editorTabsLabel: 'Sekcie úpravy',
    editorSections: {
      basics: 'Základ',
      classification: 'Zatriedenie',
      content: 'Obsah stránky',
      image: 'Fotky',
    },
    editorSectionHints: {
      basics: 'Názov a opis náradia.',
      classification: 'Pohon a oblasti použitia.',
      content: 'Informácie a parametre zobrazené zákazníkovi.',
      image:
        'Nahrajte fotky náradia. Prvá fotka sa zobrazí v katalógu, ostatné na stránke náradia.',
    },
    editorSpecificationsHint: 'Poradie parametrov určuje ich poradie na stránke náradia.',
    gallery: {
      empty: 'Zatiaľ bez fotky. V katalógu sa zobrazí neutrálny zástupný obrázok.',
      dropHint: 'Pretiahnite sem fotky alebo',
      chooseAction: 'Vyberte súbory',
      formatsHint:
        'JPG, PNG, WebP alebo HEIC. Fotka sa zmenší na 800 × 800 px na bielom pozadí. Najviac {max} fotiek.',
      limitReached: 'Dosiahli ste maximum {max} fotiek.',
      uploading: 'Nahrávam {done} z {total}…',
      primary: 'Hlavná fotka',
      makePrimaryAction: 'Nastaviť ako hlavnú',
      moveEarlierAction: 'Posunúť dopredu',
      moveLaterAction: 'Posunúť dozadu',
      removeAction: 'Odstrániť',
      removeConfirm: 'Naozaj odstrániť túto fotku? Táto akcia sa nedá vrátiť.',
      imageAlt: 'Fotka {position}',
      listLabel: 'Fotky náradia',
      savedImmediately: 'Zmeny fotiek sa ukladajú hneď, nezávisle od tlačidla Uložiť.',
    },
    fieldPowerSource: 'Pohon',
    noPowerSource: '— bez pohonu —',
    fieldUseAreas: 'Oblasti použitia',
    fieldIncludedContents: 'V cene je',
    fieldHandlingNotice:
      'Upozornenie (zobrazí sa červeno v katalógu, na detaile náradia a pri výdaji na pulte)',
    specificationsHeading: 'Technické parametre',
    specificationLabel: 'Názov',
    specificationValue: 'Hodnota',
    addSpecificationAction: 'Pridať parameter',
    removeSpecificationAction: 'Odstrániť',
    moveUpAction: 'Vyššie',
    moveDownAction: 'Nižšie',
    accessoryOfLabel: 'Ponúkať ako doplnok k',
    accessorySearchLabel: 'Hľadať náradie',
    accessorySelectedCount: 'Vybraných typov náradia: {count}',
    // D-93: the pickers list chosen tools, others as you type.
    pickerTypeHint: 'Zatiaľ nič nevybraté. Začnite písať názov náradia do vyhľadávania.',
    accessoryCandidatesEmpty:
      'Momentálne nie je dostupné žiadne náradie, ku ktorému by sa dal doplnok priradiť.',
    accessorySearchEmpty: 'Tomuto hľadaniu nezodpovedá žiadne náradie.',
    accessoryOfHint:
      'Doplnok sa v katalógu samostatne nezobrazí — ponúkne sa len na stránke vybraného náradia a rezervuje sa spolu s ním.',
    // D-62: CompatibleAssetType — symmetric, a suggestion on S-02 only.
    sectionCompatible: 'Hodí sa k tomu',
    compatibleLabel: 'Odporúčať na stránke náradia spolu s',
    compatibleSearchLabel: 'Hľadať náradie',
    compatibleSelectedCount: 'Vybraných typov náradia: {count}',
    compatibleSearchEmpty: 'Tomuto hľadaniu nezodpovedá žiadne náradie.',
    compatibleCandidatesEmpty: 'Momentálne nie je k dispozícii iné samostatné náradie.',
    compatibleHint:
      'Väzba platí oboma smermi: ponuka sa zobrazí na stránke tohto aj vybraného náradia. Je to len odporúčanie, zákazník si môže požičať každé samostatne.',
    compatibleUnavailableForAccessory:
      'Doplnok sa samostatne nepožičiava, preto nemôže mať kompatibilné náradie.',
    saved: 'Uložené.',
    discardChangesTitle: 'Zahodiť neuložené zmeny?',
    discardChangesBody:
      'Úpravy v tomto formulári ešte nie sú uložené. Ak panel zavriete, prídete o ne.',
    discardChangesAction: 'Zahodiť zmeny',
  },
  // S-19 classification lists (D-54).
  adminClassification: {
    heading: 'Filtre katalógu',
    intro:
      'Pohon a oblasti použitia, podľa ktorých zákazník filtruje katalóg. Poradie tu je poradie v katalógu.',
    powerSourcesHeading: 'Pohon',
    useAreasHeading: 'Oblasti použitia',
    newLabel: 'Nová položka',
    addAction: 'Pridať',
    renameAction: 'Premenovať',
    saveAction: 'Uložiť',
    cancelAction: 'Zrušiť',
    removeAction: 'Odstrániť',
    moveUpLabel: 'Posunúť {label} vyššie',
    moveDownLabel: 'Posunúť {label} nižšie',
    moveUpGlyph: '↑',
    moveDownGlyph: '↓',
    empty: 'Zatiaľ žiadne položky.',
    inUseBy: 'Používa ju: {names}',
  },
  // C-24 (FR-26, S-20).
  assetTagSheet: {
    sheetLabel: 'Hárok štítkov {page} z {pages}',
  },
  // Náradie (D-88, D-87; #353): the AssetTypes with their units.
  adminNaradie: {
    title: 'Náradie',
    lead: '{count} druhov náradia · {empty} bez kusov na prenájom',
    newAction: '+ Pridať náradie',
    // D-88 (#354): the last step of adding a tool.
    newUnitsLabel: 'Koľko kusov máte?',
    newUnitsHint:
      'Každý kus dostane vlastný QR štítok. Po vytvorení sa otvorí záložka Kusy so štítkami na tlač.',
    newHint:
      'Fotku, zatriedenie a obsah stránky doplníte na stránke náradia. Nové náradie je skryté, kým ho nezverejníte.',
    showLabel: 'Zobraziť',
    // D-91: the design of 16 December.
    showWithCount: '{label} ({count})',
    searchPlaceholder: 'Hľadať náradie…',
    pricesLink: 'Ceny všetkých',
    filtersLink: 'Filtre katalógu',
    pageTitles: { prices: 'Ceny všetkých', filters: 'Filtre katalógu' },
    bulkAction: 'Hromadne pridať kusy',
    bulkHeading: 'Hromadne pridať kusy',
    bulkDone:
      'Zaregistrované: {count}. Vytlačte ich štítky na stránke náradia a potvrďte nalepenie.',
    columns: { tool: 'Náradie', price: 'Cena', units: 'Kusy' },
    // D-93: units for a tool with none, right from its row.
    quickAddAction: 'Pridať kusy',
    quickAddFor: 'Pridať kusy: {name}',
    quickAddTitle: 'Pridať kusy',
    quickAddHint: 'Otvorí sa stránka náradia so štítkami na tlač. Kusy sú na prenájom, až keď potvrdíte nalepenie.',
    quickAddSubmit: 'Pridať {count} ks a tlačiť štítky',
    show: {
      all: 'Všetko',
      rentable: 'Na prenájom',
      poolEmpty: 'Bez kusov',
      toLabel: 'Čaká na štítok',
      unpublished: 'Skryté',
    },
    poolEmptyBanner: '{count} náradí nemá žiadny kus na prenájom.',
    poolEmptyBannerHint:
      'Na webe sa zobrazujú ako „Momentálne nedostupné“. Pridajte im kusy alebo ich skryte.',
    poolEmptyShowAction: 'Zobraziť ich',
    units: {
      rentable: '● {count} na prenájom',
      out: '◐ {count} vonku',
      toLabel: '{count} čaká na štítok',
      offline: '{count} mimo prevádzky',
      poolEmpty: '⚠ Bez kusov – na webe nedostupné',
      hidden: 'Skryté na webe',
    },
    openAction: 'Otvoriť',
    openActionFor: 'Otvoriť {name}',
    backToList: '‹ Náradie',
    backToListArrow: '← Náradie',
    tabsLabel: 'Časti náradia',
    // D-93: what makes the tool rentable, and its page on the web.
    tabs: { basics: 'Základné', web: 'Stránka na webe' },
    cards: {
      essentials: 'Názov a cena',
      description: 'Opis a zatriedenie',
      content: 'Obsah a parametre',
      photos: 'Fotky',
      related: 'Súvisiace náradie',
    },
    cardHints: {
      description: 'Čo zákazník číta pod názvom a podľa čoho náradie nájde vo filtroch.',
      content: 'Čo je v cene, upozornenie pre zákazníka a technické parametre.',
      photos: 'Prvá fotka je hlavná – zobrazí sa v katalógu.',
      related: 'Doplnky k tomuto náradiu a náradie, ktoré sa hodí k nemu.',
    },
    hourlyLabel: 'Cena za hodinu (EUR)',
    hourlyPlaceholder: 'Len na dni',
    hourlyHint: 'Prázdne = požičiava sa len na dni.',
    hourlyInvalid: 'Zadajte kladnú sumu, napr. 6,00, alebo pole nechajte prázdne.',
    unsaved: 'Máte neuložené zmeny.',
    hideAction: 'Skryť z webu',
    webStates: {
      available: '● Na webe dostupné',
      poolEmpty: '⚠ Na webe „Momentálne nedostupné“ – žiadny kus na prenájom',
      hidden: 'Skryté na webe',
    },
    viewOnWeb: 'Zobraziť na webe ↗',
  },
  // C-33 (D-88, W9; #353): the Kusy tab of one tool.
  adminAssetTypeUnits: {
    heading: 'Kusy ({count})',
    loading: 'Načítavam kusy…',
    empty:
      'Zatiaľ žiadne kusy. Kým nepridáte aspoň jeden a nepotvrdíte jeho štítok, zákazníci vidia náradie ako „Momentálne nedostupné“.',
    addHeading: 'Pridať kusy',
    quantityLabel: 'Pridať',
    addAction: 'Pridať {count} ks',
    stepsHeading: 'Ako sa kus dostane na web',
    // D-93: the card's foot while labels wait.
    waitingTitle: {
      one: '{count} kus čaká na štítok.',
      few: '{count} kusy čakajú na štítok.',
      many: '{count} kusov čaká na štítok.',
    },
    waitingHint: 'Vytlačte štítky (A4, mierka 100 %), nalepte ich a potvrďte – až potom sú na prenájom.',
    steps: [
      'Pridajte kusy – každý dostane vlastný QR kód.',
      'Vytlačte štítky (A4, mierka 100 %) a nalepte ich na náradie.',
      'Potvrďte nalepenie – až potom je kus na prenájom.',
    ],
    printAction: 'Tlačiť štítky ({count})',
    stuckAction: 'Potvrdiť nalepené ({count})',
    reprintAction: 'Tlačiť štítok',
    stuckOneAction: 'Potvrdiť nalepenie',
    reprintLabel: 'Vytlačiť znova štítok {tag}',
  },
  adminAssetRegistry: {
    title: 'Kusy a štítky',
    intro:
      'Každý kus náradia má vlastný QR štítok. Podľa neho pult pri vydaní a vrátení spozná, o ktorý kus ide.',
    summaryRentable: 'na prenájom',
    summaryOut: 'u zákazníka alebo na kontrole',
    summaryToLabel: 'čaká na štítok',
    summaryOffline: 'mimo prevádzky',
    tabsLabel: 'Časti stránky',
    tabs: { units: 'Všetky kusy', add: 'Pridať kusy', labels: 'Na nalepenie' },
    noAssetTypes: 'Zatiaľ nie je vytvorené žiadne náradie. Najprv ho pridajte v Katalógu.',
    // All units
    searchLabel: 'Hľadať náradie',
    printAllAction: 'Vytlačiť štítky všetkých kusov ({count})',
    unitCount: { one: '{count} kus', few: '{count} kusy', many: '{count} kusov' },
    noUnits: 'zatiaľ žiadne kusy',
    addUnitsAction: 'Pridať kusy',
    labelsToggle: 'Štítky',
    labelsToggleLabel: 'Zobraziť štítky: {name}',
    selectAll: 'Vybrať všetky',
    printSelectedAction: 'Vytlačiť vybrané ({count})',
    makeRentableAgainAction: 'Sprístupniť',
    makeRentableAgainLabel: 'Sprístupniť na prenájom kus {tag}',
    noMatch: 'Hľadaniu nezodpovedá žiadne náradie.',
    // Add units
    addHeading: 'Ktoré náradie pridávate?',
    addIntro:
      'Vyberte náradie z katalógu a zadajte, koľko kusov máte. Každý kus dostane vlastný štítok.',
    pickLabel: 'Náradie',
    pickPlaceholder: 'Začnite písať názov…',
    pickNoMatch: 'V katalógu také náradie nie je.',
    pickedLabel: 'Vybrané',
    changePickAction: 'Zmeniť',
    quantityLabel: 'Počet kusov',
    quantityDecrease: 'Menej kusov',
    quantityIncrease: 'Viac kusov',
    addLineAction: 'Pridať do zoznamu',
    linesHeading: 'Zoznam na registráciu',
    linesEmpty: 'Zoznam je prázdny. Vyberte náradie a pridajte ho.',
    removeLineLabel: 'Odstrániť {name} zo zoznamu',
    removeLineGlyph: '×',
    submitAction: 'Zaregistrovať {count} a pripraviť štítky',
    submitting: 'Registrujem…',
    csvToggle: 'Import zo súboru CSV (pre väčšie množstvo naraz)',
    csvHelp: 'Každý riadok: číslo náradia z katalógu, čiarka, počet kusov. Napríklad „12,3“.',
    csvFileLabel: 'Súbor CSV',
    csvTextareaLabel: 'Alebo vložte riadky sem',
    csvSubmitAction: 'Zaregistrovať zo súboru',
    emptyCsvError: 'Zoznam je prázdny. Pridajte náradie alebo vložte riadky CSV.',
    // To label
    registeredNotice:
      'Hotovo, zaregistrované: {count}. Teraz vytlačte ich štítky a nalepte ich na náradie.',
    stepsHeading: 'Ako na to',
    steps: [
      'Vytlačte štítky na A4 v mierke 100 % (bez prispôsobenia stránke). Na hárok sa zmestí 21 štítkov.',
      'Vystrihnite ich podľa čiarkovaných čiar a nalepte na náradie, každý na kus so zhodným názvom.',
      'Potvrďte „Nalepené“. Až potom je kus dostupný na prenájom a počíta sa v kalendári.',
    ],
    toLabelEmpty: 'Nič nečaká na nalepenie.',
    printAllToLabelAction: 'Vytlačiť všetky štítky ({count})',
    stuckAllAction: 'Všetky sú nalepené ({count})',
    printGroupAction: 'Vytlačiť štítky',
    stuckGroupAction: 'Nalepené ({count})',
    stuckOneAction: 'Nalepený',
    stuckOneLabel: 'Štítok {tag} je nalepený, sprístupniť na prenájom',
    working: 'Pracujem…',
    preparingSheet: 'Pripravujem štítky…',
    cancelGroupAction: 'Zrušiť ({count})',
    cancelOneAction: 'Zrušiť',
    cancelOneLabel: 'Zrušiť kus {tag}, zaregistrovaný omylom',
    cancelConfirmTitle: 'Zrušiť omylom zaregistrované kusy',
    cancelConfirmOne:
      'Kus {tag} sa vyradí z evidencie a jeho kód sa už nepoužije. Záznam o tom ostane v histórii.',
    cancelConfirmGroup:
      'Vyradí sa {count} kusov náradia {name}, ktoré ešte neboli v prevádzke. Ich kódy sa už nepoužijú. Záznam o tom ostane v histórii.',
    cancelConfirmAction: 'Zrušiť kusy',
    assetStatus: {
      rentable: 'na prenájom',
      in_possession: 'u zákazníka',
      under_inspection: 'na kontrole',
      unavailable: 'mimo prevádzky',
      retired: 'vyradený',
    },
    toLabelStatus: 'čaká na štítok',
  },
  // C-25 (FR-24, S-17).
  lateAttestation: {
    legend: 'Dodatočný záznam',
    toggleLabel: 'Zaznamenávam dodatočne (výpadok alebo zabudnuté skenovanie)',
    hint: 'Náradie už bolo vydané alebo vrátené a záznam píšete až teraz. Zadajte, kedy sa to naozaj stalo. Pôvodný záznam sa nemení, pribudne nový s oboma časmi a dôvodom.',
    occurredAtLabel: 'Kedy sa to naozaj stalo',
    reasonLabel: 'Dôvod dodatočného záznamu',
    incomplete: 'Vyplňte, kedy sa to naozaj stalo, a dôvod dodatočného záznamu.',
  },
  // S-10 (D-65): the counter attests the rental fee taken through eKasa.
  // D-67, D-77 (#289): the late-return surcharge of an hourly rental.
  lateReturn: {
    heading: 'Doplatok za neskoré vrátenie',
    loading: 'Zisťujem, či bolo vrátenie včas…',
    loadError: 'Nepodarilo sa zistiť, či bolo vrátenie včas.',
    retryAction: 'Skúsiť znova',
    late: 'Vrátené {late} po dohodnutom čase · začatých hodín: {hours}.',
    capped: 'Účtuje sa najviac cena za deň za každý začatý deň.',
    due: 'Prijmite na mieste {amount}',
    attestAction: 'Potvrdiť prijatie doplatku',
    requiredHint:
      'Doplatok sa nestrháva zo zálohy. Kým ho nepotvrdíte, vyúčtovanie zálohy sa nedá dokončiť.',
    attested: 'Doplatok prijatý {amount} ({method}), {time}.',
  },
  onSitePayment: {
    heading: 'Nájomné',
    loading: 'Zisťujem stav platby…',
    loadError: 'Stav platby sa nepodarilo načítať.',
    retryAction: 'Skúsiť znova',
    paidOnline: 'Zaplatené online kartou.',
    due: 'Prijmite na mieste {amount}',
    ekasaHint:
      'Platbu zaevidujte v eKase. Systém peniaze nespracúva, iba zaznamená, že ste ich prijali.',
    methodLegend: 'Forma platby',
    methods: { cash: 'Hotovosť', card_terminal: 'Karta na termináli', qr: 'QR kód' },
    attestAction: 'Potvrdiť prijatie platby',
    submitting: 'Ukladám…',
    requiredHint: 'Bez potvrdenej platby sa náradie vydať nedá.',
    attested: 'Prijaté {amount} ({method}), {time}.',
    // #241 (P1): a correction is a new attestation; the original stays.
    correctedNote: 'Opravený záznam — pôvodný ostáva v histórii.',
    correctAction: 'Opraviť',
    correctionHint: 'Pôvodný záznam sa nemení, pribudne nový s dôvodom a s vaším PIN-om.',
    correctionReasonLabel: 'Dôvod opravy',
    correctionSubmitAction: 'Uložiť opravu',
    correctionCancelAction: 'Zrušiť',
  },
  adminCounter: {
    title: 'Pult',
    pickupsHeading: 'Dnešné vyzdvihnutia',
    returnsHeading: 'Dnešné vrátenia',
    noPickups: 'Dnes nie sú očakávané žiadne vyzdvihnutia.',
    noReturns: 'Dnes nie sú očakávané žiadne vrátenia.',
    columnCustomer: 'Zákazník',
    columnAssetType: 'Typ náradia',
    handoverOutAction: 'Vydať',
    // D-55 (#304): the AssetType's operating caution, to tell the Customer.
    handlingNoticeLabel: 'Upozornite zákazníka:',
    expectedLabel: 'Rezervované',
    actualLabelPickup: 'Skutočnosť',
    actualValueNotPickedUp: 'nevyzdvihnuté',
    actualLabelReturn: 'Skutočnosť',
    actualValueWithCustomer: 'u zákazníka',
    scanHeading: 'Skenovať štítok',
    scanHint: 'Namierte na štítok',
    scanCameraDenied: 'Prístup ku kamere nie je možný. Zadajte kód štítku ručne.',
    scanCameraUnsupported:
      'Tento prehliadač nepodporuje skenovanie kamerou. Zadajte kód štítku ručne.',
    scanLabel: 'Kód štítku',
    scanAction: 'Vyhľadať',
    scanning: 'Hľadám…',
    scannedAsset: 'Naskenované: {name}',
    scannedAssetMismatch:
      'Tento štítok patrí k náradiu {name}, rezervované je {reserved}. Naskenujte štítok rezervovaného náradia.',
    scannedTagUnknown: 'Štítok {tag} nepoznáme. Skontrolujte kód alebo naskenujte znova.',
    rescanAction: 'Skenovať znova',
    lookupHeading: 'Vyhľadanie',
    assetLookupResult: 'Kus #{assetId}, stav: {status}',
    openAssetAction: 'Otvoriť kartu náradia',
    callCustomerAction: 'Zavolať {phone}',

    identityVerificationHeading: 'Overenie totožnosti',
    noEvidence: 'Zákazník ešte nenahral doklad totožnosti online.',
    viewEvidenceAction: 'Zobraziť fotografiu',
    evidenceUploadedAt: 'Nahraté: {date}',
    evidenceUnconfirmed: '(ešte nepotvrdené)',
    captureFallbackHeading: 'Odfotiť doklad na pulte',
    evidenceTakeAction: 'Odfotiť doklad',
    evidenceRetakeAction: 'Odfotiť znova',
    evidenceChooseAction: 'Vybrať fotku zo zariadenia',
    evidenceChooseOtherAction: 'Vybrať inú fotku',
    evidencePreviewAlt: 'Fotografia dokladu pred nahratím',
    uploadAction: 'Nahrať',
    uploading: 'Nahrávam…',
    verifiedAction: 'Zhoduje sa — overiť',
    rejectedAction: 'Nezhoduje sa — zamietnuť',
    rejectionReasonLabel: 'Dôvod zamietnutia',
    rejectionNeedsReason: 'Zamietnuť sa dá až po zadaní dôvodu.',
    photosRequiredHint: 'Pridajte aspoň jednu fotografiu stavu, potom sa dá pokračovať.',
    verificationRecorded: 'Overenie totožnosti zaznamenané.',

    handoverOutBackGuard: 'Rozrobené vydanie náradia sa stratí. Naozaj chcete odísť?',
    handoverInBackGuard: 'Rozrobené vrátenie náradia sa stratí. Naozaj chcete odísť?',
    handoverOutHeading: 'Vydanie náradia — {customerName}',
    depositLabel: 'Vyberte zálohu v hotovosti: {amount}',
    tagCodeLabel: 'Kód štítku (naskenovať)',
    conditionPhotosLabel: 'Fotografie stavu pri odovzdaní',
    conditionPhotosAddAction: 'Pridať fotografiu',
    photoStateRequested: 'Čaká',
    photoStateUploading: 'Nahráva sa',
    photoStateUploaded: 'Nahrané',
    photoStateConfirmed: 'Potvrdené',
    photoStateError: 'Chyba',
    retryPhotoAction: 'Skúsiť znova nahrať fotografiu',
    removePhotoAction: 'Odstrániť fotografiu',
    pinLabel: 'PIN operátora',
    pinConfirmAction: 'Potvrdiť',
    submitHandoverOutAction: 'Potvrdiť vydanie',
    submittingHandoverOut: 'Vydávam…',
    handoverOutSuccess: 'Náradie vydané. Zmluva #{id}.',
    photoUploadFailed:
      'Niektoré fotografie sa nepodarilo nahrať. Skúste to znova pri každej označenej fotografii.',

    handoverInHeading: 'Vrátenie náradia',
    conditionPhotosInLabel: 'Fotografie stavu pri vrátení',
    submitHandoverInAction: 'Potvrdiť vrátenie',
    submittingHandoverIn: 'Preberám vrátenie…',
    handoverInSuccess: 'Náradie vrátené. Pokračujte vyrovnaním zálohy.',

    settlementHeading: 'Vyrovnanie zálohy',
    pairedEvidenceOutLabel: 'Fotodokumentácia pri vydaní',
    pairedEvidenceInLabel: 'Fotodokumentácia pri vrátení',
    pairedEvidenceOk: 'potvrdená',
    pairedEvidenceMissing: 'nepotvrdená',
    pairedEvidenceIncompleteNote:
      'Kým nie sú potvrdené fotografie z oboch strán, zrážku zo zálohy nie je možné zapísať.',
    // S-12 (#341): what the Customer handed over at HandoverOut, and what
    // goes back as the Operator types.
    depositTakenLabel: 'Zložená záloha',
    returnToCustomerLabel: 'Vrátiť zákazníkovi',
    deductionLabel: 'Zrážka zo zálohy',
    returnedExceedsDeposit: 'Vrátená suma nemôže byť vyššia ako zložená záloha.',
    returnedAmountInvalid: 'Zadajte sumu v eurách, napríklad 50 alebo 42,50.',
    returnedAmountLabel: 'Vrátená suma (EUR)',
    deductionReasonLabel: 'Dôvod zrážky (ak je suma nižšia než záloha)',
    submitSettlementAction: 'Potvrdiť vyrovnanie',
    submittingSettlement: 'Vyrovnávam…',
    settlementSuccess: 'Záloha vyrovnaná.',

    worklistNavHeading: 'Ďalšie zoznamy',
    overdueNavAction: 'Omeškané',
    noShowsNavAction: 'Nedostavili sa',
  },
  assetHistory: {
    title: 'Karta náradia',
    statusLabel: 'Stav',
    tagCodeLabel: 'Kód štítku',
    noTagCode: 'Bez priradeného štítku',
    historyHeading: 'História',
    emptyHistory: 'Tento kus ešte nemá žiadnu históriu.',
    occurredLabel: 'Stalo sa',
    recordedLabel: 'Zaznamenané',
    backdateReasonPrefix: 'Dôvod dodatočného záznamu:',
    operatorPrefix: 'Operátor:',
    factHandoverOut: 'Vydané — zmluva #{id}',
    factConditionReportOut: 'Fotodokumentácia pri vydaní',
    factDepositTaken: 'Vybratá záloha',
    factHandoverIn: 'Vrátené',
    factConditionReportIn: 'Fotodokumentácia pri vrátení',
    factDepositReturned: 'Vrátená záloha',
    factDeclaredLost: 'Nahlásené ako stratené',
    factReturnedToPool: 'Vrátené do dostupných',
    photoCountConfirmed: '{count} fotografií potvrdených',
    photoCountUnconfirmed: '{count} fotografií, zatiaľ nepotvrdené',

    declareLostAction: 'Nahlásiť ako stratené',
    declareLostConfirmTitle: 'Nahlásiť ako stratené',
    declareLostConfirmBody: 'Tento krok je nezvratný — kus bude vyradený z prevádzky.',
    declareLostReasonLabel: 'Dôvod straty',
    declareLostSuccess: 'Kus nahlásený ako stratený.',

    lateAttestationAction: 'Zaznamenať oneskorené vrátenie',
    lateAttestationHeading: 'Oneskorené alebo opravné vrátenie',
    lateAttestationIntro:
      'Použite, ak sa vrátenie fyzicky uskutočnilo, ale nebolo naskenované — napríklad pri výpadku spojenia. Zaznamená sa nový záznam, nič sa neupravuje.',
    conditionPhotosLabel: 'Fotografie stavu pri vrátení',
    conditionPhotosAddAction: 'Pridať fotografiu',
    occurredAtLabel: 'Kedy sa vrátenie skutočne stalo',
    reasonLabel: 'Dôvod dodatočného záznamu',
    lateAttestationSubmitAction: 'Zaznamenať vrátenie',
    lateAttestationSubmitting: 'Zaznamenávam…',
    lateAttestationSuccess: 'Oneskorené vrátenie zaznamenané.',

    // D-09 (#235): UnderInspection → the pool, from X+1, an explicit act.
    returnToPoolHint:
      'Vrátenie a vyrovnanie zálohy sú zaznamenané. Keď je kus skontrolovaný a pripravený na ďalší prenájom, vráťte ho do dostupných. Ak bol vrátený skôr, zvyšok jeho rezervácie sa tým uvoľní v kalendári.',
    returnToPoolAction: 'Vrátiť do dostupných',
    returnToPoolSubmitting: 'Vraciam…',
    // D-84 (#343): the rest of an early-returned Reservation is free again.
    returnToPoolSuccess:
      'Kus je znova dostupný na prenájom. Nevyužitý zvyšok rezervácie je uvoľnený v kalendári.',
  },
  adminCounterOverdue: {
    title: 'Omeškané',
    intro:
      'Zoradené podľa dňa, kedy chýbajúci kus spôsobí nedostatok pre inú rezerváciu — nie podľa počtu dní omeškania.',
    empty: 'Žiadne omeškané náradie.',
    shortfallLabel: 'Ohrozuje rezerváciu od',
    noShortfall: 'Momentálne neohrozuje inú rezerváciu',
    actualValueOverdue: 'u zákazníka, po termíne',
    daysOverdueLabel: 'Dní po termíne',
    // D-67 (#289): an hourly Reservation past its end time.
    lateLabel: 'Po čase vrátenia',
    viewAssetAction: 'Karta náradia',
  },
  adminCounterNoShows: {
    title: 'Nedostavili sa',
    note: 'Rezervované dni sa touto akciou neuvoľňujú. Kontaktujte zákazníka.',
    empty: 'Žiadne nedostavenia.',
  },
  // S-03 (D-66): Delivery and Collection.
  // D-74 (#268): Delivery and Collection are one service, priced from the road distance.
  deliveryChoice: {
    heading: 'Dovoz a odvoz',
    optionalMark: 'nepovinné',
    // D-76 (#288).
    notForHourly:
      'Náradie požičané na hodiny si vyzdvihnete a vrátite osobne. Dovoz a odvoz pri ňom neponúkame.',
    rateNote:
      'Náradie vám privezieme v prvý deň a odvezieme v posledný deň prenájmu za {rate} za kilometer cesty z našej prevádzky ({origin}).',
    flatFeeNote: 'K tomu paušál {amount}.',
    maxDistanceNote: 'Dovážame do {km} km.',
    phoneOnlyNote:
      'Náradie vám privezieme v prvý deň a odvezieme v posledný deň prenájmu. Cenu vám povieme telefonicky.',
    phoneConfirmNote: 'Vzdialenosť a cenu vám potvrdíme telefonicky.',
    suggestionsLabel: 'Návrhy adries',
    serviceLabel: 'Dovoz a odvoz až k vám',
    addressLabel: 'Adresa (ulica a číslo, obec)',
    addressHint: 'Cenu vypočítame podľa trasy, keď adresu dopíšete.',
    callMeHint: 'Cenu dohodneme telefonicky, zaplatíte ju vodičovi.',
    callMeLabel: 'Zavolajte mi, cenu dohodneme telefonicky',
    callMeStatus: 'Zavoláme vám a dohodneme cenu. Zaplatíte ju vodičovi.',
    pricedStatus: '{address}: {km} km od nás. Dovoz a odvoz {amount}.',
    addressNotFound:
      'Adresu sme na mape nenašli. Skontrolujte ulicu, číslo a obec, alebo zvoľte „Zavolajte mi“.',
    beyondMaxDistance:
      'Adresa je {km} km od nás, dovážame do {max} km. Zvoľte „Zavolajte mi“ a dohodneme sa.',
    distanceUnavailable:
      'Cenu dovozu teraz nevieme vypočítať. Skúste to o chvíľu, alebo zvoľte „Zavolajte mi“.',
    unpricedError: 'Dovoz zatiaľ nemá cenu. Upravte adresu, alebo zvoľte „Zavolajte mi“.',
    legs: { delivery: 'Čas dovozu', collection: 'Čas odvozu' },
    legDays: { delivery: 'v prvý deň prenájmu', collection: 'v posledný deň prenájmu' },
    // D-75 (#282).
    timePlaceholder: 'Vyberte čas',
    timeRequiredError: 'Vyberte, prosím, čas.',
    timeNote: 'Ide o požadovaný čas, presne vám ho potvrdíme telefonicky.',
    timeIncompleteError: 'Vyberte, prosím, čas dovozu aj odvozu.',
    incompleteError: 'Doplňte, prosím, adresu pre dovoz a odvoz.',
    feeIncluded: 'Doprava v cene: {amount}. Zľava za platbu online sa na dopravu nevzťahuje.',
    outsideZoneNote:
      'Dovoz na telefonickú dohodu: rezervácia sa dokončí normálne, zavoláme vám a dohodneme cenu. Platí sa vodičovi.',
  },
  // S-29 (D-66): the Operator's Delivery and Collection surface.
  adminReservations: {
    title: 'Rezervácie',
    // D-90 (#356): everything about Reservations under one menu entry.
    tabsLabel: 'Pohľady na rezervácie',
    tabs: {
      today: 'Dnes',
      all: 'Všetky',
      deliveries: 'Dovozy',
      overdue: 'Oneskorené',
      noShows: 'Neprevzaté',
    },
    tabCount: '{label}, {count}',
    tabHints: {
      today: 'Výdaje, vrátenia a dovozy na dnes, zoradené podľa času.',
      all: 'Všetky rezervácie s filtrom podľa obdobia, stavu a zákazníka.',
      deliveries: 'Dovoz a odvoz – adresy, časy, ceny a nastavenia.',
      overdue: 'Náradie, ktoré malo byť vrátené a ešte nie je.',
      noShows:
        'Zákazník si rezervované náradie neprišiel vyzdvihnúť. Nič sa automaticky neuvoľňuje.',
    },
    actionColumn: 'Akcia',
    handOutAction: 'Vydať',
    takeBackAction: 'Prevziať',
    detailAction: 'Detail',
    // D-91: one table for Dnes, Oneskorené and Neprevzaté.
    columns: { when: 'Kedy', customer: 'Zákazník', tool: 'Náradie', state: 'Stav' },
    callAction: 'Zavolať',
    resolveAction: 'Vyriešiť',
    emptyHints: {
      today: 'Dnes už nič nečaká.',
      overdue: 'Nič nie je po termíne.',
      noShows: 'Nikto nechýba.',
    },
    filtersHeading: 'Filter',
    windowLabel: 'Obdobie',
    windows: {
      upcoming: 'Nadchádzajúce (30 dní)',
      current: 'Prebiehajúce dnes',
      custom: 'Vlastný rozsah',
    },
    fromLabel: 'Od',
    toLabel: 'Do',
    statesLabel: 'Stav',
    searchLabel: 'Zákazník (meno alebo telefón)',
    applyAction: 'Zobraziť',
    rangeSummary: '{from} – {to}',
    // D-92: the filter's search hint and the count under it.
    searchPlaceholder: 'Meno alebo telefón',
    rowCount: { one: '{count} rezervácia', few: '{count} rezervácie', many: '{count} rezervácií' },
    loadError: 'Rezervácie sa nepodarilo načítať. Skúste to znova.',
    retryAction: 'Skúsiť znova',
    empty: 'Pre zvolený filter nie sú žiadne rezervácie.',
    truncated: 'Zobrazených je prvých {count} rezervácií. Zúžte filter.',
    loading: 'Načítavam…',
    states: {
      pending: 'Čaká na potvrdenie',
      confirmed: 'Potvrdená',
      cancelled: 'Zrušená',
      expired: 'Vypršaná',
    },
    pendingUntil: 'Drží termín do {time}',
    paymentMethods: {
      online: 'Platba online',
      on_site: 'Platba na mieste',
    },
    deliveryBadge: 'S dovozom',
    unknownCustomer: 'Zákazník neuvedený',
    erasedCustomer: 'Údaje zákazníka vymazané',
    expectedLabel: 'Rezervované',
    actualLabel: 'Skutočnosť',
    possession: {
      not_handed_out: 'nevydané',
      with_customer: 'u zákazníka',
      returned: 'vrátené',
      lost: 'nahlásené ako stratené',
    },
    handOverAction: 'Vydať na pulte',
    callCustomerAction: 'Zavolať {phone}',
    // D-94 (C-38): a group kept out of Štatistiky — e.g. the owner's trials.
    excludedBadge: 'Mimo štatistík',
    excludeShort: 'Nepočítať do štatistík',
    includeShort: 'Vrátiť do štatistík',
    moreActions: 'Ďalšie akcie – {name}',
  },
  adminDelivery: {
    title: 'Dovoz a odvoz',
    loadError: 'Údaje o dovoze sa nepodarilo načítať.',
    feesHeading: 'Ceny dopravy',
    // D-74 (#268): one service, priced from the road distance.
    offeredNote:
      'Dovoz a odvoz sa zákazníkom ponúka. Cena = km cesty z prevádzky × sadzba (+ paušál, ak je vyplnený).',
    notOfferedNote:
      'Kým nevyplníte adresu prevádzky a sadzbu za km, dovoz a odvoz sa zákazníkom neponúka.',
    mapPricingOffNote:
      'Výpočet z mapy nie je zapnutý (chýba kľúč Mapy.com). Zákazníci zatiaľ môžu len požiadať o zavolanie.',
    originLabel: 'Adresa prevádzky',
    originHint: 'Odtiaľ sa počíta trasa k zákazníkovi.',
    perKmLabel: 'Sadzba za km (€)',
    maxDistanceLabel: 'Maximálna vzdialenosť (km)',
    maxDistanceHint: 'Ďalej len po telefonickej dohode. Prázdne pole = bez obmedzenia.',
    flatFeeLabel: 'Paušál za dovoz a odvoz (€)',
    flatFeeHint: 'Nepovinný, pripočíta sa ku km.',
    saveAction: 'Uložiť',
    zoneHeading: 'Obce v zóne',
    zoneEmpty: 'Zóna je zatiaľ prázdna.',
    municipalityLabel: 'Nová obec',
    addAction: 'Pridať obec',
    removeAction: 'Odobrať',
    scheduleHeading: 'Najbližšie dovozy a odvozy',
    scheduleEmpty: 'Na najbližšie dva týždne nie je naplánovaný žiadny dovoz ani odvoz.',
    legs: { delivery: 'Dovoz', collection: 'Odvoz' },
    windows: { morning: 'dopoludnia', afternoon: 'popoludní' },
    // D-75: the Customer's requested time, to confirm by phone.
    requestedTime: 'o {time} (požadovaný)',
    // D-80 (#321): the phone call that confirms the time (D-75).
    phone: {
      notYet: 'Čas zatiaľ nie je potvrdený telefonicky.',
      timeLabel: 'Dohodnutý čas',
      asRequested: 'Ako žiadal zákazník',
      asRequestedAt: 'Ako žiadal zákazník ({time})',
      confirmAction: 'Potvrdené telefonicky',
      changeAction: 'Zmeniť dohodnutý čas',
      confirmed: 'Čas potvrdený telefonicky {when}.',
      agreed: 'Telefonicky dohodnuté o {time} ({when}).',
      originalRequest: 'Zákazník pôvodne žiadal {time}.',
      headConfirmed: 'o {time} (potvrdené telefonicky)',
      headAgreed: 'o {time} (dohodnuté telefonicky)',
    },
    // #285: the group is still Pending.
    pendingChip: 'čaká na potvrdenie',
    pendingNote:
      'Zákazník rezerváciu ešte nepotvrdil odkazom z e-mailu. Ak ju nepotvrdí, termín sa uvoľní a dovoz z tohto zoznamu zmizne.',
    inZoneFee: 'V zóne, {amount} — zaplatené spolu s nájomným.',
    mapPricedFee: 'Dovoz a odvoz: {km} km, {amount} — platí sa spolu s nájomným.',
    includedInService: 'V cene dovozu.',
    outsideUnpriced: 'Na telefonickú dohodu — zavolajte zákazníkovi a zadajte km.',
    outsidePriced: 'Na telefonickú dohodu — {km} km, {amount}. Platí sa vodičovi.',
    kmLabel: 'Vzdialenosť (km)',
    priceAction: 'Vypočítať cenu',
    methodLabel: 'Forma platby vodičovi',
    attestFeeAction: 'Potvrdiť prijatie {amount}',
    feeAttested: 'Platba za dopravu je potvrdená.',
    // #237 (P1): a correction is a new attestation; the original stays.
    feePaid: 'Prijaté {amount} ({method}), {time}.',
    feeCorrectedNote: 'Opravený záznam — pôvodný ostáva v histórii.',
    correctAction: 'Opraviť',
    correctionHint:
      'Pôvodný záznam sa nemení, pribudne nový s dôvodom. Ak zmeníte km, cena sa prepočíta.',
    correctionReasonLabel: 'Dôvod opravy',
    correctionSubmitAction: 'Uložiť opravu',
    correctionCancelAction: 'Zrušiť',
    handoverNote:
      'Odovzdanie u zákazníka prebieha ako na pulte: doklad, fotky stavu, sken štítku, záloha. Pokladničný doklad vystavte v eKase.',
  },
  // S-28 (#216): withdrawing marketing consent, no login.
  marketingUnsubscribe: {
    title: 'Odhlásenie z ponúk',
    lead: 'Po odhlásení vám už nebudeme posielať ponuky a zľavy. E-maily k vašim rezerváciám budú chodiť ďalej.',
    action: 'Odhlásiť sa z ponúk',
    done: 'Hotovo. Ponuky a zľavy vám už posielať nebudeme.',
    backToCatalogAction: 'Späť do katalógu',
  },
  // S-27 (D-65): Tenant policy values.
  adminSettings: {
    title: 'Nastavenia',
    // D-67, D-76 (#287).
    hourlyHeading: 'Hodinový prenájom a otváracie hodiny',
    hourlyIntro:
      'Na hodiny sa dá požičať náradie s cenou za hodinu (Náradie → Ceny), len v otváracích hodinách a s osobným odberom. Cena za hodiny nikdy neprekročí cenu za deň.',
    // #303: one schedule, shown publicly as the pickup and return hours too.
    openingHoursPickupNote:
      'Tieto otváracie hodiny sú zároveň hodinami výdaja a vrátenia náradia. Zobrazujú sa na titulnej stránke a v podmienkach prenájmu.',
    openingHoursLegend: 'Otváracie hodiny',
    weekdayNames: ['Pondelok', 'Utorok', 'Streda', 'Štvrtok', 'Piatok', 'Sobota', 'Nedeľa'],
    opensAt: '{day}: otvára',
    closesAt: '{day}: zatvára',
    pickTime: 'čas',
    closed: 'zatvorené',
    bufferLabel: 'Rezerva medzi dvoma hodinovými prenájmami',
    bufferHint: 'Čas na prevzatie, kontrolu a prípravu náradia po vrátení.',
    minLabel: 'Najkratší hodinový prenájom',
    hourlyMinutes: '{count} min',
    hourlyNoBuffer: 'bez rezervy',
    hourlyInvalid: 'Každý otvorený deň potrebuje čas otvorenia a neskorší čas zatvorenia.',
    loadError: 'Nastavenia sa nepodarilo načítať.',
    // D-59 (#301): the phone and e-mail on the public surface.
    contactHeading: 'Kontakt na webe',
    contactIntro:
      'Telefón a e-mail, ktoré vidia zákazníci na titulnej stránke, v pätičke a v podmienkach prenájmu. Prázdne pole sa nezobrazí.',
    contactPhoneLabel: 'Telefón',
    contactEmailLabel: 'E-mail',
    contactInvalid: 'Telefón píšte len číslicami a medzerami, e-mail v tvare meno@domena.sk.',
    discountHeading: 'Zľava za platbu online',
    discountIntro:
      'Zákazník, ktorý zaplatí nájomné vopred online, dostane túto zľavu. Platí len na nájomné, nikdy na zálohu ani dopravu. Pri platbe na mieste sa neuplatní.',
    discountOff: 'Zľava nie je nastavená — online aj na mieste sa platí rovnako.',
    discountOn: 'Aktuálna zľava: {percent}',
    updatedAt: 'zmenené {time}',
    discountLabel: 'Zľava v %',
    discountHint: 'Napríklad 10 alebo 7,5. Prázdne pole = bez zľavy.',
    discountInvalid:
      'Zadajte číslo väčšie ako 0 a menšie ako 100, najviac s dvomi desatinnými miestami.',
    saveAction: 'Uložiť',
    clearAction: 'Zrušiť zľavu',
    saved: 'Uložené.',
    // #216: a count only, no list until OQ #27.
    marketingHeading: 'Súhlas s ponukami',
    marketingCount: 'Kontakty so súhlasom s ponukami e-mailom: {count}',
    marketingNote:
      'Zoznam kontaktov sa zobrazí až po rozhodnutí o dobe uchovávania údajov. Marketingové e-maily systém zatiaľ neposiela.',
    // D-64 (#214): the monthly cap for AI recommendations.
    recommendationHeading: 'Odporúčanie náradia (AI)',
    recommendationIntro:
      'Návštevník opíše prácu a dostane 1–3 typy náradia z ponuky. Keď sa dosiahne mesačný strop, pole sa do konca mesiaca skryje a ostanú filtre.',
    recommendationNotConfigured: 'Odporúčanie je vypnuté — na serveri nie je nastavený kľúč.',
    recommendationSpent: 'Tento mesiac minuté: {spent} zo stropu {cap}',
    recommendationCurrencyNote:
      'Poskytovateľ účtuje v amerických dolároch. Pri porovnaní so stropom počítame 1 USD ako 1 €, takže strop sa dosiahne skôr, nie neskôr.',
    recommendationCapDefault: '(predvolený strop)',
    recommendationOff: 'Strop je 0 — odporúčanie je vypnuté.',
    recommendationCapLabel: 'Mesačný strop v €',
    recommendationCapHint: 'Napríklad 10. Zadajte 0, ak chcete odporúčanie vypnúť.',
    recommendationCapInvalid: 'Zadajte sumu od 0 do 1 000 €, najviac s dvomi desatinnými miestami.',
    recommendationResetAction: 'Vrátiť predvolený strop',
  },
  // S-25 (D-63): read-only statistics. Derived facts are worded as such.
  adminStatistics: {
    title: 'Štatistiky',
    loading: 'Načítavam štatistiky…',
    loadError: 'Štatistiky sa nepodarilo načítať.',
    retryAction: 'Skúsiť znova',
    overviewHeading: 'Prehľad',
    revenueThisMonth: 'Tržby tento mesiac',
    revenueLastMonth: 'Minulý mesiac: {amount}',
    revenueNote: 'Len potvrdené platby kartou online.',
    onSiteRevenueHeading: 'Zaplatené na mieste tento mesiac',
    onSiteRevenueLastMonth: 'Na mieste minulý mesiac: {amount}',
    onSiteRevenueNote: 'Potvrdil pracovník na pulte, systém peniaze iba eviduje.',
    utilisation: 'Vyťaženosť tento mesiac',
    utilisationNote: 'Prenajaté dni z dní, keď mohli byť kusy vonku.',
    reservationsThisMonth: 'Rezervácie začínajúce tento mesiac',
    outNow: 'Práve vonku',
    overdueNow: 'z toho po termíne',
    depositsHeld: 'Prijaté zálohy v hotovosti',
    depositsNote: 'Systém hotovosť iba eviduje.',
    noValue: '—',
    chartHeading: 'Tržby po mesiacoch',
    chartTableToggle: 'Zobraziť ako tabuľku',
    chartMonth: 'Mesiac',
    chartRevenue: 'Tržba',
    detailHeading: 'Podľa typu náradia',
    rangeLabel: 'Obdobie',
    rangeKinds: { month: 'Mesiac', year: 'Rok', custom: 'Vlastné' },
    monthLabel: 'Mesiac',
    yearLabel: 'Rok',
    startLabel: 'Od',
    endLabel: 'Do',
    showAction: 'Zobraziť',
    exportAction: 'Stiahnuť CSV pre účtovníka',
    sortLabel: 'Zoradiť',
    sortEarns: 'Čo zarába',
    sortIdle: 'Čo leží',
    columnName: 'Náradie',
    columnRentals: 'Prenájmy',
    columnRentedDays: 'Prenajaté dni',
    columnUtilisation: 'Vyťaženosť',
    columnRevenue: 'Tržba',
    columnUnmet: 'Dni bez voľného kusu',
    unmetHint: 'Dni, keď bol typ vypredaný — nenaplnený dopyt.',
    poolNote:
      'Vyťaženosť počíta s dnešným počtom kusov (vrátane tých, ktoré sú práve vonku alebo na kontrole).',
    empty: 'V katalógu zatiaľ nie je žiadne náradie.',
    rangeError: 'Zvolené obdobie nie je platné (najviac 366 dní).',
    // D-64 (#214): „Čo ľudia hľadali“ — stored Visitor questions, 90 days.
    questionsHeading: 'Čo ľudia hľadali',
    questionsIntro:
      'Otázky z odporúčania náradia za posledných 90 dní, bez e-mailov a telefónov. Otázka bez nájdeného náradia môže ukazovať, čo v ponuke chýba.',
    questionsOnlyUnmatched: 'Len otázky bez nájdeného náradia',
    questionsUnmatched: 'Nič sa nenašlo',
    questionsRecommended: 'Odporučené: {names}',
    questionsUnpublished: 'náradie už nie je v ponuke',
    questionsEmpty: 'Zatiaľ žiadne otázky.',
    questionsLoading: 'Načítavam otázky…',
    questionsLoadError: 'Otázky sa nepodarilo načítať.',
    // D-94: said beside the figures, so none is quietly smaller.
    excludedNote: {
      one: '{count} rezervácia sa nezaráta (v Rezerváciách označená „Mimo štatistík“).',
      few: '{count} rezervácie sa nezarátajú (v Rezerváciách označené „Mimo štatistík“).',
      many: '{count} rezervácií sa nezaráta (v Rezerváciách označených „Mimo štatistík“).',
    },
  },
  // S-31 Dnes (D-79, #316): the admin's home — the Tenant's day, read-only.
  // C-38 (D-94): keeping a ReservationGroup out of Štatistiky.
  statisticsExclusion: {
    title: 'Nepočítať do štatistík',
    lead: 'Napríklad pri testovacej rezervácii. Rezervácia, vydanie, vrátenie ani platby sa nemenia – len sa nezarátajú do tržieb, prenájmov a vyťaženosti. Kedykoľvek sa to dá vrátiť.',
    noteLabel: 'Poznámka (nepovinné)',
    notePlaceholder: 'Napr. „Testovacia rezervácia.“',
    closeLabel: 'Zavrieť',
    back: 'Späť',
    submit: 'Nepočítať',
  },
  // C-36 (D-92): resolving a NoShow.
  noShowResolve: {
    title: 'Neprevzatá rezervácia',
    question: 'Čo sa stalo?',
    later: 'Príde neskôr',
    laterHint: 'Rezervácia ostáva a náradie zostáva pre zákazníka. Zmizne zo zoznamu neprevzatých.',
    cancel: 'Zrušiť – neprišiel',
    cancelHint: 'Rezervácia sa zruší a náradie sa uvoľní pre iných. Nedá sa vrátiť späť.',
    paidHint:
      'Zrušiť sa dá len rezervácia s platbou na mieste, ktorá ešte nie je zaplatená. Táto bola zaplatená, preto ju môžete len poznačiť.',
    noteLabel: 'Poznámka',
    notePlaceholder: 'Napr. „Volal som, príde zajtra ráno.“',
    callAction: 'Zavolať {phone}',
    back: 'Späť',
    closeLabel: 'Zavrieť',
    submitLater: 'Uložiť',
    submitCancel: 'Zrušiť rezerváciu',
  },
  // S-32 Prehľad (D-89, #355): the admin's home.
  adminOverview: {
    title: 'Prehľad',
    greeting: { morning: 'Dobré ráno', day: 'Dobrý deň', evening: 'Dobrý večer' },
    tilesLabel: 'Dnes',
    tiles: { pickups: 'Výdaje dnes', returns: 'Vrátenia dnes', deliveries: 'Dovozy dnes' },
    tileAction: 'Otvoriť →',
    tileNext: 'Najbližší o {time} →',
    todoHeading: 'Treba vyriešiť',
    // D-92: the count said in words, and each row's kind on its pill.
    todoCount: { one: '{count} vec', few: '{count} veci', many: '{count} vecí' },
    systemPill: 'Systém',
    toolsPill: 'Náradie',
    noShowPill: 'Neprevzaté',
    callAction: 'Zavolať',
    openUnitAction: 'Detail kusu',
    openStatusAction: 'Stav systému',
    resolveAction: 'Vyriešiť',
    allWell: 'Všetko v poriadku ✓',
    openAction: 'Otvoriť',
    poolEmptyTitle: '{count} náradí nemá žiadny kus na prenájom',
    poolEmptyHint: 'Na webe sú „Momentálne nedostupné“. Napr. {names}',
    addUnitsAction: 'Pridať kusy',
    toLabelTitle: {
      one: '{count} kus čaká na štítok',
      few: '{count} kusy čakajú na štítok',
      many: '{count} kusov čaká na štítok',
    },
    toLabelHint: 'Po nalepení a potvrdení sa dajú prenajať.',
    printLabelsAction: 'Tlačiť štítky',
    planHeading: 'Dnešný plán',
    planColumns: {
      time: 'Čas',
      kind: 'Čo',
      subject: 'Náradie / adresa',
      customer: 'Zákazník',
      note: 'Poznámka',
    },
    planKinds: { pickup: 'Výdaj', return: 'Vrátenie', delivery: 'Dovoz', collection: 'Odvoz' },
    allDay: 'Počas dňa',
  },
  adminToday: {
    title: 'Dnes',
    loading: 'Načítavam dnešný deň…',
    alertsHeading: 'Upozornenia',
    alertFailingJob: 'Zlyháva úloha: {job}',
    alertBackupNeverRan: 'Záloha databázy sa ešte nikdy nevykonala.',
    alertErasureStale: 'Výmaz identifikačných dokladov už dlho neprebehol.',
    toStatusAction: 'Otvoriť stav systému',
    overdueHeading: 'Po termíne',
    overdueBadge: 'Po termíne',
    daysOverdue: {
      one: '{count} deň po termíne',
      few: '{count} dni po termíne',
      many: '{count} dní po termíne',
    },
    lateBy: 'meškanie {time}',
    shortfallFrom: 'chýba od {day}',
    openAssetAction: 'Otvoriť kus',
    pickupsHeading: 'Výdaje dnes',
    returnsHeading: 'Vrátenia dnes',
    nothingWaiting: 'Dnes už nič nečaká.',
    viaDelivery: 's dovozom',
    viaCollection: 's odvozom',
    toCounterAction: 'Na pult',
    noShowsHeading: 'Nedostavili sa',
    noShowBadge: 'Nedostavil sa',
    toNoShowsAction: 'Otvoriť zoznam',
    deliveriesHeading: 'Dovoz a odvoz dnes',
    needsPrice: 'bez ceny',
    feeToAttest: 'platba vodičovi nepotvrdená',
    needsCall: 'nepotvrdené telefonicky',
    toDeliveryAction: 'Otvoriť dovoz',
    tomorrowHeading: 'Zajtra, {day}',
    tomorrowSummary: 'výdaje: {pickups} · dovoz a odvoz: {legs}',
    tomorrowEmpty: 'Na zajtra zatiaľ nič.',
  },
  adminStatus: {
    title: 'Stav systému',
    erasureHeading: 'Výmaz identifikačných dokladov',
    erasureFresh: 'Naposledy úspešne prebehol',
    erasureStale: 'Naposledy úspešne prebehol — je to už dávno, skontrolujte',
    erasureNever: 'Ešte nikdy úspešne neprebehol',
    otherJobsHeading: 'Ostatné naplánované úlohy',
    columnLastRun: 'Posledný beh',
    columnLastSuccess: 'Posledný úspešný beh',
    neverRun: 'Ešte nebežala',
    neverSucceeded: 'ešte nikdy neprebehla úspešne',
    summaryOk: 'Všetky naplánované úlohy bežia.',
    summaryProblem: {
      one: '{count} úloha nefunguje – vysvetlenie je pri nej nižšie.',
      few: '{count} úlohy nefungujú – vysvetlenie je pri každej nižšie.',
      many: '{count} úloh nefunguje – vysvetlenie je pri každej nižšie.',
    },
    health: {
      ok: 'V poriadku',
      failing: 'Zlyháva',
      never: 'Ešte nebežala',
    },
    hints: {
      missingEmailKey:
        'Chýba kľúč pre odosielanie e-mailov (Resend). Doplňte ho v nastaveniach Cloudflare (Worker hermantool) ako NUXT_RESEND_API_KEY. Kým chýba, zákazníkom neodchádzajú ani potvrdenia rezervácií.',
      missingJobConfig: 'Úlohe chýba nastavenie v GitHube (tajné údaje alebo premenné repozitára).',
      backupNotConfigured:
        'Záloha sa ešte nikdy nevykonala. V GitHube treba doplniť údaje pre zálohu (pripojenie k databáze a úložisko Cloudflare R2) a vytvoriť bucket na zálohy.',
      unknown: 'Úloha zlyhala. Podrobnosti nájdete v GitHub Actions pri danom behu.',
    },
    jobNames: {
      expiry_sweep: 'Kontrola vypršaných rezervácií',
      evidence_erasure: 'Výmaz identifikačných dokladov',
      pickup_reminder_dispatch: 'Pripomienky na vyzdvihnutie',
      return_reminder_dispatch: 'Pripomienky na vrátenie',
      overdue_reminder_dispatch: 'Pripomienky pri omeškaní',
      database_backup: 'Záloha databázy',
      unconfirmed_identity_evidence_sweep: 'Kontrola nepotvrdených identifikačných dokladov',
      unconfirmed_condition_report_sweep: 'Kontrola nepotvrdených fotodokumentácií',
      customer_erasure: 'Výmaz údajov zákazníkov',
      pending_catalog_image_sweep: 'Upratovanie nedokončených nahrávaní fotiek',
    },
  },
} as const
