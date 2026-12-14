# Feature Brief: Rustigere UI, Visuele Hiërarchie & Progressive Disclosure (PALFORGE)

- **Datum:** 2026-12-13
- **Status:** Afgerond & visueel geverifieerd (GO — Slag 1 + Slag 2 voltooid)
- **Impactniveau:** App-brede UI/UX-opschoning (Shell + alle 10 schermen/sub-views)
- **Release- / migratie-impact:** Alleen frontend UI & layout (0 wijzigingen aan save-parser, reken-engines of opgeslagen gebruikersdata)

---

## 1. Samenvatting & Doel
- **Kernvraag van gebruiker:** De huidige UI van PALFORGE rustiger, overzichtelijker en beter scanbaar maken volgens drie vaste ontwerpprincipes: **maximaal 1 primaire actie per scherm**, **duidelijke visuele hiërarchie** en **progressive disclosure voor details** — met als harde voorwaarde dat **100% van de bestaande functionaliteit behouden blijft**.
- **Gebruikersprobleem:** Door de snelle groei van features (`Base Command`, `Ranch`, `Mounts`, `Breeding Suite`, `Eieren`, `Trait Vault`, `Save & Sync`, `Feedback Hub`) zijn er vier vormen van visuele drukte ontstaan:
  1. **Dubbele controls op meerdere plekken:** `Surgery ON/OFF` staat op 3–4 plekken tegelijk; `Ververs save` op 5 plekken; status-controls in `Feedback Hub` staan 3× per item; het `Vervang door`-swapblok staat zowel op elke worker-kaart als in de `Live Action Queue`.
  2. **Dubbele koppen & dubbele KPI-rijen:** Schermen met sub-tabs tonen eerst een hoofdheader + sub-tabs + nóg een volledige intro-kaart + 4 KPI-kaarten + filter-pills die exact dezelfde aantallen herhalen. Op mobiel (`390×844`) verdwijnt hierdoor de werkelijke inhoud volledig onder de fold.
  3. **Accentkleur-inflatie:** De amber accentkleur (`--sem-accent`) wordt tegelijk gebruikt voor primaire CTA's, actieve sub-tabs, actieve filters, modus-toggles en selecties — waardoor het oog nergens direct de hoofdactie vindt.
  4. **Badge- en pill-inflatie op kaarten:** Kaarten in `Trait Vault` en `Base Command` tonen tot 12+ losse badges, coördinaten, formules en knoppen tegelijk.
- **Belangrijkste gebruiksmomenten:**
  - *Desktop (`1440×900` & `1280×768`, op tweede scherm tijdens Palworld):* In 2 seconden zien wat de ene belangrijkste actie is (swaps uitvoeren, eieren ophalen, pen checken, Pal vinden) zonder langs 3 balken met gekleurde knoppen te hoeven scannen.
  - *Mobiel (`390×844`, tijdens Palbox-swaps op de bank):* De daadwerkelijke worker-, ranch-, eier- en Palbox-kaarten moeten direct boven de vouw zichtbaar zijn, zonder gestapelde zwevende balken bovenop de onderste navigatiebalk.

---

## 2. Gebruikersverhalen & Kernflows
1. **Rustige globale navigatie:** Als gebruiker wil ik dat de topbalk alleen toont wat op élk scherm relevant is, en dat wereldregels (`24/7`, `Surgery`, `Implants`) op één vaste plek leven in plaats van herhaald te worden over 4 schermen.
2. **Direct de inhoud zien (ook op mobiel):** Als gebruiker wil ik bij het openen van `Ranch & Inkomen`, `Eieren`, `Mounts` of `Actieve Pennen` direct de kaarten en acties zien zonder eerst langs dubbele headers, uitlegparagrafen en dubbele KPI-rijen te scrollen.
3. **Eén duidelijke hoofdactie per scherm:** Als gebruiker wil ik direct aan de enige accentkleur-knop zien wat de primaire vervolgstap is (bijv. *Markeer swaps als uitgevoerd*, *Zet in Pen*, *Door naar Stap 2*, *Ververs nu*, *Copy to prompt*), terwijl tabs en filters rustig neutraal blijven.
4. **Details op afroep (Progressive Disclosure):** Als gebruiker wil ik geavanceerde details (zoals volledige output-formules, exacte IV-uitsplitsing `HP/ATK/DEF`, condensen/fodder-aantallen, wilde eier-vindplaatsen, alle 18 passive-chips in Actieve Pennen en save-map paden) pas uitklappen wanneer ik ze nodig heb — zonder dat ze verdwijnen.

