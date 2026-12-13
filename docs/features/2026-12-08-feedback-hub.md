# Feature Brief: Feedback Hub & Copy-to-Prompt (PALFORGE)

- **Datum:** 2026-12-08
- **Status:** Goedgekeurd — in uitvoering (Optie A navigatie, Optie A 100% lokale IndexedDB + GitHub link, alle 4 V1 Quick Wins incl. 1-klik Auto-screenshot)
- **Impactniveau:** Nieuw scherm + globale quick-composer modal
- **Release- / migratie-impact:** Alleen frontend (100% client-side, IndexedDB + localStorage; geen backend vereist)

---

## 1. Samenvatting & Doel
- **Kernvraag van gebruiker:** Een ingebouwde **Feedback Hub** (geïnspireerd op `jbm-pokemoncard-collection` / PokéBinder) waarmee je tijdens het gebruiken van PALFORGE direct bugs, ideeën en UX-verbeteringen kunt vastleggen mét automatische schermcontext, en deze met 1 klik via **Copy to prompt** direct in onze chat kunt plakken om door te itereren.
- **Gebruikersprobleem:** Tijdens het spelen en testen van PALFORGE vallen kleine wensen, reken-details of UI-dingetjes op verspreid over verschillende tabs (`Base Command`, `Ranch`, `Breeding`, `Eieren`, `Trait Vault`). Zonder centrale verzamelplek vergeet je ze of moet je ze steeds handmatig met context uittypen.
- **Belangrijkste gebruiksmomenten:**
  - *Desktop (`1440×900` & `1280×768`, tijdens spelen op tweede scherm):* Snel met 1 klik (of sneltoets) een feedback-punt noteren inclusief eventuele `Ctrl+V`-screenshot en huidige schermcontext, zonder je plek in de app kwijt te raken. Na een speelsessie open je de Feedback Hub en kopieer je alle open punten via **Copy to prompt (N)** in één keer naar de chat.
  - *Mobiel (`390×844`, tijdens Palbox-swaps op telefoon):* Via het menu (of compacte knop) een kort punt inspreken/typen met automatische paginakeuze, en later beheren in de Feedback Hub.

---

## 2. Gebruikersverhalen & Kernflows
1. **Direct vastleggen vanuit elk scherm:** Als gebruiker wil ik op elke tab/sub-tab met 1 klik een *Feedback geven*-modal openen waarin de huidige pagina + actieve context al zijn ingevuld, zodat ik in 10 seconden een bug of idee kan opslaan en verder kan spelen.
2. **Screenshots plakken (`Ctrl+V`) / slepen:** Als gebruiker wil ik direct een screenshot uit Windows Knipprogramma (`Win+Shift+S` → `Ctrl+V`) kunnen plakken bij mijn feedback-item, zodat visuele context bewaard blijft.
3. **To-do overzicht & status bijhouden:** Als gebruiker wil ik in de Feedback Hub al mijn verzamelde punten zien met voortgang (`Open` → `Bezig` → `Afgerond`), filters op pagina/categorie/status en zoekbalk.
4. **1-Klik Copy to Prompt (per item & bulk):** Als gebruiker wil ik één item of alle openstaande items in mijn huidige filter met 1 klik als strak geformatteerde Markdown-prompt (mét automatische app-context!) op mijn klembord zetten om direct in de chat te plakken.

---

## 3. Must-Have Scope (V1)
- [ ] **Globale Quick-Feedback Composer Modal (Radix Dialog, Dark & Light theme-native):**
  - Pagina-dropdown automatisch vooringevuld op basis van het huidige PALFORGE-scherm (`Base Command → Bases & Werkers`, `Base Command → Ranch & Inkomen`, `Base Command → Mounts`, `Breeding → Easy Upgrade`, `Breeding → Breeding Explorer`, `Breeding → Actieve Pennen`, `Eieren`, `Trait Vault`, `Save & Sync`, `Algemeen / Hele app`).
  - Categorie-pills: `Bug`, `Idee`, `Verbetering`, `UI / Design`.
  - Velden: Korte titel (verplicht), Toelichting / stappen (optioneel), Screenshot via `Ctrl+V` plakken / drag & drop / bestand kiezen (client-side gecomprimeerd + lightbox-preview).
  - Opslaan én achteraf **Bewerken** van bestaande items.
  - Directe link onderin de composer: *"Bekijk alle open punten in de Feedback Hub"*.
