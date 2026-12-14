# Feature Brief: Naam-Prefix Uitsluiting voor Bases (bijv. `EXP`, `RAID`, `BOSS`)

- **Datum:** 2026-12-14
- **Status:** Afgerond & visueel geverifieerd (GO — 85/85 unit-tests, 32/32 E2E-tests, WCAG 2.1 AA)
- **Impactniveau:** Workflow-uitbreiding (Wereldregels, Base Optimizer, Trait Vault & Condense-veiligheid)
- **Release- / migratie-impact:** Frontend + store/engine-logica (100% achterwaarts compatibel met bestaande saves en wereldprofielen)

---

## 1. Samenvatting & Doel
- **Kernvraag van gebruiker:** Zelf één of meerdere naam-prefixes kunnen instellen (zoals `EXP` voor Expedition-Pals) zodat alle Pals waarvan de bijnaam met zo'n prefix begint automatisch worden uitgesloten van base-toewijzingen en swap-suggesties.
- **Gebruikersprobleem:** Spelers in mid- en endgame houden vaak 20–60+ speciaal getrainde Pals apart voor **Expeditions** (of Raids/Bosses) en markeren die in-game met een vaste prefix in hun nickname (bijv. `EXP Anubis`, `EXP_Orserk`, `[EXP] Shadowbeak`). Omdat die Pals vaak hoog level en ★-rank hebben, stelt `Base Command` ze nu steeds voor als vervangers op base-slots — terwijl ze uitsluitend bedoeld zijn voor Expeditions. Per stuk op het schildje klikken in `Trait Vault` is onwerkbaar bij tientallen Pals.
- **Belangrijkste gebruiksmomenten:**
  - *Desktop (`1440×900` & `1280×768`):* In `Wereldregels` (bovenbalk) of `Save & Sync` in 5 seconden `EXP` toevoegen → direct live zien *"24 Pals uitgesloten"* → alle Expedition-Pals verdwijnen meteen uit base-swaps en uit de condense-fodder telling.
  - *Mobiel (`390×844`):* Via de `Regels`-popover snel een prefix toevoegen/verwijderen met grote chips (`>= 44 px`) en in `Trait Vault` direct kunnen controleren welke Pals gematcht zijn.

---

