# Feature Brief: Multi-World Save Switcher (Werelden & Profielen)

- **Datum:** 2026-12-13
- **Status:** Afgerond & visueel geverifieerd (GO)
- **Impactniveau:** Workflow-uitbreiding & datamodel-uitbreiding (Save & Sync, AppShell-menu, Store/IndexedDB & Folder Sync)
- **Release- / migratie-impact:** Alleen frontend (100% client-side IndexedDB + achterwaarts compatibele localStorage-migratie van je huidige wereld naar profiel #1)

---

## 1. Samenvatting & Doel
- **Kernvraag van gebruiker:** Eenvoudig kunnen switchen tussen meerdere Palworld-saves / werelden (bijv. een eigen solo-wereld en een co-op/dedicated server wereld) via een overzichtelijke wereld-selector in het **Save & Sync**-scherm.
- **Gebruikersprobleem:** Op dit moment kan PALFORGE slechts **1** actieve `SaveSnapshot` en **1** gekoppelde world-map tegelijk vasthouden (`palforge:save-snapshot:v1` + `palforge:linked-dir-handle:v1`). Zodra je een tweede wereld laadt, wordt de vorige overschreven en raken je per-wereld **bases, prioriteiten, gepinde Pals, Vrij-beheer eisen, Actieve Pennen, Vangzones en Surgery-regels** door elkaar of kwijt.
- **Belangrijkste gebruiksmomenten:**
  - *Desktop (`1440×900` & `1280×768`):* Met 1 klik schakelen tussen Wereld A en Wereld B in `Save & Sync` (of snel via het menu), waarbij alle bases, pennen, vangzones, spelerkeuze en de bijbehorende live map-koppeling direct meekomen.
  - *Mobiel (`390×844`):* Via `.palcomp.json` (of geüploade saves) meerdere werelden op je telefoon naast elkaar bewaren en met 1 tik wisselen zonder steeds opnieuw bestanden te hoeven importeren.

---

## 2. Gebruikersverhalen & Kernflows
1. **Meerdere werelden bewaren & 1-klik switchen:** Als speler met 2 (of meer) Palworld-werelden wil ik elke wereld als eigen profiel in `Save & Sync` zien (met eigen naam, aantal Pals/bases, laatste sync-tijd en bron), zodat ik met 1 klik kan wisselen zonder data te verliezen.
2. **Volledige per-wereld isolatie:** Als ik van mijn co-op guild-wereld naar mijn solo-wereld switch, wil ik dat mijn **bases, gepinde Pals, Vrij-beheer eisen, Actieve Pennen, Vangzones, spelerkeuze en wereldregels (`24/7`, `Surgery`)** per wereld apart bewaard blijven en direct terugkomen wanneer ik weer terug-switch.
3. **Slimme Live Map-Koppeling (2 opties ondersteund):**
   - *Losse werelden toevoegen:* Via `+ Nieuwe wereld` een tweede map, `.sav`, `.zip` of `.palcomp.json` koppelen/uploaden als nieuw profiel.
   - *Bovenliggende `SaveGames`-map 1× koppelen:* Als ik mijn `SaveGames/<SteamID>` (of `SaveGames/0`) map koppel, ziet PALFORGE automatisch **alle** onderliggende werelden (`<WorldID>`-mappen) met hun echte wereldnaam uit `LevelMeta.sav` en kan ik ze direct aanklikken.
4. **Hernoemen & opruimen:** Als gebruiker wil ik elke opgeslagen wereld een duidelijke eigen naam kunnen geven (bijv. *"Guild Server"* en *"Solo Run"*) en oude/ongebruikte werelden veilig kunnen verwijderen.

---

## 3. Must-Have Scope (V1)
- [x] **Wereld-selector bovenaan `Save & Sync` ([SaveSyncView.tsx](file:///d:/dev/palworld-companion/src/components/upload/SaveSyncView.tsx)):**
  - Overzichtelijke lijst/kaarten van alle opgeslagen werelden + knop **`+ Wereld toevoegen`** (opent een rustige flow of uploadt direct als nieuwe wereld i.p.v. de huidige te overschrijven).
  - Per wereld zichtbaar: eigen/automatische naam, aantal Pals · bases · eieren, laatste update/sync-tijd, status-indicator (`Actief`, `Live gekoppeld`, `Demo`) en compacte acties (`Hernoemen`, `Verwijderen`).
  - Duidelijk onderscheid tussen **"Huidige wereld bijwerken"** (standaard dropzone/Ververs) en **"+ Nieuwe wereld toevoegen"**, zodat her-uploaden van dezelfde wereld altijd veilig je bestaande profiel bijwerkt!
- [x] **Volledige per-wereld profielopslag ([useAppStore.ts](file:///d:/dev/palworld-companion/src/store/useAppStore.ts) + IndexedDB):**
  - Elke wereld krijgt een stabiel `profileId` (herkend op world-map-ID / base-ID's waar mogelijk, anders uniek ID).
  - Per profiel geïsoleerd opgeslagen: `snapshot` (in IndexedDB onder eigen sleutel), `bases`, `selectedBaseId`, `activePens`, `selectedActivePenId`, `comfortableZoneIds`, `selectedPlayerUid`, `includeGuildPals`, `excludePartyPals`, `protectedPalIds`, `nightMode247`, `surgery`, `upgradeGoalProfile`, `pinnedUpgradeIds`, `appliedSwapIds`, `checkedSwapIds`, `linkedFolderHandle` (in IndexedDB per profiel).
  - Globaal gedeeld blijven: `theme` (Dark/Light) en `feedbackItems` (Feedback Hub).
  - **Naadloze migratie:** Bestaande gebruikers krijgen hun huidige wereld automatisch als profiel #1 zonder ook maar één gepinde Pal, base of fokpen te verliezen.
- [x] **Automatische wereldherkenning bij live map-koppeling ([folderSync.ts](file:///d:/dev/palworld-companion/src/utils/folderSync.ts)):**
  - Als je een bovenliggende `SaveGames`-map (met meerdere `<WorldID>`-mappen) koppelt, ontdekt PALFORGE **alle** werelden in die map (i.p.v. alleen de nieuwste te kiezen) en toont ze als direct kiesbare werelden in de selector!
  - Als je liever 2 losse mappen op verschillende schijven/locaties koppelt (bijv. lokale solo-save + aparte server-backupmap), bewaart elk profiel zijn eigen `FileSystemDirectoryHandle`.

---

## 4. Ideeën van de Business Analyst ("Wat past hier logisch bij?")

### Consistentie-scan: Soortgelijke plekken in de app
*Andere plekken waar de actieve save/wereld nu al zichtbaar is en waar de wereld-switcher of wereldnaam logisch op aansluit:*
- [x] **Hamburger-menu in [AppShell.tsx](file:///d:/dev/palworld-companion/src/components/layout/AppShell.tsx):** Nu staat bovenaan het menu al de actieve speler + bestandsnaam (`Demo_IronPals_Server_Level.sav`). Met een compacte **snelle wereld-switcher** (alleen zichtbaar als er `>= 2` werelden zijn) switch je vanaf élk scherm zonder eerst naar `Save & Sync` te hoeven navigeren.
- [x] **Feedback Context in [feedbackPrompts.ts](file:///d:/dev/palworld-companion/src/engines/feedbackPrompts.ts):** De wereldnaam (`profile.name`) automatisch meesturen in `FeedbackContextSnapshot.saveSource` zodat je in de Feedback Hub direct ziet bij welke wereld een feedback-item hoorde.
- [x] **Portable Export bestandsnaam in [SaveSyncView.tsx](file:///d:/dev/palworld-companion/src/components/upload/SaveSyncView.tsx):** Bij `Export .palcomp.json` de wereldnaam in de bestandsnaam zetten (bijv. `palforge-guild-server-2026-12-13.palcomp.json`) zodat je mobiele backups van 2 werelden uit elkaar houdt.

### Aanbevolen om direct mee te nemen (V1 Quick Wins)
- [x] **Echte wereldnaam uitlezen uit `LevelMeta.sav`:** Palworld slaat de door jou gekozen in-game wereldnaam (`WorldName`, bijv. *"Valky Guild Server"*) op in het kleine bestand `LevelMeta.sav` naast `Level.sav`. Door dat direct mee te lezen hoeft je wereld niet cryptisch `F4E29A1B7C8D4053...` te heten, maar krijgt hij meteen zijn echte naam (met altijd de optie om te hernoemen).
- [x] **Demo-save als apart tijdelijk/herkenbaar profiel:** Als je tussendoor even op *Laad Demo-Save* klikt, overschrijft die nooit per ongeluk je echte wereld — je schakelt gewoon terug naar je eigen wereld!
- [x] **Slimme her-upload detectie:** Upload je opnieuw een `Level.sav` waarvan de `baseIds` of mapnaam overeenkomen met een bestaand profiel? Dan werkt PALFORGE dat profiel automatisch bij (met toast *"Wereld 'Guild Server' bijgewerkt"*) in plaats van duplicaten aan te maken.

### Logische vervolgstappen (V2 / Later)
- [ ] **Wereld-vergelijking of Global Palbox brug:** Inzichtelijk maken welke Pals uit Wereld A je via de *Global Palbox* (`GlobalPalStorage.sav`) zou kunnen overzetten naar Wereld B.
- [ ] **Kleurlabel / icoon per wereld:** Een subtiel kleurbolletje (bijv. groen voor Solo, blauw voor Guild) om direct op het eerste oog te zien in welke wereld je zit.
- [ ] **Multi-world backup bundel:** Alle opgeslagen werelden in één keer exporteren/importeren naar een ander apparaat.

### Bewust Buiten Scope (V1)
- **Geen cloud-sync of accounts:** Alles blijft 100% lokaal in je eigen browser (IndexedDB + localStorage), conform het privacy-first principe van PALFORGE.
- **Geen werelden tegelijk samenvoegen in één Base Command:** Je bekijkt en optimaliseert altijd 1 actieve wereld tegelijk zodat er geen Pals tussen onafhankelijke saves gemixt worden.

---

## 5. UX- & Schermimpact (Mobiel & Desktop)
- **Rustige visuele hiërarchie (conform recent UI-redesign):**
  - De wereld-selector komt als compact, rustig blok bovenaan `Save & Sync` (alleen uitgebreid zodra er `>= 1` wereld is; bij 0 saves blijft de lege upload-state super simpel).
  - **Maximaal 1 primaire amber actie** blijft gehandhaafd: bij een live gekoppelde actieve wereld is `Ververs nu` primair; bij een losse upload is `Kies .sav / .zip / .json` primair; de wereld-selector en `+ Wereld toevoegen` gebruiken rustige neutrale knoppen/kaarten.
- **Mobiel (`390×844`):**
  - Wereld-kaarten stapelen verticaal met touch-targets `>= 44×44 px` en een compact `⋯`-menu (Hernoemen / Verwijderen) zodat er geen knoppen-overcrowding of horizontale overflow ontstaat.
- **Desktop (`1440×900` & `1280×768`):**
  - 2-koloms kaartgrid voor de werelden in `Save & Sync` + snelle 1-klik switcher in het hamburger-menu.
- **Lege-, laad- & foutstaten:**
  - Bij het wisselen van wereld: soepele overgang (`Snapshot wisselen...`) vanuit lokale IndexedDB (~10–30 ms).
  - Als een gekoppelde map tijdelijk permissie nodig heeft (na browser-herstart): per profiel zichtbaar met 1-klik `Heractiveer map`, zonder dat de cached snapshot verloren gaat.

---

## 6. Data-, API- & Architectuurimpact
- **Nieuwe types in [palworld.ts](file:///d:/dev/palworld-companion/src/types/palworld.ts):**
  - `WorldProfileMeta`: `{ id, name, worldDirName?, sourceType, fileName, palCount, baseCount, eggCount, lastSyncedAt, lastSaveFileModifiedAt, importedAt, linkedFolderName?, isDemo? }`
  - `WorldProfileConfig`: `{ bases, selectedBaseId, activePens, selectedActivePenId, comfortableZoneIds, selectedPlayerUid, includeGuildPals, excludePartyPals, protectedPalIds, nightMode247, surgery, upgradeGoalProfile, pinnedUpgradeIds, appliedSwapIds, checkedSwapIds }`
- **Opslagstrategie (100% client-side, nul quota-problemen):**
  - Zware `SaveSnapshot`s per wereld in IndexedDB: `palforge:save-snapshot:v2:<profileId>` (nooit in `localStorage`, zodat 5 MB limiet nooit geraakt wordt).
  - `FileSystemDirectoryHandle` per profiel in IndexedDB: `palforge:dir-handle:v2:<profileId>` (plus optioneel gedeelde parent-handle `palforge:parent-dir-handle:v2` + `subDirName` als gebruiker de hele `SaveGames`-map koppelt).
  - `worldProfiles` metadata + `profileConfigsById` in Zustand `persist` (versie `3` met automatische migratie van v2 → v3).
- **Achterwaartse compatibiliteit:**
  - Bestaande `palforge:save-snapshot:v1` + `palforge:linked-dir-handle:v1` + `palforge-config-v1` (v2) worden bij de eerste start automatisch gemigreerd naar het eerste profiel (`default` of op basis van `linkedFolderName`) — 0 dataverlies.

---

## 7. Acceptatiecriteria & Testplan (`ui-ux-reviewer` + Playwright)
1. **Functioneel (unit-tests):**
   - Aanmaken, wisselen, hernoemen en verwijderen van meerdere wereld-profielen.
   - Volledige isolatie check: bases, gepinde Pals, Vrij-beheer eisen, Actieve Pennen, Vangzones en `Surgery`/`24/7` blijven per wereld strikt gescheiden bij heen-en-weer switchen.
   - `LevelMeta.sav` wereldnaam-parser + slimme her-upload matching + v2→v3 migratie.
2. **Playwright E2E (`desktop` 1440×900 & 1280×768 + `mobile` 390×844 + WCAG 2.1 AA `axe-core`):**
   - E2E-flow: 2 werelden aanwezig → base/pen aanpassen in Wereld 1 → switchen naar Wereld 2 → controleren dat Wereld 2 eigen state heeft → terug naar Wereld 1 → state exact intact.
   - Visuele screenshot-inspectie van `Save & Sync` (met 2 werelden) en het hamburger-menu op desktop en mobiel.

---

## 8. Open Beslispunten voor Samen Beoordelen
1. **Hoe koppel je je 2 werelden het liefst?**
   - **Optie A (Aanbevolen):** **Beide ondersteunen** — je kunt óf 1× je bovenliggende `SaveGames`-map koppelen (PALFORGE ontdekt automatisch al je werelden + leest namen uit `LevelMeta.sav`), óf los per wereld een map / `.sav` / `.zip` toevoegen.
   - **Optie B:** Alleen handmatig los per wereld uploaden/koppelen via `+ Wereld toevoegen`.
2. **Snelle wereld-switcher ook in het hamburger-menu?**
   - **Optie A (Aanbevolen):** Ja — hoofdbeheer in `Save & Sync`, plus een compacte 1-klik switcher in het `Menu` zodra je `>= 2` werelden hebt (houdt de topbar rustig, scheelt toch een extra klik tijdens het spelen).
   - **Optie B:** Alleen in het `Save & Sync`-scherm.
3. **Demo-save gedrag bij 2 eigen werelden:**
   - **Optie A (Aanbevolen):** Demo-save wordt een apart herkenbaar profiel zodat hij nooit je echte wereld overschrijft.
   - **Optie B:** Demo-save blijft het huidige actieve slot vervangen.
4. **Aanbevolen V1 Quick Wins uit sectie 4:** Wil je `LevelMeta.sav` wereldnaam-herkenning, slimme her-upload matching, wereldnaam in `.palcomp.json`-export en Feedback Context direct meenemen?