- [ ] **Feedback Hub & To-Do Lijst (eigen view/modal, bereikbaar vanuit het menu & composer):**
  - Hero-voortgangskaart met KPI's (`Open`, `In behandeling`, `Afgerond`) + voortgangsbalk (`% afgerond`).
  - Status-filterpills (`Alle`, `Open`, `Bezig`, `Afgerond`), zoekbalk (met `/` sneltoets en wis-knop `X`), pagina-filter en categorie-filter.
  - Per item: 1-klik status-cycle (`Open → Bezig → Afgerond`), status-dropdown, bewerken, verwijderen, screenshot-thumbnail met zoom-lightbox en **`Prompt`** copy-knop.
  - **Bulk `Copy to prompt (N)` knop:** slaat op tabblad `Alle` automatisch afgeronde items over zolang er nog open/bezig items staan (exact zoals in PokéBinder!).
- [ ] **100% Client-Side opslag (IndexedDB + localStorage):**
  - Feedback-items inclusief gecomprimeerde screenshots blijven lokaal bewaard tussen browser-sessies zonder externe server of quota-problemen van `localStorage`.
  - Optioneel meenemen in de `.palcomp.json` export/import (of aparte JSON-backup).

---

## 4. Ideeën van de Business Analyst ("Wat past hier logisch bij?")

### Consistentie-scan: Soortgelijke plekken in PALFORGE
*Plekken in PALFORGE waar feedback-context en triggers logisch aansluiten op bestaande patronen:*
- [ ] **Topbalk (`AppShell.tsx`) & Hamburger-menu:** De topbalk heeft nu al 5 hoofdtabs + `24/7` + `Surgery` + `Ververs` + Hamburger-menu. Een extra 6e hoofdtab maakt `1280×768` en mobiel (`390×844`) te krap — daarom passen een compact **Feedback-icoontje naast het menu** (quick-composer) én een **Feedback Hub-ingang met open-teller in het Hamburger-menu** (direct onder *Handleiding & Uitleg*) veel beter!
- [ ] **Sneltoetsen-consistentie (`AppShell.tsx`):** `?` opent nu al de Handleiding. Sneltoets `F` (buiten tekstvelden) kan direct de Quick-Feedback Composer openen en `/` focust de zoekbalk in de Feedback Hub.
- [ ] **Handleiding (`UserGuideModal.tsx`):** Korte uitlegkaart over de Feedback Hub & Copy-to-Prompt + sneltoets `F` in de Handleiding.
- [ ] **Alle 9 schermen/sub-tabs automatische context-mapping:** `Base Command` (3 sub-tabs), `Breeding` (3 sub-tabs), `Eieren`, `Trait Vault` en `Save & Sync` leveren automatisch hun precieze context aan bij het openen van de composer.

### Aanbevolen om direct mee te nemen (V1 Quick Wins)
- [ ] **Automatische PALFORGE Context-Snapshot in de Prompt (Aanbevolen!):** Slaat bij het aanmaken automatisch een compacte contextregel op (bijv. `Scherm: Breeding → Breeding Explorer (Anubis) | Save: 378 Pals · 3 Bases · 18 Eieren | Regels: 24/7 ON, Surgery ON | Thema: Dark | Viewport: Desktop 1920×1080`). Die verschijnt als compacte badge op het item én automatisch in **Copy to prompt**, zodat ik bugs/UX-dingen direct zonder doorvragen kan reproduceren!
- [ ] **1-Klik "Verwijder afgeronde" / "Markeer gekopieerde als Bezig":** Nadat je via `Copy to prompt (N)` een batch naar mij kopieert, een subtiele knop om die batch optioneel direct op `Bezig` te zetten — zo zie je precies welke punten al in behandeling zijn.
- [ ] **Optionele "Open als GitHub Issue" knop:** Net als in PokéBinder een secundaire knop om een item (indien gewenst) direct vooringevuld te openen op `github.com/remcovolkers/palworld-companion/issues/new`.

### Logische vervolgstappen (V2 / Later)
- [ ] **Gedeelde online Feedback Hub (Google Apps Script / GitHub Issues sync):** Mocht je PALFORGE ooit met vrienden/publiek delen (zoals PokéBinder met Apps Script + Google Drive screenshots), dan kunnen we later een remote adapter achter dezelfde store hangen.
- [ ] **Auto-screenshot knop (huidige viewport vangen):** Met 1 klik de huidige PALFORGE-pagina zelf vastleggen als afbeelding (naast `Ctrl+V` plakken).

