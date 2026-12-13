# Feature Brief & Vergelijkingsanalyse: Integratie `palworld-breeder` → `palworld-companion` (PALFORGE)

- **Datum:** 2026-12-08
- **Status:** Goedgekeurd — Alle 6 blokken (#1–#5 + #6A map-koppeling) + Mounts + Wild Egg/Sanctuary hints + 5e hoofd-tab `Eieren`
- **Leidende basis:** `palworld-companion` (**PALFORGE**, 100% client-side React 19 + TypeScript + Tailwind v4 + Zustand + Web Worker GVAS-parser)
- **Bron van aanvullingen:** `palworld-breeder` (lokaal webappje met eieren, multi-pen broedtracker, vrije breeding explorer, ranch-inkomen & live server-bridge)

---

## 1. Architectuurvergelijking in één oogopslag

| Onderdeel | `palworld-companion` (PALFORGE — **leidend**) | `palworld-breeder` (lokaal webappje) | Conclusie |
|---|---|---|---|
| **Save uitlezen** | 100% client-side Web Worker (`PlZ` zlib + `PlM` Oodle WASM, zero-OOM streaming), ondersteunt `.sav`, `.zip`, hele map, `*_dps.sav`, `GlobalPalStorage.sav`, `.palcomp.json` | Lokale Python read-only bridge (`5176`) met 1-klik `Ververs live` op vaste Dedicated Server paden | **PALFORGE-parser blijft leidend**; we breiden de Web Worker streaming-parser uit voor eieren, kisten, ranches, Monitoring Stand en IVs. Voor 1-klik verversen op je eigen server: zie keuze #6 (Map-koppeling / optionele LAN-bridge). |
| **Pal-database & Assets** | 288 Pals (`pals.json`, incl. World Tree `Panthalus` & `Astralym`), 288 lokaal gebundelde `.webp` iconen, `catchZones.json`, `workScaling.json`, Donker/Licht thema | 297 Pals (`pals.v105.json`, incl. 11 Terraria-monsters via externe PalDB-CDN iconen) + `acquisition.v105.json` (Wild Eggs / Sanctuaries) | **PALFORGE-data blijft leidend** + 2 kleine v1.0.5 Ranch-bugfixes meenemen (`Mau Cryst` → `Ice Organ`, `Shroomer` → `Mushroom + Cavern Mushroom`). |
| **Base-beheer** | **Multi-Base Command**: conflict-vrije allocator, prioriteiten, `P.4 · S.12` coördinaten, Vrij beheer + klikbare skills, Base Templates, Pinnen, Applied Books, Live Action Queue | Statische 3-base + Mounts afvinklijst met handmatige vinkjes | **PALFORGE is duidelijk sterker** → volledig behouden. Alleen losse **Mounts-kaart** is eventueel optioneel. |
| **Breeding-advies** | **Easy Upgrade Lab**: base-gedreven upgrades (`Haalbaar Nu` vs `Endgame BiS`), Pal Surgery Table (0 eieren), Comfortable Catch Zones, Pal Reverser | **Vrije Breeding Explorer** (`Hoe maak ik X?`, `A + B = ?`, `Met 1 ouder`) + **Multi-Pen Actieve Broedprojecten** | **Complementair!** Easy Upgrade blijft leidend voor base-werkers; Vrije Explorer + Actieve Broedprojecten voegen echt nieuwe workflows toe. |
| **Palbox** | **Trait Vault**: Palbox + DPS + Bases + Party, `P.4 · S.12`, **Trait Donor Radar**, veilige ★4 fodder | Simpele zij-drawer + handmatige vinkmodus | **PALFORGE is duidelijk sterker** → behouden, eventueel verrijken met **IVs** & **ei-badges**. |
| **Eieren** | *Nog niet aanwezig* | **Spoiler-vrij Eieren Overzicht** (`Per Pal` / `Per Plek`), Incubator-bezetting (`X/16`), Pen vol-waarschuwing (`>=18/20`), wilde eieren neutraal verborgen | **100% nieuwe meerwaarde → zeker toevoegen!** |
| **Ranch & Inkomen** | Kent `ranchDrops` & `areRanchDropsCompatible` in Base Command, maar geen totaaloverzicht per drop-item, geen kistvoorraad en geen Monitoring Stand-check | **Ranch & Inkomen dashboard** voor alle 18 v1.0.5 items, kistvoorraad-pills, `In Palbox`-status, `MonsterFarm`-slots & live **Monitoring Stand** waarschuwingen | **Sterke nieuwe meerwaarde** — past super strak als sub-tab in `Base Command`! |

---

## 2. Nieuwe Features uit `palworld-breeder` om toe te voegen (kies per blok!)

### A. Must-Have / Hoogste Meerwaarde (Aanbevolen voor Fase 1)
- [ ] **1. Spoiler-Vrij Eieren Overzicht + Per-Pal Ei-Badges (`Eieren` tab of sub-tab)**
  - **Wat:** 100% client-side streaming-uitbreiding in PALFORGE's Web Worker (`DynamicItemSaveData`, `ItemContainerSaveData`, `GuildExtraSaveDataMap`, en Incubators/Kisten/Pen-eieren uit `MapObjectSaveData`).
  - **Spoiler-garantie:** Toont uitsluitend soort + aantallen per locatie (`Breeding Pen X/20`, `Incubator X/Y bezet`, `Kisten & Guild Chest`, `Eigen tas`). Nooit passives, IVs, geslacht, Alpha of wilde ei-soorten!
  - **Koppelingen:** Ei-teller pill bij Pals in `Trait Vault` en (indien gekozen) in `Actieve Broedprojecten` & `Breeding Explorer`.

- [ ] **2. Ranch & Passief Inkomen Overzicht + Monitoring Stand Check + Kistvoorraad**
  - **Wat:** Sub-tab binnen **`Base Command`** (`Bases` | `Ranch & Inkomen`) met alle 18 v1.0.5 Ranch-items (*Essentieel* vs *Extra/Goud*).
  - **Live uit de save (Web Worker):**
    - Telt `MonsterFarm`-structuren & bezette Ranch-slots per base.
    - Ziet direct per item: **Actief op Ranch**, **Farming UIT (Monitoring Stand)**, **Zit in Palbox (direct inzetbaar!)** of **Nog niet in bezit** — inclusief exacte `P.4 · S.12` Palbox-coördinaat uit PALFORGE!
    - **Monitoring Stand-waarschuwing** uit `WorkSuitabilityOptionInfo.OffWorkSuitabilityList` (waarschuwt als bijv. `Cooling` op `Foxcicle` nog aanstaat).
    - **Live kistvoorraad-pill** (uitsluitend uit speler-eigen kisten/Guild Chest/koelkast — nooit wilde map-kisten!).
  - **Bonusfix:** Corrigeert meteen `Mau Cryst` (`Ice Organ`) en `Shroomer` (`Mushroom` + `Cavern Mushroom`) in `palworld-companion/src/data/pals.json`.

- [ ] **3. IV-uitlezing (`Talent_HP / Talent_Shot / Talent_Defense`) in Parser & UI**
  - **Wat:** ~10 regels toevoegen in `rawDataDecoders.ts` zodat elke `ParsedPal` zijn echte IVs (`0–100`) heeft.
  - **Waar zichtbaar:** Compacte IV-badge op kaarten in `Trait Vault` (optioneel sorteerbaar op gem. IV) én op nieuwe hatches in `Actieve Broedprojecten`.

### B. Sterke Uitbreidingen voor Breeding & Gemak (Kies of je ze in Fase 1 of Fase 2 wilt)
- [ ] **4. Actieve Broedprojecten ("Multi-Pen Focus Tracker")**
  - **Wat:** Uitbreiding op `Easy Upgrade Lab` (en optioneel `Breeding Explorer`) waarmee je lopende pennen actief vastpint:
    - Meerdere gelijktijdige pennen met **vrij doelaantal eieren (`1–999`)** + condense-presets (`1★`, `2★`, `3★`, `4★`) + **totaal benodigde Cakes**.
    - Live **ei-teller** (gekoppeld aan feature #1!) én **automatische hatch-check** op gewenste passives/geslacht/IVs na een save-verversing (groen zodra je doel-Pal binnen is!).
  - *Overlap-noot:* PALFORGE heeft nu alleen simpele bookmarks (`pinnedUpgradeIds`) zonder voortgang, doelaantal, Cake-totaal of hatch-vergelijking. Dit tilt die bookmarks naar een echte live tracker!

- [ ] **5. Vrije Breeding Explorer (`Hoe maak ik X?` · `Pal A + Pal B = ?` · `Met 1 ouder`)**
  - **Wat:** Extra sub-tab naast `Easy Upgrade` voor vrij opzoeken van **elke** Pal (ook Combat-Pals, Mounts, Tower-counters of nieuwe 1.0 Pals) zonder dat er een base-rol aan hoeft te hangen.
  - **Voordeel binnen PALFORGE:** Hergebruikt direct PALFORGE's `breedingMath.ts`, `P.4 · S.12` ouder-coördinaten, `PalAvatar` en `TraitPill` — inclusief `1-klik -> Actief broedproject`!

- [ ] **6. 1-Klik "Live Verversen" op je eigen Dedicated Server (zonder steeds opnieuw bestanden te kiezen)**
  - **Context:** PALFORGE is 100% client-side (ideaal voor bij je vriendin of via GitHub Pages). Op je eigen Windows-PC met Dedicated Server wil je waarschijnlijk niet elke 5 minuten opnieuw `Level.sav` aanklikken.
  - **Twee opties (ook te combineren!):**
    - **Optie 6A (100% client-side, geen Python nodig):** Browser **File System Access API** (*"Koppel World-map 1×"* in Chrome/Edge → daarna 1 klik op `Ververs` om live opnieuw `Level.sav` + `Players/*.sav` uit te lezen!).
    - **Optie 6B (Optionele lokale LAN-bridge voor telefoon):** Kleine optionele lokale server-koppeling (zoals `palbox_bridge.py` of kleine Node/Vite-endpoint) die **alleen** actief wordt wanneer je lokaal draait, zodat je ook vanaf je **telefoon op de bank** 1-klik live kunt verversen.

---

## 3. Overlappende Features — Waar `palworld-companion` Leidend Blijft (ter bevestiging)

| Overlap | PALFORGE-versie (**standaard behouden**) | Breeder-versie (wat vervalt / wat optioneel blijft) | Jouw keuze |
|---|---|---|---|
| **Base-planning** | `Base Command` (Multi-Base Allocator, Vrij beheer, Templates, Live Action Queue, `P.4 · S.12`) | `BasePlannerView` (vaste 3-base checklist) | PALFORGE behouden. **Optioneel:** wil je de **Mounts & Snelheid**-kaart *(snelste vlieg-/zwemmount + zadel-Tech Lv.)* meenemen? `[ ] Ja / [ ] Nee` |
| **Base-upgrades & Surgery** | `Easy Upgrade Lab` (Surgery Table, Catch Zones, `Haalbaar Nu` vs `Endgame BiS`, Pal Reverser) | `RecommendationCard` (Wild Egg / Sanctuary hints) | PALFORGE behouden. **Optioneel:** Wild Egg / Sanctuary vindplaats-hints (`acquisition.v105.json`) als extra info in de Vrije Breeding Explorer? `[ ] Ja / [ ] Nee` |
| **Palbox-overzicht** | `Trait Vault` (Bases/Palbox/DPS/Party, Trait Donor Radar, ★4 safe fodder) | `PalboxDrawer` (compacte zij-drawer + handmatige vinkmodus) | PALFORGE behouden (verrijkt met IVs + ei-badges). Handmatige vinkmodus niet nodig omdat PALFORGE al Demo + Save-import + `.palcomp.json` heeft. |
| **Handleiding / Spiekbriefje** | `UserGuideModal` (`?`, uitgebreide handleiding in PALFORGE-stijl) | `GuideModal` (Cake & Surgery spiekbriefje) | PALFORGE behouden; we breiden `UserGuideModal` uit met de nieuwe features + een compact Cake/Surgery-spiekbriefje. |

---

## 4. Navigatie-voorstel (rustig op mobiel `390×844` én desktop `1440×900`)

PALFORGE heeft nu **4 hoofd-tabs** in zowel de desktop-header als de mobiele bottom-bar (`Bases`, `Upgrade`, `Palbox`, `Save`):
- **Optie N1 (Aanbevolen — 5 hoofd-tabs + sub-tabs, super schoon op mobiel):**
  1. **Base Command** → sub-tabs: `Bases` | **`Ranch & Inkomen`** *(+ optioneel `Mounts`)*
  2. **Breeding** *(nu: Easy Upgrade)* → sub-tabs: `Easy Upgrade` | **`Breeding Explorer`** | **`Actieve Pennen (N)`**
  3. **Eieren (`N`)** → eigen hoofd-tab in de 5-knops balk (altijd in 1 tik bereikbaar tijdens het rapen/uitbroeden!)
  4. **Trait Vault** → verrijkt met IVs & ei-badges
  5. **Save & Sync** → uitgebreid met 1-klik `Map koppelen & verversen` (en optioneel LAN-sync)
- **Optie N2 (4 hoofd-tabs behouden):** `Eieren` als sub-tab onder `Breeding` plaatsen zodat de mobiele bottom-bar op exact 4 knoppen blijft.

---

## 5. Technisch & Risico-overzicht (Client-Side Web Worker Performance)
- PALFORGE's `parseSelectiveLevelGvas` skipt nu ~85% van `Level.sav` in O(1) om geheugen laag te houden (cruciaal voor grote multiplayer/dedicated saves van 20–80 MB!).
- Om **Eieren**, **Ranches** en **Kistvoorraad** 100% client-side toe te voegen **zonder OOM of vertraging**:
  1. Breiden we de bestaande streaming-scanner op `MapObjectSaveData` uit (nu scant hij alleen `BreedFarm` → we pakken in dezelfde streaming-pass ook `MonsterFarm`, `Hatch/Incubator`, `PalEgg_` en speler-kisten + hun `target_container_id` mee!).
  2. Voegen we `DynamicItemSaveData` (gefilterd op `type === 'egg'`), `ItemContainerSaveData` (uitsluitend voor bekende speler/base-container IDs!) en `GuildExtraSaveDataMap` (Guild Chest ID) toe in de Web Worker.
  3. Voegen we `Talent_HP/Shot/Defense` + `WorkSuitabilityOptionInfo.OffWorkSuitabilityList` toe in `rawDataDecoders.ts`.
- Alles blijft **100% client-side, read-only, privacy-veilig en spoiler-vrij** — en blijft dus zowel lokaal op jouw PC als bij je vriendin (en zelfs op GitHub Pages!) werken.

---

## 6. Open Beslispunten voor Jou
1. **Welke van de 6 nieuwe blokken (#1 t/m #6) wil je meenemen?**
   - *Mijn aanbeveling:* **Alles (#1 Eieren, #2 Ranch & Inkomen, #3 IVs, #4 Actieve Broedprojecten, #5 Vrije Breeding Explorer, #6A 1-klik Map-koppeling)** — en dan gefaseerd bouwen (eerst Fase 1: Parser + Eieren + Ranch + IVs; daarna Fase 2: Vrije Breeding Explorer + Actieve Broedprojecten + Live Sync) met na elke fase volledige Playwright + visuele QA!
2. **Voor #6 (Live verversen):** is **6A (1-klik gekoppelde map in Chrome/Edge, 100% client-side)** genoeg, of wil je ook **6B (optionele lokale LAN-bridge)** zodat je vanaf je **telefoon op de bank** live je Dedicated Server kunt verversen?
3. **Overlappen-check:** akkoord om overal `palworld-companion` als waarheid te houden, en wil je de **Mounts-kaart** (snelste vlieg-/zwemmounts + zadel-Tech Lv.) er optioneel bij of liever weglaten?
4. **Navigatie:** **Optie N1** (5e hoofd-tab `Eieren` + sub-tabs onder `Base Command` en `Breeding`) of liever op **4 hoofd-tabs** (Optie N2) houden?
