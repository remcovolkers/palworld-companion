import type { BaseRoleType } from '../types/palworld';

export type GuideSectionId =
  | 'quickstart'
  | 'base_command'
  | 'global_rules'
  | 'easy_upgrade'
  | 'eggs'
  | 'trait_vault'
  | 'legend';

export interface GuideFeatureCard {
  title: string;
  badge?: string;
  whatItDoes: string;
  whenToUse: string;
  tips?: string[];
}

export interface GuideSection {
  id: GuideSectionId;
  shortTitle: string;
  title: string;
  subtitle: string;
  intro: string;
  cards: GuideFeatureCard[];
}

export const ROLE_MECHANICS_SUMMARY: Array<{
  role: BaseRoleType;
  title: string;
  rule: string;
}> = [
  {
    role: 'mining',
    title: 'Productie (Mining, Handiwork, Kindling, Watering, Planting, Gathering, Lumbering, Electric, Medicine)',
    rule: 'Schaalt op Suitability Lv (incl. ★4 +1 Lv en Applied Books) × Work Speed passives × Pal Souls × 24/7 uptime.',
  },
  {
    role: 'transporting',
    title: 'Transporting (Logistiek)',
    rule: 'Schaalt uitsluitend op Transport Lv (stack-grootte) × Movement Speed (Swift / Runner / Nimble / Legend) × 24/7 — Work Speed doet hier niets!',
  },
  {
    role: 'ranch_specific',
    title: 'Ranching (Mozzarina, Chikipi, Beegarde, etc.)',
    rule: 'Condense ★-rank is verreweg het belangrijkst (★4 geeft tot 4× zoveel drops per cyclus), gevolgd door 24/7 en Work Speed.',
  },
  {
    role: 'cooling',
    title: 'Cooling (Food Box / Crusher)',
    rule: '24/7 uptime (Dark-type of Nocturnal) + lage SAN/honger-drain zijn cruciaal zodat voedsel ’s nachts niet bederft.',
  },
  {
    role: 'aura_support',
    title: 'SAN / Crop Aura Support',
    rule: 'Pals met een passieve base-aura (zoals Shroomer / Shroomer Noct voor -15% SAN-drain) schalen mee met hun Condense ★-rank.',
  },
];