### Bewust Buiten Scope (V1)
- **Geen Google Apps Script / externe backend in V1:** PALFORGE is bewust 100% lokaal client-side (zero backend); lokale IndexedDB-opslag werkt direct, razendsnel en zonder deploy- of API-token gedoe.
- **Geen 6e hoofdtab in de topbalk/bottom-nav:** Houdt `1280×768` en mobiel (`390×844`) ruim en voorkomt overflow of krappe touch-targets.

---

## 5. UX- & Schermimpact (Mobiel & Desktop)
- **Navigatie / Bereikbaarheid:**
  - **Quick Composer ("Feedback geven"):** Bereikbaar via een compacte icoonknop (💬) in de topbalk naast het Hamburger-menu (of via het Hamburger-menu op heel smalle schermen) én sneltoets `F`.
  - **Feedback Hub (volledig overzicht):** Bereikbaar via een prominente kaart in het **Hamburger-menu** (direct onder *Handleiding & Uitleg*, inclusief badge met aantal open punten) én via de link onderin de Quick Composer.
- **Mobiel (`390×844`):** Bottom-sheet composer (`max-h-[90dvh]`, sticky header + footer), alle knoppen/pills `>= 44×44 px`, 0 px overflow.
- **Desktop (`1440×900` & `1280×768`):** Geen krapte in de topbalk (maximaal 1 compacte `36×36` icoonknop erbij), `Ctrl+V` screenshot plakken werkt direct overal in de composer, `Escape` sluit modals/lightbox.
- **Lege & foutstaten:** Heldere lege staat met primaire CTA *"Nieuwe feedback toevoegen"*; veilige clipboard-fallback (net als in PokéBinder) als `navigator.clipboard` geblokkeerd is.

---

## 6. Data-, API- & Architectuurimpact
- **Nieuwe types (`src/types/palworld.ts`):** `FeedbackPage`, `FeedbackCategory` (`'Bug' | 'Idee' | 'Verbetering' | 'UI / Design'`), `FeedbackStatus` (`'open' | 'in_progress' | 'done'`), `FeedbackContextSnapshot`, `FeedbackItem` (met optionele gecomprimeerde `screenshotDataUrl`).
- **Opslag:** IndexedDB (`palforge:feedback-items:v1` via `idb-keyval`) zodat ook meerdere screenshots zonder `localStorage` 5MB-limiet bewaard blijven; lichte teller/voorkeuren in Zustand.
- **Bestaande data onaangeroerd:** Save-parser, `.sav`-bestanden en base-optimizer blijven 100% ongemoeid.

---

## 7. Acceptatiecriteria & Testplan (`ui-ux-reviewer` + Playwright)
1. **Functioneel:** Vanuit elke tab/sub-tab feedback indienen (met auto-context), bewerken, status wisselen (`Open → Bezig → Afgerond`), filteren/zoeken, screenshot toevoegen + lightbox bekijken, en zowel enkel item als bulk **Copy to prompt** verifiëren.
2. **Mobiele & Desktop UX + Accessibility:** Nul horizontale overflow op `390×844`, `1280×768` en `1440×900`, nul `axe-core` critical/serious WCAG 2.1 AA overtredingen in Dark én Light mode, touch-targets `>= 44×44 px`.
3. **Tests:** Unit-tests voor prompt-formattering & filters + uitbreiding op `tests/e2e/breeder-merge-qa.spec.ts` + visuele inspectie van desktop & mobiele screenshots.

---

## 8. Open Beslispunten voor Samen Beoordelen
1. **Waar wil je de Feedback Hub het liefst openen?**
   - **Optie A (Aanbevolen):** Compact 💬-knopje in de topbalk (opent direct *Feedback geven* met huidige context) + **Feedback Hub** (met teller-badge) direct in het Hamburger-menu én onderin de composer — zo blijven de 5 hoofdtabs ruim op `1280px` en mobiel.
   - **Optie B:** Feedback Hub als volledige view onder een eigen knop in de topbalk (iets drukker op `1280px`).
2. **Opslag voor nu:**
   - **Optie A (Aanbevolen voor V1):** 100% lokaal in je browser (IndexedDB, inclusief `Ctrl+V` screenshots) + meenemen in JSON-export/import.
   - **Optie B:** Ook meteen een Google Apps Script / GitHub Issues koppeling erbij zoals in PokéBinder.
3. **Quick Wins uit sectie 4:** Wil je de **Automatische PALFORGE Context-Snapshot** (actieve base, 24/7, Surgery, aantal Pals/eieren, viewport in de gekopieerde prompt) en de **"Markeer gekopieerde als Bezig"**-optie direct meenemen in V1?