---

## 3. Must-Have Scope (V1) — App-brede Principes & Gefaseerde Checklist

### App-brede ontwerpprincipes (gelden voor elk scherm)
- [ ] **Accent-discipline:** `--sem-accent` (amber) wordt **uitsluitend** gebruikt voor de 1 primaire actieknop per scherm (en subtiele focus/active-indicator in mobiele bottom-nav). Alle tabs, sub-tabs, modus-switchers en filter-pills krijgen een rustige, contrastrijke neutrale actieve stijl (verhoogde oppervlaktekleur + heldere rand + primaire tekst).
- [ ] **Eén paginakop per scherm:** Verwijder dubbele headers en statische eyebrow-/uitlegkaarten onder sub-tabs (`Ranch`, `Mounts`, `Easy Upgrade`, `Breeding Explorer`, `Actieve Pennen`). Contextuele uitleg blijft 1 klik weg via een discreet `?`-icoon dat de bijbehorende sectie in `UserGuideModal` opent.
- [ ] **Gecombineerde Metric-Filterstrip:** Voeg losse KPI-kaarten en daaronder herhaalde filter-pills samen tot één klikbare metric-strip op `Ranch & Inkomen`, `Eieren`, `Trait Vault` en `Feedback Hub`.
- [ ] **Single Source of Truth voor globale acties:**
  - `24/7 Server Nacht` + `Pal Surgery Table` (+ permanente implants) naar één globale **`Wereldregels`-popover** in de header (met subtiele statusindicator alleen als iets afwijkt of op schermen waar het rekeninvloed heeft) + bereikbaar op `Save & Sync`. Verwijder de dubbele `Surgery`-knoppen in `LiveActionQueue` (desktop + mobiel) en `EasyUpgradeLabView`.
  - `Ververs save` alleen nog in de **globale header** (en op `Save & Sync` zelf). Verwijder de dubbele groene `Ververs save`-knoppen uit `RanchIncomeView`, `EggsView` en `ActivePensView`.

### Fasering per schermgroep (aanvinken wat mee gaat in V1)

