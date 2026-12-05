# PALFORGE — Palworld Base & Breeding Companion (v1.0.5)

Een 100% client-side companion web-app voor **Palworld v1.0.5** die jouw eigen `Level.sav` (Singleplayer of Dedicated Server), `Players/<GUID>.sav`, `*_dps.sav` en `GlobalPalStorage.sav` direct in je browser uitleest — zonder uploads naar externe servers.

## Belangrijkste Features
- **100% Client-Side Save Parser (Web Worker):** Ondersteunt `PlZ` (single/double zlib), `PlM` (Oodle Kraken via WASM), world `.zip`-archieven, `GlobalPalStorage.sav` en `.palcomp.json`.
- **Multi-Base Command & Live Action Queue:** Conflict-vrije toewijzing van je beste Pals over al je bases op prioriteitsvolgorde (`#1`, `#2`, `#3`), eerlijke **Roster Fit %** + `Gem. Lv`, exacte Palbox-coördinaten (`P.4 · S.12`), pinnen (`🔒`), en 1-klik Base Templates.
- **Easy Upgrade Mode (Surgery & Breeding Lab):** Progression-aware **`Haalbaar Nu`** vs. **`Endgame BiS`**, directe **Pal Surgery Table** fixes (0 eieren), 1- en 2-staps breeding-paden uit je eigen Palbox, **Pal Reverser** hints en **Applied Work Suitability Books** waarschuwingen.
- **Trait Vault & Trait Donor Radar:** Doorzoek al je Pals over Bases, Palbox, Party en DPS, onderscheid **Actief** vs. **Gepland**, bescherm zeldzame Rainbow Trait Donors tegen per ongeluk condensen en bekijk veilige ★4 condense fodder.
- **Palworld Visual Identity & In-App Handleiding:** 288 lokaal gebundelde Pal-portretten, Work Suitability- en Element-iconen, Pal Sphere-embleem, Donker/Licht thema-switcher in het hamburgermenu en een uitgebreide ingebouwde handleiding (sneltoets `?`).

## Lokaal starten

```bash
npm install
npm run dev
```

## Scripts
- `npm run dev` — Start de Vite ontwikkelserver
- `npm run build` — Typecheck + productie-build naar `dist/`
- `npm run preview` — Bekijk de productie-build op `http://127.0.0.1:4173`
- `npm test` — Draai alle Vitest unit tests
- `npm run test:e2e` — Draai alle Playwright Desktop (`1440×900`) & Mobile (`390×844`) E2E tests
- `npm run fetch:icons` — Haal Pal-icons (opnieuw) op naar `public/icons/pals/`

## Tech Stack
React 19 · TypeScript · Vite 6 · Tailwind CSS v4 · Zustand · Radix UI · fflate · ooz-wasm · Vitest · Playwright