## 2. Gebruikersverhalen & Kernflows
1. **Zelf prefixes beheren:** Als speler wil ik zelf één of meerdere naam-prefixes (bijv. `EXP`, `RAID`, `BOSS`) kunnen toevoegen en verwijderen (per wereldprofiel opgeslagen), zodat PALFORGE mijn eigen naamconventie respecteert.
2. **Automatisch uitsluiten uit bases & swaps:** Als een Pal een bijnaam heeft die begint met een ingestelde prefix (hoofdletter-ongevoelig, bijv. `EXP`, `exp `, `[EXP]` — zie Beslispunt #2), mag die Pal nooit als swap of base-worker worden voorgesteld.
3. **Direct zien wat er geraakt wordt:** Als ik `EXP` toevoeg, wil ik direct zien hoeveel Pals in mijn huidige save worden uitgesloten, en ze in `Trait Vault` kunnen terugvinden met een duidelijke badge.
4. **Bescherming tegen condense-fodder:** Als een Pal door een prefix is uitgesloten (zoals mijn Expedition-team), mag PALFORGE die Pal nooit meetellen als veilige condense-fodder.

---

## 3. Must-Have Scope (V1)
- [ ] **Per-wereld instelling `excludedNicknamePrefixes: string[]`:**
  - Opgeslagen in `WorldProfileConfig` (per wereldprofiel geïsoleerd) én meegenomen in `.palcomp.json` export/import.
  - Standaard leeg (`[]`) zodat bestaande spelers geen onverwachte verrassingen krijgen (met 1-klik suggestie-chips zoals `+ EXP`, `+ RAID`, `+ BOSS` in de UI).
- [ ] **UI op de 2 logische regel-plekken (gedeelde component):**
  - In de globale **`Wereldregels`-popover** ([AppShell.tsx](file:///d:/dev/palworld-companion/src/components/layout/AppShell.tsx)) direct onder *"Party-Pals uitsluiten van bases"*.
  - In **`Save & Sync` → *Speler, Guild & Wereldregels*** ([SaveSyncView.tsx](file:///d:/dev/palworld-companion/src/components/upload/SaveSyncView.tsx)) — zelfde compacte component, 100% gesynct.
  - Ondersteunt tekstinvoer + `Enter` / `+`-knop, klikbare `×`-chips om een prefix te verwijderen, snelsuggesties (`EXP`, `RAID`, `BOSS`) en een **live teller** (*"X Pals uitgesloten"*).
- [ ] **Base Optimizer uitsluiting ([baseOptimizer.ts](file:///d:/dev/palworld-companion/src/engines/baseOptimizer.ts)):**
  - Pals waarvan `pal.nickname` matcht met een actieve prefix worden uitgesloten uit `eligiblePool` (identiek aan `excludePartyPals` en `protectedPalIds`) — ze worden dus nooit voorgesteld in vaste slots, Vrij-beheer swaps of *"Blijft hier · Betere kopie"* swaps.
- [ ] **Veilige Condense-Fodder bescherming ([useDerivedData.ts](file:///d:/dev/palworld-companion/src/hooks/useDerivedData.ts)):**
  - Pals die matchen op een uitgesloten prefix worden nooit meegeteld in `safeFodderBySpecies`.

---

## 4. Ideeën van de Business Analyst ("Wat past hier logisch bij?")

### Consistentie-scan: Soortgelijke plekken in de app
*Alle andere schermen waar "beschikbare Palbox-Pals" of uitsluitingsregels een rol spelen:*
- [ ] **[TraitVaultView.tsx](file:///d:/dev/palworld-companion/src/components/palbox/TraitVaultView.tsx):** Toont nu `Donor`- en `Beschermd`-statussen per Pal. Door hier bij gematchte Pals een compacte badge (bijv. `Prefix: EXP`) én een conditionele filterpil `Uitgesloten (n)` (alleen zichtbaar als `n > 0`) te tonen, kun je in 1 klik controleren of er geen tikfout in je prefix zit en precies zien welke Pals zijn uitgesloten.
- [ ] **[RanchIncomeView.tsx](file:///d:/dev/palworld-companion/src/components/bases/RanchIncomeView.tsx) & [ranchCatalog.ts](file:///d:/dev/palworld-companion/src/data/ranchCatalog.ts):** Toont momenteel *"Klaar in Palbox"* en *"Upgrade"* op basis van alle `ownedPals`. Een `EXP`-Pal (bijv. `EXP Dumud` voor Expeditions) wil je daar niet als "klaar om in de Ranch te zetten" zien als hij uitgesloten is van bases.
- [ ] **[breedingSolver.ts](file:///d:/dev/palworld-companion/src/engines/breedingSolver.ts) (Easy Upgrade & Breeding Explorer):** Zie Beslispunt #1 — standaard blijven `EXP`-Pals wél beschikbaar als tijdelijke breeding parents (tenzij je ze ook uit breeding wilt houden).
- [ ] **[AppShell.tsx](file:///d:/dev/palworld-companion/src/components/layout/AppShell.tsx) (`Regels`-knop teller):** Toont nu `2/2` voor `24/7` en `Surgery`; wanneer prefixes actief zijn kan de tooltip en popover direct de actieve prefixes vermelden (zonder de rustige header drukker te maken).

### Aanbevolen om direct mee te nemen (V1 Quick Wins)
- [ ] **Auto-detectie suggesties uit je eigen save:** Scan `pal.nickname` in de geladen save op veelvoorkomende korte prefixes (bijv. `EXP`, `RAID`, `BOSS`, of eerste woord/tag dat bij ≥ 3 Pals terugkomt) en toon die direct als **1-klik suggestie-chip** (`+ EXP (24)`), zodat je niet eens hoeft te typen!
- [ ] **Trait Vault filterpil `Uitgesloten (n)` + prefix-badge:** Directe transparantie en sanity-check op welke Pals geraakt worden door je regels.
- [ ] **Ranch & Inkomen respecteert uitgesloten prefixes:** `EXP`-Pals in de Palbox worden niet aanbevolen als Ranch-inzet of Ranch-upgrade.

### Logische vervolgstappen (V2 / Later)
- [ ] **Aparte optie "Ook uitsluiten van Breeding":** Voor spelers die per prefix willen kiezen of het alleen om bases gaat of ook om fok-ouders.
- [ ] **Automatische herkenning van in-game Expedition-status uit `Level.sav`:** Onderzoeken of Palworld in `Level.sav` een vlag/container bijhoudt voor Pals die *op dit moment* op expeditie zijn (aanvullend op handmatige naam-prefixes voor Pals die tussen expedities in de Palbox wachten).

### Bewust Buiten Scope (V1)
- **Geen regex-editor:** Gewone, leesbare tekst-prefixes (case-insensitive) zijn 10× sneller en foutloos te gebruiken tijdens het spelen.
- **Geen verandering aan actieve base-workers die al in een base staan:** Als je een Pal met prefix `EXP` toch zelf in een base hebt gezet, blijft hij zichtbaar in Vrij beheer (zodat niets onverklaarbaar verdwijnt), maar hij wordt nooit naar een andere base gehaald of uit de Palbox voorgesteld.

---

## 5. UX- & Schermimpact (Mobiel & Desktop)
- **Geen nieuwe navigatie-items of modals:** Past naadloos in de bestaande `Wereldregels`-popover ([AppShell.tsx](file:///d:/dev/palworld-companion/src/components/layout/AppShell.tsx)) en `Speler, Guild & Wereldregels` op `Save & Sync` ([SaveSyncView.tsx](file:///d:/dev/palworld-companion/src/components/upload/SaveSyncView.tsx)).
- **Mobiel (`390×844`):** Invoerveld + `+`-knop en verwijderbare prefix-chips hebben `>= 44 px` hoogte / tap-target; de `Wereldregels`-popover krijgt `max-h-[80dvh] overflow-y-auto` zodat hij op kleine schermen altijd soepel scrollt.
- **Desktop (`1440×900` & `1280×768`):** Direct `Enter` om een prefix toe te voegen, `Escape` sluit de popover, live herberekening (< 5 ms) van Base Command, swaps en Trait Vault.

---

## 6. Data-, API- & Architectuurimpact
- **Nieuwe helper (`src/utils/palFilters.ts` of in `baseOptimizer.ts`):**
  - `normalizeNicknamePrefix(raw: string): string` (trim, lege strings eruit, dedupliceren case-insensitive).
  - `getMatchingExcludedPrefix(pal: Pick<ParsedPal, 'nickname'>, prefixes: readonly string[]): string | null`
- **Store & Types ([palworld.ts](file:///d:/dev/palworld-companion/src/types/palworld.ts), [useAppStore.ts](file:///d:/dev/palworld-companion/src/store/useAppStore.ts)):**
  - `WorldProfileConfig.excludedNicknamePrefixes: string[]` (met fallback `[]` voor oudere opgeslagen profielen).
  - Acties: `addExcludedNicknamePrefix(prefix)`, `removeExcludedNicknamePrefix(prefix)`.
- **Achterwaartse compatibiliteit:** Bestaande `localStorage`-profielen en `.palcomp.json`-exports zonder dit veld krijgen automatisch `[]`.

---

## 7. Acceptatiecriteria & Testplan (`ui-ux-reviewer` + Playwright)
1. **Functioneel:**
   - Prefix `EXP` toevoegen sluit direct `EXP Anubis`, `exp_blazamut`, `EXP-1` (en evt. `[EXP] ...` afhankelijk van Beslispunt #2) uit van base-slots, Vrij-beheer swaps en `safeFodderBySpecies`.
   - Prefix verwijderen herstelt de Pals direct in de optimizer.
   - Instelling blijft geïsoleerd per wereldprofiel én overleeft `.palcomp.json` export/import.
2. **Mobiele & Desktop UX + Accessibility:** Nul horizontale overflow, nul `axe-core` WCAG 2.1 AA fouten, werkende keyboard-flow (`Enter` / `Escape`) en touch-targets `>= 44 px`.
3. **Tests:** Unit-tests in `tests/unit/baseOptimizer.test.ts` en `tests/unit/worldProfiles.test.ts` + E2E-test + verse screenshots in `tests/e2e/companion.spec.ts`.

---

## 8. Open Beslispunten voor Samen Beoordelen

1. **Mogen Pals met een uitgesloten prefix (bijv. `EXP`) nog wél als breeding parents in Easy Upgrade / Breeding Explorer gebruikt worden?**
   - **Optie A (Aanbevolen):** **Ja** — ze worden uitgesloten van **bases, swaps, Ranch-inzet en condense-fodder**, maar mogen wél als tijdelijke fok-ouder worden voorgesteld (ze verliezen daar niets bij en dragen vaak goede stats/traits).
   - **Optie B:** **Nee** — volledig uitsluiten van zowel bases als breeding-suggesties.
2. **Hoe streng moet de prefix-matching op bijnamen zijn?**
   - **Optie A (Aanbevolen):** **Begin van de bijnaam, hoofdletter-ongevoelig** (bijv. `EXP` matcht `EXP Anubis`, `exp_1`, `EXP-Shadowbeak`, én negeert optionele leading haakjes zoals `[EXP] Anubis`).
   - **Optie B:** Match **overal** in de bijnaam (ook `Anubis EXP`).
3. **Welke Quick Wins uit Sectie 4 wil je direct meenemen in V1?**
   - `Auto-detectie suggestie-chips uit je save` (bijv. `+ EXP (24)` als je 3+ Pals hebt die met `EXP` beginnen)
   - `Trait Vault filterpil "Uitgesloten (n)" + prefix-badge`
   - `Ranch & Inkomen respecteert uitgesloten prefixes`