#### Fase 1 — Globale Shell & Onboarding
- [x] **Globale Header ([AppShell.tsx](file:///d:/dev/palworld-companion/src/components/layout/AppShell.tsx)):** Versimpel rechterzijde tot: 1-klik `Ververs` (alleen indien gekoppeld), `Wereldregels`-popover (`24/7`, `Surgery`, `Implants`, `Guild/Party`), en `Menu` (`Handleiding`, `Feedback Hub`, `Feedback geven`, `Thema`). Behoud sneltoetsen `?` en `F`.
- [x] **Onboarding ([App.tsx](file:///d:/dev/palworld-companion/src/App.tsx)):** Eén primaire actie (`Laad je Level.sav / World-map` in directe dropzone) + bescheiden secundaire knop/link (`Start met Endgame Demo-Save`). Verwijder de losse versienummer-badge en maak de 3 feature-kaarten compacter.

#### Fase 2 — Base Command Suite (`Bases`, `Ranch`, `Mounts`)
- [x] **Bases & Werkers ([BaseCommandView.tsx](file:///d:/dev/palworld-companion/src/components/bases/BaseCommandView.tsx) & [LiveActionQueue.tsx](file:///d:/dev/palworld-companion/src/components/bases/LiveActionQueue.tsx)):**
  - Eén bovenbalk met sub-tabs links en één `Beheren ▾`-knop rechts (`Base & Traits`, `+ Base Template`, `Prioriteit wijzigen`) — weg met losse `↑`/`↓` pijlen op elke base-kaart en losse `Traits & Slots ✎`-knoppen op elke rol-sectie.
  - Compactere base-kaarten (op mobiel horizontale strip i.p.v. 3 hoge gestapelde kaarten zodat workers boven de fold komen).
  - Verwijder het dubbele volledige `Vervang door`-paneel uit `WorkerSlotCard` / `FreeWorkerCard`; vervang door een compacte klikbare statuschip (`Swap → Astegon · +330%`) die het item in de `Live Action Queue` focust/opent.
  - Verberg de lange output-formule (`Basis 7+★4 · +223% WS (incl. +48% Souls)`) achter een compacte chip met uitklap/tooltip (`+223% WS ⓘ`).
  - `Easy Upgrade` op kaarten als rustige ghost-actie (alleen `Markeer swaps als uitgevoerd` in de Action Queue krijgt de primaire accentkleur).
  - Mobiel: vervang de vaste zwevende balk bovenop de bottom-nav door een compacte ingebedde `Action Queue`-actiebalk direct onder de base-selector.
- [x] **Ranch & Inkomen ([RanchIncomeView.tsx](file:///d:/dev/palworld-companion/src/components/bases/RanchIncomeView.tsx)):**
  - Verwijder dubbele header, badge `Alle 18 v1.0.5 Ranch-items`, losse `Ververs`-knop en de 4 losse KPI-kaarten.
  - 1 compacte statusbalk (`Essentieel 4/11 · Ranch-slots 5/16`) met uitklapper `Ranches per base ▾` (standaard alleen bases mét Ranch benadrukken, overige op verzoek).
  - 1 klikbare filterstrip (`Niet actief` / `Actief` / `Upgradebaar` / `Alles`) + toggle `Alleen essentieel` + zoekbalk.
  - Progressive disclosure per kaart: toon standaard status, voorraad (opvallend bij *laag*), actieve/Palbox-Pal (`CoordPill`) en `Monitoring Stand`-alert; verberg overige kandidaten en 1-/2-staps foktekst achter `Fok-opties & alternatieven ▾`.
- [x] **Mounts ([MountsView.tsx](file:///d:/dev/palworld-companion/src/components/bases/MountsView.tsx)):**
  - Verwijder de intro-hero-kaart.
  - Per kolom: `#1` als uitgelichte aanbevolen mount-kaart, `#2–#5` als strakke compacte rijen; `Cruise`, `Stamina`, `Tech Lv` en redactie-notitie compact/op afroep; `Snellere upgrades` rustig gescheiden onderaan met duidelijke `Recept`-actie.

#### Fase 3 — Breeding Suite (`Easy Upgrade`, `Explorer`, `Actieve Pennen`)
- [x] **Easy Upgrade ([EasyUpgradeLabView.tsx](file:///d:/dev/palworld-companion/src/components/breeding/EasyUpgradeLabView.tsx)):**
  - Verwijder dubbele header en dubbele `Pal Surgery Table`-knop.
  - 1 slanke toolbar: Modus-switcher (`Huidige soort` / `Betere soort`) neutraal + knop `Filters & Opties` (popover/drawer voor `Haalbaar Nu / Endgame BiS`, `Base`, `Vangzones`, `Implants`, `Favorieten`) + actieve filterchips.
  - Verplaats de `Bookmark`-knop van elke lijstrij naar de Inspector-header en maak favorieten echt filterbaar.
  - Inspector: `Zet in Pen` als de 1 primaire amber actie; compacter diff-overzicht (`Nu → Doel`, ongewijzigde skills en ruwe score `6.0 → 19.1` achter subtiele uitklap/details).
- [x] **Breeding Explorer ([BreedingExplorerView.tsx](file:///d:/dev/palworld-companion/src/components/breeding/BreedingExplorerView.tsx)):**
  - Vervang de twee losse velden (`Filter...` + `<select>`) door **één doorzoekbare Pal-combobox** met de 8 `Snelkeuze`-Pals als directe suggesties.
  - Neutrale modus-switcher (`Doel-Pal` / `A + B` / `1 ouder`) en neutrale filtertabs (`Met mijn Pals` / `Alle recepten` / `2-staps`), zodat `Zet in Pen` visueel de enige primaire actie is.
  - `PalSpotlightCard` standaard compact op 1–2 regels (Avatar, naam, bezit, eieren); `Werkskills, Ranch-drop, Wilde eieren & Sanctuaries` achter een uitklapper `Pal-details & vindplaatsen ▾`.
- [x] **Actieve Pennen ([ActivePensView.tsx](file:///d:/dev/palworld-companion/src/components/breeding/ActivePensView.tsx)):**
  - Verwijder dubbele header, dubbele `Ververs`-knop en dubbele Cakes-tellers.
  - Plaats **Recept + Voortgang + Live Hatch Verificatie** bovenaan (hoofdtaak tijdens spelen).
  - Klap het hele blok `Doel instellen` (Condense-presets `1–116`, geslacht, 18 passive-chips) standaard in tot een 1-regelige samenvatting (`Doel: 20 (2★) · Elk geslacht · 0 passives` + knop `Doel aanpassen ▾`).
  - `Door naar Stap 2` is de 1 primaire amber actie zodra Stap 1 klaar is; oudere niet-matchende Pals standaard ingeklapt (`Toon oudere Pals`).

#### Fase 4 — Eieren, Trait Vault, Save & Sync en Feedback Hub
- [x] **Eieren ([EggsView.tsx](file:///d:/dev/palworld-companion/src/components/eggs/EggsView.tsx)):**
  - Verwijder uitleg-hero, `Ververs`-knop en de 4 losse KPI-kaarten; vervang door 1 klikbare Metric-Filterstrip (`Alles 38` · `Pen 22` · `Incubator 10/16` · `Kisten 5` · `Tas 1`) + `Per Pal / Per Plek` + zoekbalk.
  - `Wilde gevonden eieren` als inklapbare sectie onderaan; `100% spoiler-vrij` als 1-regelige voetnoot met `?`-link.
- [x] **Trait Vault ([TraitVaultView.tsx](file:///d:/dev/palworld-companion/src/components/palbox/TraitVaultView.tsx)):**
  - Verwijder de losse `Trait Donor Radar`-banner (aantal staat al op de `Trait Donors (n)` filtertab).
  - Beperk de standaard Pal-kaart tot max. 3 rustige lagen: (1) Avatar, Naam, `★`, `CoordPill`, `Lock/Shield`; (2) `Donor`-waarschuwing (indien actief) + compacte `IV 94` + top-1 werkskill; (3) Passives.
  - Klikken op een Pal opent een **Pal-Detail Drawer** (of uitklap) met: volledige IV's (`HP/ATK/DEF`), `Lv.`, elementen, alle werkskills, actieve/geplande base, eier-aantal (met link naar Eieren) en veilige `fodder`-telling.
- [x] **Save & Sync ([SaveSyncView.tsx](file:///d:/dev/palworld-companion/src/components/upload/SaveSyncView.tsx)):**
  - 1 primaire actie: `Save laden / World-map koppelen` (wanneer leeg) óf `Ververs nu` (wanneer live gekoppeld). `Hele World-map kiezen` en `Demo-Save` als rustige secundaire knoppen.
  - `Waar vind ik mijn Palworld save-bestanden?` (3 paden) standaard ingeklapt zodra er al een save geladen is.
  - Globale rekenregels (`24/7`, `Surgery`, `Implants`) ook netjes gegroepeerd bij `Speler, Guild & Regels`.
- [x] **Feedback Hub ([FeedbackHubView.tsx](file:///d:/dev/palworld-companion/src/components/feedback/FeedbackHubView.tsx)):**
  - Verwijder de 3 losse KPI-kaarten; houd 1 subtiele voortgangslijn + klikbare status-filterstrip (`Alle · Open · Bezig · Afgerond`).
  - `Copy to prompt (n)` als primaire amber actie wanneer er open items zijn (en `Nieuwe feedback` als primaire actie wanneer de lijst leeg is).
  - Verwijder dubbele status-controls per kaart (alleen 1-klik status-checkbox + klikbare status-chip; geen extra `<select>` dropdown); bundel `Bewerken`, `GitHub Issue` en `Verwijderen` in een compact `⋯`-menu zodat naast de status alleen `Prompt` direct op de voorgrond staat.

---

## 4. Ideeën van de Business Analyst ("Wat past hier logisch bij?")

### Consistentie-scan: Soortgelijke patronen in de hele app
*Alle plekken waar hetzelfde UI-patroon terugkomt en we 1 herbruikbaar basiscomponent moeten invoeren om blijvend rust te garanderen:*
- [x] **Herbruikbare `MetricFilterBar`:** Vervangt de dubbele KPI + filter-rijen op **4 schermen tegelijk**: `RanchIncomeView`, `EggsView`, `TraitVaultView` en `FeedbackHubView`.
- [x] **Herbruikbare `SearchablePalCombobox`:** Vervangt het dubbele `Filter...` + `<select>` patroon op alle 3 modi in `BreedingExplorerView` (en maakt toekomstige Pal-selecties in modals ook direct consistent).
- [x] **Herbruikbare `CardOverflowMenu` (`⋯`) & `DisclosureRow`:** Biedt één herkenbaar progressive-disclosure patroon op `BaseCommandView` (`Beheren ▾`), `RanchIncomeView` (`Fok-opties ▾`), `ActivePensView` (`Doel aanpassen ▾`), `TraitVaultView` (Pal-detail drawer), `SaveSyncView` (`Save-paden ▾`) en `FeedbackHubView` (`⋯`-actiemenu).
- [x] **Contextuele `?`-knop per scherm:** Vervangt de 2-regelige uitlegteksten door een subtiel `?`-icoon naast elke paginatitel dat `UserGuideModal` direct opent op het juiste hoofdstuk (`initialSection` bestaat al in [UserGuideModal.tsx](file:///d:/dev/palworld-companion/src/components/guide/UserGuideModal.tsx#L31), maar wordt nu nog nergens gebruikt!).

### Aanbevolen om direct mee te nemen (V1 Quick Wins)
- [x] **Contextuele Handleiding-koppeling (`initialSection` activeren):** Omdat `UserGuideModal` de prop `initialSection` al ondersteunt, kost een discreet `?`-icoon per view minimale code terwijl het direct alle uitlegparagrafen veilig vervangt.
- [x] **Bookmark / Favorieten écht bruikbaar maken in `Easy Upgrade`:** De bestaande `pinnedUpgradeIds`-store bewaart nu favorieten zonder filter of sortering. Door dit in de `Filters & Opties`-popover als toggle *"Alleen favorieten (n)"* op te nemen (en de knop naar de Inspector te verplaatsen), wordt een bestaande functie daadwerkelijk waardevol én verdwijnt er een losse knop op elke lijstrij.
- [x] **Klikbare `Swap →`-chip op `WorkerSlotCard` scrolt & markeert in `Live Action Queue`:** Op desktop licht de bijbehorende swap-kaart kort op in de zijbalk (of wordt direct aangevinkt); op mobiel opent direct de Action Queue drawer bij die swap. Zo voelt het verwijderen van het dubbele swap-blok sneller in plaats van als een stap terug.

### Logische vervolgstappen (V2 / Later)
- [ ] **Compacte lijst-/tabelweergave toggle in `Trait Vault` & `Ranch`:** Voor power-users op brede desktopschermen (`>= 1440px`) een optionele *Compacte rijen*-stand naast de kaarten.
- [ ] **Opgeslagen filter-voorkeuren per scherm:** Onthouden of je in `Ranch` standaard op *Niet actief* kijkt of in `Eieren` liever *Per Plek* ziet.
- [ ] **Command Palette (`Ctrl+K`):** Eén universeel zoekvenster over Pals, bases, recepten, eieren en acties (bouwt mooi voort op de bestaande `?`, `F` en `/` sneltoetsen).

### Bewust Buiten Scope (V1)
- **Geen wijzigingen aan de 5 hoofd-tabs of domein-engines:** De informatiearchitectuur (`Base Command`, `Breeding`, `Eieren`, `Trait Vault`, `Save & Sync`) blijft herkenbaar; de winst zit in visuele rust, hiërarchie en progressive disclosure.
- **Geen verandering van visuele identiteit / thema-kleuren:** We behouden het bestaande PALFORGE Dark & Light kleurenpalet en typografie, maar gebruiken accentkleuren veel spaarzamer en consequenter.
- **Geen functies schrappen:** Onderstaande tabel borgt 100% functiebehoud.

---

## 5. 100% Functiebehoud-Mapping (Waar blijft elke verplaatste functie?)

| Bestaande functie | Huidige plek(ken) | Nieuwe plek (rustiger & uniek) |
| :--- | :--- | :--- |
| `24/7 Server Nacht` & `Pal Surgery Table` toggle | Header + `LiveActionQueue` (2×) + `EasyUpgradeLabView` | Eén globale `Wereldregels`-popover in header + sectie in `Save & Sync` |
| `Permanente implants` (`Artisan`, `Runner`) | Control-strip in `EasyUpgradeLabView` | `Wereldregels`-popover + `Filters & Opties` in `Easy Upgrade` |
| `Ververs save` (bij gekoppelde map) | Header + `Ranch` + `Eieren` + `Actieve Pennen` + `Save & Sync` | Alleen globale header + `Save & Sync` |
| `Base prioriteit ↑/↓`, `Base & Traits`, `+ Base Template` | Losse knoppen in header, op elke base-kaart, in Vrij-beheer banner en op elke rol-sectie | Eén `Beheren ▾`-menu op `Base Command` (inclusief directe toegang tot rol-traits) |
| `Vervang door`-details bij swap | Dubbel: in `WorkerSlotCard` én in `LiveActionQueue` | Volledige details + afvinken in `LiveActionQueue`; compacte klikbare `Swap →`-chip op de worker-kaart |
| Lange output-formule (`Basis 7+★4 · +223% WS...`) | Permanent op elke worker-kaart | Compacte `+223% WS ⓘ`-chip met uitklap/tooltip |
| `Bookmark` op Easy Upgrade | Losse knop op elke rij in de ROI-lijst | Inspector-header + filteroptie *Alleen favorieten* in `Filters & Opties` |
| `Doel instellen` in Actieve Pennen (presets, geslacht, 18 passives) | Permanent volledig uitgeklapt boven Live Hatch Verificatie | 1-regelige samenvatting + `Doel aanpassen ▾` uitklapper (1 klik open) |
| `PalSpotlightCard` details (works, wilde eieren, sanctuaries) | Permanent uitgeklapt boven alle recepten | Compacte header + `Pal-details & vindplaatsen ▾` uitklapper |
| `Trait Vault` extra's (exacte IV's, Lv, elementen, alle works, base, eieren, fodder) | Allemaal tegelijk als 10–12 pillen op elke kaart | Rustige 3-laags kaart + klikbare **Pal-Detail Drawer** met alle details |
| `Save-paden` (3 kopieerbare paden) | Altijd volledig open onderaan `Save & Sync` | Open bij lege staat; standaard ingeklapt zodra een save geladen is |
| `Feedback Hub` acties (`Bewerk`, `GitHub`, `Verwijder`, status-`<select>`) | 5 losse knoppen + dubbele status-pill + checkbox | 1-klik status-checkbox + `Prompt`-knop zichtbaar; `Bewerk`, `GitHub Issue`, `Verwijder` in `⋯`-menu |

---

## 6. UX-, Scherm- & Architectuurimpact (Mobiel & Desktop)
- **Mobiel (`390×844`):**
  - *Boven de vouw:* Door dubbele headers en dubbele KPI-rijen te schrappen, zijn de eerste kaarten op `Base Command`, `Ranch`, `Mounts`, `Eieren`, `Actieve Pennen` en `Trait Vault` direct zichtbaar zonder te scrollen.
  - *Geen dubbele onderste balk:* Op `Base Command` verdwijnt de zwevende zwarte `Action Queue`-balk bovenop de bottom-nav.
  - *Touch-targets & drawers:* Alle knoppen, `⋯`-menu's, combobox-opties en uitklaprijen blijven `>= 44×44 px`; nieuwe drawers (zoals `Pal-Detail Drawer` en `Filters & Opties`) gebruiken Radix Dialog bottom-sheets met `env(safe-area-inset-bottom)`.
- **Desktop (`1440×900` & `1280×768`):**
  - Meer ruimte in de topbar op `1280×768` door het verplaatsen van `24/7` en `Surgery` naar de `Wereldregels`-popover.
  - Consistente toetsenbordnavigatie (`Escape` sluit popovers/drawers, `?` opent contextuele handleiding, `F` opent feedback, `/` focust zoeken).
- **Data & Architectuur:**
  - `src/store/useAppStore.ts`, `src/parser/*`, `src/engines/*` en IndexedDB/localStorage-structuren blijven ongewijzigd en 100% achterwaarts compatibel.
  - Alleen presentatie-componenten onder `src/components/` en optioneel 3–4 kleine gedeelde UI-primitives onder `src/components/common/` worden aangepast/toegevoegd.
  - Bestaande `data-testid`-attributen worden zoveel mogelijk behouden of bewust bijgewerkt samen met de E2E-tests.

---

## 7. Acceptatiecriteria & Testplan (`ui-ux-reviewer` + Playwright)
1. **100% Functiebehoud:** Elke functie uit de tabel in Sectie 5 is aantoonbaar bereikbaar en werkend (unit-tests in `tests/unit/` blijven 100% groen).
2. **Ontwerpregels geverifieerd op screenshots:**
   - Maximaal **1** primaire accentkleur-actie (`--sem-accent`) per scherm.
   - Geen dubbele paginakoppen of dubbele KPI-/filtertellingen meer.
   - Op mobiel (`390×844`) start de primaire content op elk scherm direct boven de vouw (geen volledige schermhoogte meer op aan headers/KPI's).
3. **Pre-Push UX & Accessibility Gate (`npm run test:e2e`):**
   - Nul horizontale overflow en nul JS/console-fouten op `390×844`, `1280×768` en `1440×900`.
   - Nul `axe-core` critical/serious WCAG 2.1 AA overtredingen in zowel **Dark** als **Light** mode.
   - Visuele inspectie van alle nieuwe desktop- en mobiele screenshots door `ui-ux-reviewer` met expliciete `GO`.

---

## 8. Open Beslispunten voor Samen Beoordelen
1. **Aanpak & fasering:**
   - **Optie A (Aanbevolen):** Uitvoeren in 2 overzichtelijke slagen — eerst **Fase 1 + 2** (Shell, Accent-discipline, Onboarding, Base Command, Ranch, Mounts) reviewen & testen, daarna **Fase 3 + 4** (Breeding Suite, Eieren, Trait Vault, Save & Sync, Feedback Hub). Zo blijft elke wijziging goed toetsbaar op screenshots.
   - **Optie B:** Alle 4 fasen direct in één doorlopende refactor uitvoeren.
2. **Globale `24/7` & `Surgery` toggles in de header:**
   - **Optie A (Aanbevolen):** Bundelen in één compacte **`Wereldregels`-knop** in de topbar (toont subtiele samenvatting of opent direct een 1-klik popover voor `24/7`, `Surgery` en `Implants`) — werkt overal, maar oogt 10× rustiger op alle schermen.
   - **Optie B:** `24/7` en `Surgery` wel als rustige tekstchips in de header houden (niet meer felgroen), en alleen de dubbele knoppen op de subschermen schrappen.
3. **`Feedback geven`-icoon (💬) in de topbar:**
   - **Optie A (Aanbevolen):** In het `Menu` (samen met `Feedback Hub`) + altijd bereikbaar via sneltoets `F`, zodat de topbar maximaal opgeruimd is.
   - **Optie B:** Het compacte 💬-icoon wel zichtbaar houden in de topbar naast het menu (zonder opvallende gekleurde badge) voor 1-klik toegang tijdens spelen.
4. **Dubbel `Vervang door`-blok op `WorkerSlotCard` in Base Command:**
   - **Optie A (Aanbevolen):** In de worker-kaart vervangen door een compacte 1-regelige klikbare chip (`Swap → Astegon · +330%`) die naar de bijbehorende kaart in de `Live Action Queue` springt/highlight.
   - **Optie B:** Ook de `CoordPill` (`P.4 · S.12`) direct in die compacte 1-regelige chip op de worker-kaart laten staan zodat je zelfs zonder de Queue direct het slot ziet.
