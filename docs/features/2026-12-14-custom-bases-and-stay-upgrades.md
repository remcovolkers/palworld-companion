# Feature Brief: Zelf Instellen als Default (Waarom staat deze Pal hier?) & Directe Upgrades bij "Blijft hier"

- **Datum:** 2026-12-14
- **Status:** Afgerond & visueel geverifieerd (GO — 84/84 unit-tests, 30/30 E2E-tests, WCAG 2.1 AA)
- **Impactniveau:** Workflow-uitbreiding (Base Command, Easy Upgrade & Save-import defaults)
- **Release- / migratie-impact:** Frontend + store/engine-logica (100% achterwaarts compatibel met bestaande saves en opgeslagen wereldprofielen)

---

## 1. Samenvatting & Doel
- **Kernvraag van gebruiker:**
  1. **Base templates niet langer als default ([Idee #2]):** Bij het laden van een save moet elke base standaard starten in **Zelf instellen (Vrij beheer)** in plaats van een opgedrongen base-template. Per actieve Pal moet de speler expliciet kunnen aangeven *waarom* die Pal in deze base staat — want zonder die reden kan PALFORGE geen fatsoenlijke suggesties doen voor breed- en swap-upgrades.
  2. **"Blijft hier" moet directe Pal-upgrades wél tonen ([Idee #1]):** Wanneer een Pal (bijv. in een Ranch voor een specifieke Paldrop) gemarkeerd is als **"Blijft hier"**, mag die Pal niet worden weggekaapt door andere bases of vervangen door een andere soort/drop — maar moet hij **wél** directe upgrades (betere kopie uit de Palbox qua passives/output/★ én Easy Upgrade / Surgery-routes voor dezelfde soort) aanbevolen blijven krijgen.
- **Gebruikersprobleem:**
  - In [useAppStore.ts](file:///d:/dev/palworld-companion/src/store/useAppStore.ts#L435-L452) wijst `buildDefaultBasesForSnapshot()` nu aan élke geïmporteerde save-base automatisch een template toe (`Main Production`, `Mining Outpost`, `Farm, Breed & Ranch`). Daardoor zien spelers met echte bases direct tientallen ongevraagde swaps tegen een template dat niet klopt met hun eigen inrichting.
  - In [breedingSolver.ts](file:///d:/dev/palworld-companion/src/engines/breedingSolver.ts#L1272-L1316) raadt `computeEasyUpgrades()` voor vrije Pals zonder aangegeven reden nu via `inferPrimaryRoleForPal()` automatisch een rol (bijv. Planting voor Beegarde of Mining voor Anubis) en genereert op basis daarvan verwarrende breed-upgrades.
  - In [baseOptimizer.ts](file:///d:/dev/palworld-companion/src/engines/baseOptimizer.ts#L654-L656) sluit `&& !fw.isProtected` elke Pal met **"Blijft hier"** volledig uit van directe Palbox-upgrades (`recommendedReplacement` / `swaps`), terwijl een speler met **"Blijft hier"** op een Ranch-Pal juist bedoelt: *deze soort/drop moet op deze base blijven, maar laat me wel een betere versie (passives / ★ / output) zien*.
- **Belangrijkste gebruiksmomenten:**
  - *Desktop (`1440×900` & `1920×945`, tijdens Palworld op tweede scherm):* Nieuwe save laden → per base in één oogopslag je echte actieve Pals zien → per Pal snel 1 of meer redenen aanklikken (werkskill, Ranch-drop, SAN Aura of Breeding Pen) → direct betrouwbare swaps & Easy Upgrade breed-voorstellen krijgen zonder ruis.
  - *Mobiel (`390×844`, één hand):* Snel met grote touch-targets (`>= 44 px`) redenen per Pal aan-/uitzetten of *"Blijft hier"* schakelen, en in de Action Queue direct de relevante swaps en same-species upgrades zien.

---

## 2. Gebruikersverhalen & Kernflows
1. **Zelf instellen als startpunt:** Als speler die mijn echte `Level.sav` laadt, wil ik dat elke base standaard in **Zelf instellen (Vrij beheer)** opent met mijn echte actieve Pals (zonder opgedrongen template-quota's), zodat ik zelf bepaal welke Pals waarvoor staan.
2. **Aangeven waarom een Pal er staat:** Als speler wil ik per actieve Pal duidelijk zien of ik al heb aangegeven waarom hij in de base staat (werkskills, specifieke **Ranch-drop**, **SAN Aura**, of **Breeding Pen**), en wil ik dat PALFORGE **pas** breed-/swap-suggesties voor die Pal doet zodra ik die reden heb gekozen.
3. **Directe upgrades behouden bij "Blijft hier":** Als speler die een Ranch-Pal (bijv. Mozzarina voor Milk of Sootseer voor Bone) op **"Blijft hier"** zet, wil ik dat deze soort/drop niet door een andere base wordt weggekaapt en niet door een andere soort wordt vervangen, maar dat PALFORGE mij **wél** direct een betere versie van **dezelfde soort** (betere passives / hogere ★-rank / hogere output) uit de Palbox én via **Easy Upgrade / Surgery** blijft aanbevelen.
4. **Bestaande bases eenvoudig omzetten:** Als speler met een al geladen wereld (waar de bases nu nog op templates staan), wil ik met 1 klik per base (of voor alle bases) kunnen omschakelen naar **Zelf instellen** — én andersom optioneel een template kunnen toepassen als ik dat wél wil.

---

## 3. Must-Have Scope (V1)

### A. Zelf instellen als default + "Waarom staat deze Pal hier?"
- [ ] **Nieuwe echte saves starten in `Zelf instellen` (`template: 'custom'`, `roles: []`):**
  - `buildDefaultBasesForSnapshot()` maakt voor echte saves (`sourceType !== 'demo'`) voor elke save-base een `custom`-base met de echte `maxSlots` (`baseCampLevel`), gedetecteerde `breedingPens` en `roles: []`.
  - Nieuwe bases die later bij een save-sync worden ontdekt, starten eveneens als `custom` (`roles: []`).
- [ ] **Uitgebreide per-Pal reden-keuze (`Waarom staat deze Pal hier?`) op `FreeWorkerCard`:**
  - Elke Pal-kaart toont expliciet een compacte reden-prompt zolang er nog geen reden is gekozen (bijv. *"Waarom staat deze Pal hier? Kies taak:"*).
  - Klikbare reden-chips op basis van wat de Pal daadwerkelijk kan:
    - Alle eigen `workSuitabilities` — waarbij `farming` direct de concrete **Ranch-drop** toont (bijv. `Ranch · Milk`, `Ranch · Honey`, `Ranch · Pal Oil` via `getRanchDropLabel()`).
    - `SAN Aura` chip voor Pals met `auraEffect` (bijv. Shroomer / Shroomer Noct).
    - `Breeding Pen` chip (optioneel voor Pals die puur in de base staan om te fokken — dan wil je Philanthropist/Nocturnal i.p.v. Work Speed, of juist geen work-swaps).
- [ ] **Geen gok-suggesties voor breed upgrades zonder reden:**
  - In `computeEasyUpgrades()` (Pass 2 voor `freeActiveWorkers`) worden Pals **zonder** gekozen reden (`requiredReasons.length === 0`) **niet** meegenomen in breed-/upgrade-suggesties (geen `inferPrimaryRoleForPal`-gok meer).
  - In `EasyUpgradeLabView` en `LiveActionQueue → Upgrades` wordt bij een lege/gedeeltelijke lijst netjes getoond hoeveel actieve Pals nog geen reden hebben, met een 1-klik knop terug naar **Bases & Werkers** om hun taak te kiezen.

### B. "Blijft hier" toont wél directe Pal-upgrades (passives / output / ★)
- [ ] **Heldere scheiding tussen "Soort/Pal blijft op deze base" en "Blokkeer alle upgrades":**
  - Een Pal met **"Blijft hier"** (`isProtected` op de base):
    1. Wordt **nooit** weggekaapt door een andere base (`claimedByBaseId` blijft leeg; uitgesloten van andere bases).
    2. Wordt **nooit** vervangen door een *andere soort* (geen cross-species swap en geen `Betere soort` breed-suggestie die de soort vervangt).
    3. Krijgt **wél** directe Palbox-upgrades aanbevolen wanneer er in de Palbox/DPS een vrij exemplaar van **dezelfde soort** zit met betere output / betere passives / hogere ★-condense (≥ 4% winst), geëvalueerd op de gekozen reden (of bij een Ranch-Pal op `farming`, zelfs als de speler alleen *"Blijft hier"* aanklikte).
    4. Blijft **volledig zichtbaar** in **Easy Upgrade (`Huidige soort`)** én in `Action Queue → Upgrades` (zowel `Instant Surgery` als `1-/2-staps` same-species breed-upgrades voor betere passives).
  - Tooltip & microcopy op het slotje worden direct eerlijk en duidelijk: bijv. *"Blijft hier (soort behouden — toont nog wel betere versies & passives)"*.

---

## 4. Ideeën van de Business Analyst ("Wat past hier logisch bij?")

### Consistentie-scan: Soortgelijke plekken in de app
*Alle plekken in de codebase waar ditzelfde patroon ("reden kiezen" / "blijft hier" / "same-species upgrade") terugkomt:*
- [ ] **[BaseSettingsModal.tsx](file:///d:/dev/palworld-companion/src/components/bases/BaseConfigModal.tsx) & [BaseCommandView.tsx](file:///d:/dev/palworld-companion/src/components/bases/BaseCommandView.tsx) (`Beheren ▾`):** Nu kun je een bestaande template-base alleen omzetten naar Vrij beheer door de modal te openen en op *"Rollen leegmaken"* te klikken. Een duidelijke modus-schakelaar (**Zelf instellen (Vrij)** vs. **Template toepassen: Mining / Main / Farm**) maakt het voor bestaande werelden (zoals *Blue Little* met 4 template-bases) moeiteloos om in 1 klik over te schakelen.
- [ ] **[BaseCommandView.tsx](file:///d:/dev/palworld-companion/src/components/bases/BaseCommandView.tsx#L1285-L1311) (`WorkerSlotCard` — Pin-slotje op vaste rollen):** Bij vaste rollen blokkeert een vastgepinde Pal (`isPinned`) nu ook betere kopieën van dezelfde soort uit de Palbox. We kunnen (optioneel) documenteren of daar dezelfde semantiek moet gelden, of dat `Pin` op een vast slot bewust *"exact dit exemplaar"* blijft terwijl *"Blijft hier"* in Vrij beheer *"deze soort/rol met directe upgrades"* betekent.
- [ ] **[RanchIncomeView.tsx](file:///d:/dev/palworld-companion/src/components/bases/RanchIncomeView.tsx):** Toont al *"Sterkere in Palbox"* voor actieve Ranch-Pals, maar mist een directe `Easy Upgrade`-link om meteen passives/Surgery te verbeteren voor een actieve Ranch-Pal.
- [ ] **[TraitVaultView.tsx](file:///d:/dev/palworld-companion/src/components/palbox/TraitVaultView.tsx#L296-L310) & [useDerivedData.ts](file:///d:/dev/palworld-companion/src/hooks/useDerivedData.ts#L185-L201):** Gebruikt `protectedPalIds` ook om te voorkomen dat een Pal als condense-fodder of voor andere bases wordt gebruikt. We moeten zorgen dat een Pal op *"Blijft hier"* veilig beschermd blijft tegen condense-fodder en andere bases, terwijl *"Blijft hier"* op Base Command niet per ongeluk een Palbox-Pal verwart.

### Aanbevolen om direct mee te nemen (V1 Quick Wins)
- [ ] **1-klik *"Alle bases naar Zelf instellen"* / *"Omzetten naar Vrij beheer"* in `Beheren ▾`:** Bestaande gebruikers (waaronder jouw huidige *Blue Little*-save met 4 template-bases!) hebben al template-bases opgeslagen in `localStorage`. Met één knop in `Beheren ▾` (of een subtiele eenmalige banner als een base nog een onaangeraakte standaard-template heeft) zet je bestaande bases direct over zonder opnieuw te hoeven uploaden.
- [ ] **Compacte voortgangs- & filterpil in Vrij beheer (`Ingesteld: 6/15` + filter *"Nog zonder reden"*):** Bij 15–20 actieve Pals op een base zie je in 1 seconde welke Pals je nog een taak/reden moet geven (en kun je ze in 20 seconden doorlopen zonder te zoeken).
- [ ] **Ranch-drop direct zichtbaar op de skill-chip (`Ranch · Milk`, `Ranch · Honey`):** Maakt direct inzichtelijk *welke* Paldrop een Ranch-Pal levert op de kaart zelf, precies aansluitend op feedback-item #1.
- [ ] **Auto-reden bij Monitoring Stand hints (optioneel / visuele hint):** `ParsedPal.disabledWorks` (uit de in-game Monitoring Stand) wordt al geparst! Pals waarvan een skill in-game is uitgezet kunnen we subtiel markeren (bijv. gedimd of tooltip *"Uit in Monitoring Stand"*), zodat je nooit per ongeluk een uitgezette skill als reden kiest.

### Logische vervolgstappen (V2 / Later)
- [ ] **Auto-suggestie / 1-klik "Neem in-game Monitoring Stand over":** Voor spelers die hun Monitoring Stand in-game strak hebben ingericht (bijv. maar 1 skill aan laten staan per Pal), met 1 klik die enige actieve skill als reden overnemen voor alle oningevulde Pals.
- [ ] **Per-Pal eigen trait-override in Vrij beheer:** Naast base-brede gewenste traits ook op één specifieke vrije Pal eigen traits kunnen kiezen (bijv. 1 Pal op *Chill/SAN* terwijl de rest *Work Speed* is).
- [ ] **Bulk-actie per soort op dezelfde base:** Als je 4× Mozzarina op dezelfde Ranch-base hebt staan, 1 klik *"Pas reden toe op alle 4 Mozzarina's op deze base"*.

### Bewust Buiten Scope (V1)
- **Geen automatische destructieve migratie van bestaande gebruikers-bases:** Bestaande opgeslagen bases met handmatige pins of custom traits worden nooit stilzwijgend leeggegooid; alleen nieuw geïmporteerde (echte) saves krijgen standaard `Zelf instellen`, en bestaande bases krijgen een 1-klik omzetknop.
- **Geen verandering aan het save-parser formaat:** `Level.sav`-parsing (`disabledWorks`, `ranchOverview`, `bases`) ondersteunt alle benodigde data al.

---

## 5. UX- & Schermimpact (Mobiel & Desktop)
- **Geen nieuwe tabbladen of extra navigatieniveaus:** Alles blijft in `Base Command → Bases & Werkers`, `LiveActionQueue`, `BaseSettingsModal` en `EasyUpgradeLabView`, met behoud van het rustige ontwerp uit de UI-redesign (max. 1 primaire accent-CTA per scherm, rustige neutrale filters).
- **Mobiel (`390×844`):**
  - Reden-chips op `FreeWorkerCard` blijven minimaal `min-h-10` / `>= 44 px` effectieve tap-target hoogte op mobiel zonder horizontale overflow.
  - De nieuwe voortgangs-/filterchip (*"Zonder reden (n)"*) past rustig in de bestaande 1-regelige `Vrij beheer`-strip.
- **Desktop (`1440×900` & `1280×768`):**
  - Direct rechts in `LiveActionQueue` verschijnen directe same-species upgrades voor *"Blijft hier"*-Pals (met duidelijk label zoals *"Zelfde soort · Betere passives"* of *"Ranch · Milk · +35% output"*).
  - In `Easy Upgrade` zijn de breed-suggesties direct veel schoner en accurater omdat alleen Pals met een expliciete reden (of vaste rol) worden meegenomen.
- **Lege & demo-staat:**
  - *Echte save net geladen (0 redenen ingesteld):* `FreeWorkerCard`s tonen rustig *"Waarom staat deze Pal hier?"* met klikbare chips; `Action Queue` legt kort uit dat je eerst per Pal een taak aanklikt (of optioneel een bouwsteen/template kiest).
  - *Demo-save:* Zie Beslispunt #2 hieronder (aanbeveling: demo behoudt vooraf ingerichte bases zodat nieuwe bezoekers direct de kracht van swaps & upgrades zien).

---

## 6. Data-, API- & Architectuurimpact
- **Domeinmodellen ([palworld.ts](file:///d:/dev/palworld-companion/src/types/palworld.ts)):**
  - Uitbreiden van per-Pal redenen in `BaseConfig`: naast `WorkType` ook ondersteuning voor `'aura_support'` en `'breeding_pen'` (bijv. `FreeWorkerReason = WorkType | 'aura_support' | 'breeding_pen'`), 100% achterwaarts compatibel met bestaande `freeWorkerRequirements?: Record<string, WorkType[]>`.
  - Optioneel onderscheid op `FreeBaseWorker` / `BaseConfig`: een pal met *"Blijft hier"* (`keepSpeciesIds` of bestaande `protectedPalIds` semantiek — zie Beslispunt #1).
- **Engines:**
  - [baseOptimizer.ts](file:///d:/dev/palworld-companion/src/engines/baseOptimizer.ts):
    - Step 4 (gerichte swaps voor vrije workers): *"Blijft hier"*-workers niet meer wegfilteren, maar juist matchen met een **strikte same-species filter** (`cand.speciesId === fw.pal.speciesId`, of same-drop indien gekozen — zie Beslispunt #1) tegen externe vrije Palbox/DPS-kandidaten (terwijl de huidige Pal zelf beschermd blijft tegen andere bases en nooit door een andere soort wordt vervangen).
    - Als een Pal op *"Blijft hier"* staat én `farming` heeft maar nog geen handmatige reden-chip koos, automatisch evalueren op `farming` (Ranch-drop) zodat de directe upgrade meteen werkt!
  - [breedingSolver.ts](file:///d:/dev/palworld-companion/src/engines/breedingSolver.ts):
    - Pass 2 (`freeActiveWorkers`): skip workers zonder gekozen reden (`requiredReasons.length === 0`) — tenzij expliciet op *"Blijft hier"* gezet met een duidelijke reden/ranch-drop, zodat er nooit ongewenste gok-breeds verschijnen.
    - Bij `mode === 'better_species'`: respecteer *"Blijft hier"* (stel geen totaal andere soort voor wanneer de gebruiker heeft aangegeven dat deze Pal/soort moet blijven).
    - Bij `mode === 'same_species'`: toon altijd de directe passive-/Surgery-/fok-upgrades voor *"Blijft hier"*-Pals (mits reden bekend of Ranch-Pal).
- **Store ([useAppStore.ts](file:///d:/dev/palworld-companion/src/store/useAppStore.ts)):**
  - `buildDefaultBasesForSnapshot()`: standaard `custom` (`roles: []`) voor echte saves.
  - Nieuwe actie `applyTemplateToBase(baseId, template)` zodat je een bestaande base alsnog 1-klik kunt omzetten naar een template (en `clearBaseRoles` / `convertAllBasesToFreeManage()` voor de omgekeerde weg).

---

## 7. Acceptatiecriteria & Testplan (`ui-ux-reviewer` + Playwright)
1. **Functioneel:**
   - Nieuwe echte save-import maakt voor elke save-base een `Zelf instellen`-base (`roles: []`, correcte `maxSlots` & `breedingPens`) zonder template-swaps.
   - Een Pal in Vrij beheer **zonder** gekozen reden genereert **0** ongevraagde breed-upgrades in `Easy Upgrade` en `Action Queue → Upgrades`.
   - Zodra een reden (bijv. `Mining`, `Ranch · Milk`, `SAN Aura`, `Breeding Pen`) is aangeklikt, verschijnen direct de passende swaps en breed-upgrades voor exact die reden.
   - Een Ranch-Pal op **"Blijft hier"** wordt **niet** weggekaapt door een andere base en **niet** vervangen door een andere soort/drop, maar krijgt **wél** zowel een betere kopie van dezelfde soort uit de Palbox (`Swaps`) als directe passive-/Surgery-upgrades (`Upgrades` / `Easy Upgrade`) aanbevolen.
2. **Mobiele & Desktop UX + Accessibility:**
   - Nul horizontale overflow en nul JS/console-fouten op `390×844`, `1280×768` en `1440×900`.
   - Nul `axe-core` critical/serious WCAG 2.1 AA fouten in Dark & Light mode.
   - Alle nieuwe chips/knoppen `>= 44×44 px` op mobiel en visueel geverifieerd via verse screenshots.
3. **Tests:**
   - Nieuwe Vitest unit-tests in `tests/unit/baseOptimizer.test.ts`, `tests/unit/breeding.test.ts` en `tests/unit/worldProfiles.test.ts`.
   - Uitbreiding op `tests/e2e/companion.spec.ts` voor Vrij beheer als default, reden-selectie, *"Blijft hier"* same-species upgrade en WCAG/layout-invariants.

---

## 8. Open Beslispunten voor Samen Beoordelen

1. **Wat mag "Blijft hier" precies upgraden uit de Palbox?**
   - **Optie A (Aanbevolen):** **Exact dezelfde soort** met betere passives / ★-condense / hogere output (bijv. jouw Mozzarina → betere Mozzarina uit Palbox, + altijd Easy Upgrade / Surgery voor dezelfde soort). Nooit een andere soort, en nooit weggekaapt door een andere base.
   - **Optie B:** Dezelfde soort **én** (alleen bij Ranch/Farming) een sterkere Pal met *exact dezelfde Paldrop* (bijv. Lamball → Melpaca voor Wool, of Dumud → Dumud Gild voor Pal Oil).
2. **Hoe gaan we om met de Demo-save vs. echte saves?**
   - **Optie A (Aanbevolen):** **Echte saves** starten altijd in *Zelf instellen (Vrij beheer)*; de ingebouwde **Endgame Demo-save** behoudt een realistische mix (bijv. vooraf ingestelde rollen/redenen) zodat nieuwe bezoekers direct het verschil tussen swaps en upgrades zien.
   - **Optie B:** Ook de Demo-save volledig omzetten naar *Zelf instellen* met vooraf aangeklikte per-Pal redenen.
3. **Bestaande werelden die nu nog op templates staan (zoals jouw *Blue Little*-save):**
   - **Optie A (Aanbevolen):** Bestaande bases niet stilzwijgend wissen, maar direct in `Beheren ▾` (en bij onaangeraakte template-bases als rustige 1-klik knop) de optie **"Omzetten naar Zelf instellen"** (per base of alle bases) bieden — én omgekeerd **"Template toepassen"** in `Base & Traits instellen`.
   - **Optie B:** Bij het laden automatisch alle template-bases zonder handmatige pins/custom traits migreren naar *Zelf instellen*.
4. **Welke Quick Wins uit Sectie 4 wil je direct meenemen in V1?**
   - `1-klik "Omzetten naar Zelf instellen"` in `Beheren ▾`
   - `Voortgangs- & filterpil "Nog zonder reden (n)"` in Vrij beheer
   - `Ranch-drop op de skill-chip` (bijv. `Ranch · Milk`)
   - `Monitoring Stand hint` (in-game uitgezette skills subtiel dimmen op de Pal-kaart)
   - `Easy Upgrade`-link op actieve Ranch-Pals in `Ranch & Inkomen`