export const USER_GUIDE_SECTIONS: GuideSection[] = [
  {
    id: 'quickstart',
    shortTitle: 'Snelstart & Save',
    title: 'Snelstart: Save Uploaden & Syncen',
    subtitle: '100% lokaal in je browser — jouw save verlaat nooit je PC',
    intro:
      'PALFORGE leest je echte Palworld save-bestanden (PlZ zlib én PlM Oodle Kraken) direct in je browser via een Web Worker. Daardoor werken alle analyses op jouw eigen bases, Palbox, Party en Dimensional Pal Storage.',
    cards: [
      {
        title: '1-Klik Map-Koppeling (Live Verversen)',
        badge: 'Nieuw · Chrome/Edge',
        whatItDoes:
          'Via de standaard File System Access API koppel je 1× je World-map (waar Level.sav en Players/ staan). Daarna verschijnt rechtsboven in de balk (en op Eieren, Ranch & Actieve Pennen) een 1-klik "Ververs"-knop waarmee je save binnen een seconde opnieuw wordt uitgelezen — 100% lokaal, zonder Python-script of externe server.',
        whenToUse:
          'Ideaal tijdens het fokken of ombouwen van bases: broed eieren uit, klik op Ververs en zie direct je nieuwe hatches, IV’s, eierlocaties en Ranch-voorraad.',
      },
      {
        title: 'Level.sav + Players/<GUID>.sav uploaden',
        badge: 'Aanbevolen',
        whatItDoes:
          'Leest al je Pals, bases, base-levels, passives, ★ condense-sterren, Pal Souls, Applied Books en exacte Palbox-coördinaten uit.',
        whenToUse:
          'Start elke speelsessie (of na een grote vang-/fokronde) door je world-map of Level.sav + je <GUID>.sav spelerbestand samen te selecteren in Save & Sync.',
        tips: [
          'Kies "Hele World-Map kiezen" of selecteer Level.sav én 00000000000000000000000000000001.sav samen zodat Party- en Palbox-slots 100% kloppen.',
          'Her-uploaden bewaart automatisch je eigen basenamen, prioriteiten, gepinde Pals en beschermde Pals.',
        ],
      },
      {
        title: 'Singleplayer, Dedicated Server & Global Palbox',
        whatItDoes:
          'Herkent automatisch of je in Singleplayer of op een Dedicated Server speelt. Met de Speler-selector en "Hele Guild meenemen" kies je welke Pals en bases meedoen.',
        whenToUse:
          'Speel je op een server zonder admin-toegang tot Level.sav? Upload dan je lokale GlobalPalStorage.sav voor directe analyse van je Global Palbox.',
      },
      {
        title: 'Party-Pals uitsluiten van bases',
        whatItDoes:
          'Houdt je 5 actieve Party-Pals (mounts, fighters en Galeclaw/gliders) buiten de base-optimalisatie zodat ze niet als base-worker worden voorgesteld.',
        whenToUse:
          'Laat deze standaard AAN staan tijdens normaal spelen; zet hem alleen uit als je tijdelijk een base-Pal in je party meedraagt.',
      },
      {
        title: 'Portable .palcomp.json Export',
        badge: 'Mobiel',
        whatItDoes:
          'Exporteert een compact JSON-bestand met jouw hele snapshot, base-instellingen én Feedback Hub-items (enkele KB’s i.p.v. een 40 MB .sav).',
        whenToUse:
          'Ideaal als je PALFORGE op je telefoon of tablet naast je monitor wilt openen terwijl je in-game je Palbox-swaps afvinkt.',
      },
      {
        title: 'Feedback Hub & Copy to Prompt (sneltoets F)',
        badge: 'Nieuw',
        whatItDoes:
          'Klik op het 💬-icoon rechtsboven (of druk overal op F) om tijdens het gebruiken van de app direct een bug, idee of UX-punt vast te leggen — inclusief automatische PALFORGE-schermcontext, 1-klik Auto-screenshot en Ctrl+V screenshot plakken. In de Feedback Hub (via het ☰-menu) kopieer je losse punten of je hele open backlog met één klik als kant-en-klare prompt.',
        whenToUse:
          'Verzamel tijdens het spelen rustig al je wensen en verbeterpunten per scherm, en klik daarna op "Copy to prompt (N)" om er direct samen op door te itereren.',
      },
    ],
  },
  {
    id: 'base_command',
    shortTitle: 'Base Command',
    title: 'Multi-Base Command & Live Action Queue',
    subtitle: 'Verdeel je beste Pals conflict-vrij over al je bases',
    intro:
      'Multi-Base Command berekent met een wiskundige matching-engine de optimale verdeling van al je beschikbare Pals over al je bases tegelijk — elke Pal wordt maximaal één keer toegewezen.',
    cards: [
      {
        title: 'Base Prioriteit (#1, #2, #3) met ↑ / ↓',
        whatItDoes:
          'Bases worden strikt in prioriteitsvolgorde gevuld: Base #1 krijgt eerste keus uit je sterkste Pals, Base #2 kiest uit de rest, enzovoort.',
        whenToUse:
          'Zet je belangrijkste productie- of mijn-base op #1 zodra meerdere bases om dezelfde top-Pals concurreren (bijv. Anubis of Astegon).',
      },
      {
        title: 'Roster Fit % & Gem. Lv Ring',
        badge: 'Eerlijke score',
        whatItDoes:
          'De ring toont hoe dicht je huidige base zit bij het beste resultaat dat je NU uit je eigen collectie kunt halen (tot 100% zodra alle swaps zijn uitgevoerd). "Gem. Lv" geeft je gemiddelde work suitability-level als voortgangsindicatie.',
        whenToUse:
          'Gebruik Roster Fit % om in één oogopslag te zien welke base de grootste directe winst oplevert met Pals die je al bezit.',
      },
      {
        title: 'Actieve Worker-kaarten, Vervang door & Live Action Queue',
        whatItDoes:
          'Op gekoppelde save-bases toont elke kaart bovenaan direct de Pal die nú op dat slot actief is. Is er een sterkere kandidaat beschikbaar, dan verschijnt onderin een compact "Vervang door"-blok (of "Plaats"-blok bij een leeg base-slot) met exacte Palbox-/base-coördinaten (P.4 · S.12) en de reden. Vink uitgevoerde swaps af in de Live Action Queue om de kaart direct om te zetten naar de nieuwe Pal ("Swap uitgevoerd ✓").',
        whenToUse:
          'Open dit scherm op je tweede monitor of telefoon terwijl je bij je Palbox staat: vergelijk direct je huidige worker met het "Vervang door"-voorstel, pak de Pal van P.4 · S.12, vink af en ga door.',
      },
      {
        title: 'Pinnen (🔒), Lege Custom Base & Base-brede Traits',
        whatItDoes:
          'Met het slotje (🔒) zet je de getoonde actieve Pal vast op dit slot — op een kaart met "Vervang door" houd je zo juist je huidige worker vast zodat hij niet wordt vervangen. Via "+ Base Template" → "Lege / Custom Base" start je écht blanco (0 rollen) en kies je direct gewenste base-traits (die ook doorwerken in Easy Upgrade), 1-klik modules zoals "Eigen food productie" of "Cake & Ranch", en losse rol-chips.',
        whenToUse:
          'Gebruik 🔒 als je een favoriete worker bewust wilt laten staan, en gebruik de Lege Custom Base of "Rollen leegmaken" in Base & Traits zodra je een eigen combinatie (zoals eigen voedselproductie + gewenste traits) wilt samenstellen.',
        tips: [
          'Laat je op een echte save-base de rollen leeg (of stel je maar een deel in, bijv. alleen 4× Eigen food productie)? Dan blijven alle overige actieve Pals zichtbaar onder "Vrij beheer / Zonder vast quota". Klik daar direct 1 of meerdere werkskills (bijv. Mining + Kindling) aan als vereiste voor gerichte swaps én multi-skill Easy Upgrades.',
          'Voor Ranching worden uitsluitend upgrades voorgesteld met dezelfde Ranch-drop (bijv. Lamball → Melpaca voor Wool, of Dumud → Dumud Gild voor Oil — nooit Depresso voor een Mozzarina).',
          'Transporting (Move Speed), Cooling (24/7 & Sustain), Breeding en SAN Aura behouden automatisch hun eigen slimme rol-profiel, tenzij je ze per rol aanpast.',
        ],
      },
      {
        title: 'Ranch & Passief Inkomen + Mounts (sub-tabs)',
        badge: 'v1.0.5',
        whatItDoes:
          'De sub-tab "Ranch & Inkomen" checkt alle 18 Palworld v1.0.5 Ranch-items (Essentieel zoals Milk/Egg/Honey/Pal Oil/Leather/Organs en Extra zoals High Quality Cloth/Gold/Mushrooms), telt je MonsterFarm-capaciteit, leest je echte item-voorraad uit en waarschuwt wanneer je Monitoring Stand afleidende taken aan laat staan (of Farming uit heeft gezet). De sub-tab "Mounts" rangschikt je snelste Vliegende & Zwemmende mounts inclusief speed-passives en Saddle Tech Levels.',
        whenToUse:
          'Open "Ranch & Inkomen" als een Cake- of crafting-ingrediënt opraakt om direct te zien welke Pal al in je Palbox (P.x · S.y) klaarstaat. Gebruik "Mounts" om je snelste vlieger of zwemmer met 1 blik terug te vinden.',
      },
    ],
  },
  {
    id: 'global_rules',
    shortTitle: '24/7 & Surgery',
    title: 'Globale Regels in de Topbalk',
    subtitle: 'Twee krachtige schakelaars die elke berekening direct bijsturen',
    intro:
      'Rechtsboven in de balk staan de twee spelregels die het meeste invloed hebben op zowel je Base Command als je Easy Upgrade breeding-adviezen.',
    cards: [
      {
        title: '24/7 Nacht-modus (• 24/7)',
        badge: 'Standaard AAN',
        whatItDoes:
          'Waardeert Pals die ’s nachts doorwerken volledig op 100% uptime. Dark-type Pals werken van nature gratis 24/7 (en hebben dus géén Nocturnal-slot nodig); niet-Dark Pals krijgen Nocturnal of Vampiric in hun doelbuild.',
        whenToUse:
          'Laat AAN staan op dedicated servers of als je vaak door de nacht heen speelt. Zet UIT als je in singleplayer elke nacht direct gaat slapen — dan zijn 4 pure Work Speed traits sterker dan Nocturnal.',
      },
      {
        title: 'Pal Surgery Table (🔧 Surgery)',
        badge: 'Tech Lv 38+',
        whatItDoes:
          'Scheidt traits die je in 20 seconden direct kunt implanteren (0 eieren!) van zeldzame Rainbow traits die je eerst moet fokken. In Easy Upgrade kun je ook je ontgrendelde permanente vendor-implants (Artisan & Runner) aan- of uitzetten.',
        whenToUse:
          'Zet AAN zodra je de Pal Surgery Table hebt vrijgespeeld (Tech Lv 38). Speel je nog early-game onder Lv 38? Zet Surgery tijdelijk UIT voor pure breeding-paden zonder Surgery-stappen.',
      },
    ],
  },
  {
    id: 'easy_upgrade',
    shortTitle: 'Breeding & Pens',
    title: 'Breeding Workspace: Easy Upgrade, Explorer & Actieve Pennen',
    subtitle: 'Base-upgrades, vrije breeding-calculator en multi-pen focus tracker',
    intro:
      'Onder de hoofdtab "Breeding" vind je drie naadloos gekoppelde tools: Easy Upgrade (base-gedreven), Breeding Explorer (vrij zoeken op alle 312 Pals) en Actieve Pennen (multi-pen focus & live hatch-verificatie).',
    cards: [
      {
        title: 'Haalbaar Nu vs. Endgame BiS',
        badge: 'Slimme auto-keuze',
        whatItDoes:
          '"Haalbaar Nu" toont uitsluitend 100% uitvoerbare upgrades (Instant Surgery of 1-/2-staps fokroutes uit jouw eigen Palbox, inclusief geslachtsvalidatie als Surgery UIT staat) — dus nooit onbereikbare Lv 80 endgame Pals. "Endgame BiS" toont de ultieme Rainbow-meta inclusief vang- en foktips wanneer een trait of route nog ontbreekt.',
        whenToUse:
          'De app kiest automatisch "Haalbaar Nu" zolang je nog 0 Rainbow base-traits bezit, en schakelt naar "Endgame BiS" zodra je ze hebt. Zowel de werkskill-sprong (bijv. Kindling Lv 1 → Lv 3) als de passives staan direct naast elkaar in de Inspector.',
      },
      {
        title: 'Upgrade huidige soort vs. Upgrade naar betere soort',
        whatItDoes:
          '"Huidige soort" verbetert je bestaande worker (via Instant Surgery of een nieuw ei van dezelfde soort — je oude ★ condense-sterren gaan 1-op-1 mee via de Pal Condenser!). "Betere soort" zoekt direct een sterkere species die je in 1 of 2 stappen uit je eigen Palbox kunt fokken.',
        whenToUse:
          'Gebruik "Huidige soort" als je al een goede species hebt (of een ★3/★4 Pal wilt behouden). Gebruik "Betere soort" om snel naar hogere suitability-levels te klimmen (bijv. Tanzee → Mossanda of Digtoise → Astegon).',
      },
      {
        title: 'Instant Surgery, 1-/2-Step Breeding & Stoor-traits',
        whatItDoes:
          'Instant Surgery (groen) kost 0 eieren en behoudt al je ★-sterren én Applied Books. Bij 1- of 2-staps breeding kiest de solver automatisch je schoonste ouders met zo min mogelijk stoor-traits, en waarschuwt wanneer je een Pal Reverser (♂↔♀) nodig hebt.',
        whenToUse:
          'Werk de lijst van boven naar beneden af: uitvoerbare routes staan altijd bovenaan en zijn gerangschikt op de hoogste output-winst (ROI).',
      },
      {
        title: 'Comfortabele Vangzones (Direct Vangen & Vang 1 + Breed)',
        badge: 'Nieuw',
        whatItDoes:
          'Met de knop "Vangzones" in Easy Upgrade kies je met 1 klik de regio’s waar je comfortabel Pals kunt vangen (bijv. Tot Lv 20, Tot Lv 35 of losse eilanden). De optimizer rekent die soorten dan mee als "Direct Vangen (0 eieren)" of "Vang 1 Ouder + Breed" inclusief exacte zone, level, dag/nacht-melding, kaartcoördinaat en gewenst geslacht.',
        whenToUse:
          'Handig zodra je sterker wordt en nieuwe gebieden vrijspeelt: over-leveled Alpha-bosses blijven netjes in aparte Alpha-tiers zodat lage zones altijd realistisch blijven.',
      },
      {
        title: 'Applied Work Suitability Books Waarschuwing',
        badge: 'Veiligheid',
        whatItDoes:
          'Detecteert automatisch wanneer een worker schaarse Work Suitability Books heeft gekregen en waarschuwt duidelijk dat boeken verloren gaan als je hem vervangt door een nieuw gefokte Pal.',
        whenToUse:
          'Zie je de oranje "Books" waarschuwing? Kies dan liever voor een directe Pal Surgery Table fix op de huidige Pal i.p.v. opnieuw fokken.',
      },
      {
        title: 'Breeding Explorer (Hoe maak ik X · Pal A + B · Met 1 ouder)',
        badge: 'Nieuw',
        whatItDoes:
          'Vrije Palworld v1.0.5 breeding-calculator met drie modi, directe 1- en 2-staps paden uit jouw eigen Palbox (inclusief P.x · S.y coördinaten), Ranch-drop badges én Wild Egg / Wildlife Sanctuary vanghints.',
        whenToUse:
          'Als je een specifieke combat-, mount- of Ranch-Pal wilt fokken buiten je vaste base-rollen om. Klik op "Zet in Pen" om het recept direct te volgen.',
      },
      {
        title: 'Actieve Pennen (Multi-Pen Tracker, Cakes & Hatch Check)',
        badge: 'Nieuw',
        whatItDoes:
          'Volgt meerdere Breeding Pens tegelijk met vrij doel-aantal (1–999) of Condense-presets (1★=4, 2★=20, 3★=52, 4★=116), rekent automatisch je totale Cake-behoefte uit, toont live eiertellingen uit je save en herkent nieuwe Lv. 1 hatches op gewenst geslacht, passives én IV’s.',
        whenToUse:
          'Pin lopende projecten via "Zet in Pen" (vanuit Easy Upgrade of Explorer). Bij 2-staps paden schakel je met 1 klik "Door naar Stap 2" zodra Stap 1 is uitgebroed.',
      },
    ],
  },
  {
    id: 'eggs',
    shortTitle: 'Eieren & Cakes',
    title: 'Eieren Overzicht (100% Spoiler-vrij) & Cake Spiekbriefje',
    subtitle: 'Volg al je gebroede eieren per Pal en per kist/incubator zonder spoilers',
    intro:
      'De hoofdtab "Eieren" scant je Breeding Farms, Incubators, base-kisten, Guild Chest en eigen tas read-only. Je ziet precies waar welke zelf gebroede eieren liggen — en wanneer een pen bijna vol zit (20/20).',
    cards: [
      {
        title: '100% Spoiler-vrij beleid',
        badge: 'Streng gewaarborgd',
        whatItDoes:
          'Toont uitsluitend de soort van jouw zelf gebroede eieren (wat je toch al weet van de ouders) en de opslaglocatie. Passives, IV’s, geslacht, Alpha-status en de inhoud van wilde geraapte eieren worden bewust NOOIT uitgelezen of getoond.',
        whenToUse:
          'Altijd veilig om open te houden zonder de spanning van het uitbroeden te verpesten.',
      },
      {
        title: 'Per Pal vs. Per Plek / Kist & Pen-vol waarschuwing',
        whatItDoes:
          'Wissel tussen groepering per Pal-soort of per concrete kist/incubator/base. Zodra een Breeding Pen 18 of meer van de maximale 20 eieren bevat, springt die kaart automatisch naar boven met een waarschuwing zodat de productie niet stilvalt.',
        whenToUse:
          'Check snel waar nog vrije Incubators zijn of in welke kist je vergeten eieren liggen voordat je een nieuwe fokronde start.',
      },
      {
        title: 'Cake & Condense Spiekbriefje',
        badge: 'Handig',
        whatItDoes:
          '1 Cake = 5× Flour, 8× Red Berries, 7× Milk, 8× Egg, 2× Honey (bederft nooit in de Breeding Farm-box!). Voor Condensing zijn in totaal nodig: ★1 = 4, ★2 = 20 (+16), ★3 = 52 (+32), ★4 = 116 (+64) extra duplicaten.',
        whenToUse:
          'Gebruik de Condense-presets (4 / 20 / 52 / 116) in Actieve Pennen om precies genoeg Cakes klaar te zetten.',
      },
    ],
  },
  {
    id: 'trait_vault',
    shortTitle: 'Trait Vault',
    title: 'Trait Vault, Donor Radar & Condense Veiligheid',
    subtitle: 'Doorzoek je hele collectie en voorkom kostbare condense-fouten',
    intro:
      'Trait Vault geeft je één doorzoekbaar overzicht van al je Pals verspreid over Bases, Palbox, Party en Dimensional Pal Storage (DPS) met live tellers per locatie.',
    cards: [
      {
        title: 'Actief (groen) vs. Gepland (blauw)',
        whatItDoes:
          '"Actief: Base 1" betekent dat deze Pal volgens je save nú al op die base staat. "Gepland: Base 2" betekent dat de Pal nog in je Palbox/DPS staat, maar door Base Command is geselecteerd als aanbevolen swap.',
        whenToUse:
          'Handig wanneer je wilt controleren of je een Pal uit je Palbox veilig kunt weggooien of dat hij al is ingepland voor een van je bases.',
      },
      {
        title: 'Trait Donor Radar (Niet condensen!)',
        badge: 'Bescherming',
        whatItDoes:
          'Markeert automatisch je 3 schoonste dragers per zeldzame Rainbow trait (Remarkable Craftsmanship, Swift, Vampiric, Legend, Heart of the Immovable King, Mastery of Fasting).',
        whenToUse:
          'Check het filter "Trait Donors" voordat je gaat opruimen of condensen, zodat je nooit per ongeluk je enige schone Swift- of Remarkable-drager vernietigt.',
      },
      {
        title: 'Beschermen (🛡️ / 🔒) & Veilige Fodder',
        whatItDoes:
          'Met het schild-icoon op een Pal-kaart bescherm je een Pal zodat Base Command hem nooit inplant (bijv. je raid-boss team). Rechtsonder op elke kaart toont "X fodder" hoeveel veilige 0★ duplicaten zonder Books/Donor-status je vrij kunt condensen.',
        whenToUse:
          'Bescherm je favoriete combat-Pals één keer (blijft bewaard bij her-uploads) en gebruik de fodder-teller om snel richting ★4 te condensen.',
      },
      {
        title: 'IV-waarden (HP/ATK/DEF) & Eierbadges',
        badge: 'Nieuw',
        whatItDoes:
          'Elke Pal toont nu zijn exacte Individual Values (0–100) plus gemiddelde (bijv. "IV 92 · 95/90/91") en is direct sorteerbaar op "Hoogste IV". Soorten waarvan je zelf gebroede eieren hebt liggen krijgen een klikbare eierbadge naar de Eieren-tab.',
        whenToUse:
          'Sorteer op "Hoogste IV" wanneer je combat-Pals of perfecte fokouders zoekt om sterke stats door te geven.',
      },
    ],
  },
  {
    id: 'legend',
    shortTitle: 'Legenda & Iconen',
    title: 'Legenda: Passive Tiers, Iconen & Rol-Regels',
    subtitle: 'Snelle naslag voor kleuren, symbolen en Palworld-mechanieken',
    intro:
      'Elke kleur en elk symbool in PALFORGE heeft één vaste betekenis, zodat je de app zelfs vanaf een tweede monitor direct kunt scannen.',
    cards: [],
  },
];
