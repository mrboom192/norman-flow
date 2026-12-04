This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

# Norman Flow – Build Instructions (React Native + Expo)

Nov 14, 2026 · @awa

## 1. Agent brief

Build **Norman Flow**, a React Native + Expo app that turns the City of Norman's raw traffic, collision and road-segment files into **8 ranked lists of road segments, one per city ward**. It is the team's entry for the OU MIS Data Analytics Case Competition; City staff will reuse it to rerun the analysis when new data arrives.

**Users:** City of Norman transportation staff and competition judges. Assume they are not programmers.

**Design reference:** the [Norman Flow design canvas](https://claude.ai/artifact/P2LHhV8uYdaQPPiEfRf8yb) has six screens: Welcome, Home, Search (map), Rankings, Chatbot and Menu. Match its layout, copy and colors. Section 6 describes each screen in words.

**Hard rules for the agent**

- The app outputs **ranked lists only**. It never recommends projects, costs or fixes.
- Never invent or hard-code results. Every rank, V/C ratio and collision count comes from the pipeline in section 4. Show an em dash (—) until a value is computed.
- The whole analysis must rerun from the raw files with no manual cleaning. Column names and order will change between years, so map columns by aliases (section 3), not by position.
- Keep the analysis code free of React Native imports so it runs in Node and in unit tests.
- Rankings must be exportable to Excel (.xlsx). The City already works in macro-enabled Excel.
- When a rule here is unclear, stop and list it under Open questions (section 8) instead of guessing.

## 2. Tech stack and setup

Use the current stable Expo SDK with TypeScript and Expo Router, targeting iOS, Android and web. Start with `npx create-expo-app@latest norman-flow` and check each library below against that SDK with `npx expo install`, not hand-picked versions.

| Need             | Library                                              | Notes                                                                                   |
| ---------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Navigation       | expo-router                                          | Tabs layout: Home, Search, Ranks, Chatbot, Menu; Welcome as a modal                     |
| Map              | react-native-maps                                    | Polylines for segments, polygons for wards; on web use react-native-svg drawing instead |
| Drawing          | react-native-svg                                     | Map fallback, icons, logo                                                               |
| File import      | expo-document-picker, expo-file-system               | Accept .xlsx, .csv, .kml, .kmz                                                          |
| Excel read/write | xlsx (SheetJS)                                       | Parse inputs, export rankings                                                           |
| KML / KMZ        | jszip, @xmldom/xmldom, @tmcw/togeojson               | Unzip KMZ, parse to GeoJSON                                                             |
| Geometry         | @turf/turf                                           | Point-to-line distance, offsets along a line, point in polygon                          |
| State            | zustand                                              | One store for datasets, results and settings                                            |
| Storage          | expo-sqlite or AsyncStorage                          | Keep the last imported data and results on the device                                   |
| Share / export   | expo-sharing                                         | Hand the exported .xlsx to Mail, Files or Drive                                         |
| Fonts            | @expo-google-fonts/fredoka, @expo-google-fonts/inter | Headings / body                                                                         |
| Video            | expo-video                                           | "How to use the app" walkthrough                                                        |
| Tests            | jest (jest-expo preset)                              | Run the analysis on the sample files                                                    |

**Folder structure**

```
app/
  _layout.tsx          root stack; shows Welcome on first launch
  welcome.tsx          modal
  (tabs)/_layout.tsx   bottom tab bar
  (tabs)/index.tsx     Home
  (tabs)/search.tsx    Map + segment details
  (tabs)/ranks.tsx     Rankings
  (tabs)/chat.tsx      Chatbot
  (tabs)/menu.tsx      Files, Resources, Settings, Credits
src/
  analysis/            pure TypeScript, no React Native imports
    parse/             kml.ts, traffic.ts, collisions.ts, columns.ts
    segments.ts        segment model + ward assignment
    capacity.ts        ACOG table + lane lookup
    matchTraffic.ts    traffic count -> segment
    matchCollisions.ts collision -> segment
    rank.ts            per-ward rankings
    pipeline.ts        runs everything, returns Results
  components/          WardPicker, SegmentRow, StatTile, MapView, TabBar
  store/               zustand store
  theme/               colors.ts, type.ts
  config/              columnAliases.json, capacity.json
assets/data/           the provided sample files, bundled for first launch
__tests__/
```

## 3. Data inputs

The app reads five kinds of input. Bundle the provided files in `assets/data/` as the default dataset, and let users replace any of them from Home or the map.

| File                                                                                      | What it holds                                                                                           | Key fields                                                                                                                                                                                                                                                                                 | Parsing notes                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Road_Segments.kmz                                                                         | 8 ward polygons; 321 road segments ≥ 1 mi (folder "02 … BLUE") and 12 shorter roads (folder "03 … RED") | Placemark name `ROAD \| i of n \| x mi`; description fields: Road, Segment length (miles), Full road total (miles), Segment within road, Ward majority, Wards touched, Start/End latitude/longitude, GIS lane count, GIS travel direction, ACOG facility category, Classification coverage | Unzip, parse KML. Split the description on `<br>` into `key: value` pairs. Lane count can read `4 (59.4%); Not mapped (40.6%)`: keep the number and the coverage %                                                         |
| Norman_Traffic_AnalysisOCT22.xlsx                                                         | City traffic counts for FY19, FY21, FY23, FY25, FY26 (about 100 each, 500 total)                        | Raw sheets: road (On / ON_ROAD), From, To, Latitude, Longitude, count. Sheet Traffic_Combined is already normalized: Source_Year, Loc_ID, Road_Name, From, To, Latitude, Longitude, Traffic_Volume, Count_Date, Source_File                                                                | Prefer the Raw_FY sheets so new years work. Counts may be text like `NB 2,009vpd - 55mph / SB 1,889vpd - 61mph (3/31/23)`: sum the vpd numbers for both directions                                                         |
| Traffic_Project_OU_FALL_PROJECT.xlsx (same tables in the traffic workbook's Raw\_ sheets) | 23,595 collision records, 2016 to 2026                                                                  | Base_Data: Year, AccidentNumber, AccidentDatetime, From_At (At / From), Direction (e.g. DirectionSouth), Distance (feet, zero-padded "0035"), StreetPrefix, StreetName, StreetType, StreetSuffix, XStreet… (cross street), Lat, Lon, CauseCode                                             | Other sheets join on AccidentNumber: NumOfVehicles, Unit_Type, VehConfiguration, Road_Surface, Vehicle_Occupants, OP_Used. vsCODES maps numeric codes to descriptions. Keep every column: do not drop data during cleaning |
| pdicollisionsq-2016.xlsx                                                                  | 2016 police export, one row per vehicle unit                                                            | CaseNumber, street fields, UnitNumber, UnitType, ContributingFactors                                                                                                                                                                                                                       | Deduplicate on CaseNumber before counting                                                                                                                                                                                  |
| ACOG capacity guidelines (PDF)                                                            | Daily capacity by facility type                                                                         | See table below                                                                                                                                                                                                                                                                            | Store as `config/capacity.json`, editable without code changes                                                                                                                                                             |
| odot_aadtc shapefile (EPSG:32124)                                                         | ODOT traffic count stations                                                                             | AADT per station                                                                                                                                                                                                                                                                           | Optional extra source; reproject to WGS84 before use                                                                                                                                                                       |

**ACOG capacities (vehicles per day).** V/C uses the LOS E column.

| Facility type                      | LOS C (2020 plan) | LOS E (2025 plan) |
| ---------------------------------- | ----------------- | ----------------- |
| 2-lane arterial                    | 10,000            | 17,100            |
| 4-lane arterial, undivided         | 22,000            | 34,200            |
| 4-lane arterial, divided           | 26,000            | 38,000            |
| 5-lane arterial (center turn lane) | 24,000            | 36,000            |
| 6-lane arterial, undivided         | 32,000            | 52,300            |
| 6-lane arterial, divided           | 40,000            | 58,000            |
| One-way street, per lane           | 6,000             | 11,000            |
| 4-lane expressway                  | 52,000            | 80,000            |
| 6-lane expressway                  | 78,000            | 125,000           |
| 8-lane expressway                  | 104,000           | 165,000           |

**Column aliases.** Keep a `config/columnAliases.json` that maps each field the pipeline needs to the header names seen so far, matched case- and space-insensitively. Example: road = On, ON_ROAD, Road_Name, StreetName; volume = Latest, LATEST_COUNT, NEW COUNT, Traffic_Volume, Column1. If a required field is missing, show a screen that lets the user pick the column, then save that choice to the aliases file.

## 4. Analysis pipeline

The pipeline turns the inputs into three ranked lists per ward: V/C, collisions and combined. Implement it in `src/analysis/pipeline.ts` as one function, `runPipeline(inputs): Results`. It must be deterministic: same files in, same rankings out.

1. **Load segments.** Read every segment from the KMZ. ID = road + segment number (e.g. `W ROBINSON ST#2`). Keep length, start/end points, geometry, lane count, lane coverage % and travel direction. Use folder 02 (≥ 1 mi) for ranking; show folder 03 roads on the map only.
2. **Assign wards.** Use "Wards touched" from the KMZ. When a new ward file is loaded, recompute it with point-in-polygon / line intersection. A segment that touches two wards goes in **both** wards' lists (City rule).
3. **Pick capacity.** Map lane count + divided/undivided + one-way to a row of `capacity.json` and take LOS E. Flag segments whose lane coverage is under 100% with "Check aerial view". Let staff override lanes per segment; save overrides and reapply them on every rerun.
4. **Match traffic counts to segments.** Normalize road names (uppercase; strip periods; NE/NW/SE/SW and E/W prefixes kept as separate tokens; Ave/Avenue → AVE, Rd/Road → RD, St/Street → ST; "48 th" → 48TH; a name in parentheses is an alias, so try both). A count matches a segment when the names agree and the count point is within 150 m of the segment line; nearest segment wins. Make the 150 m a setting.
5. **Take the highest volume.** If a segment has counts from several years, use the highest one (City rule: 18,000 in 2019 and 20,000 in 2025 → use 20,000). Keep the year it came from.
6. **Compute V/C.** V/C = highest volume ÷ LOS E capacity, to 2 decimals. Segments with no count get no V/C and drop out of every list.
7. **Place each collision.** Deduplicate on AccidentNumber / CaseNumber. The road it happened on is StreetName; the reference intersection is StreetName × XStreetName.
   - `At`: the collision is at the intersection. Assign it to the StreetName segment nearest the intersection.
   - `From`: start at the intersection, move Distance feet in Direction (North/South/East/West) along the StreetName line, then assign it to the StreetName segment containing that point. Example from the brief: coded at Franklin Rd & 48th Ave NE, 1,000 ft north → it belongs to 48th Ave NE.
   - Find the intersection from the two roads' segment geometries. Use the record's Lat/Lon only as a fallback: the City thinks those may just be the nearest intersection.
8. **Drop unmatched collisions.** A collision that lands on no segment, or on a segment with no traffic count, does not count in rankings (City hint). Keep these in an "Unmatched" list with the reason, so staff can review them.
9. **Rank each ward.** Do this for all 8 wards:
   - V/C list: segments with a V/C, highest first.
   - Collision list: segments with a traffic count, most collisions first.
   - Combined list: only segments with both. Score = V/C rank + collision rank (2nd in collisions + 4th in V/C = 6). Lowest score first.
   - Ties share a rank (1, 2, 2, 4). Break combined ties by higher V/C.
10. **Return results.** Return per-ward lists, segment details and diagnostics: counts matched/unmatched, collisions matched/unmatched, segments flagged for lane checks.

**Core types**

```ts
type Segment = {
  id: string;
  road: string;
  index: number;
  of: number;
  lengthMi: number;
  roadTotalMi: number;
  wards: number[];
  wardMajority: number;
  start: [number, number];
  end: [number, number]; // [lat, lon]
  geometry: [number, number][];
  lanes: number | null;
  laneCoverage: number;
  travelDirection: string;
};
type SegmentResult = Segment & {
  maxVolume?: number;
  volumeYear?: number;
  capacity?: number;
  vc?: number;
  collisions: number;
  vcRank?: number;
  collisionRank?: number;
  combinedScore?: number;
  combinedRank?: number;
  flags: string[];
};
type Results = {
  runAt: string;
  wards: Record<
    number,
    {
      vc: SegmentResult[];
      collisions: SegmentResult[];
      combined: SegmentResult[];
    }
  >;
  diagnostics: {
    countsUnmatched: number;
    collisionsUnmatched: number;
    laneChecks: number;
  };
};
```

**Tests.** Run the pipeline on the bundled files in jest. Assert that there are 333 segments and 8 wards; that no ranked segment lacks a volume; and that every combined score equals V/C rank + collision rank. Add one test for the 48th Ave NE example.

## 5. Design system

The app is soft pink and rounded, matching the team's hand-drawn sketches. Put these tokens in `src/theme/` and use nothing hard-coded in screens.

| Token       | Value                  | Use                                          |
| ----------- | ---------------------- | -------------------------------------------- |
| background  | #FFF5F8                | Screen background                            |
| surface     | #FFFFFF                | Cards, tab bar, inputs                       |
| primary     | #C2255C                | Main buttons, selected ward, rank badges 1–3 |
| primaryText | #B0174F                | Pink text and icons on white                 |
| primaryDeep | #8A0F3C                | Text on pink-tint chips                      |
| primaryTint | #FDE2EA                | Selected tab pill, rank badges 4+            |
| chipTint    | #FFF0F4                | V/C and collision chips, warnings            |
| border      | #F3B6CA                | Input and chip outlines                      |
| divider     | #F6E1E8                | Row separators                               |
| ink         | #2A1A21                | Main text; dark cards (chatbot, credits)     |
| muted       | #5E4853                | Secondary text (passes 4.5:1 on white)       |
| blue        | #2F5FB3 / tint #E8EFFB | "Combined" tags, map segments (#3B5BA9)      |

In dark mode, swap background to ink and keep text contrast at 4.5:1 or more. The app-color setting (Pink, Blue #2F5FB3, Green #2E7D4F, Plum #6B3FA0) replaces `primary` only. Colorblind mode switches map and chart colors to blue/orange, never red/green alone.

**Type.** Headings: Fredoka 600 (screen title 30, card title 19–20). Body: Inter 400/500/600 (body 15, secondary 13, labels 11–12).

**Shape and spacing.** Cards have a 22 px radius and 16–18 px padding; buttons and inputs are pill-shaped (height 44–52). Spacing runs on a 4 px grid with 18 px between cards and 20 px screen side padding. Every touch target is at least 44 × 44.

**Shared components**

- `TabBar`: 84 px tall, white, 5 items with a stroke icon + label. The active item gets a 56 × 30 primaryTint pill.
- `WardPicker`: 8 equal square buttons labeled 1–8. Selected = primary fill, white text.
- `SegmentRow`: rank badge (38 px, 12 px radius), segment name, "From → To", value on the right; tap to expand details.
- `StatTile`: big Fredoka number + small muted label, on a background-colored tile.
- `Logo`: an original winged-car mark in a rounded square (see canvas).
- Icons: one stroke icon set (e.g. lucide-react-native) at 2 px stroke; no emoji.

## 6. Screens

There are six screens, all built to the canvas. Every tab screen scrolls above the fixed tab bar. Any value the pipeline has not computed shows as —.

### Welcome (first launch only)

- Logo (96 px), "Welcome to Norman Flow", and one line: "See which Norman road segments rank highest for traffic load and collisions, ward by ward."
- A "How to use the app" video card with a play button. It opens the walkthrough video full screen.
- Three numbered steps: pick a ward; tap a segment for details; upload new counts to re-run.
- "Start the tour" (primary button) runs a coach-mark tour over Home. "Skip for now" asks "Are you sure?", then goes to Home.
- Save `hasSeenWelcome`. The ? button on Home and "Replay tutorial" in Menu reopen this screen.

### Home

1. Header: logo + "Norman Flow", ? button on the right.
2. Title "Which roads need attention?" with the subline about the 8 wards.
3. Search field "Find a street, segment or ward". Typing jumps to Search with the query.
4. "Choose a ward": WardPicker. The choice is shared with Rankings.
5. "Top priorities · Ward N": the top 3 of the combined list, each showing V/C rank, collision rank and score. Below them: "Score = V/C rank + collision rank. Only segments with both traffic counts and collisions are ranked." and a button "See all Ward N rankings" that opens Ranks.
6. Map preview card: a small static map of wards + segments, with a legend and "Open map →" to Search.
7. "Data in this analysis": four StatTiles (segments, wards, traffic counts and years, collisions and year range), all counted from the loaded data. Show "Last updated \<date>" and an "Add new data & re-rank" button (section 7).
8. Dark "Ask me about the data" card with two suggested questions that open Chatbot with that question asked.

### Search (map)

- Full-screen map of Norman: ward polygons in light fills, segments as blue lines, and the selected segment in primary with a white outline.
- Top: search field (street name or ward) + filter button. Active filters show as chips: ward, lane count, has collisions, has traffic count.
- Map type switch: Map / Satellite / Heat. Heat colors segments by V/C or by collision count, with a legend.
- Right side buttons: Layers, Reset map, zoom in/out.
- Tapping a segment opens a bottom sheet with:
  - road name, "Segment i of n · Ward N" and a "See its rank" button
  - three tiles: V/C ratio, max traffic count, collisions
  - segment length, total street length, lanes + direction, wards touched (majority marked), start and end lat/long
  - a warning chip when lane coverage is under 100%: "Lane count only mapped for X% of this segment — check the aerial view."
- The Layers sheet ("Files on this map") has a drop/upload zone for CSV, XLSX or KML and a checkbox per loaded file to show or hide it.

### Rankings

- Title "Final Rankings" with an Export button that downloads the current ward's list, or all wards, as .xlsx.
- WardPicker, then a 3-way switch: Combined / V/C ratio / Collisions.
- Search within the list, and Sort: Final rank, V/C ratio, Collisions, Traffic volume, Lanes, A–Z.
- A line "Ward N · \<list> rank" with "\<count> segments ranked".
- SegmentRows. Badges for ranks 1–3 are solid primary; the rest are tint. The right side shows the score, V/C or crashes depending on the list. Tapping a row expands it: V/C rank + ratio, collision rank + count, highest count + year, LOS E capacity + lanes, start and end points, length, and "Show on map".
- Show 20 rows at first, then "Show more segments".

### Chatbot

- Header with the bot icon, "Chatbot" and "Answers come from the files in this analysis".
- FAQ chips: How is V/C calculated? / How do I add a file? / Which file types work? / Why 1-mile segments? Tapping one posts it as a user message and adds the answer.
- Chat bubbles: bot on the left in white, user on the right in primary. An answer can attach a source file card (e.g. the ACOG PDF) with a download link.
- Text input + send button above the tab bar.
- **Answers must work offline and come only from the app's own content**: a local FAQ file plus live lookups on Results ("What's #1 in Ward 3?", "How many collisions on W Robinson St segment 2?"). Use simple keyword and intent matching. If no answer is found, say so and suggest the FAQ. Do not call an outside AI service unless the team decides to (section 8).

### Menu

- **Files**: every loaded file with a type badge (KMZ, XLSX, SHP, PDF), name and one-line summary (e.g. "333 segments · 8 ward boundaries"). Each file can be replaced or removed.
- **Resources**: ACOG network capacities (opens the PDF), City of Norman interactive map, City Council ward map. The two City maps open normanok.gov in the browser.
- **Settings**: Dark mode and Colorblind-friendly colors switches, App color swatches, Reset map, Replay tutorial. Advanced (collapsed): match distance in meters, column mapping, lane overrides.
- **Credits**: "Built by \[team names\] for the MIS Data Analytics Case Competition" and a thank-you to the City of Norman and \[professor\].

## 7. Data updates, export and Excel compatibility

The competition scores how easily City staff can rerun the analysis, so updating data must take a few taps and no cleanup.

**"Add new data & re-rank" flow**

1. Pick one or more files (.xlsx, .csv, .kml, .kmz).
2. Detect the kind of each file from its headers or KML folders: traffic counts, collisions, segments/wards, or capacity.
3. Map columns with `columnAliases.json`. Only if a required field is missing, show the column picker and save the choice.
4. Preview what changed (e.g. "+100 traffic counts (FY27), +2,300 collisions") and ask the user to confirm.
5. Run the pipeline, save Results with a timestamp, and update "Last updated". Keep the previous run so the user can compare or undo.
6. Show the diagnostics: counts matched/unmatched, collisions matched/unmatched, segments needing a lane check. Each opens a list.

New traffic years add to the old ones; they do not replace them. The highest-volume rule then picks across all years. A new collisions file replaces or adds to the old one by AccidentNumber, so nothing is double-counted.

**Excel export (expo-sharing)**

- One workbook. It has one sheet per ward with the combined, V/C and collision lists side by side, plus three more sheets:
  - `All segments`: every field from `SegmentResult`
  - `Unmatched`: collisions and counts that did not match, with the reason
  - `Run info`: date, input file names and settings used (match distance, capacity table)
- Column headers in plain English. Freeze the header row.
- This lets staff check every rank in Excel and keep using their existing macro workflows.

## 8. Build order, checklist and open questions

Build the analysis first and the screens second. A pretty app with wrong rankings fails the brief.

**Build order**

1. Scaffold the Expo Router project, theme tokens, fonts and the tab bar with five empty screens.
2. Parsers for KMZ, traffic workbooks and collisions, with column aliases. Unit-test them on the bundled files.
3. The pipeline (section 4) with its tests passing.
4. Rankings screen wired to real Results.
5. Home, then Search (map + bottom sheet + layers).
6. Import / re-rank flow and Excel export.
7. Chatbot (offline FAQ + Results lookups), Menu, Welcome and tour.
8. Dark mode, colorblind mode, app color, accessibility pass.

**Acceptance checklist**

- [ ] Fresh install loads the bundled data and shows 8 ward lists with no manual steps
- [ ] 333 segments and 8 wards load from Road_Segments.kmz
- [ ] A segment on a ward boundary appears in both wards' lists
- [ ] Each segment uses its highest traffic count across all years
- [ ] Every combined score = V/C rank + collision rank, and only segments with both are in the combined list
- [ ] Collisions on segments without traffic counts are excluded and listed under Unmatched
- [ ] A "From" collision is placed on StreetName at the given distance and direction
- [ ] Renaming or reordering a column in an input file still works (via aliases or the picker)
- [ ] Adding a new year of counts updates the rankings and "Last updated"
- [ ] Excel export opens in Excel with one sheet per ward plus All segments, Unmatched and Run info
- [ ] Every screen matches the canvas, works at 390 px wide, and has 44 px touch targets and 4.5:1 text contrast
- [ ] No hard-coded results anywhere in the UI

**Open questions for the team** (the agent should use the default shown until answered)

- [ ] Combined list order: the brief says "rank from high to low". Default: lowest score first, since a low score means a high rank on both lists.
- [ ] Unknown divider on a 4- or 6-lane road. Default: undivided capacity (lower capacity, so higher V/C), with the segment flagged.
- [ ] "At" collisions sit between two roads' segments. Default: assign them to StreetName.
- [ ] Should collisions be counted raw or per mile? Default: raw count, as the brief says.
- [x] Should the chatbot use an online AI model? Decided (update 2, Nov 17 2026): yes, Google Gemini through the team's proxy, labeled Beta, with the offline rule-based answers as fallback.
- [ ] Ship as a phone app, a web app (Expo web) or both for City staff? Default: both, from one codebase.

## 9. Implemented application behavior (November 14, 2026)

The user explicitly deferred all source datasets, the PDF and walkthrough video while they are being prepared. Ship truthful empty states for this phase. Do not seed the screenshots' 333 / 500 / 23,595 values or invent segment rankings. The supplied six PNGs are the visual reference. The original acceptance checklist above remains a release checklist, not a statement that real-data acceptance has passed.

### Routes and interaction contract

All routes are under `src/app/`, not a second root `app/` folder. Non-route code must stay outside that directory.

| Route          | Behavior implemented                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/welcome`     | First-launch modal, winged-car SVG logo, three introduction steps, Start the tour and a confirmed Skip action. Welcome-seen state persists. Replay from Home or Menu. The video button explains that the asset is forthcoming.                                                                                                                                                                                                                                                                                                                 |
| `/`            | Home shows the shared ward picker, top three computed combined rows, map preview, actual dataset totals and import / diagnostics actions. Search forwards the query to Search. Suggested questions open Chatbot. The three-step coach-mark tour scrolls to and highlights ward selection, ranking details and data updates.                                                                                                                                                                                                                    |
| `/search`      | Search road names or `Ward N`; filter by selected ward, 4+ lanes, traffic or collisions. Select a map line or result-list button to view segment geometry, metrics and lane coverage. Layers controls file visibility without modifying analysis inputs. Reset clears selection, query, filters and zoom. Native uses react-native-maps; web draws imported geometries with SVG. Native Satellite uses the map provider; web explicitly explains that imagery is mobile-only. Heat offers V/C (<1 / ≥1) and collisions (0 / 1+) with a legend. |
| `/ranks`       | Shared ward selection, Combined/V/C/Collisions, road search, six sorts, expandable segment rows, 20-row pagination, Show on map, current-ward or all-ward Excel export. Rank badges come from computed results. Empty states explain missing data.                                                                                                                                                                                                                                                                                             |
| `/chat`        | Local FAQ and keyword matching only. Supports capacity, import formats, segment lengths, ranking rules, top combined segment by ward, and collisions by road plus segment number. Unknown questions get an explicit fallback. Source card identifies the capacity table and clearly states the PDF is pending. No external AI or data upload.                                                                                                                                                                                                  |
| `/menu`        | Actual loaded files, replace/import and confirmed removal, resource links, local capacity table, dark mode, colorblind map palette, four accent colors, map reset and replay tutorial. Advanced exposes match distance, custom aliases, verified lane overrides, and editable LOS E capacities. Save reruns analysis. Undo restores the previous files, settings and results. Credits remain generic until names arrive.                                                                                                                       |
| `/import`      | Select one or more raw files, detect content, resolve missing columns, preview before/after totals, then explicitly Confirm & re-rank. Parsing errors retain the current run. Missing geometry does not prevent saving other input kinds; their unmatched records are visible.                                                                                                                                                                                                                                                                 |
| `/diagnostics` | Matched/unmatched totals, record-level unmatched reasons and source names, lane-check list, paginated review. Complete unmatched records are included in export.                                                                                                                                                                                                                                                                                                                                                                               |

### Analysis and data contracts

- `src/analysis/` is pure TypeScript. `runPipeline(inputs, settings?, runAt?)` is deterministic; its default timestamp is empty, and the UI provides the run timestamp. Ward-specific rank fields live on each ward's result rows, not a shared segment object, because the same segment can have different ranks in different wards.
- KMZ parsing extracts KML with JSZip and parses XML with xmldom. Description `<br>` fields and KML Data fields are supported. Segment IDs require `ROAD | i of n`. Folder 02 ranks; folder 03 is map-only. Unknown wards are not guessed. Base-file Wards touched is retained; a separately sourced ward layer, or missing ward metadata, triggers geometric assignment.
- Workbook parsing prefers Raw_FY sheets to Traffic_Combined. Base_Data and recognized collision sheets are detected independently. Directional `vpd` values are summed without adding speed/date numbers. Headers are matched case- and punctuation-insensitively against `src/config/columnAliases.json` plus saved overrides.
- All original sheet rows are retained in the dataset file. Collision-related tables are indexed by case ID and attached without deleting unknown fields. `vsCODES` is preserved as a raw sheet. The City still needs to validate its final workbook schema and code meanings.
- Native app bundles cannot rewrite source JSON. User column choices are a persistent runtime overlay on `columnAliases.json`. Promote reviewed aliases back into that file in a later code change if they should become defaults for everyone.
- New traffic source files append; reimporting an existing filename replaces that source. Collision IDs merge across sources; original raw sheets remain retained. New geometry layers replace previous layers of the same kind. Removal reruns and is undoable.
- Capacity comes from `src/config/capacity.json`, optionally overridden in Advanced. Unknown 4-/6-lane division uses undivided with a flag. Unmapped lane coverage stays flagged even when lanes are overridden, so the underlying source limitation is visible.
- Collision placement uses StreetName, geometric reference intersections first and GPS fallback second. From offsets follow connected same-road polylines in the requested initial compass direction, crossing segment endpoints within 10 m. Multiple distinct intersections without a disambiguating GPS location are quarantined. Missing geometry, invalid direction, unmapped offsets, no traffic, and map-only roads have explicit unmatched reasons. Branching roads and final City inputs require real-data review before competition use.
- V/C is rounded to two decimals before ranking. Rank ties use competition ranks. Combined requires V/C and at least one matched collision; lowest score first, then higher V/C, then stable segment ID. Equal combined scores retain the same rank while V/C determines display order.
- Persistence uses SQLite key-value storage on native and IndexedDB on web, avoiding localStorage's small quota for collision workbooks. Data remains on the device/browser profile. Keep one previous run. Browser clearing and uninstalling remove local data; Excel export is a portable results copy.
- `src/services/export.ts` creates eight ward sheets (or the requested ward), with the three lists side by side, plus All segments, Unmatched, and Run info. XML worksheet panes are frozen because SheetJS CE does not expose a reliable writer API for this. Native uses a cache file and expo-sharing; web downloads a Blob. XLSX export does not preserve or embed macros.
- Theme tokens and fonts live in `src/theme/`. Use Fredoka 600 and Inter 400/500/600, pink tint surfaces, rounded cards and the five fixed tab items. Web content is centered and capped at 480 px; phone layouts use the available width. Never use screenshots as static app screens.

### Verification and remaining release work

Run `npm test`, `npx tsc --noEmit`, and `npx expo lint`. `npx expo export --platform all` checks JS bundles, not native signing or device behavior. The untouched `example/` starter archive is excluded from typecheck/lint; it is not app code.

Tests use explicitly synthetic records and cover: eight ward containers, boundary membership, highest-volume selection, 48th Ave NE northbound offset, reversed and multi-segment geometry, collision deduplication, no-traffic exclusion, shared ties, ward-independent ranks, lane overrides, short-road exclusion, raw-sheet preference, renamed headers, KMZ metadata, and Excel sheets/freeze panes.

Pending release inputs and checks:

- Final approved raw files and real-data validation (333 segments / 8 ward polygons). Automatic base-data loading is implemented; put approved files in `assets/data/base/` following its README. The folder remains empty until supplied.
- Walkthrough video playback and downloadable ACOG PDF, when assets are supplied. Current controls explicitly show their pending status.
- Optional ODOT shapefile reprojection/import; not part of the active import formats.
- Final team/professor credits and specific City resource URLs. Current City resource actions open normanok.gov as permitted in the brief.
- Native device verification, Android map-provider credentials if needed, EAS project/signing and distribution. Existing `ios/` was already present; this implementation does not modify generated native code.
- Validate full-volume import performance and persistence with the real workbooks; synthetic unit tests are not evidence of real-data correctness.
- The coach-mark tour measures Home targets and scrolls to each highlight; verify safe-area placement on the final native devices.

Dependency maintenance: SheetJS is installed from the official `cdn.sheetjs.com` 0.20.3 tarball, following its installation documentation, because the npm `xlsx` 0.18.5 release has known parsing vulnerabilities. Do not replace it with the stale registry version. Font imports point at individual weight subpaths so unused font families/weights are not bundled.

### Base-data startup (November 15, 2026)

- Approved raw files belong directly in `assets/data/base/`; see its README for preferred filenames. Metro automatically generates static asset references and content hashes via `scripts/prepare-base-data.cjs` on start/export/build. Restart Metro after changing files. Do not seed test fixtures into base data.
- Startup explicitly restores persisted uploads, loads/caches base files through the existing parser, then prepares rankings before showing routes. A themed progress screen reports these stages. File errors are visible and allow continuing with available data.
- `DatasetFile.source` distinguishes `base` and `uploaded`; legacy files without a marker are uploads. Uploaded segment/ward layers override base geometry, traffic accumulates and collision IDs merge with upload precedence. Base files remain listed separately and are maintained in the build. Removing uploaded geometry falls back to base geometry. With no base data or uploads, use truthful empty states.
- Base content hashes invalidate parsed caches. Removed bundled files leave the next analysis; changed base inputs rerun the pipeline and clear the obsolete undo snapshot. Unchanged saved analysis is reused.

### Appearance update (November 15, 2026)

The Menu sections sit flush with the page background, with no enclosing cards.
Colorblind-friendly mode has been removed from settings, persistence and map behavior.
The current swatches live in `src/theme/palette.ts`; light pink (`#f6b0e8`) is the
default primary. Existing installs using the former default migrate to light pink;
other saved accent choices remain. Use `onPrimary` for text/icons on accent fills
and `primaryText` for readable accent text on the page background.

### Current bundled analysis (November 24, 2026)

The corrected City export includes 383 segment lines, 8 ward boundaries, 119 verified summary rows and 21,153 crash points. The earlier KMZ fixture and advanced raw-file pipeline remain supported. The app joins the prepared files by the exact padded `key`, retains the published touched wards and verifies the ranks using full-precision V/C. Collector roads stay excluded from rankings and roads without usable counts stay on the map. On upgrade, the store clears the superseded analysis and undo history and retains standalone FY traffic files as source references. Rankings can sort either direction in every ward and citywide without changing the published ranks. See `assets/data/base/README.md` for how to refresh the snapshot.

### Ranking and filter update (November 16, 2026) — superseded

Superseded on November 17, 2026 by "Official results" below: the official `ward_ranks` use shared ties, and unique sequential ranks disagreed with 41 of the 161 official ward ranks. The ranking type selector still uses a sheet dropdown alongside Sort.

### Map behavior update (November 16, 2026)

- Heat overlays (V/C glow, crash density, crash location markers) render only in Heat mode; switching to Map or Satellite hides them. Crash density is derived from mode + metric, not a stored flag.
- The Heat card holds V/C, Crash density and a Crash locations toggle. Files on this map lists only the upload action and source-file toggles.
- Ward fills and street lines keep their normal styling in every mode (including under crash density) unless their file is hidden. The selected road draws last with a dark casing.
- Selecting a segment from outside the map (Show on map, the road list) zooms to fit that road above the details sheet; tapping a line on the map only pans.
- Map screen layout: floating borderless controls using the `floatShadow` theme token, a labeled Map/Satellite/Heat switch, removable filter pills with a count badge on the filter button, one grouped control stack (layers, reset, zoom), and one bottom card that shows the legend or heat controls plus the selected road's summary. Sheets use `dataSurface` grouped rows, matching Home and Menu. `FileBadge` lives in `src/components/ui.tsx`.
- Menu layout: flush sections (Data, Appearance, Help, Resources) of icon-tile rows with dividers, and a small centered credits footer. The file list (base/uploaded, remove) and Advanced analysis settings (match distance, lane overrides, aliases, LOS E capacities) open in sheets instead of expanding inline.
- Rankings layout: ward pills, a Ranking type dropdown and Sort dropdown side by side (both open option sheets), a filled search field, then flush expandable `SegmentRow`s with dividers. Export is the round download button in the header.
- Chatbot layout (updated November 29, 2026): chat only. Header with Questions (lightbulb) and New chat; the messages scroll; the text box is pinned at the bottom above the tab bar, set apart by a border. While the chat is empty, three short starter chips (one data question, two common) sit above the text box. Questions opens a sheet with `QuestionList` (`src/components/ChatQuestions.tsx`): "From the data" (`useDataQuestions`, built from the loaded results) and "Common questions" by topic tabs; tapping one closes the sheet and asks it. The Menu has the same list in a collapsible "Common questions" section, and Home's Ask card uses it too, through `askInChat`, which opens the Chatbot with `question` and a new `ask` key each time (so a repeated question is asked again). New chat drops a reply that's still on its way (`chatId`). FAQ entries in `src/config/faq.ts` come from the READMEs/AGENTS.md; order matters (first keyword match wins) and `__tests__/chat.test.ts` checks every question reaches its own answer.
- Switches use the shared `Toggle` in `src/components/ui.tsx` so the off-state track stays visible and aligned.
- Rank badges 1–3 on Rankings use the `medals` theme tokens (gold, silver, bronze) with dark ink text and a darker `medalBorders` edge; ranks 4+ use `dataSurface` with the standard `border` color.
- Home layout: header with a ? button (opens Welcome), the map preview card, Data in this analysis (dataset label, compact colored stat tiles, Add new data and Diagnostics action rows) and the dark Ask card. Home has no ward picker, top priorities, title or search field; wards are chosen on Rankings.
- Coach tour: `src/components/CoachTour.tsx` renders once in the tab layout and walks six steps across tabs (Home map, Home data, Rankings wards and controls, the first ranked row, Chatbot input, Menu data). Screens register highlight targets with `useTourTarget` (`src/components/tourTargets.ts`); targets must be direct children of their screen's scroll content so scrolling to them works.
- Welcome finishes with `router.dismissTo("/")` so replaying from Home or Menu returns to the existing Home instead of mounting a second tabs navigator (which showed two tours).

### Official results (November 17, 2026)

Team decision (from the pasted brief): the app displays the official results from the team's Excel tool / Colab notebook and doesn't recalculate them. See `assets/data/README.md`.

- Ranks use shared ties (competition ranking: 1, 1, 3) on full-precision V/C; combined = ward V/C rank + ward collision rank, lowest first, display ties by higher V/C then key. `rankingVersion` 3 invalidates saved results. Shared ties reproduce all 161 official `ward_ranks` and all four `city_*_rank` columns.
- `runPipeline` sets `Results.official` when every ranked value comes unchanged from the results file (no raw traffic or collisions, no lane/capacity overrides on ranked segments). In official mode it throws if any calculated combined ward rank differs from `ward_ranks`. V/C keeps the CSV's full precision and is rounded only for display.
- Import (`src/app/import.tsx`) detects the results CSV by its header (`key` plus `ward_ranks`/`vc`) and GeoJSON layers by content, so renamed exports work. It validates by running the pipeline before anything is saved, shows ranked counts per ward, and blocks Confirm on any error. Raw KML/KMZ and traffic/collision spreadsheets are only used under **Advanced (unofficial)**; in official mode a raw crash sheet with Lat/Lon only refreshes the hotspot layer (Norman bounding box, private-property rows dropped) and never changes counts or ranks.
- **Restore official 2026 results** (Menu, import screen) is `restoreOfficial` in the store: it drops uploads and lane/capacity overrides and reruns on the bundled files, keeping undo. The official note and dataset label come from `src/components/OfficialNote.tsx`.
- Parser mapping per the brief: `lanes` is the first integer of the lane text, `travelDirection` is `one-way`/`two-way`. Deliberate deviations: unranked segments keep collisions as missing (shown —), not 0, because the data README says blank means unknown; multi-ward segments keep no majority ward instead of claiming the first ward is the majority.
- Map views (`src/analysis/mapViews.ts`, `HeatPanel`): Heat mode offers Combined, V/C, Collisions and Hotspots. Ranked metrics have a Citywide or Ward 1–8 scope; a ward zooms to fit, fades other wards, badges its top 5 and lists them. V/C uses `vcScale` with a dark outline at V/C ≥ 1.0 ("over capacity"), Collisions uses `collisionScale`, Combined uses `combinedTiers` (top 3, 4–5, 6–10, 11+) with thicker lines for better tiers, and unranked roads are thin `unrankedRoad` gray. Hotspots keeps the crash density, adds a year filter, the "Hotspot layer: years" label, and markers on the top-10 collision segments with a list. Everything is computed from the loaded results, so imports recolor immediately. The current ward colors are kept (the brief's suggested palette was not applied).
- `__tests__/official-results.test.ts` holds the brief's acceptance tests.

### Update 2 (November 17, 2026)

From the team's "update 2" brief. Base rule: nothing here may change the official 2026 numbers.

- **Ties:** shared ranks everywhere (see "Official results"). Spot checks for Ward 1 and citywide are in `__tests__/update2.test.ts`.
- **Capacities (`src/config/capacity.json`, `src/analysis/capacity.ts`):** typed ACOG values match the bundled scanned PDF (`assets/data/base/ACOG Guidelines for Roadway Capacity vs. Number of Lanes.pdf`, opened via `src/services/bundledFiles.ts`). Added the City's "3-lane arterial (2 lanes + center turn lane)" = 18,900 with its note. `facilityKey` maps results-file facility names to table rows; one-way rows scale per lane by the official multiple.
- **Presets:** "ACOG 2025 LOS E — official" is built in and read-only (`savePreset` throws for it). Custom presets (`capacityPresets` in the store, persisted) are what-if tests: `applyPreset` reruns with `settings.capacityPreset`, so each ranked segment's capacity comes from the preset by facility and V/C and the V/C and combined ranks change; collision ranks and the results file don't. `Results.official` is then false. UI: Menu → ACOG network capacities (`CapacityPresets`), with Save (disabled for official), Save as new, a red Reset LOS E capacities (Cancel / Save first / Reset), and delete.
- **Dataset banner (`src/components/DatasetBanner.tsx`, `src/services/dataset.ts`):** on Home, Ranks and the map. "Viewing: official 2026 rankings." / "Viewing: new rankings, imported [date] from [file]" or "unofficial" with "Switch to official 2026"; a what-if line with "Back to official" when a preset is active. Exports put the dataset in the file name (`Norman-Flow-<Official-2026|Imported|Unofficial>[-WhatIf-name]-…xlsx`), as the first row of each ranking sheet, and in Run info. The optional "Compare" toggle is not built.
- **Resets:** Menu's Reset map is red and confirms first (`ResetMapButton`, `resetMap`): it deletes uploads and capacity overrides and returns to the bundled results with no undo copy. Saved presets are kept but no longer active. The map screen's round reset control stays a non-destructive view reset. Reset custom column aliases is red and confirms first (`ResetAliasesButton`). Dialog wording is in `src/config/dialogs.ts`; `ConfirmDialog` is a cross-platform modal (Alert can't show three buttons on web). On web, bottom sheets are HTML `<dialog>`s in the browser's top layer, so `ConfirmDialog` portals into the topmost open `<dialog>` (`topLayerPortal.web.ts`) instead of using `Modal`; otherwise dialogs opened from a sheet render behind it.
- **Accent buttons:** Replay tutorial is now an accent `Button` (Add or replace files already was). Green swatch darkened `#1a8f26` → `#188523` so white text passes 4.5:1; saved installs migrate. Red `danger` buttons use `#C62828` with white text.
- **Credits:** `src/config/credits.ts`.
- **Data pages:** Home's "Data in this analysis" has six tappable tiles opening `src/app/data/[topic].tsx`. Wording is in `src/config/dataPages.ts`; key numbers are computed live by `src/analysis/dataStats.ts` and tested against the bundled data. `Final_Segments.kmz` is bundled download-only (see "Final segments KMZ" below).
- **AI chatbot (Beta):** `src/services/aiChat.ts` posts the question, recent history and a data context (`src/analysis/chatContext.ts`: ranked segments, ward rankings, capacities, data pages) to `EXPO_PUBLIC_CHAT_PROXY_URL`. The Cloudflare Worker in `proxy/` holds `GEMINI_API_KEY`, fixes the grounding rules, rate-limits and calls Gemini. With no URL, a network error, a timeout or a 429, it falls back to the rule-based answers and shows "AI unavailable, showing basic answers." Tests check that no API key or Gemini endpoint appears in `src/` or `app.json` and that device requests carry no key.
- **Tests:** component tests (`*.test.tsx`) use `@testing-library/react-native` v14, where `render` and `fireEvent` are async. Stub `lucide-react-native` (ESM-only) and `src/services/bundledFiles` (binary assets) in those tests.

### Map links and tool videos (November 17, 2026)

- **See its rank:** the map's segment sheet sets `rankFocus` in the store (segment, ward, changing `key`) and goes to Rankings. Rankings handles each `key` once: it shows that ward (the ward already selected if the segment is in it), clears search and sort, picks a list containing the segment, loads enough rows, scrolls to the row and shows it outlined and expanded (`SegmentRow` `highlighted`). Unranked segments get a note saying why. Changing ward or ranking type clears the highlight.
- **Ward taps:** tapping inside a ward on the map (not on a road) outlines it and shows a floating Ward card (segment and ranked counts, a Rankings shortcut, close). `RoadMap` takes `onSelectWard`/`selectedWard` on web (SVG polygon click) and native (`Polygon` `tappable`). Tapping a road or resetting the map clears it.
- **Credits:** Mariazucena Gonzalez (formerly listed as Susi).
- **Reusable tools videos (`/videos`):** opened from Menu → Help and the import screen. The list lives in `src/config/toolVideos.ts` (tools: Excel tool, Colab notebook and Power BI, the last tagged in development; Google Sheets was dropped on November 29, 2026). Add a video by pasting its share link into `url`; videos without one show "Video coming soon". Links open in the in-app browser (`expo-web-browser`), so YouTube or Drive links need no new native module. The Welcome walkthrough video is still separate and pending.

npx wrangler secret put NORMAN_FLOW_GEMINI_API_KEY

### Colorblind mode, copy and banner wording (November 18, 2026)

- **Colorblind mode is back** (supersedes "Colorblind-friendly mode has been removed" above): Menu → Appearance → Colorblind-friendly colors, stored as `colorblindMode` (the old `colorblind` key is still discarded so earlier saved values don't turn it on). `useTheme` swaps in `colorblindColors` from `src/theme/index.ts`: road lengths orange/blue/reddish-purple, V/C and combined tiers on an orange scale, collisions on a blue scale, crash heat orange with dark-blue markers. Each scale keeps the default light-to-dark order. Always pass the theme to `segmentLengthColor(lengthMi, c)` so it follows the setting.
- **No em dashes in app text** (supersedes "Show an em dash (—) until a value is computed"): missing values show "N/A" (`format` in `src/theme`), and copy uses colons, commas or periods. En dashes in ranges (2016–2026) stay. AI answers have em dashes replaced client-side (`aiChat.ts`), and the proxy prompt asks Gemini not to use them (takes effect after redeploying the Worker). `__tests__/appearance-copy.test.tsx` fails if an em dash appears in `src/`.
- **Banner wording** (supersedes the update 2 "Viewing: official 2026 rankings." text): "Viewing base data (official 2026 results)." with no uploads; "Viewing base data plus your uploaded data: [file] (and N more), added [date]." when any file is uploaded, with "Use base data only"; recalculated raw uploads add "recalculated in the app (unofficial)". Export headers use the same text with "Dataset:". The official preset is now named "ACOG 2025 LOS E (official)".

### Map revamp: basemap and data layers (November 25, 2026)

Supersedes the Map/Satellite/Heat switch, the Heat card and "Files on this map" described in the map updates above.

- **Basemap button** (top right of the map, a thumbnail of the other type): opens Basemap settings (`src/components/BasemapSettings.tsx`) with Type (Map / Satellite) and Details (Labels on imagery, Satellite only). Stored as `basemap` and `basemapLabels`; Satellite with labels uses Google's `hybrid` type.
- **Data layers** (Layers button in the right control stack, `src/components/DataLayers.tsx`): one card per layer with a toggle and a drag handle (desktop also gets up/down arrows). Layers: Crash hotspots, Combined ranking, V/C ratio, Collisions, Road segments, Ward boundaries (`src/analysis/mapLayers.ts`). Cards at the top draw in front on web and native. Order and visibility persist (`mapLayerOrder`, `mapLayersVisible`); older saved orders are upgraded by `normalizeLayerOrder`.
- Each ranking layer draws only its ranked roads; Road segments always draws every road by length. With several ranking layers on, the frontmost one wins and supplies the ward top-5 badges. The selected road draws above every layer.
- **Ward focus** lives under Ward boundaries (Citywide or Ward 1–8): it zooms to the ward, fades the others, ranks ranking layers within it and lists the top 5 of the frontmost ranking layer. The filter sheet's ward filter uses the focused ward and no longer uses the Rankings ward. Crash hotspots holds the year filter, Crash locations and the top 10 list. Source file toggles and Add data files are at the bottom of Data layers.
- The bottom card shows one legend line per visible layer (`src/components/MapLegend.tsx`). Tour steps can show layers temporarily with `mapView.layers`.
- **Update (same day):** on phones (native and mobile web) Data layers is its own route, `src/app/layers.tsx`; desktop keeps the sheet. Ward focus and the hotspot year are store fields (`mapScopeWard`, `mapCrashYear`, not saved) so both views share them. Layer cards open to their options instead of showing drag handles; **Reorder** switches to a compact list with up/down buttons and drag handles, and the page locks its scrolling while a handle is held (`onDragging`).
- **Layer styles:** each layer has Opacity, and every layer except Crash hotspots has a thickness multiplier (`mapLayerStyles`, saved, clamped by `normalizeLayerStyles`). The sliders are the universal `Slider` inside `Host` from `@expo/ui` (SwiftUI, Jetpack Compose, or a range input on web). Web applies opacity per SVG layer group; native multiplies colour alpha with `withAlpha` (`src/theme/palette.ts`). The Home preview always uses the default look.
- **Map card (phones):** `src/components/CollapsibleCard.tsx` is a pill at the bottom right (showing the selected road's name, if any) that animates into the card with the dataset banner, legend and road actions. Desktop keeps the banner in the side panel. Tour steps targeting `map-summary` show it open.
- Persistence coalesces queued writes (`createFlowStorage`), so slider drags write only the latest snapshot.

### Pegasus branding and PWA (November 28, 2026)

Supersedes the winged-car `Logo` described in sections 5 and 9.

- **App icon:** iOS uses the Icon Composer bundle `assets/norman-flow.icon`; Android uses the adaptive icon (pegasus foreground on a blue `#018EFF` background, silhouette monochrome); `assets/images/icon.png` is a full-bleed version for everything else. The existing `ios/` folder must be regenerated (`npx expo prebuild`) or rebuilt with EAS before native builds show the new icon.
- **In-app mark:** `Logo` (`src/components/ui.tsx`) renders the full-colour pegasus (`assets/images/pegasus.png`) through `PegasusMark`. The native splash screen uses the same image.
- **Chatbot icon:** `PegasusGlyph` (`src/components/Pegasus.tsx`) is the single-colour pegasus from the supplied black/white SVGs, with lucide-style `size`/`color` props. It replaces the lucide `Bot` in the tab bar, desktop nav, chat header and Home's Ask card: white on dark tiles, tab colour elsewhere.
- **Loading screen:** `FlappingPegasus` (`src/components/FlappingPegasus.tsx`) splits the glyph into a body layer and a wing layer and flaps the wing with Reanimated (no Lottie dependency, so no new native module). Its `background` prop must match the colour behind it. It is static under reduced motion. Keep it out of `ui.tsx`: component tests can't load Reanimated.
- **PWA:** `public/manifest.webmanifest`, `public/icons/` (any + maskable, apple-touch-icon) and `public/sw.js`, linked from `src/app/+html.tsx`. `setupWebApp` in `src/services/webApp.web.ts` registers the worker in production web builds only. The worker serves pages network-first with an offline fallback, caches hashed `/_expo/static` and `/assets` files cache-first, and never caches cross-origin requests (maps, chat proxy). Bump `VERSION` in `sw.js` to drop old caches. `public/_headers` serves `sw.js` and the manifest with `no-cache`.

### Web gestures and native feel (November 28, 2026)

- **Map gestures (web, `MapSurface` in `src/components/RoadMap.tsx`):** two-finger pinch zooms around the fingers and pans with them; lifting one finger keeps panning. Mouse wheel and trackpad pinch (ctrl+wheel, or Safari `gesture*` events) zoom around the cursor. Double-tap zooms in 2x. Zoom is clamped to 0.5–1024 and stays shared with the zoom buttons through `onZoomTo`. Gesture handlers read the `live` ref so events between renders build on each other. The surface is marked `data-no-press` so it never gets the press animation.
- **Global web CSS (`src/services/webApp.css`, loaded by `setupWebApp`):** no page overscroll or tap highlight; tappable elements (`button`, links and button/tab roles) get `touch-action: manipulation`, no long-press callout or selection, and a short `scale: 0.96` press (only the innermost pressed control). Touch screens get 16px inputs so iOS doesn't zoom on focus. The installed app disables text selection outside inputs. Reduced motion shortens every animation.
- **Transitions** (updated November 29, 2026): tabs switch with `animation: "none"` and `lazy: false` (every tab builds at startup under the loading screen), and the content below each screen's header fades up with `FocusFade` (`src/components/motion.tsx`, 220 ms, replays on every focus, off under Reduce motion). About pages (`InfoPage`) do the same and get no stack animation. This keeps the navy header steady: cross-fading whole screens, or fading a page in over its light container, flashed the page color at the top. On web, `ScreenTransition` still gives other stack routes a short entrance (`search`/`layers` 16px from the right, modals 14px up, 220 ms). Native stacks keep their own animations. Rankings adds the wrapper's offset (`contentY`) when scrolling to a highlighted row.
- **Web sheets (`Sheet.web.tsx`, `desktopSheet.css`):** under 768px wide they are bottom sheets that slide up, show a grab handle, and close when the handle or title is swiped down (over 110px, or a quick flick). Wider screens keep the centered dialog with a fade-and-scale. Closing animates for 220ms before `dialog.close()` and `onDismiss`.

### About this analysis pages and chatbot explanations (November 28, 2026)

From the team's brief with the app-data-28 files. Of those files, `norman_flow_rankings.csv`, `norman_segments.geojson`, `norman_wards.geojson` and `norman_crash_points.geojson` are byte-identical to `assets/data/base/`; `Council_Wards.geojson` is the same 8 polygons as `norman_wards.geojson` at full precision; `Lane_Checklist.csv` and `road_list.csv` are Colab helper files already reflected in the segments and rankings. None of these were added. `Accident Reasons.xlsx` is the lookup for the reference-only citywide factors tab. The two 2019 Bond Program PDFs are City project and funding documents and stay out of the app.

- **City rules (app and chatbot):** never recommend road projects, construction or engineering fixes, or say which road to fund; no crash cause analysis; no crash severity analysis. The only recommendations: review the top-ranked segments first, re-count traffic where it matters (including uncounted roads), track a yearly watch line at V/C 0.90, improve data quality at the source. If the data can't answer, say so. The rules are in `cityRules` (`src/analysis/chatContext.ts`, sent with every AI question), in the proxy's `SYSTEM_RULES` (redeploy the Worker to apply), and in FAQ entries for causes, severity and recommendations.
- **Pages (Menu → About this analysis, routes under `src/app/about/`):** `score` (five steps plus a worked example for the selected ward), `crashes`, `strengths`, `sources`, `timeline`. Wording lives in `src/config/aboutPages.ts`; numbers that can be counted from the loaded data are counted live. Timeline dates the team hasn't supplied show `DATE_PLACEHOLDER` ("[Add date]"); only dates stated in their files are filled in (Nov 14 2026 crash rules, Nov 24 2026 export). The Ideas doc wasn't supplied; `ideasDocPlaceholder` marks where its lessons go.
- **Crash statistics (`src/analysis/crashStats.ts`):** by year, ward (a border segment counts in each ward) and segment, from the loaded crash points and results. "Placed here" counts each crash once; "Counted in rankings" is the CSV `collisions`, which also counts intersection crashes credited from the cross street, so `counted − placed` is that credit. The cleaning funnel (23,595 → 272 duplicates → 1,638 parking-lot → 532 no location → 21,153 → 17,981 placed) is in `src/config/crashCleaning.ts` and is shown only when the live usable count matches.
- **Crash data tabs:** Overview shows the cleaning funnel and the police-reported split for the matching bundled crash file. The split uses the report’s `From_At` field joined by accident number. By segment uses the results CSV collision counts and the same scoped ranks as Rankings. By ward and By year count placed crashes.
- **Police-recorded reasons** (tab renamed November 29, 2026 from "Police-reported factors"): Show the ten most frequent lookup descriptions from unique citywide reports (2016–2026), for reference only. Never associate factors with roads, scores or recommendations. Regenerate both police-report summaries with `node scripts/build-crash-report-summary.cjs <crash-workbook.xlsx> <Accident-Reasons.xlsx>`.
- **Chatbot:** Segment explanations use the published crash count with V/C, traffic, capacity and length. Segment-level crash location breakdowns are not presented. Logo questions use the team’s explanation from `src/config/logoKnowledge.json` in Gemini and the offline FAQ.

### Opening bundled files (November 28, 2026)

Every "Open …" file button (data pages, Sources, ACOG presets) is `OpenFileButton` (`src/components/OpenFileButton.tsx`); don't call `window.open` on raw files. Native apps go straight to the system "Open in…" sheet (`openBundledFile`, with an iOS UTI per type). On web and the installed PWA it opens an "Open file" sheet that names suitable apps (`suggestedApps`) and offers: **Open in another app…** (Web Share with the file: Excel, Numbers, Files…; shown only when `navigator.canShare` accepts the file, and listed first on touch screens), **Download** (listed first on computers; the browser opens it with the default app), and **View in the browser**. The file is fetched when the sheet opens because browsers only allow the share sheet right after a tap. Some browsers (Chrome on Android) won't share `.geojson`, so those fall back to Download.

### Final segments KMZ (November 28, 2026)

`assets/data/downloads/Final_Segments.kmz` (383 segment lines plus the 8 wards, from the team's Google My Maps step) is a download for Google Earth and Google My Maps, shown on the Road segments data page and on Sources (City street centerlines). It is `finalSegmentsKmz` in `src/services/bundledFiles.ts` and resolves through `bundledDataFile`. Keep it out of `assets/data/base/`: everything there is parsed as analysis input on startup. Its sheet is titled "Download file", gives Google Earth and My Maps import steps (`howTo`), and hides "View in the browser" because a KMZ is a zip file.

### Rankings display and Analysis review (November 28, 2026)

- **Rankings page:** tabs are Collisions, V/C ratio, Combined (opens on Collisions); ward chips are Ward 1 to 8 then Citywide (opens on Ward 1). The selected ward is no longer saved, so every visit starts on Ward 1; it is still shared across screens during a visit. Shared ranks show "#2 (tie)" (`tiedRanks` in `src/analysis/rankings.ts`, computed from the current ward or citywide lists; display only). Combined rows show the score breakdown "V/C #2 + crashes #3" under the score.
- **Banner:** "Our team’s results · City data through FY26" (these aren't official City results); export header "Dataset: our team’s results (City data through FY26)."
- **Road names:** `displayRoad` (`src/analysis/roads.ts`) shows names in title case with NE/SE, NW/SW, single-letter directions and SH-9 in capitals ("STATE HWY 9 HWY" → "SH-9", "MCGEE DR" → "McGee Dr"); names that already have lower case ("End of road") are left alone. Use it wherever a road or street name is shown. Data, keys, matching and exports keep the City's spelling. Chat answers pass through `prettifyRoadNames`, and `findSegmentMentions` accepts SH-9 / SH 9 / Hwy 9 / Highway 9.
- **Traffic counts files:** the five original City count workbooks (`assets/data/downloads/ACOG FY19–FY26.xlsx`, 502 rows) are download-only `cityCountFiles`, shown under "Original City data", with `norman_flow_rankings.csv` under "Our results" (`fileGroups` in `src/config/dataPages.ts`). Keep them out of `assets/data/base/`, where they'd be parsed as raw traffic and switch the app out of official mode.
- **Analysis review:** for the official results it shows "Results from our Colab run" from `src/config/colabRun.ts` (501 of 502 counts matched; 17,981 crashes placed, 3,704 unmatched = 532 no usable location + 3,172 not on a study segment; 1,638 parking-lot excluded; 38 lane checks, 0 needed). The app's own matching counts and record lists appear only after an unofficial raw-data rerun. No run timestamp or export note.

### Installing the web app (November 28, 2026)

- **Detection (`src/services/installPlatform.ts`, pure and unit-tested in `__tests__/install-platform.test.ts`):** OS (iOS, iPadOS including desktop-mode iPads that report `MacIntel` with touch points, Android, Windows, macOS, ChromeOS), browser (Safari, Chrome, Edge, Firefox, Samsung Internet, Opera), in-app browsers (Instagram, Facebook, TikTok, LinkedIn, Snapchat, X, Gmail, Google app, generic web views) and the installed app (`display-mode` standalone, fullscreen, minimal-ui or window-controls-overlay, iOS `navigator.standalone`, `android-app://` referrer). Safari 26 freezes the iOS version in its user agent at 18_6, so the iOS version comes from Safari's `Version/`.
- **Prompt (`src/services/installPrompt.web.ts`, native stub `installPrompt.ts`):** imported by the root layout so `beforeinstallprompt` is caught (and the browser's mini-infobar suppressed) during startup; `appinstalled` switches to an "Installed" message. `useInstallState` is a `useSyncExternalStore` whose snapshot is the whole state object, rebuilt on each change. Keep it that way: React Compiler is on and caches values derived from module variables, and the server snapshot keeps the pre-rendered HTML free of install UI.
- **UI (`src/components/Install.tsx`, wording in `src/config/installGuides.ts`):** `InstallSheet` (root layout, opened by the `installOpen` store flag) shows the native Install button when the browser offers one, otherwise numbered steps with icons drawn like the browser's own buttons, plus "Show the steps for" chips for other devices. In-app and unsupported browsers get Copy link (and Open in Chrome on Android). `InstallBanner` (tabs layout) appears 4 seconds into a visit, only after Welcome and outside the tour, and not where install is impossible; closing it hides it for that visit only, so it returns on every visit (changed November 29, 2026; no snooze is saved). Menu → Help → Install app is always there in a browser. Everything is hidden in the installed app and in native builds.
- **PWA config:** manifest and theme colors match the current white theme (`#FFFFFF`, dark `#171717`), the manifest has `lang`, `dir` and `prefer_related_applications: false`, and `sw.js` is `v2`. The manifest has no `screenshots`, so Chrome on Android and desktop shows its basic install dialog rather than the richer one; add narrow and wide screenshots to get it.

### Full-screen web app and tab bar (November 29, 2026)

- `syncWebChrome` (`src/services/webApp.web.ts`, called from the root layout) sets the single `theme-color` meta and the page background to the app's current background whenever the in-app Dark mode changes, so the iOS status bar of the installed app, Android's status bar and Safari's toolbar match the app instead of showing a white strip. The static tags in `+html.tsx` only cover the first paint.
- The phone tab bar is sized to its content: `tabBarHeight(insets.bottom)` in `src/components/tabBar.ts` (58 px plus the home-indicator inset, at least 8 px), replacing the earlier 84 px plus inset. Anything that floats above the tab bar (the install banner) uses the same function.
- `Toggle` sets react-native-web's `activeThumbColor` to white; without it the knob of an "on" switch is react-native-web's default teal.

### Loading screen, PDF, watch list and info pages (November 29, 2026)

- **Loading screen:** the root layout keeps the startup screen up for at least `splashMinimumMs` (3 s) on every open, then fades it out over the loaded app (450 ms, instant under reduced motion, with a timer fallback because background tabs pause animation frames). A tap anywhere skips the rest of the wait; once the data is ready it says "Ready. Tap anywhere to continue." The error screen (issues) never skips on tap.
- **Download as PDF (Rankings):** `src/services/pdf.ts` is a dependency-free one-page PDF writer (Helvetica, WinAnsi; arrows print as en dashes). `src/services/rankingsPdf.ts` lays out the list as it's showing: tab, ward or Citywide, search, sort and the rows loaded on screen, with rank (ties "(tie)"), road segment, V/C, collisions, traffic/day, score, the date and "Norman Flow · MIS 3213 Group #5". Rows beyond one page are left out with a note pointing to the spreadsheet. `download()` takes an optional `{ mimeType, UTI }` (`pdfType`).
- **New pages under `src/app/about/`** (Menu → About this analysis), wording in `src/config/insightPages.ts`: `watch` (V/C ≥ 1.0, 0.90–1.0, and early warning 0.75–0.90, citywide; rows open the segment on Rankings), `recommendations` (4 items, "Based on" filled with live counts), `glossary`, `downloads` (City count files; rankings CSV, Final_Segments.kmz and tool links that show "Coming soon" until `toolLinks[].url` is set) and `team` (names, course, data dates, version from `app.json`).
- **Data gaps map layer (`gaps`):** `segmentGap` (`src/analysis/dataGaps.ts`) reads the results file's status: 242 "No count yet. Can’t be ranked." segments draw dashed in `gapNoCount`, 22 "Collector road (City rule)" segments solid in `gapCollector` (gray). Off by default; saved layer orders upgrade automatically.
- **Year by year (`src/app/about/yearly.tsx`):** reads `assets/data/derived/yearly-rankings.json`, built from `assets/data/downloads/yearly_rankings.csv` (the team's Power BI export) by `node scripts/build-yearly-rankings.cjs`; rerun it when the CSV changes. Each count year (FY19, FY21, FY23, FY25, FY26) is ranked citywide on its own count and that year's crashes (July to June), so the page says it's for comparing years and doesn't change the main rankings. Shows the #1 combined segment(s) per year (FY21 is a tie) and a year picker with that year's top 10 (more when tied at 10th). Helpers in `src/analysis/yearly.ts`.
- **Tool downloads:** `Norman_Flow_Macro_Enabled.xlsm` (Excel tool, 4.6 MB; replaced November 29, 2026, see "New Excel tool workbook"), `Norman Flow Scripted Method (Google Colab).docx` (step-by-step guide) and `yearly_rankings.csv` are in `assets/data/downloads/` (`excelTool`, `colabGuide`, `yearlyRankingsCsv` in `bundledFiles.ts`; Metro's `assetExts` include `xlsm` and `docx`). The guide has no shared notebook link: it tells people to start a new notebook at colab.research.google.com and paste its code, so Downloads opens Colab with that instruction (`colabLink`). The team's Power BI/app zip had the same four app data files as `assets/data/base/` (same data, different formatting), so none were replaced.

### Google Colab tool section (November 29, 2026)

- `ColabSection` (`src/components/ColabSection.tsx`) appears on Downloads and on its own page, `src/app/about/colab.tsx` (Menu → About this analysis → Google Colab tool). Wording and the notebook link live in `colab` in `src/config/insightPages.ts`.
- **Walkthrough video:** `assets/videos/colab-walkthrough.mp4` (2:43, H.264, fast-start), played by `WalkthroughVideo` with `expo-video` (`useVideoPlayer` with no setup, so no autoplay). expo-video has no poster prop: `assets/images/colab-walkthrough-poster.jpg` (the exact first frame, extracted with AVFoundation) and a play button cover the player until tapped, then native controls and fullscreen take over. expo-video is a native module: native builds need a new development build or EAS build to include it; web works as is.
- **Open in Colab:** `colab.notebookUrl` is `colab.research.google.com/github/mrboom192/norman-flow/blob/main/assets/data/downloads/Norman_Flow_Rankings_Tool_clean.ipynb`, which opens the notebook from this public repository as a read-only Colab copy (web: new tab; phones: in-app browser). It only works while the repository is public and the notebook is on `main`. Swap in a Drive link there if preferred.
- **Download notebook:** `colabNotebook` in `bundledFiles.ts` (`ipynb` is in Metro's `assetExts`). The guide `.docx` download stays in the section.
- **Checklist:** the 5 ACOG count files and Final_Segments.kmz with download buttons; the City crash file (`Norman_Traffic_Combined.xlsx`) is named but not bundled.
- **No "Run in your browser":** tested in Pyodide (what JupyterLite runs on). pandas, numpy, scipy and matplotlib load and openpyxl installs with micropip, but Step 5 runs its engine scripts with `subprocess.run`, which fails with "OSError: emscripten does not support processes", so the notebook can't run end to end in a browser.
- Recommendations' "Based on" lines now name the over-capacity segment(s) and count ranked segments from 0.80 to under 1.0 at full precision (`RecommendationNumbers`).
- Icon links in `+html.tsx` and the manifest's icons carry `?v=2` to skip cached icons; `sw.js` is `v4`.

### Menu search (November 29, 2026)

- Menu has a "Search the menu" field. Every Menu item is one `MenuEntry` in the `entries` list in `src/app/(tabs)/menu.tsx` (section, title, subtitle, extra `keywords`, icon, action or trailing control); the sections and the search results are both drawn from it, so add new items there to make them searchable. `render` draws special items (the Add data and Replay tutorial buttons, the App color swatches, Reset map); returning nothing in results falls back to a standard row. `inSection: false` items show only in search.
- Matching is `matchesQuery` in `src/services/menuSearch.ts`: every typed word must appear in the title, subtitle, section or keywords, ignoring case, accents and apostrophes. Results are grouped by section; toggles work right in the results.

### LINGGO visual design (November 29, 2026)

Styling only; layout, page order and features are unchanged.

- **LINGGO app color** (`linggo` in `src/theme/palette.ts`: navy `#283371`, lavender `#8288CF`, light lavender `#E3E5F6`, orange `#F0A040`) is the first swatch and the default; installs on the former default (light pink) move to it. `appColorSet` (`src/theme/index.ts`) gives each app color `header`, `headerStrip`, `onHeader`, `onHeaderMuted`, `accent`, `onAccent` (LINGGO also sets `primaryTint`). Other colors get a header darkened until white and `#E6E6E6` text pass 4.5:1.
- **Header:** desktop's `DesktopNav` and, on phones, each screen's existing title row (`HeaderBand` in `ui.tsx`: Home, Rankings, Chatbot, Menu, `InfoPage`) use the header color with a 4px strip. Text inside a band turns white through the `OnHeader` context that `T` reads. The tab layout's status-bar area and the browser theme color (`syncWebChrome(themeColor, background, dark)`) use the header color.
- **Page:** a plain solid `background`, `#F4F5FA` (dark mode `#121733` with navy-tinted surfaces: surface `#1B2148`, `dataSurface` `#222A55`, border `#39427A`). `dataSurface` is `#ECEEF7` in light mode so grouped lists stand out. The low-poly pattern was removed on November 29, 2026. In dark mode LINGGO's accent fills (selected tabs, buttons, switches) use lavender with dark text, since navy disappears on navy surfaces.
- **Components:** `RankShield` (highway-shield rank badge, medal colors kept) in Rankings rows, crash list and Year by year; `VcChip` (border and tint in `vcChipUnder` `#118DFF` / `vcChipOver` `#D64550`, colorblind blue/vermillion, dark number text) and `OverCapacityTag` (yellow/navy caution-stripe border) in `src/components/decor.tsx`; ward-color dots on Rankings ward chips; `Empty` and the import progress show the pegasus.
- **Motion (`src/components/motion.tsx`, RN Animated, not Reanimated):** `FadeUp` replays a 150 ms fade-up on Rankings rows when the tab or ward changes (`listKey`); `useCountUp` counts Home stat numbers up once. Both are off under Reduce motion (`useReducedMotion`).
- **Section icons:** `InfoSection` picks an outline icon from its title (`sectionIcon`: pin for crashes/collisions, car for traffic/counts/V/C/capacity, road for segments); pass `icon={null}` to hide or an icon to override.
- **Numbers:** `fonts.number` is Quicksand 700 (`@expo-google-fonts/quicksand/700Bold`, loaded in the root layout) for large numbers only: stat tiles, metric tiles, ranking values and V/C chips. Body text stays Inter, headings Fredoka.
- `__tests__/design-tokens.test.ts` checks header, accent, surface and chip text contrast.

### Section cards and sticky ward header (November 29, 2026)

- **Rankings:** the list controls (ranking type tabs, ward chips, sort dropdowns, Search roads, Download as PDF) sit in one card (`controlsCard` `#E6E8F5`, `controlsBorder` `#C9CDE8`, dark `#20274F`/`#39427A`). Inputs everywhere have a white fill and an `inputBorder` (`#C9CDE8`) that darkens to `inputBorderFocused` when focused. Each `SegmentRow` is its own white card with a 1px border (highlighted rows: 2px accent outline); `SegmentColumns` is padded to line up with the cards.
- **Sticky ward header:** `Screen` takes `onScroll` and an `overlay`. Rankings measures its list header (`listHeaderH`), the list's top (`contentY` + `containerY.first`) and bottom (`restBottom`), and while the list is scrolled past shows a pinned copy of "Ward N · description · N ranked" over the top of the scroll area, with a solid background and a 1px bottom border (desktop adds the column labels). It unpins when scrolled back up or past the end of the list. Works on web and native (no CSS sticky). Only one ward's list shows at a time, so there's no hand-off between ward headers.
- **Menu:** every `Section` (phone and desktop) is a bold heading with its icon above a white card with a 1px border and 22px corners; items keep their 1px top dividers and the first one tucks under the card edge. Columns keep 24px between cards.
- **Home:** "Data in this analysis" is a white bordered card; the Ask card keeps its dark fill with the same rounded 1px-border edge.

### Collapsible sections and the status bar (November 29, 2026)

- **Collapsible sections (`src/components/Collapsible.tsx`):** `useSectionOpen(key)` reads and toggles a saved `collapsed` map in the store (everything starts open; during the coach tour every section shows). `SectionToggle` is the header row (title, chevron ⌄ open / › closed, button with expanded state); `Collapsible` animates height and opacity (240 ms, instant under Reduce motion) and keeps its content mounted and measured, so lists can grow while open. Used by Rankings (`ranks.filters` controls card, `ranks.vcChart`, `ranks.list.<kind>` for the ranked list, including its sticky copy) and every Menu `Section` (`menu.<title>`). The sticky header only pins while its list is open.
- **Status bar:** `+html.tsx` has one `theme-color` (`#263577`) and `apple-mobile-web-app-status-bar-style` `black-translucent` (white icons, page draws underneath); the manifest's `theme_color` matches. `StatusBarBackdrop` (root layout, both the loading and app trees) fills the top safe-area inset with the header color above every screen, so the clock sits on navy everywhere; the tab layout and `InfoPage` already pad their headers by the inset. `appColorSet` gives `statusBar` (`#263577` for LINGGO, else the header) for `syncWebChrome`. Native `StatusBar` is always `light`.
- The dataset banner reads "Current rankings · City of Norman data through FY26" (exports: "Dataset: current rankings (City of Norman data through FY26).").

### Saved versions (November 29, 2026)

- **What a version is (`src/services/savedVersions.ts`):** `{ id, name, savedAt, uploads, settings }`: the files the user added (not the bundled base files, which ship with the app) and the analysis settings. Loading one puts its uploads next to the current base files and reruns the deterministic pipeline, so the same ranks come back. Kept on the device in the store (`savedVersions`, `activeVersionId`, both saved).
- **Store actions (`useFlow`):** `saveVersion(name)` (names trimmed, max 60), `loadVersion(id)` (keeps an undo copy), `renameVersion`, `deleteVersion` (only removes the saved copy), `openVersion(version)` (adds or replaces by id, then loads). Any import (`commit`) and `restoreOfficial`/`resetMap` clear `activeVersionId`; none of them delete saved versions.
- **Files:** Download writes `Norman-Flow-<name>.json` (`versionToFile`, marker `norman-flow-saved-version`, format 1). The import screen recognizes such a file (`readVersionFile`; it must be opened on its own), shows "Saved version: name" in the usual preview with the before/after totals and the full pipeline check, and "Open saved version" calls `openVersion`. Damaged or newer-format files get a plain error.
- **UI:** Menu → Saved versions (collapsible card, `SavedVersionsPanel` in `menu.tsx`): Save current rankings (name sheet), Open a saved file (the import screen), and each version with Load, Rename, Download and Delete (confirm dialog); the loaded one is outlined with a "Loaded" tag. `DatasetBanner` shows "Viewing: <name>" with "Show original" while a version is loaded, and Home's data subtitle says "Saved version: <name>".

### Optional sign-in and synced saved versions (November 29, 2026)

- **Optional:** with no `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `EXPO_PUBLIC_SUPABASE_ANON_KEY`), or if `{url}/auth/v1/health` doesn't answer within 5 s, `cloudAvailable` stays false, the sign-in row is hidden and saved versions stay on the device. The bundled FY26 rankings and Restore original rankings never need sign-in. Setup steps for Supabase and Netlify are in `supabase/README.md`; the table, row-level security policies and `delete_my_account()` are in `supabase/schema.sql`.
- **Client (`src/services/cloud/`):** `client.ts` (iOS/Android, per Expo's Supabase guide: `expo-sqlite/localStorage/install` storage, `detectSessionInUrl: false`, AppState start/stop auto refresh; magic links return through `normanflow://menu` and `startCloud` sets the session from the deep link's tokens) and `client.web.ts` (localStorage, `detectSessionInUrl: true`, links return to `<origin>/menu`). Both create the client lazily, so tests and unconfigured builds never load Supabase. `sync.ts` holds the table calls (`listCloudVersions`, `addCloudVersion`, `renameCloudVersion`, `deleteCloudVersion`, `deleteCloudAccount` via the RPC, `cloudReachable`, `tokensFromUrl`); `session.ts` holds `startCloud` (root layout, through `CloudPrompts`), `sendSignInLink` (`signInWithOtp`, no passwords), `signOut`, `saveToCloud`, `renameInCloud`, `deleteFromCloud`, `copyDeviceVersionsToCloud`, `deleteAccount`.
- **Store:** `cloudAvailable` and `cloudUser` (not saved), `cloudVersions` (cached, cleared on sign-out) and `cloudCopyAsked` (per account). `loadVersion` finds a version in `savedVersions` or `cloudVersions`; the banner and Home label look in both.
- **UI:** Menu → Saved versions shows "Sign in to sync across devices" with the privacy note when signed out and available; signed in it shows the email with Sign out, lists the account's versions (save, rename, delete go to the account; delete warns it's every device), and "Delete my account and saved versions" with a confirm. `CloudPrompts` asks "Copy the versions saved on this device to your account?" (Copy / Not now) once per account when the device has versions. `__tests__/cloud-sync.test.ts` covers this against a fake client.

### Importing the Excel tool workbook (November 29, 2026)

The Excel tool does not create `norman_flow_rankings.csv`; it only updates its own sheets (the Colab notebook is what downloads the CSV). Add new data & re-rank now accepts the workbook itself.

- `src/analysis/parse/excelTool.ts`: `isExcelToolWorkbook` (has the Segments, Combined Rankings, V-C Rankings and Collision Rankings sheets) and `excelToolRankingRows`, which builds the CSV's exact rows from the verified segments on Segments (columns matched by header name: Segment key, Road, From, To, Length (mi), Wards touched, Highest volume (vpd), Facility used, Lane source, LOS E capacity (vpd), V/C (LOS E), Collisions (all), Status, Citywide … ranks) and `ward_ranks` from the Combined Rankings ward blocks. The V-C and Collision Rankings sheets must list the same segments per ward, or the import stops with "click Update Rankings and save again". `excelToolAsResultsFile` writes those rows as an in-memory .xlsx with the CSV's columns (no CSV round-trip, so V/C keeps full precision) and `parseFile` reads it with the unchanged results-file reader. Only the four sheets are parsed (about 0.4 s for the 5 MB tool).
- Excel and the notebook's CSV can write a V/C one rounding step apart in the 16th–17th digit; every ward and citywide rank still matches (`__tests__/excel-tool-import.test.ts`, which also checks Lindsey St 1.06 and 12th Ave NE/SE Alameda → Robinson #1 citywide).
- Wording everywhere now says to click Update Rankings, save, and choose the Excel file (or the Colab CSV): import steps and file list, the shared results card (`officialNote`, also used by Menu), Downloads, tool videos and the FAQ.

### Glossary search and the Colab walkthrough (November 29, 2026)

- **Glossary (`src/app/about/glossary.tsx`):** terms live in `src/config/glossary.ts` (`glossary`, five `glossaryCategories`, `searchGlossary`), replacing the short list in `insightPages.ts`. The page has a "Search terms…" box (every word must appear in the term or definition, case and accents ignored), All + category chips, and one collapsible card per term; matching cards open while searching, and an empty search says "No matches". Numbers in the definitions match the bundled FY26 results; update them with the data.
- **Menu search:** the Glossary entry's keywords include every term name, so "V/C", "LOS E" or "watch line" find it; opening it from results passes the typed words as `?q=` so the Glossary opens filtered.
- **Watch line is V/C 0.80 everywhere** (team decision; supersedes 0.90 above). It is set only in `src/config/watchLine.ts` (`watchLevels`, the `watchLineLabel`/`earlyWarningLabel`/`overCapacityLabel` strings, `watchLineRecommendation`, and `isOverCapacity`/`isCloseToCapacity`/`isEarlyWarning`); never type the number elsewhere. `__tests__/watch-line.test.ts` fails on any other watch-line value or a `vc >= 0.9` comparison in `src/` or `proxy/src`, and checks the proxy prompt (plain JS, so its text must be edited by hand). It drives the Watch list (close to capacity 0.80–1.0, early warning 0.75–0.80), What’s strong, the chatbot lookup (which answers questions mentioning "0.8"/"0.80" or "watch line"), and the wording in recommendation 3, the FAQ, `cityRules`, About pages and the proxy prompt (redeploy the Worker to apply). Watch list chips show 3 decimals (`VcChip digits`) so 12th Ave NE/SE #03 (0.797) doesn’t read as 0.80.
- **Colab walkthrough video:** `ColabWalkthrough` (`src/components/WalkthroughVideo.tsx`) plays the bundled `assets/videos/colab-walkthrough.mp4`, titled "Google Colab walkthrough" (2:43), on Menu → About this analysis → Google Colab tool, Downloads, and the Videos page (`bundled: "colab-walkthrough"` on the `colab-run` entry in `src/config/toolVideos.ts`; bundled videos play on the page instead of opening a link).

### Wording, City map links and Reset view (November 29, 2026)

Content and wording only; rankings are unchanged.

- **Import screen:** the dataset card uses `importNote` (`src/components/OfficialNote.tsx`): the Menu card's text ending "Then bring the new results into the app here." instead of "tap Add new data & re-rank below".
- **Resources (Menu):** ACOG network capacities opens the bundled PDF and presets in the app. City of Norman interactive map and City Council ward map open the exact ArcGIS Experience maps linked from normanok.gov/residents-visitors/city-maps (`src/config/cityLinks.ts`), no longer the normanok.gov home page.
- **Home collisions tile:** data-page tiles take an optional `detail` with `{statId}` placeholders filled by `fillStats` (`src/config/dataPages.ts`); Collisions reads "Crashes on the 119 ranked segments. 17,981 crashes were placed on all 383 segments." from the loaded data.
- **One Reset, one Restore** (supersedes the update 2 "Resets" notes on Reset map): the map toolbar's round arrow is **Reset view** (clears filters, selected road, ward focus and crash year; unchanged behavior). Menu's red Reset map (Help, and the desktop "Map reset" card) and the store's `resetMap` are gone. **Restore original rankings** (Menu → Data, import screen, and the dataset banner's "Use base data only" / "Show original") always asks first through `useRestoreOriginal` (`src/components/ResetActions.tsx`, wording `dialogs.restoreOriginal`): "Go back to the FY26 rankings that came with the app?" / "Imported files will be removed. Saved versions are kept." with Cancel / Restore, then runs `restoreOfficial` (keeps an undo copy and saved versions). Menu search still finds it for "reset map".

### App color choices (November 29, 2026)

Design only; data colors are untouched.

- **Swatches (`appColors` in `src/theme/palette.ts`):** Navy (the LINGGO default, unchanged), Green, Blue, Plum, Pink, then Red `#B3261E`, Orange `#C2410C`, Yellow `#E9B824`, White, Black `#111111` and Brown `#6D4C41` (`themeColors`). The saved value is the swatch hex in `primary`.
- **What it colors:** header and its accent line, the selected bottom tab, primary buttons, selected chips (ranking type, wards), switches and accent text. V/C, over-capacity, ward, crash/heat and colorblind colors never depend on it (`__tests__/design-tokens.test.ts` checks this).
- **Tokens:** `buildTheme(primary, colorblind, dark)` in `src/theme/index.ts` is the pure theme (`useTheme` memoizes it). `appColorSet` gives Yellow and White dark header text (`onHeader` ink), White a 1px `headerStrip` (`headerStripWidth`), and Black a black header in both modes. `themeFills` swaps fills that would vanish: White fills with charcoal on light pages; White and Black fill with near-white (dark text) on dark pages. Light-mode `primaryText` is darkened until it reads at 4.5:1 on `primaryTint` (`darkenUntil`). Switch knobs turn dark on very light tracks (`toggleThumb`). Tests check WCAG AA text contrast for every color, light and dark.
- **Menu → Appearance:** a live preview (header, chips, button, switch), named round swatches, and Reset appearance (back to Navy).
- **Status bar:** the browser theme color follows the header; native uses dark icons on light headers. The installed iOS web app's status bar icons are always white (`black-translucent` is fixed at launch), so on Yellow/White `StatusBarBackdrop` fills the clock area with the darker `accent` instead of the header.

### Vision options (November 29, 2026)

Menu → Appearance, after App color: a live "Lindsey St · V/C 1.06" preview (`VisionPreview`), Text size, Font and a Bold text switch. Reset appearance puts back Navy and all three. Pinch-zoom is not blocked.

- **Settings (`src/theme/vision.ts`, pure):** `textSizes` Small 0.9 / Default 1 / Large 1.2 / Extra large 1.4; `fontChoices` Default (Inter, Fredoka, Quicksand), Easy-read (Atkinson Hyperlegible Next, `@expo-google-fonts/atkinson-hyperlegible-next`) and Dyslexia-friendly (OpenDyslexic, `assets/fonts/`, OFL licence alongside). Stored as `textSize` (null = follow the device), `font` and `boldText` (saved; bad saved values fall back to defaults).
- **Applying it:** `VisionProvider` (root layout) provides `VisionContext`. `T` scales `fontSize` and `lineHeight`, maps the family with `resolveFontFamily` (Bold text: 400/500 → 600, 600 → 700 with `Inter_700Bold`; headings and numbers become the chosen font's bold) and sets `allowFontScaling={false}`, because the app applies the device's text size itself. OpenDyslexic gets at least 1.5× line height (`lineHeightFor`). `T fixedFont` keeps a family (font samples). Text not drawn through `T` (the loading screen) is not scaled. Use `T`, never raw `Text`, for new text.
- **Device text size:** with `textSize` null, the nearest preset to `useWindowDimensions().fontScale` (native) or, on the web, iOS Safari's `-apple-system-body` size (Dynamic Type) or the browser's default font size (`systemTextScale.web.ts`, read after hydration).
- **Fonts load on demand:** `loadVisionFont` (`src/theme/visionFonts.ts`) loads the bundled files only when chosen (the Font options load both for their samples); the default font shows until then. Nothing is fetched from a font website (tested).
- **Inputs:** `Input` uses `inputFontSize(scale)`, 16px or more at every size (22px at Extra large), so iPhones don't zoom on focus. The coarse-pointer CSS floor in `webApp.css` no longer uses `!important`, so it doesn't override larger sizes.
- **Layouts that grow:** road names and from/to lines wrap (their `numberOfLines` limits were removed); Home's stat tiles go one per row above Default on phones; the ranking type tabs, chat starter chips and map preview legend wrap; web map labels (ward names capped at 120% so small wards don't collide, the over-capacity tag, rank badges) scale with the text size.
- `__tests__/vision.test.tsx` covers the presets, device matching, the 16px floor, font mapping, bundled fonts, scaled `T`, the preview, saving and Reset appearance.

### Accounts with usernames and passwords (November 29, 2026)

Supersedes "Optional sign-in" where it says magic links only. Sign-in stays optional; the app works fully without it.

- **Database (`supabase/schema.sql`, appended; safe to rerun):** `profiles (user_id, username unique, lowercase ^[a-z0-9_]{3,20}$)` with RLS (own row only: select, insert, update). A trigger on `auth.users` creates the profile from the sign-up metadata `username`. `username_available(wanted)` returns a boolean only (anon and authenticated). `email_for_username(wanted)` is granted only to `service_role`.
- **Server function (`supabase/functions/account-auth/index.ts`, Deno, deployed with JWT verification off):** used only for usernames. `password` signs in on the server and returns only tokens; `link` and `reset` always answer `{ ok: true }`. No response contains an email. Excluded from tsc and lint; `__tests__/account-auth-function.test.ts` runs it with a fake Deno.
- **App (`src/services/cloud/accounts.ts` rules and wording, `session.ts` calls):** `createAccount`, `checkUsername`, `signInWithPassword` (email: Supabase directly; username: the function; every failure says "Wrong username/email or password."), `sendSignInLink` (`shouldCreateUser: false`, same answer either way), `sendPasswordReset`, `setPassword`, `claimUsername`, `loadProfile`. `cloudUser.username` is undefined until loaded and null for older link-only accounts.
- **UI (`src/components/AccountSheets.tsx`):** `AccountSheet` (Sign in with password or a one-time link, Create account with live username check and strength hint, Forgot password), `ChangePasswordSheet`, and `AccountPrompts` (rendered by `CloudPrompts`): "Set a new password" after a reset link (`cloudNotice: "recovery"`), "Pick a username" for accounts without one (closing it signs out), and the "You’re signed in here…" message when a link opens in a phone browser instead of the installed app (`cloudNotice: "browser"`, `signedInOutsideApp`). `Input` takes a `trailing` control (the show/hide eye). Menu → Saved versions shows "Signed in as <username>" with Change password, Sign out and Delete my account.
- Setup steps (SQL, Auth settings, templates, function deploy) are in `supabase/README.md`.

### About Norman Flow page (November 29, 2026)

The "Data" row was removed (the dates are on the data pages and the dataset banner). Team members are cards from `team.members` in `src/config/insightPages.ts`, each with an optional email (mailto:) and phone (tel:, digits only via `telLink`); blank values are hidden.

### Restore original rankings: red reset styling and save first (November 29, 2026)

Supersedes the single Restore / Cancel confirmation in "One Reset, one Restore".

- **Styling:** Menu → Data shows the row's icon and title in `dangerText` (`#C62828` light, `#FF8A80` dark; 4.5:1 on every surface with every app color, tested), with a muted subtitle (`MenuRow danger`). The import screen uses `Button outline danger` (red outline and text). Other red text (version Delete, sign-in errors) uses `dangerText` too; `danger` stays the fill behind white text. Reset view on the map is unchanged.
- **Flow (`useRestoreOriginal`, `src/components/ResetActions.tsx`):** when `differsFromOriginal` (imported files Restore would remove, or lane/capacity/preset settings; the match distance doesn't count), it asks "Save your current rankings first?" with Save and restore (a name sheet prefilled by `beforeRestoreName()`, "Before restore – Nov 29"; saves with `saveVersion`, or `saveToCloud` when signed in, then restores), a red Restore without saving, and Cancel. With nothing changed it only says "You’re already on the original FY26 rankings." with OK. `onDone` receives the saved name. Wording is in `dialogs.restoreOriginal`. `ConfirmDialog` stacks three or more buttons full width and hides an empty body.

### Saves wait for the saved state (November 29, 2026)

Zustand persists on every state change, even before `persist.rehydrate()` in startup has finished reading the saved state. An early change (sign-in becoming available, set by `startCloud` while startup loads) wrote the default state over the saved data, and a reload soon after lost settings, Welcome status and undo. `hydratedStorage` in `useFlow.ts` skips saves until `hydrated` is true; `__tests__/hydration-guard.test.ts` reproduces the race.

### Menu account button, Glossary A–Z, Menu dividers, Rankings toolbar (November 29, 2026)

Design only; data, rankings and features are unchanged.

- **Menu account button (`AccountMenuButton`, `src/components/AccountSheets.tsx`):** the Pegasus icon in a round 46×46 button at the top right of the Menu header (and the desktop title row). Signed out: "Sign in", opens `AccountSheet`. Signed in: a green dot (`signedInDot`) and "Account, signed in as <username>", opens the account sheet (Saved versions, which opens and scrolls to that section via `scrollToTarget("menu-saved")`; Change password; Sign out; Delete my account with a confirm). Hidden when sign-in isn't available. The Saved versions sign-in row stays.
- **Glossary:** `sortGlossary` / `glossaryByLetter` / `glossaryLetter` (`src/config/glossary.ts`) sort by letters and digits only, lowercase, numbers first under "#"; search and category filters return A–Z. The page has letter headings and an A–Z jump bar (only letters with terms, 44px targets) that pins over the top once scrolled past (`InfoPage` now takes `scrollRef`, `onScroll`, `overlay`).
- **Menu dividers:** each `Section` after the first in its column has a 1px `sectionDivider` line with 16px above and below (`first` prop); item lines inside cards stay `divider` (lighter; tested in every app color and mode).
- **Rankings toolbar (replaces the Filters & sort card):** the title and a toolbar sit above the scrolling list. Buttons: Ranking ▾ (sheet with Collisions, V/C ratio, Combined and their one-line explanations; choosing closes it), Ward ▾ (Citywide plus Wards 1–8 as chips with ward color dots), Sort (icon on phones, "Sort" on desktop; sheet with Sort by: Final rank, V/C ratio, Collisions, Road name, then Traffic volume, Lanes and Combined score; Order; Done), Search (expands an input across the toolbar with an X that closes and clears it) and Download (PDF plus the Excel exports; the header's separate export button is gone). A dot marks a button changed from the defaults (Collisions, Ward 1, final rank, search empty) and each sheet has Reset. A summary line under the toolbar reads like "Ward 7 · V/C ratio · 15 ranked" (plus search and sort when set). The pinned ward header appears right under the toolbar. Sheets use the shared `Sheet` (bottom sheet with handle and swipe on phones, centered dialog on desktop). Tour steps point at the toolbar buttons.

### Crash reasons, road detail page, trends and What changed (November 29, 2026)

Rankings are unchanged by all four.

- **Crash reasons (team decision; supersedes "Never associate factors with roads" in the November 28 notes):** each crash's `CauseCode` is matched to `vsCodeBook.EntryID` where `SetID = 2082`, and `EntryValue` is the label, exactly as recorded (typos and fragments included; never merged or renamed). `scripts/build-crash-reasons.cjs <crash workbook> <Accident Reasons.xlsx>` writes `assets/data/derived/crash-reasons.json` (accident number → label index, plus `blank` for reports with no code); rerun when either file changes. On the FY26 data 21,152 of 21,153 crashes match; one report has a blank code ("No cause code on the report"); crashes added by a later import show as "Not in the reasons file". `countReasons` (`src/analysis/crashReasons.ts`) filters by ward (crashes placed on its segments; border segments in each ward), year and segment. Every reasons view shows `reasonsNote` ("…not a safety or engineering finding."). Never word reasons as why a road ranks, or as a road being unsafe or needing fixes; the chatbot still never guesses why crashes happen. Page: `src/app/about/reasons.tsx` (Menu → About this analysis → Crash reasons, and Home's data card).
- **Road detail page (`src/app/road.tsx`, `/road?id=<segment id>`; `openRoad`/`roadLink` in `src/services/roadLinks.ts`):** road, from → to, length, wards, lane type, LOS E capacity, team lane check; V/C, crashes (counted in rankings), highest count and capacity; V/C, collision and combined ranks citywide and per ward (ties marked); Over capacity / Watch line badges; traffic counts by count year (from the year-by-year file, "no count" where missing) and crashes placed by calendar year; the top 5 reasons with the note; Show on map and Share (copies the link on web, the share sheet on phones; phones share `siteUrl`). Unranked segments open with "Not ranked: no traffic count yet / collector road". Opened from a Ranks row (the chevron still expands in place, which also has Road details), the watch list, and Road details in the map's selected-road sheet. Numbers come from `roadDetail` (`src/analysis/roadDetail.ts`).
- **Trend charts (`TrendChart`):** V/C by count year with the dashed 0.80 watch line and solid 1.0 over-capacity line, and crashes by year; markers and value labels on every point, breaks and "no data" where a year has none, the last crash year starred when partial.
- **What changed (`compareResults`, `src/analysis/whatChanged.ts`):** `commit` (imports, removals) and `loadVersion` store `lastChange` (saved) and open `WhatChangedSheet` (root layout): roads into/out of each top 10 (combined, V/C, collisions; citywide and Wards 1–8) with old → new rank, crossings of 0.80 and 1.0 up or down, and newly ranked segments; "Nothing changed" otherwise. Menu → Data → What changed last update reopens it.

### Accessibility pass (November 29, 2026)

No data or ranking changes.

- **Netlify badge:** Netlify's "Powered by Netlify" iframe (`#nl-badge-frame`) sat over the bottom-right ~216×92px and caught taps on the Chatbot and Menu tabs. Turn it off in Netlify: Project configuration → General → Powered by Netlify badge. Until then `clearNetlifyBadge` (`src/services/webApp.web.ts`, kept applied by a MutationObserver) and `webApp.css` set `pointer-events: none` on it and, under 960px, lift it above the tab bar (`bottom: tab bar + safe area`).
- **Tab bar:** the phone tab bar is `role="tablist"` ("Main sections"); each tab keeps role tab, selected state and label.
- **Charts:** `ChartAlt` (`src/components/ChartAlt.tsx`) gives the V/C chart, both trend charts, crash reasons bars and the crash split bar a visible one-line summary and a "View as table" toggle (`DataTable`). Chart graphics are `role="image"` with a text description.
- **Reduce motion:** no minimum loading wait or fade, native stack pages without animation, the confirm dialog without fade; sheets and `FocusFade` already honored it.
- **Keyboard (web):** a 3px focus outline on everything focusable (`--nf-focus`, set by `syncWebChrome`; white or black inside header bands via `data-header`), text fields show focus with a 2px pill border. Sheets (native `<dialog>`) trap focus, close on Escape and return focus to their opener; `ConfirmDialog` on web moves focus in, traps Tab, closes on Escape and returns focus. Sheets and dialogs reset the `OnHeader` context (a sheet opened from a header button used to inherit the header's light text colors).
- **Label in Name (WCAG 2.5.3):** on the web, buttons made of several text pieces take their name from the visible text (`nativeLabel` returns undefined on web; phone apps keep explicit labels), with `WebOnlyText` for words that aren't on screen ("Rank 1:", "Opens road details"). Radios set `aria-checked`. Ranks rows no longer nest the expand button inside the row button.
- **Startup in background tabs:** `paintStartup` falls back to a 100ms timer, so startup no longer stalls while the tab is hidden (animation frames pause there).
- **axe-core** (devDependency) was run in the browser (WCAG 2 A/AA, 2.1, 2.2 AA tags) on Home, Ranks (including the V/C chart and its table), Chatbot, Menu, Glossary, the road detail page (ranked and unranked), Crash reasons and the sign-in sheet, in light and dark mode, phone and computer size: 0 violations after these fixes.

### Desktop table, map panels, filters, segment card and header logo (November 29, 2026)

No data or ranking changes.

- **Rankings table (desktop):** `SegmentColumns` and `SegmentRow` share one column spec (`columnSpec` in `src/components/SegmentRow.tsx`): Rank 44 | Road segment (flexible) | V/C ratio 96 (centered pill, `VcChip align="center"`) | Collisions 96 | Traffic / day 108 | Score 132 (right-aligned) | expand 44, gap 16, table capped at `tableMaxWidth` 1120 so numbers sit near the road names. Checked aligned at 1280, 1440 and 1920. Phones unchanged.
- **Map panels (desktop):** Data layers and Filters open as a panel inside the map, just left of the right-hand buttons (Escape or × closes; `sidePanel` in `src/app/search.tsx`). Phones keep the Filters sheet and the Data layers page.
- **Ward names:** Data layers → Ward boundaries has a "Ward names" toggle (`mapWardNames`, saved, on by default) that hides the "Ward 1–8" labels (web and native).
- **Filters (`src/analysis/mapFilters.ts`, panel `src/components/MapFiltersPanel.tsx`):** Ward (Citywide/1–8), Ranking (Combined/V/C/Collisions) with Show only (all, Top 10, Top 20, all ranked; ward ranks when a ward is picked), Watch list (V/C 0.80+, over capacity 1.0+), Traffic count (has/none), Has collisions, Lane type (2 lanes, 2 + turn lane, 4 lanes, 4 + turn lane, 4 divided, One-way; from the results file's facility, else the segments file's lane text, `laneText`, parser version 3), and a crash-year range (two sliders; limits the hotspot layer and crash markers). The Filters button shows the active count, the panel has Reset filters and "Showing N of 383 segments", and active filters show as removable chips.
- **Segment card:** tapping a road highlights it and shows `SegmentCard` (road, from → to, wards, V/C, crashes, citywide ranks or "Not ranked: …", View details → road page); zoom and pan are unchanged. The big road sheet still opens from the road list. An invisible, wider stroke over every road (`HitLines`, ~18px at any zoom; native: 22px near-transparent tappable polylines) makes roads easy to hit.
- **Web map clicks:** react-native-svg's web build sets a shape's click handler from `onPress` (an `onClick` prop was silently dropped, so road and ward clicks never worked on the web), and `onPress` adds touch-responder props React warns about. Map shapes use `svgClick(handler)` (`onClick` with `onPress: null`).
- **Header logo:** the Pegasus logo and "Norman Flow" (desktop header, phone Home header) open Sign in or the account sheet (`LogoAccountButton`, `useAccountSheets` in `AccountSheets.tsx`), labeled "Norman Flow. Sign in" / "Norman Flow. Account, signed in as <username>". Without sign-in the desktop logo goes Home.

### Full-bleed header (November 29, 2026)

The header color must reach the top edge behind the iPhone status bar, in Safari and in the installed app. Keep all of this; `__tests__/full-bleed-header.test.ts` checks it.

- `+html.tsx`: `viewport-fit=cover`, `apple-mobile-web-app-status-bar-style` `black-translucent`, one `theme-color` meta (kept in sync with the app color by `syncWebChrome`).
- `webApp.css` `body::before` (now `#nf-status`, see the November 30 status bar note): a fixed, solid strip `height: env(safe-area-inset-top)` in `--nf-top` (the header color; Safari picks dark or light icons itself), and `--nf-top-installed` in `display-mode: standalone` (a dark shade on light headers, because the installed app's icons are always white). Both are set by `syncWebChrome` from the root layout. iOS 26 Safari tints its status-bar area from fixed elements at the top edge and otherwise from the page background, which showed a light gray gradient above the navy header when the only header-colored strip was an absolutely positioned view sized by JavaScript.
- Headers pad the top with `safeTop()` (`src/components/safeTop.ts`: CSS `env(safe-area-inset-top)` on the web, the measured inset on native): the tab layout, `InfoPage` and `StatusBarBackdrop`. New full-screen pages with a header should do the same.
- No blur, gradient, translucent or `backdrop-filter` layer at the top (the test fails on any `backdrop-filter`, `BlurView` or `linear-gradient` in `src/`).

### Chatbot road names, road lists and live data (November 29, 2026)

No data or ranking changes.

- **Live data:** every question builds its context from the data loaded right now (bundled FY26, an import, a restore or a saved version). "How I got this" always starts with "Data used: …" (the banner text, or "Saved version: <name>", plus any what-if preset), and the AI context starts with the same "Data in use" line. Offline answers read the loaded results; FAQ numbers come from config or live counts (`fillFaq` fills `{noCountSegments}`; capacities come from `capacity.json`, crash dates from `crashCleaning`). Don't type data numbers into `faq.ts`.
- **No internal keys:** a segment is always shown as `roadLabel` (`src/analysis/chatRoads.ts`): "Classen Blvd (SH-9 → 12th Ave NE/SE)". `segmentLabel` (explain.ts) uses it. The AI is asked (`namingRules` in `chatContext.ts`, and the proxy's `SYSTEM_RULES`, which needs a Worker redeploy) to write segments as `[[KEY]]`, one per "- " line. `replaceSegmentIds` turns `[[KEY]]` and bare keys in any case or spelling into labels on the device, so keys never show even before the redeploy.
- **Road lists:** `answerBlocks` splits an answer into text and road blocks: a list line naming one road becomes a road block with the rest of the line as its detail. A list written on one line (" - A: … - B: …") is split first. Roads named inside other text get a block after it. Each road block in the chat (`RoadItem` in `chat.tsx`) shows the road name as a link to the road page, the detail, and two 44px buttons: **View in Rankings** (`rankFocus` with `ward` 1–8 or `"all"`, `kind` from `rankTarget(question)`, and `brief: true`: Ranks opens that list, scrolls to the row, expands it and drops the outline after 4 s) and **View on map** (`selected` + `/search`: zooms, highlights and opens the segment card). On the web the buttons' names include the road through `WebOnlyText`. A ward the road isn't in falls back to citywide.
- **Offline intents** (`src/analysis/chat.ts`): over capacity (V/C ≥ 1.0) and approaching capacity (highest V/C under 1.0, "3 streets" takes 3), citywide or in a named ward; #1 in a ward lists every segment sharing the top rank and says it's a tie. Both list intents only answer "which/what/list…" questions, not "what does it mean".
- Tests: `__tests__/chat-roads.test.ts`.

### Excel tool: needs Excel on a computer (November 29, 2026)

- `ExcelToolSection` (`src/components/ExcelToolSection.tsx`, wording in `src/config/excelTool.ts`) is on the new Excel tool page (`src/app/about/excel.tsx`, Menu → Resources → Excel tool) and on Downloads. It shows "Updating the rankings needs Excel on a computer. …" as a yellow banner with an info icon on phones and tablets (`noticeFill`/`noticeBorder`/`onNotice` theme tokens, light and dark), with Copy link (copies the Excel tool page's address on the web; the share sheet on native). On computers it's a small muted note.
- "Download for Excel" (`OpenFileButton` with `confirm`) asks first on phones and tablets: "You’re on a phone or tablet. …Download anyway?" with Download anyway, Copy link and Cancel. Computers download as before.
- Phone or tablet = native apps, or a web browser on iOS, iPadOS (including desktop-mode iPads) or Android (`useIsPhoneOrTablet`, pure `isPhoneOrTabletEnv` in `src/services/deviceKind.ts`, tested in `__tests__/excel-tool-notice.test.ts`).
- The chatbot FAQ "Can I use the Excel tool on a phone?" gives the same text.

### New Excel tool workbook (November 29, 2026)

No ranking changes.

- `assets/data/downloads/Norman_Flow_Macro_Enabled.xlsm` was replaced with the team's new version (4,817,245 bytes). It is the only Excel tool file; there are no Excel tool videos (the two placeholder entries in `toolVideos.ts` were removed, so the Videos page doesn't list the Excel tool until real videos are added). `__tests__/excel-tool-file.test.ts` checks one workbook, its size, its sheets, no Excel videos and no old setup steps (Alt+F11, NormanFlow.bas, AddButtons).
- The workbook: Start Here (buttons 1. Import data files and 2. Update Rankings), Ward View, Watch List, Citywide Top 20, Yearly Top 20, Combined / V-C / Collision Rankings, Lane Checks, ACOG Capacity, Settings, Segments, Help & Glossary; raw and helper sheets are hidden. The import (`src/analysis/parse/excelTool.ts`) reads Segments and the three ranking sheets, unchanged, and reproduces every ward and citywide rank (`__tests__/excel-tool-import.test.ts`).
- Details, sheet descriptions, steps and the notice live in `src/config/excelTool.ts` (`excelToolFile` size and `updated` date, `excelToolSheets`, `excelToolSteps`, `excelToolAbout`, `excelToolNotice`). Update `bytes` and `updated` when the file changes; the test fails if the size doesn't match.
- The Excel tool page (Menu → Resources → Excel tool, also linked from Downloads) shows the size and "last updated" date, Download for Excel and **Open on the web (view only)**: Microsoft's viewer (`excelToolViewerUrl`) reading the file from the public GitHub repository's `main` branch, so it shows the new file only after it's pushed.
- Chatbot: "Where is the Excel tool?" FAQ and the AI context describe the sheets; `pageLinks` (`src/analysis/chatLinks.ts`) adds an "Open the Excel tool" button under any answer to a question about the Excel tool ("take me to the Excel tool"). The Glossary has Start Here, Ward View, Watch List, Citywide Top 20, the ranking sheets and Help & Glossary.

### Excel tool update (November 30, 2026)

Supersedes the file size and button list in "New Excel tool workbook".

- `Norman_Flow_Macro_Enabled.xlsm` was replaced again (6,676,712 bytes, `excelToolFile.updated` 2026-11-30). Its buttons: 1. Import data files, 2. Update Rankings (offers to save a backup copy first), Restore original rankings (puts back the FY26 data that came with the tool, from hidden `Orig_` sheets) and Save this list as PDF on Ward View. Start Here shows which data is in use and which count years are loaded. The Excel tool section shows this as `excelToolFeatures` (`src/config/excelTool.ts`).
- The file was saved by openpyxl: formulas have no saved values and `fullCalcOnLoad` makes Excel calculate them on open. So the bundled download can't be imported as is; the import says to click Update Rankings and save first (tested). `__tests__/fixtures/excel-tool-calculated.xlsx` (the four sheets the import reads, from the previous Excel-saved workbook, same columns) is what the import tests use.
- Microsoft's web viewer caches by link, so `excelToolViewerUrl` adds `?v=<updated>`: bump `updated` with every new file or the viewer keeps showing the old one. The viewer opens the 6.4 MB file and calculates its formulas.

### Navy page behind the app (November 29, 2026)

Adds to "Full-bleed header"; keep both.

- **Cause of the white bar in Safari:** on an iPhone in Safari (not installed) the status bar sits outside the page, so `env(safe-area-inset-top)` is 0 and the fixed strip has no height. iOS 26 Safari then colors the status-bar area from the page background, which was the light `#F4F5FA`.
- `html` and `body` are now the navy `#263577` (statusBar color): static CSS in `+html.tsx` (first paint) and `webApp.css`, and `syncWebChrome` sets them to `themeColor` (the app color's status-bar shade). `#root` inherits. Only the app's own content views paint the light `background`. Never set `html`/`body` to the page background again (tested).
- Screens without a navy header band start with `SafeTopBand` (`src/components/SafeTopBand.tsx`, header color, exactly the top safe-area height), and their `SafeAreaView` leaves out the top edge: the loading screen, Welcome, Add new data, Analysis review, Videos, Data layers, the data pages and the map (an overlay above the map). Tab screens, `InfoPage` and the road page pad their header bands with `safeTop()`. `__tests__/full-bleed-header.test.ts` fails on a screen whose `SafeAreaView` pads the top with the light background.
- `safeTop()` and the CSS strip use `var(--nf-safe-top, env(safe-area-inset-top, 0px))`. To check layouts on a computer, set `--nf-safe-top: 47px` on `<html>` in the browser console (real phones use `env()`).

### Scrolling headers, no pinned top (November 29, 2026)

Supersedes "Full-bleed header", "Navy page behind the app", the Rankings "Sticky ward header", the Glossary's pinned A–Z bar, and the black-translucent status bar and `StatusBarBackdrop` notes above.

- **Nothing is pinned at the top on any screen.** No fixed strip (`body::before` is gone), no `StatusBarBackdrop` (deleted), no `Screen`/`InfoPage` `overlay` (removed), no sticky titles, search bars or filter rows. The Rankings title and toolbar, the Chatbot header, the Data layers title and the Glossary A–Z bar all scroll with their page. The bottom tab bar is unchanged. The map keeps its floating controls (the map itself doesn't scroll). Desktop keeps its top navigation bar.
- **The navy behind the status bar belongs to each screen's header and scrolls away:** `HeaderBand` adds a `safeTop()` spacer as its first child on phones (Home, Rankings, Chatbot, Menu, every `InfoPage`, the road page). Screens without a header band use `<Screen topBand>` (Welcome, Add new data, Analysis review, Videos, data pages): the navy band is the first thing in the scroll view. Data layers puts `SafeTopBand` first inside its ScrollView; the loading screen (which doesn't scroll) keeps it at the top.
- **Status bar:** `apple-mobile-web-app-status-bar-style` is `default` (dark clock text), `theme-color` and the manifest `theme_color` are the light page color `#F4F5FA`, and `html`/`body` are `#F4F5FA` (`syncWebChrome(background, dark)` keeps them in sync with Dark mode). Native `StatusBar` is dark (light in Dark mode).
- **Limits on iPhone:** in Safari, the page draws under the clock (`viewport-fit=cover`), so at the top of a page the header's navy is behind the clock and Safari picks the clock color itself. In the installed home-screen app, iOS gives the `default` style a solid light status bar above the page, so the navy can't reach behind the clock there. In Dark mode the installed app's clock stays dark text (iOS reads the style only at launch).
- `__tests__/full-bleed-header.test.ts` checks all of this: no fixed or sticky layer, no backdrop, no overlay props, the band inside each scrolling header or content, default status bar and light page.

### Warm redesign (November 30, 2026)

Design only; layout, screens, scrolling, data and rankings are unchanged. Supersedes the LINGGO colors, Fredoka/Quicksand fonts, caution-stripe tag and "Desktop keeps its top navigation bar" notes above.

- **Colors (Navy, the default app color):** navy `#263577` for headers, the phone tab bar and the desktop sidebar; lavender page `#EEF0FB` and tint `#DDE0F5` (icon tiles, grouped lists, controls); white cards; gold `#F2C230` as the single accent, always with dark text (the selected tab, selected chips, main buttons, switches; `appColorSet` sets `primary`/`accent` to gold, while `primaryText` stays navy). Border-only selected states use `primaryOutline` (the accent darkened to 3:1 on cards). Red is for over capacity; `dangerText` (`#B71C1C`) still marks destructive actions. Muted text is `#5B5E78`. Home's six data tiles use soft lavender shades.
- **Cards:** `cardStyle(c)` in `ui.tsx`: white, 20px corners, soft `cardShadow`, no hard border (Card, Menu sections, Home cards, map preview, ranking rows). `IconTile` is a list icon in a small rounded lavender square. Header bands have 26px rounded bottom corners and no strip; the tab bar has rounded top corners and a gold pill on the selected tab.
- **Type:** headings and big numbers are Nunito 800 (`@expo-google-fonts/nunito`); body stays Inter 400. Nothing uses all caps (tested).
- **Home:** `HomeStatTiles` (`src/components/HomeStats.tsx`) shows ranked roads, over capacity and on the watch list (V/C 0.80 or higher, over capacity included, the same roads as the Watch list page's first two groups), each with an original drawing (`src/components/Illustrations.tsx`). Ranked roads opens citywide Rankings (`rankFocus` with an empty `id` only opens a list); the other two open the Watch list. `CoverageDonut` shows counted versus no-count segments. Numbers come from `homeStats` (`src/analysis/homeStats.ts`).
- **Status pills (`StatusPill`, `src/components/decor.tsx`):** Over capacity (red), Watch list (gold, the watch line to under 1.0) and Room to spare (soft green), on every ranking row, the road page and the Watch list. `OverCapacityTag` is now the red pill.
- **Charts:** the road page's crashes per year is `BarChart` (two-tone lavender: full years, partial last year lighter and dashed), with values on every bar and "View as table".
- **Rankings data chip (`DataChip`):** "FY26 data · Updated Nov 24, 2026" (`baseDataDate` in `src/services/dataset.ts`); after Restore original rankings "Restored · <date>", after an import or saved version "Updated · <date>" (`dataEvent` in the store, saved).
- **Welcome:** `WelcomeScene`, an original flat drawing of a Norman street (brick storefronts, water tower, trees, lamp posts, a road with a small car) with the pegasus logo over it.
- **Desktop web:** a navy left sidebar (`DesktopNav`, `tabBarPosition: "left"`; the map page puts it beside the map). Phones keep the bottom tab bar.
- `__tests__/redesign.test.ts` checks the Home counts (119, 1, 5, 37%/63%), the data chip wording, Nunito headings, no all caps and 4.5:1 text on the new colors in light and dark.

### How crashes happen, search suggestions, tours, sign out and guest notice (November 30, 2026)

No ranking changes.

- **How crashes happen (`src/app/about/patterns.tsx`, Menu → About this analysis, and "How crashes happen on this road" on each road page with `?segment=`):** police-recorded reasons (top 10), time of day, day of week, month and season, at an intersection or along the road, and crashes by year, for Citywide, a ward or one segment, by year. Counted by `crashPatterns` (`src/analysis/crashPatterns.ts`) from the crash points' dates and `assets/data/derived/crash-details.json` (each report's hour and At/From coding), built by `node scripts/build-crash-details.cjs <crash workbook or the Excel tool>` (reads Base_Data, Raw_Collisions or Orig_Collisions; rerun when the crash points change). Every chart says "police-recorded", has a table view and shows `policeRecordedNote` word for word. No severity, causes or fixes (tested). `BarChart` gained `labelEvery`, `showValues`, `labelName` and `summaryText`; narrow bars show "2.6k". `ChipRow` is shared (`src/components/ChipRow.tsx`).
- **Did you mean…? (`src/services/fuzzy.ts`):** `tokens` folds street types, directions and highway spellings ("Hwy 9" = SH-9, "48 th" = 48th); `fuzzyScore` allows small typos (numbers must match exactly) and missing street types; `didYouMean` gives up to 3. The map's street lookup (`RoadSearch`) shows suggestions above the matches (tapping one runs that search), "No street found for “xyz”. Check the spelling, or browse all roads." with **Browse all roads** (every road A–Z, numbers in order), and, for a Norman street named on crash reports that isn't a study road, "… is a Norman street, but it’s not one of our 383 road segments. We only cover main (arterial) roads." Menu search suggests menu item titles ("glosary" → Glossary).
- **Tours (`src/config/tours.ts`, `src/components/CoachTour.tsx`):** three tours: Short, Detailed (28 stops over every screen; Welcome shows `detailedTourIntro` with Start tour / Cancel first) and Presentation (9 stops in the team's presentation order). Every step shows "Step N of M" (tap for the list of every step to jump to), Finish tour, Back and Next/Done. Ending before the last step saves `tourResume` (saved), and Menu → Help shows **Resume tour**. Steps can have `params` (road pages use the citywide #1 combined segment) and bodies built from `buildTourContext` (`src/analysis/tourContext.ts`), so presentation numbers come from the loaded data; 409 count rows used and 89 spellings → 43 roads are documented team numbers in `colabRun`, not counted by the app. Pages register highlights with `TourSpot` (InfoPage provides `TourScrollContext`).
- **Account:** Menu → Account (`AccountPanel`, shown when sign-in is available): signed out "Using Norman Flow as a guest" with Sign in; signed in, who and **Sign out**. Signing out (here, in Saved versions or the account sheet) says "Signed out." and deletes nothing on the device. **Guest notice** (`GuestNotice`, top of Menu and Saved versions while signed out): `guestNoticeText` with Sign in and a close button; closing it hides it until the next visit (`guestNoticeDismissed`, not saved).
- Tests: `__tests__/patterns-presentation.test.ts`, `fuzzy-search.test.ts`, `guest-signout.test.tsx`, `welcome-tours.test.tsx`.

### Ward names and ward colors switches (November 30, 2026)

No data or ranking changes. Supersedes the "Ward names" note under "Desktop table, map panels…" (the switch was inside the Ward boundaries options).

- **Where:** Data layers (desktop panel and the phone page) → the Ward boundaries card always shows two rows, **Ward names** ("Ward 1" to "Ward 8" labels) and **Ward colors** (the shading), without opening the card (`WardDisplay` in `src/components/DataLayers.tsx`). Boundaries, roads and filters stay either way; the legend says "names hidden" / "outlines only". The Home preview keeps the default look. Tapped roads still show their ward in the segment card.
- **Saved:** `mapWardNames` and `mapWardFills` (both default on) are saved on the device, and when signed in in the account's auth user metadata (`prefs`, `src/services/cloud/prefs.ts`: `setAccountPrefs` on change, `applyAccountPrefs` on sign-in). No database change.
- **Zoom:** `wardLabelScale(zoom)` (`src/analysis/mapLayers.ts`): hidden below zoom 0.8 (zoomed out past the city), 85% size up to 1.5, full size when zoomed in. Native maps use `0.25 / latitudeDelta` as the zoom.
- Explained in the FAQ ("How do I hide the ward names or colors on the map?"), the Glossary ("Data layers") and the detailed tour's layers step. Tests: `__tests__/ward-display.test.ts`.

### Tab pill per app color, solid status bar area, flat headers, full-width sections, Menu A–Z, videos, Colab, long tours (November 30, 2026)

No data or ranking changes. Supersedes "Scrolling headers, no pinned top" where it says nothing is fixed (the status bar strip below), the redesign's rounded header corners and white cards, the Videos page, and the earlier tour lists.

- **Tab pill:** every app color set has `tabPill`/`onTabPill` (`appColorSet`, `src/theme/index.ts`): gold on Navy, a light tint (72% white) of the color with dark icons on dark headers, a dark tint with white icons on light headers (Yellow, White, Pink) and a light pill on Black. The phone tab bar and desktop sidebar use it. Pink now has a light pink header with dark text and icons, like Yellow and White. Dark-mode outlines are lightened to 3:1 (`lightenUntil`). `__tests__/app-color-highlights.test.ts` checks every color, light and dark: pill text 4.5:1, pill vs header 3:1, header and tab text, selected chips, switches, selected rows and outlines.
- **Status bar area:** always the solid header color. `+html.tsx`: theme-color `#263577`, `black-translucent`, html/body `#263577`; `syncWebChrome(statusBar, dark, installedTop)` keeps them and `--nf-top` in sync with the app color. `webApp.css` `body::before` is a fixed strip exactly `env(safe-area-inset-top)` tall (0 on computers) in the header color, so the clock sits on the header color at the top and while scrolling; it is the only fixed element and covers only the status bar (no titles or controls pinned, no blur or gradient). In the installed app (white icons) light headers use a darker shade there (`--nf-top-installed` = `tabPill`). Phone builds draw the same strip (`StatusBarStrip`) and set the status bar icons by header lightness.
- **Flat headers:** `HeaderBand` has no rounded corners or shadow.
- **Full-width sections (`FullSection`, `ScreenInset` in `ui.tsx`):** white, edge to edge (Screen provides its side padding so sections bleed to the edges; 0 inside desktop side-by-side layouts), straight full-width divider lines above and below, 24px padding and more line height. Used by Menu sections (one column), Home (map, data, coverage, Ask), `InfoSection` (every About page and the road page), How crashes happen charts, Sources, Team, Crash reasons, Welcome's tour choices, Glossary terms and Rankings rows (full-width rows with dividers; the list container has no side padding because `Collapsible` clips). Chips, pills, buttons, bubbles and stat tiles stay rounded. On desktop, sections span the content column.
- **Menu A–Z:** sections are sorted by title and items inside each section by title (`sectionEntries`), so new items fall into place; an entry with `pinFirst` (the team video) leads its section. The Glossary was already A–Z.
- **Videos:** the Videos page, `toolVideos`, the Colab walkthrough and Welcome's video button are gone. `src/config/videos.ts`: `excelWalkthrough` plays in `ExcelToolSection` (Excel tool page and Downloads) from `assets/videos/excel-walkthrough.mp4` (1:08, H.264, rewritten fast-start with AVFoundation, no re-encode) with `assets/images/excel-walkthrough-poster.jpg` (first frame). `teamWalkthrough` is null, so nothing shows; set it (instructions in the file) and it appears at the top of Menu → Resources.
- **Google Colab:** renamed from "Google Colab tool" everywhere (`colab.title`), moved to Menu → Resources, with `colab.description` and "Files used in these steps". Glossary term "Google Colab".
- **Tours:** Presentation tour = 24 steps in presentation order (welcome, install, account, Home, map, V/C on the over-capacity road, collisions, combined on the #1 road, Rankings, road page, watch list, year by year, score example, crash pages, recommendations, chatbot, search, glossary, resources, updating, saved versions, appearance, account, where to find the tours). Detailed tour = 50 steps covering all of that plus each button, filter, switch, sheet and setting. New highlight spots: road ranks, yearly, strengths, timeline, Excel tool, Colab, score example, crash reasons, Menu → Help.

### Fixes, eight features, accessibility pass and full test pass (November 30, 2026)

No changes to the bundled rankings. `docs/TEST-LIST.md` is the release test list (with what was checked and what still needs a device or real accounts).

- **Fixes:** the watch list is V/C 0.80 and up everywhere (the 0.75 early-warning group is gone; `watchLevels` has no early warning). One "Updated" date from `dataUpdatedDate` (`src/services/dataset.ts`) on Home, Rankings and PDFs ("Nov 24, 2026" style). Year by year shows each year's top 20 (`yearTop`). Rankings has the data chip but no dataset banner. Map legends start "Segment length:". Status pills show the V/C ("Watch list · 0.87"; `vcLabel` uses 3 decimals when 2 would round onto a line) and a gray "No count yet". White: light gray tab pill with an outline (`tabPillBorder`), thin gray lines under the header and above the tab bar (`tabBarLine`).
- **Remember last ward and ranking:** `ward`, `rankKind`, `rankCitywide` are saved and synced to the account (`src/services/cloud/prefs.ts`); the map's ward focus starts on the same ward.
- **Share a road:** phones (and phone browsers) use the share sheet; computers copy the link ("Link copied."). A shared `/road` link skips the first-visit Welcome.
- **Save as PDF (Rankings toolbar):** every row of the ward and ranking showing, columns rank / road / from → to / V/C / crashes / combined / status, ties marked, "Page X of Y" (`buildTablePdf` is now multi-page).
- **Moved since last update:** `rankMovesFrom` (ranks before the last import, saved version or restore; null when nothing moved) and `hideRankMoves`; cards show ↑N / ↓N / New as a button that opens What changed; "Hide changes" above the list (`src/analysis/rankMoves.ts`).
- **Compare two roads (`src/app/compare.tsx`, `?a=&b=`):** from the road page and each ranking card's expanded menu; side by side with status pills, traffic, capacity, lanes, crashes, ward and citywide ranks, a police-recorded crash trend, and `compareLines` (`src/analysis/compareRoads.ts`); Swap road and Clear comparison.
- **Ward summary (`WardSummaryCard`, `src/analysis/wardSummary.ts`):** at the top of each list; every line opens its road or list.
- **Offline (`src/services/network.ts`, `OfflineBanner`):** `online` in the store (web events; `expo-network` on phones, a native module: rebuild native apps). Sign-in and sync throw the friendly message (`requireOnline`); links use `openExternal`; Basemap settings explain the missing map tiles.
- **Presenting mode (`presenting`, saved; `src/components/Presenting.tsx`):** text ×1.35 (`presentingScale` in VisionProvider), map lines ×1.5, PDF/Download/Share/Compare/notes/Install banner hidden, `expo-keep-awake` while on, a "Presenting" tag in headers and the desktop sidebar. Switches in Menu → Appearance and the Menu header.
- **Tours:** every new feature has a step in both tours (presentation 32 steps, detailed 58).
- **Accessibility:** a note in Appearance (screen readers, keyboard, nothing by color alone); icon-only buttons have names ("Download rankings", "Save as PDF"…); the map surface is a named region; Label in Name fixes on Watch list, Year by year and Compare. No JSX text in capitals (tested).

### Web and home-screen install only; Compare by tapping; FY27 samples (November 30, 2026)

- **Shipping:** Norman Flow ships only as the website and its home-screen install (PWA). There are no App Store or Play Store builds, so native-only notes above (rebuilding for `expo-network`, `expo-keep-awake`, `StatusBarStrip`) don't apply to releases. `docs/TEST-LIST.md` lists web and PWA checks only (no VoiceOver-on-iPhone item); the accessibility labels stay.
- **Compare by tapping (`src/components/CompareWith.tsx`):** `recentRoads` (not saved) keeps the last two roads opened: a road page, the map's segment card or an expanded ranking card (`noteRoadOpened`, `useNoteRoadOpened`). `CompareWithButton` on the map card, each ranking card's expanded menu and the road page reads "Compare with Lindsey St (Berry Rd → Jenkins Ave)" (the last other road) and opens `/compare?a=<that road>&b=<this road>`; with no other road yet it reads "Compare…" and opens the search picker. Hidden in presenting mode. `compareLines` names the real reason a road isn't ranked (no count yet, or collector road). Both tours' Compare steps explain it.
- **FY27 sample files (ACOG FY27 SAMPLE.xlsx, Collisions FY27 SAMPLE.xlsx; not in the repository):** in the normal import the count file is refused with "add this data to the Excel tool…" and the crash workbook only refreshes the hotspot map (23,182 crash locations, 2016–2027); rankings don't change. With Advanced (calculate in app) both are used: 38 of 101 counts and 4,802 of 25,728 crash rows match study segments, far fewer crashes than the team's Colab run places (17,981), so collision ranks shift. For real updates use the Excel tool (Import data files, Update Rankings, save, then import the workbook).

### Collapsible desktop menu and map panel, Home items, Key findings, one password popup, periwinkle Navy (November 30, 2026)

No changes to the rankings.

- **Desktop side menu:** a collapse button beside the logo shrinks `DesktopNav` to a 76px icon rail (labels become screen reader names) with a button to open it again; `sidebarCollapsed` is saved and applies on every screen (the tab layout and the map). Phones keep the bottom tab bar and have no collapse button.
- **Map panel (desktop):** "Hide the Explore Norman panel" removes the right-hand panel so the map fills the screen; "Show the Explore Norman panel" joins the map's buttons (top right). `mapPanelCollapsed` is saved. The map's own buttons stay.
- **Home:** the three stat tiles at the top are gone. "Data in this analysis" now starts with Ranked roads, Over capacity and On the watch list (V/C 0.80+), counted by `homeStats`, each opening its list, before the data-page tiles. Tours point at Home's map and data section instead.
- **Key findings (`src/app/about/findings.tsx`, Menu → About this analysis):** over capacity, the watch list, #1 citywide and each ward's top road, all live and linked. A step in both tours.
- **Passwords:** a reset link shows only "Set a new password" (new + confirm), with the username field in the same popup when the account has none; "Pick a username" never follows it in the same visit. Signing in to an account with no username shows only "Pick a username", now with a required password and confirm (no "optional", no "leave it blank"). `__tests__/account-prompts.test.tsx`.
- **Navy accent:** the selected tab, chips, main buttons, switches and the data chip use periwinkle `#B9C2F2` with navy `#263577` text and icons. Gold stays only for the Watch list pill and the #1 rank badge.
- **Rankings toolbar:** no "changed" dots on any button (ward, ranking type, sort); the labels say the selection. The ward summary shows "#1 on Collisions · N crashes" once and leaves out "Most crashes" on the Collisions list.
- **Netlify Drawer:** Netlify's collaboration toolbar (a "›" tab on the left edge for people signed in to Netlify) is hidden on phones by `webApp.css`; it can also be turned off in Netlify (Project configuration → Build & deploy → Collaboration).

### Greeting, header buttons and account page (November 30, 2026)

Header layout only; colors, fonts, data and rankings unchanged.

- **Home greeting:** the header keeps the small logo and "Norman Flow" and adds `greetingFor(user)` (`src/services/cloud/accounts.ts`): "Hi, <first name>", else "Hi, <username>", guests "Welcome to Norman Flow". No date. Rankings, Chatbot and Menu keep their titles; Chatbot's Questions and New chat moved to a row under the title.
- **`HeaderButtons` (`src/components/HeaderButtons.tsx`):** Help (?, "Tours and help", opens `/welcome`) then the account button, both 46×46, on the right of Home, Rankings, Chatbot and Menu (phone header and desktop title row). Signed in: initials (`initialsFor`: first + last name, else the username's first letter) on `tabPill`/`onTabPill` (on the light page `primary`), opens `/account`, label "Account". Guest: a person icon, label "Sign in", opens the Sign in / Create account sheet. Hidden in presenting mode and when sign-in isn't available.
- **Account page (`src/app/account.tsx`, modal):** from the initials button and Menu → Account ("Open account page"). Username (live check: "Available", "Username taken", "Your username"; `changeUsername`), email, optional first and last name (`saveProfileNames`; only for the greeting and initials), Change password, Reset password by email, Saved versions count (opens Menu's Saved versions), Sign out, Delete my account.
- **Database:** usernames were already unique and lowercase; a `lower(username)` unique index was added anyway. `profiles.first_name` / `last_name` (≤ 40 chars) come from the "First and last name" block at the end of `supabase/schema.sql`; `loadProfile` falls back to the username alone until it's run, and saving names says a database update is needed.
- **Tours:** "Help and account buttons" in the detailed tour; account steps open `/account`, help steps point at `home-help`. Tests: `__tests__/greeting-account.test.tsx`.

### Tour picker close, account page links, Room to spare switch, collapsible summary, iPhone status bar (November 30, 2026)

No data or ranking changes.

- **Welcome / Choose a tour:** an X (`IconButton`, label "Close") at the top right asks the same "Skip the tour?" question as Skip for now (Go to Home / Choose a tour). Skip for now stays at the bottom.
- **One account page (`src/app/account.tsx`), three ways in:** the header's initials button, Menu → Account's "Signed in as …" row, and the "Signed in as … / email" row at the top of the small account sheet. Both rows are links with a chevron; the sheet closes first. The Menu panel's separate "Open account page" button is gone. The small sheet keeps Saved versions, Change password, Sign out and Delete my account. The page now also changes the **email** (`changeEmail` in `session.ts`: `auth.updateUser({ email }, { emailRedirectTo })`; Supabase sends the confirmation link and the email changes once it's opened; "Secure email change" in Supabase Auth also emails the old address).
- **Room to spare switch (Rankings):** "Show ‘Room to spare’ labels" sits above the ranked list (tour target `ranks-room`). Off hides the green pills in `SegmentRow`; Over capacity, Watch list and No count yet always show. `showRoomToSpare` is saved on the device, default on.
- **Collapsible summary:** "Citywide/Ward N at a glance" (`WardSummaryCard`) has a `SectionToggle` header and `Collapsible` body, key `ranks.summary` (one saved state for every ward; default expanded; the tour shows it open).
- **`SectionToggle` sets `aria-expanded`:** react-native-web ignores `accessibilityState.expanded`, so every collapsible header (Menu sections included) now also passes `aria-expanded`.
- **iPhone status bar (supersedes `body::before` in the notes above):** the strip is a real element, `<div id="nf-status">` in `+html.tsx`, styled in `webApp.css`. iOS 26 Safari in a tab reports no top inset and, with no full-width fixed element thicker than 10px at the top, fades the scrolling page into the status bar with a soft blur. Under `@supports (-webkit-touch-callout: none)` (iPhone and iPad) the strip is at least 12px, so Safari paints its status bar solid header color with a hard edge; pseudo-elements aren't reliably read by Safari's tinting. Computers still get 0px. Needs checking on a real iPhone running iOS 26.
- Tours: "Show or hide ‘Room to spare’" after "Ward at a glance" in both tours; the summary and account steps mention the collapse arrow, email change and the "Signed in as…" rows. Tests: `__tests__/account-rankings-options.test.tsx`, `full-bleed-header.test.ts`.

### Simpler Home, At a glance page, status labels switch, focus rings (November 30, 2026)

No data or ranking changes; every number still comes from the loaded results.

- **Home (`src/app/(tabs)/index.tsx`)** has only: the greeting, the dataset line (`DatasetBanner`), the map preview, three key cards in one row (Ranked roads, Over capacity, Watch list; `DataStatCard compact`, stacked at Large text and up on phones) and two buttons, **At a glance** (`/glance`) and **More about this data** (`/about/data`). The Ask card, the six data cards, the coverage donut and the diagnostics / crash reasons rows left Home.
- **Map preview:** fits the road segments only (`RoadMap` skips ward bounds when `preview`, scale 300 instead of 320 for even margins) and the legend sits under the map instead of over it (`MapPreviewCard`).
- **Data in this analysis (`src/app/about/data.tsx`, Menu → About this analysis):** the six data cards with the same wording, tap targets and numbers, then traffic count coverage, diagnostics and crash reasons. Tour target `data-cards`.
- **At a glance (`src/app/glance.tsx`):** its own page (supersedes the collapsible "at a glance" section on Rankings, now removed). Back button (`InfoPage back`), a Citywide / Ward 1–8 picker in the header (`headerExtra`), and `WardSummaryCard` rows (Ranked roads, Over capacity, Watch list, #1 on the current list, No traffic count yet), each tappable. Opens on the scope and list selected on Rankings; Rankings' **At a glance** button sits on the summary line under the filter row (tour target `ranks-glance`), Home has the same button.
- **Show status labels (supersedes "Room to spare switch"):** one switch in Rankings' Sort sheet ("Labels") turns every status pill on the rows (Over capacity, Watch list, Room to spare, No count yet) on or off. `showStatusLabels`, saved, default on.
- **Focus rings:** keyboard only. `src/services/focusRing.ts` keeps the last input on `<html data-input>` (`trackInputModality`, from `setupWebApp`) and `webApp.css` hides `:focus-visible` rings while it's `pointer`; sheets and `ConfirmDialog` hand focus back with `restoreFocus` (no ring after a tap). The filter row's horizontal scroller and `ChipRow` have padding so a ring is never clipped; every filter button is 44px tall with a 1px border.
- **Chatbot:** 20px between the header and the first bubble. **Welcome picture:** the water tower moved down 8px so its legs stand on the ground line; the sun stays behind it.
- Tours: Home and short tour mention the key cards and the two buttons; new steps "Data in this analysis", "At a glance", "Ward at a glance" (the page) and "Status labels" (Sort) in the presentation and detailed tours; the Room to spare and collapsible summary steps are gone. Tests: `__tests__/account-rankings-options.test.tsx`.

### Shorter loading screen (November 30, 2026)

Supersedes the 3-second minimum, the tap-to-skip and "Ready. Tap anywhere to continue." in the November 29 loading screen notes.

- The loading screen stays up for one full wing flap (`fullFlapMs` = 2 × `FLAP_MS` = 1,040 ms, in `src/components/flapTiming.ts` so the layout and tests don't load Reanimated), then opens the app as soon as the data is ready, with a 250 ms fade. No extra wait and no tap-to-skip.
- Reduce motion: the still horse for 600 ms (`splashReducedMs`), no fade.
- Slow loads keep the screen up until the data is ready, as before; the error screen still waits for Continue. Test: `__tests__/loading-screen.test.ts`.

### Sign-out and delete confirmations, Home map card, Settings, colors and Easy-read (November 30, 2026)

No data or ranking changes.

- **Sign out and Delete account ask first** (`src/components/AccountConfirm.tsx`, wording in `dialogs.signOut` / `dialogs.deleteAccount`), everywhere the buttons appear: the account page, the account sheet, Menu → Account and Saved versions. Sign out: "Sign out now?" (Sign out / Cancel). Delete account: "You are about to delete your account." (Continue / Cancel), then "Are you sure you want to delete your account? This cannot be undone." (red Delete account / Cancel); only that last button deletes. The buttons are labeled "Delete account". Closing "Pick a username" still signs out without asking (it isn't a Sign out button).
- **Home map card (`MapPreviewCard`):** one rounded card inside the page margins: a top row with "Norman map" and the full-map and layers buttons, the map (fitted to the segments, Norman centered), and the segment-length legend at the bottom inside the card. The map ignores drags (`pointerEvents="none"` on the map and `GoogleBasemap passive`, which turns off pointer events on Google's layer), so one finger over it scrolls the page; a tap opens the full map, where it pans and zooms. Checked with a scroll over the map in the browser; needs a real iPhone check.
- **Rankings filter row:** pulled left by its focus-ring padding (`marginLeft: -6`), so the first button lines up with the summary line and the list (20px on phones, the content edge on desktop).
- **Settings (supersedes "Menu → Appearance" everywhere):** the Menu section is "Settings" (icon `Settings`). Its items have a fixed `order` instead of A–Z: Appearance (a heading with three dropdowns, App color, Font and Text size, each a `SettingDropdown` that opens a sheet with a preview and the choices), Dark mode, Bold text, Colorblind-friendly colors, Reset appearance, the accessibility note, and Presenting mode last. App color, Font and Text size stay searchable as their own entries (`inSection: false`). The tour target id is still `menu-appearance`.
- **App colors:** Navy, Red, Orange, Yellow, Green, Blue, Purple (formerly Plum, same color), Pink, White, Brown, Black. Orange is a lighter, softer `#F4A261`, drawn like Pink: a light header with dark text, accent and tab pill `#9A4A0E` with white text. Saved installs on the old `#C2410C` move to it.
- **Fonts:** Dyslexia-friendly (OpenDyslexic, too faint at the top of letters) was removed with its font files; saved `dyslexic` choices become Easy-read (`savedFontChoice`). Easy-read is Atkinson Hyperlegible Next at regular weight for body text, with slightly wider letter spacing (2% of the size, `letterSpacingFor`) and line height of at least 1.45× (`lineHeightFor`).
- Tours: "The map card" (detailed), map mentions in the short and presentation tours, "Settings" steps describing the new layout, Presenting mode "at the bottom of Settings", and a "Sign out and delete account" step in the presentation and detailed tours. Tests: `__tests__/account-rankings-options.test.tsx`, `guest-signout.test.tsx`, `vision.test.tsx`, `design-tokens.test.ts`.

### A full color set for every app color (November 30, 2026)

Supersedes the per-color header branches in "App color choices" and the lavender page/tint notes for non-Navy colors. Data colors are unchanged.

- **Families (`src/theme/families.ts`, `colorFamily(primary)`):** every app color builds a full set from its own hue, like Navy's: `header` (the chosen shade itself, never darkened), `page` (very light), `tint` (cards' grouped lists, icon tiles, controls, selected rows), `accent` (soft middle: selected tab, chips, main buttons, switches), `deep` (dark shade: text on tints, links, the dark tab pill), `muted`, outlines, bars, six data-card shades, a shadow tint and dark-mode surfaces in the same hue. Orange → cream/peach, Green → mint, Pink → blush, Purple → lilac; White and Black use neutral grays (white or near-black header, light gray page). Navy keeps its exact LINGGO values.
- **Light or dark text is decided by contrast** (`textOn`, `isLightColor`): white or `lightHeaderInk` `#2A1A22`, whichever reads better. Yellow, Orange, Purple, Pink and White get dark text; their selected tab is the dark `deep` pill with white icons. `lightHeader` uses the same rule.
- **Applied everywhere** through `buildTheme`: page, cards, summary rows, number pills, filter buttons, the selected nav item, toggles, popups, tours and chat bubbles all read theme tokens; the Welcome picture and the small Home drawings use the family (`useArtPalette` in `Illustrations.tsx`). No lavender is hard-coded outside Navy's set (tested).
- **Unchanged in every color:** status pills (red Over capacity, gold Watch list, green Room to spare; the Room to spare edge darkened to `#6FBF8A` so it shows on every tint), #1/#2/#3 badges, map segment and ward colors, and the delete red.
- **Shades:** Orange `#fab176` (the message's value; the pushed commit had `#ef985e`), Yellow `#f0ce5c`, Green `#0d7719`, Purple `#de9bfd`, Pink `#fa8abb`. `savedAppColor` (store merge) moves older shades to these (`formerShades`: old Orange `#C2410C`/`#F4A261`/`#ef985e`, Yellow `#E9B824`, Green `#1a8f26`/`#188523`, Purple `#C96FF2`, Pink `#f6b0e8`); only the very first default `#c2255c` goes to Navy. (Earlier, anyone on Pink `#f6b0e8` was reset to Navy on every load; fixed.)
- Tests: `__tests__/color-families.test.ts` loops every app color in light and dark (text, buttons, tabs, pills, badges, delete red, no lavender), plus `app-color-highlights.test.ts` and `design-tokens.test.ts`.

### Desktop: square sidebar, rounded white boxes (November 30, 2026)

Desktop web only; phones are unchanged.

- `DesktopNav` is a full-height, square-cornered panel along the whole left edge (no rounded right corners), on every screen including the map.
- Every white box uses `boxRadius` (20px, `src/components/ui.tsx`): `FullSection` on desktop is a rounded white box inside the content margins with a 1px `divider` border and `cardShadow` (phones keep the full-width sections with top and bottom lines), so Menu sections (Settings, About this analysis…), Home, About and road pages all match. The map card, the chat panel, the map and its side panel, and the Rankings list (one rounded box split across its two containers, `listBox`) use the same radius. Test: `__tests__/desktop-boxes.test.ts`.

### Cleaner design pass (November 30, 2026)

No numbers, rankings or features changed.

- **Menu groups** (supersedes "Sections A–Z" and the Resources / About this analysis / Common questions sections): small gray headings, in order Explore (Key findings, How a score is calculated, Crash data, Crash reasons, How crashes happen, Watch list, Year by year), Data (Data in this analysis, Sources, Downloads, Glossary, ACOG capacities, City maps), Update data (Add new data & re-rank, Saved versions, Data files, What changed, Restore, Undo, Analysis settings, Excel tool, Google Colab), About (Recommendations, About Norman Flow, What's strong, Timeline), Settings, Help (tutorial, resume tour, common questions, install) and Account. Items use `order` for these sequences. Headings still collapse their group. Tour targets: `menu-data` is Update data, `menu-resources` is Data, `menu-saved` wraps Saved versions.
- **Rows:** a plain 20px icon in the text color (no tinted tile), 15px title, subtitles only where the label alone is unclear (6 words max; live status lines like file counts stay). `MenuEntry.page` marks rows that open a page; only those show a chevron (external links keep their icon; sheets and switches have none). Settings dropdowns and the account rows use plain icons too.
- **Footer:** two centered lines, `creditsLines` in `src/config/credits.ts`.
- **Less pastel:** in light mode `dataSurface` and `controlsCard` are the page color (a faint fill on white cards); the tint is kept for Home's stat cards, icon tiles and selected items. Chat answers and starter chips are white with a thin border; the dataset banner is white with a border.
- **Numbers:** `T` sets `fontVariant: ["tabular-nums"]` on all text. Stat card labels are smaller and gray (`colors.muted`).
- **Spacing:** one scale (8/16/24/32): screen side padding, `ScreenInset` and `FullSection` padding are 16 on phones; layout gaps 22/26 → 24 and 18 → 16. Cards use `boxRadius` (20).
- **Desktop Home** title: "Norman road rankings" with the small FY26 data line (`dataChipText`) under it; a signed-in greeting moves to the small label above.
- **Welcome picture:** smaller, softer sun (`#F2C94C`) in the upper right; a shorter tower with a smaller tank on the ground line; even gaps between the buildings; bigger trees and lamps evenly spaced on the ground line; two matching clouds on one line; the car inside the upper lane. The box keeps the 400 × 190 proportions (`aspectRatio`), so phone and desktop show the same picture; road and tower use the app color's family.
- **Tour spotlight:** one SVG shade with a rounded cutout (even-odd path) and an outline with matching corners; the radius comes from the highlighted item (`targetRadius`: on the web, the largest radius of the target or a descendant that fills it; pills and circles come out round), plus 6px of even padding.
- **Rankings filter row:** no sideways scrolling. Phones: row 1 is the Ranking and Ward dropdowns, splitting the width; row 2 is the summary text, then sort, search, PDF and download icon buttons, with At a glance wrapping to its own line on the left when it doesn't fit (it does at 375px). Desktop: one wrapping row. Every button is 44px with the same border; the search icon hides while the search box is open.
- Tours: shorter bodies (none over ~200 characters), Menu paths updated (Menu → Explore / Data / Update data / About), "Excel tool and Colab" replaces "Resources" in the presentation tour and "Data" in the detailed tour.

### Back-arrow headers, pick-one ranking layers, ward styles and sliders (November 30, 2026)

No numbers or rankings changed.

- **Back-arrow pages:** `HeaderBand`'s default `bleed`/`top` is 16 (it was still 20 after side padding moved to 16, which pulled the band's top past the scroll edge and clipped it). On iPhones and iPads `--nf-safe-top` is `max(env(safe-area-inset-top), 12px)` (`webApp.css`), so headers pad below the status strip. `InfoPage` puts Back/Close and the title in one row centered on the button, with the intro below; Data layers has 20px above its back button. Covers At a glance, Data in this analysis, road pages, Account, Compare, About pages and Data layers, on phones and desktop.
- **Map layers:** the ranking layers (Combined, V/C ratio, Collisions) are pick-one (`setLayerVisible` in `src/analysis/mapLayers.ts`; `normalizeLayersVisible` keeps one, a saved choice winning over the default). Default map: Combined ranking and Ward boundaries on; Crash hotspots, Data gaps and Road segments off. Saved choices are kept. There is no layer count on the page (removed November 30, 2026).
- **Ward styles:** the Ward boundaries settings have "Apply to" (All wards, or Ward 1–8), then Opacity (0–100%, of the fill only: 0% turns the color off and the boundary stays) and Border thickness. All wards is `mapLayerStyles.wards`; a single ward writes `wardOverrides` (saved, `normalizeWardOverrides`), which wins over All wards (`wardStyle`). Overridden wards show "Custom" in the picker and "Reset this ward"; "Reset all" clears overrides and puts All wards back to the defaults. Both are synced to the account (`wardAll`, `wardOverrides` in `src/services/cloud/prefs.ts`). The map (web and native), the Home preview and the legends use them; ward focus fading applies on top. The Ward colors switch still turns all shading off.
- **Sliders:** `RangeSlider` (`src/components/RangeSlider.tsx`, plain views, replaces the `@expo/ui` slider): accent fill, light gray track (`sliderTrack`), a 24px knob with a 2px `primaryOutline` border; drag or tap, arrow keys on the web, adjust gestures for screen readers. Used by every `LabeledSlider` (layer styles, ward styles, Filters' crash years). Settings panels use 16px gaps.
- **Pills** (`Pills` in `DataLayers.tsx`) wrap onto rows instead of scrolling; the selected one is highlighted (`aria-pressed`). "Top 5 in Ward N" rows read "12th Ave NE/SE · Alameda St → Robinson St" with "V/C 0.92 · 666 crashes" below, and open the road page.
- Tours: Data layers, ward colors, ward focus and ranking-layer steps updated. Tests: `__tests__/ward-styles.test.ts`, `crash-map.test.ts`.

### Full-screen map spacing and over-capacity labels (November 30, 2026)

- The phone map's top controls (back, search, map-style button) and the side column (layers, filters, reset, zoom), which sits in the same block, start 16px below the status-bar strip: on the web `top: calc(var(--nf-safe-top, env(safe-area-inset-top)) + 16px)`, so it follows the strip's height (at least 12px on iPhones, the full inset with a notch or Dynamic Island). Native uses the measured inset + 16. Desktop keeps its 16px inside the map card. The strip itself is unchanged.
- "Over capacity" labels draw above the numbered circles (crash hotspots and ward top-5 badges) and are placed by `placeOverLabels` (`src/analysis/mapLabels.ts`): above, below, right or left of the road, the first spot that touches no circle and no other label; a label with no free spot at the current zoom is hidden (zooming in brings it back). Labels show with the V/C ratio layer, as before. Test: `__tests__/map-labels.test.ts`.

### Password creation (November 30, 2026)

- **`NewPasswordFields`** (`src/components/AccountSheets.tsx`) is used for sign up, change password, the new-password screen after a reset link, and Pick a username: the new password with "Suggest a strong password" (and Copy once suggested), the note "Use a new password you don’t use for any other account." (`newPasswordNote`), the strength hint, the confirmation, and one shared eye toggle for both fields.
- **Generator** (`src/services/cloud/passwordGen.ts`, `generatePassword`): 16 characters with at least one lowercase, uppercase, number and symbol (look-alike characters left out), from `crypto.getRandomValues` with rejection sampling and a secure shuffle; it throws rather than fall back when no secure source exists. A suggestion fills both fields and shows them.
- **Password managers:** new-password fields keep `autoComplete="new-password"` / `textContentType="newPassword"`; username fields use `autoComplete="username"` / `textContentType="username"` (the non-standard "username-new" is gone). Change and reset forms carry a hidden, read-only username field (`HiddenUsername`) so iCloud Keychain, Google Password Manager and 1Password can save the new password with the account.
- **Never stored by the app:** passwords go only to Supabase Auth (not app state, device storage or Supabase tables). No Google, Apple or other social sign-in, by design (comments in `session.ts` and `AccountSheets.tsx`). Test: `__tests__/password-gen.test.ts`.

### Excel parity and one road-name style (November 30, 2026)

- **Excel parity (`__tests__/excel-parity.test.ts`):** builds the app's results from the bundled files and compares, for Citywide and Wards 1–8 and for Combined, V/C ratio and Collisions, the full list in the Rankings screen's default order (Final rank, ascending) with the Excel tool's calculated sheets: segment, rank (shared ties), combined score, V/C (12 places) and crash count. Ward lists come from the Combined, V-C and Collision Rankings sheets; Citywide from the Segments sheet's citywide rank and "sort: city …" columns. All 27 lists match; the test fails on any drift. It reads `__tests__/fixtures/excel-tool-calculated.xlsx`, the Excel-saved calculated sheets, because the bundled `.xlsm` is saved without calculated values. If the tool's ranking logic changes, replace the fixture with a freshly calculated workbook.
- **Road names:** one style, `roadLabel` in `src/analysis/chatRoads.ts`: "12th Ave NE/SE · Alameda St → Robinson St" (title case via `displayRoad`, "·" before From, "→" between From and To; "Road · Segment N" without ends). Used for the ward summary and top 5, search results, the crash list, the V/C chart, recommendations, chatbot answers and keys (`replaceSegmentIds`), tours and Compare. Two-line rows (ranking cards, road pages, the segment card, the PDF's Road and From → To columns) use the same pieces. The Excel download's "Road segment" column uses `roadLabel`, with the City's spelling kept in "City segment key" (ward sheets), the original Road/From/To fields (All segments) and "Road (City)" (Unmatched). The app makes no CSV of its own; the bundled City CSVs are left as delivered.

### Map load errors; no accessibility claims (November 30, 2026)

- **Map couldn't load:** when a Google basemap is set up (`EXPO_PUBLIC_GOOGLE_MAPS_WEB_KEY`) and it fails (script blocked, tiles time out) or the device is offline before it's ready, the map shows `MapLoadError` (`src/components/MapLoadError.tsx`): "Map couldn’t load. Check your connection." with Retry, over the road and ward layers. The full map renders it in `RoadMap`; the Home map card renders its own (its map ignores taps) and passes `basemapRetry`. Retry remounts the basemap (`retryKey`), and a failed script load is forgotten (`api = undefined` unless the key was refused), so it really reloads. Without a basemap key the map is just the road and ward layers, which always draw, so no message shows. Rankings and the rest of the app never depend on it.
- **No accessibility claims** (supersedes the Settings accessibility note in earlier sections): the "works with screen readers… keyboard-only navigation" line is gone from Settings, and no tour, Help, About page, chatbot answer or doc advertises screen reader or keyboard support. The labels, roles and focus code stay as they are. `__tests__/map-error-claims.test.tsx` fails if such a claim appears in shown text.

### Smooth map zoom, full-width phone lists, Menu header rows (November 30, 2026)

- **Smooth zoom (web map, `MapSurface` in `src/components/RoadMap.tsx`):** pinch, wheel/trackpad, double-tap and the + / − buttons no longer rebuild the layers on every step. Mid-zoom only the SVG viewBox follows `liveZoom` (the layers are drawn at the committed `zoom` and scaled by `shownZoom / zoom`), and the Google camera follows the live zoom with Google's own fractional zoom. The zoom is handed to the parent once it settles (180 ms after the last wheel step, immediately when a pinch ends), and the layers redraw once. Double-tap glides (`glideTo`, ~220 ms, eased), and a zoom set from outside (buttons, zoom-to-fit) redraws once at the new zoom and glides from the old one. Lines and labels scale with the gesture and settle at their normal size when it ends; nothing flickers or redraws mid-gesture.
- **Gestures:** the full-screen map takes every touch gesture (`touch-action: none` plus a non-passive `touchmove` that prevents page scroll, bounce and browser pinch-zoom). The Home preview still lets one finger scroll the page.
- **Full-width phone lists:** `FullSection` (Menu items, At a glance, road and About pages) was already edge to edge on phones; Data layers on phones is now one full-width white list with dividers (desktop keeps rounded cards). Menu rows keep 16px padding and draw their divider inset to the text (`left: 36`). The "Current rankings" note under Update data is `OfficialNote flat` (no box inside a box).
- **Menu (supersedes the small gray group headings):** one continuous white list, edge to edge on phones with dividers above and below, one rounded card on desktop. Each group header (Explore, Data, Update data, About, Settings, Help, Account) is a 54px row: plain 20px icon, dark 16px semibold title, chevron right when closed and down when open, a divider above every header but the first. An open group's items sit directly under its header with 16px padding. Test: `__tests__/smooth-zoom-lists.test.ts`.

### Account page: name saving, success messages, Change password (November 30, 2026)

- **Why names didn't save:** the live `profiles` table had no `first_name`/`last_name` columns (the "First and last name" block of `supabase/schema.sql` hadn't been run), and the save turned PostgREST's missing-column error (`PGRST204`) into the generic "Couldn’t reach the sign-in service" at the bottom of the page. `saveProfileNames` (`src/services/cloud/session.ts`) now throws the real error (`nameColumnsMissing` for 42703/PGRST204, "no profile yet" when the update touched no row, otherwise Supabase's message), then reads the row back from Supabase and stores the confirmed values, so Home's greeting updates right away. `changeUsername` also reads back. `nameColumnsSql` is the SQL to run; the schema block ends with `notify pgrst, 'reload schema'`.
- **Messages under each field:** `useStatus` + `StatusNote` (`src/components/AccountSheets.tsx`): success in `successText` (`#1E7B34` light, `#7DD99A` dark; 4.5:1 on every app color's surfaces, tested) with a check, cleared after `successMs` (3 s); errors in `dangerText` with an alert icon. "Name saved successfully", "Username saved successfully", "Password changed successfully".
- **Change password (`ChangePasswordForm`):** Current password (`current-password`), New password and Confirm new password (`new-password`), plus the hidden username. `changePassword(current, next)` signs in again with the current password first (same account, so the session stays); a wrong one shows "Current password is incorrect" and changes nothing. Mismatch: "Passwords don’t match." Suggest fills New and Confirm only. On success the fields clear and the sheet stays open with the green message. Tests: `__tests__/account-fixes.test.tsx`.

### Menu as one list with group pages (November 30, 2026)

Supersedes the collapsible Menu groups ("Menu header rows", "Cleaner design pass"). No data or ranking changes.

- **Code:** the Menu lives in `src/components/MenuScreen.tsx` (`MenuScreen({ group? })`); `src/app/(tabs)/menu.tsx` renders it with no group, and `src/app/section/[group].tsx` renders one group's page (`/section/<id>`, back arrow). Groups, their order and their "•" summaries are in `src/config/menuGroups.ts`; each Menu item still lives once in `entries`, assigned by `section` (and `sub` on Update data), so search on the Menu finds items inside every page. No accordions (`Collapsible` is no longer used by the Menu).
- **Menu:** search; three quick tiles (Presenting On/Off, Dark mode On/Off as switches, Tours → `/welcome`); one line "Signed in as <username>" or "Using as a guest · Sign in" (opens `/account`; only when sign-in is available); one list: Findings, How it works, Crashes, Data, Update data, Recommendations (opens `/about/recommendations`), Settings, Help, About, Account (opens `/account`); then a centered Sign out pill (Sign in for guests), then the credits line.
- **Where items went:** How it works also has ACOG network capacities; Data has the two City maps; Update data's Update group also has the Excel tool, Google Colab and Analysis settings, and Start over also has Undo last analysis run (when there is one). Help: Tours, Resume tour, Chatbot tips (the common questions), Install app. About: About Norman Flow, What's strong, Timeline (and the team video once added).
- **Update data page:** the one-line status "Current rankings · City of Norman data through FY26", then small gray headings Update / Saved versions / Start over (`updateGroups`). Saved versions no longer shows the signed-in block, Change password, Sign out or Delete account; the empty list reads "No saved versions yet". `openSavedVersions` (AccountSheets) opens this page at Saved versions.
- **Account page:** your account card, Name, Username, Email, Password (Change and Reset by email), Sign out, then Delete account in red last. Saved versions left it.
- **Rows:** `MenuList` (white, edge to edge on phones with top and bottom dividers, one rounded card on desktop, 16px inside) and `MenuRow` (56px, `first` hides the top divider; dividers inset to the text).
- **Tours:** new targets `menu-tiles`, `menu-list`, `menu-update`; Saved versions and Settings steps open `/section/update` and `/section/settings`; "The Menu" step in the presentation and detailed tours. Tests: `__tests__/menu-redesign.test.tsx`.

### Rankings value chip, Chatbot keyboard and chat history (November 30, 2026)

No data or ranking changes.

- **Value chip (phones):** the big value (V/C chip, crash count, combined score) and its small label stack in one column with a 5px gap and their own line heights (`row-value` in `SegmentRow`), so they never overlap at any text size. In the V/C view the status pill is just "Over capacity" / "Watch list" / "Room to spare" (`showValue={kind !== "vc"}`); other views keep "Watch list · 0.87".
- **Keyboard:** focusing the chat box on a phone sets `typing` in the chat store (`useChats`, `src/services/chatHistory.ts`); the tab layout drops the tab bar and the install banner hides until the box loses focus. On the web `useKeyboardInset` (chat.tsx) pads the screen by the part of the visual viewport the keyboard covers, so the box sits right above it; the starters stay above the box and the newest message scrolls into view. Needs a check on a real iPhone.
- **Chat history:** each conversation becomes a chat titled by its first question (`chatTitle`, 60 characters). The header's **Chats** button opens `ChatsSheet` (`src/components/ChatHistory.tsx`): New chat, chats newest first with the date, rename, delete ("Delete this chat?") and Delete all chats ("Delete all chats?"). Signed in, chats are saved to `public.chats` in Supabase (`src/services/cloud/chats.ts`: `keepChat` upserts after every answer, `syncChatsFor` loads them when the user changes and when Chats opens). Guests keep chats in memory for this visit only ("Sign in to save your chats."). Stored messages keep only the question/answer fields (`storableMessage`).
- **Database:** the "Chats" block at the end of `supabase/schema.sql` (= `chatsTableSql`): table with RLS policies for select, insert, update and delete of the user's own rows, `on delete cascade` from `auth.users`. Until it's run, saving or loading shows `chatsTableMissing` in red (42P01 / PGRST205).
- Tours: "Your chats" in the presentation and detailed tours (target `chat-history`). Tests: `__tests__/chat-history.test.tsx`.

### Live-site fixes: Google Maps, CSP, 404s (November 30, 2026)

- **Service worker (`public/sw.js`, now `v5`):** Google Maps hosts (`GOOGLE_HOST`: googleapis, gstatic, google, ggpht, googleusercontent) return before any other check, so the worker never intercepts or caches them; other cross-origin requests were already skipped. Registered with `updateViaCache: "none"` so the new worker is fetched fresh.
- **CSP (`public/_headers`):** `script-src 'self'`, the hash of Expo Router's inline `globalThis.__EXPO_ROUTER_HYDRATE__=true;` script, and Google's Maps hosts (`https://*.googleapis.com`, `*.gstatic.com`, `*.google.com`, `*.ggpht.com`, `*.googleusercontent.com`), plus `worker-src 'self' blob:` for Maps' workers. No `'unsafe-inline'` or `'unsafe-eval'`. If Expo changes that inline script, update the hash (the test computes it).
- **Repeated "Executing inline script violates…" errors** come from Netlify's "Powered by Netlify" badge (`/.netlify/scripts/hud`), which builds a `srcdoc` iframe with inline scripts that inherits the page's CSP. They aren't ours and don't affect the app; turning the badge off in Netlify (Project configuration → General → Powered by Netlify badge) removes them.
- **Map timeout (`GoogleBasemap`):** the 12-second limit (`basemapTimeoutMs`) only counts while the map is on screen (tab visible, sized, and the map's center not covered by another screen such as Welcome). On a first visit Home's card used to time out under Welcome and stay on "Map couldn't load". A script error, a Google authorization failure, or 12 s on screen without tiles shows "Map couldn't load" with Retry; tiles arriving later still switch it back to the map.
- **404s:** `public/apple-touch-icon.png`, `apple-touch-icon-precomposed.png` (iOS and some browsers request these at the root) and `robots.txt` now exist.
- Tour picker footer: "…or the Tours tile in Menu." Rankings: on phones the summary ("Ward 1 · Collisions · 12 ranked") takes the full row above the icon buttons. Tests: `__tests__/live-site-fixes.test.ts`.
- **Install banner on the Chatbot (November 30, 2026):** it still shows on every page as before; on `/chat` it's lifted by the height of the text box and suggested questions (`inputHeight` in `useChats`, measured by chat.tsx), so it floats above them on phones and desktop and never covers them. It still hides while typing.

### City of Norman Open Data links (November 30, 2026)

- Sources: "City street centerlines with lanes" links to its Open Data dataset (`cityLinks.centerlines`) and "City Council ward boundaries" links to its Council Wards dataset (`cityLinks.councilWards`). `Source.link` in `aboutPages.ts` drives this.
- Downloads has a "City map sources" section with the same two links. Both use `SourceLink` (`src/components/SourceLink.tsx`, "View on City of Norman Open Data"), which opens through `openExternal` (a new tab on the web). Test: `__tests__/source-links.test.tsx`.

### Rankings card and rows, sheet taps, chatbot app guide, chat keyboard, no Presenting mode (November 30, 2026)

No numbers or rankings changed.

- **Expanded ranking card (`SegmentRow`):** the four stats, then the buttons (Show on map, Road details, Compare) with 12px between them; `Button` has 10px vertical padding and a shrinking label, so a wrapped label is never cut off. The "Segment N of M · Start … · End …" line and lane-check flags moved to the bottom of the road page (small gray text, `testID="road-coords"`).
- **Ranking rows:** From → To is one line (`numberOfLines={1}`, "…" when long); the next line is the status pill then "· 1.00 mi" (`lengthText`, a no-break space so the unit never sits alone). The text block keeps 8px from the value column.
- **Sheet taps (web phones, `Sheet.web.tsx` / `desktopSheet.css`):** iOS Safari hit-tested the bottom sheet a row below where it drew it (tapping Collisions picked V/C ratio). The phone sheet is now placed from the top (`--sheet-top`, measured from `visualViewport` and kept up to date on resize/scroll) with no transform at rest; the swipe transform only applies while dragging or settling (`has-drag`). Every sheet uses this component, so the Ranking, Ward, Sort and Download sheets and all others get the fix. Option rows are 56px; ward chips 48px. Checked in Chrome; needs a check on a real iPhone (the iOS Simulator needs a full Xcode install).
- **Chatbot app guide (`src/config/appGuide.ts`):** every screen and setting and where it is. Map layers, ranking types, sort options, Menu groups, app colors, fonts and text sizes come from the code they live in (`rankingOptions.ts` now holds the Rankings sort/type lists). It's sent to the AI with `appRules` ("never say a feature doesn't exist; say you're not sure"), mirrored in the proxy's `SYSTEM_RULES` (redeploy the Worker), and answers "how do I / where is" questions offline (`guideMatches`, after the FAQ). `pageLinks(question, answer)` adds up to two "Open …" buttons (same `RoadAction` style as View in Rankings) from the guide entries the question matches, or the places the answer names. "Open Data layers" for ward names/colors goes to `/search?panel=layers&focus=wards`: the map opens Data layers (page on phones, panel on desktop), scrolls only that list to the Ward boundaries card and outlines it for 4 s (`layersFocus` in the store, not saved). `__tests__/app-guide.test.ts` fails if a Menu item or map layer is missing from the guide or a link points at a page that doesn't exist; add new features to the guide.
- **Chat keyboard (web phones):** `useKeyboardInset` now re-measures every frame after the box is focused until the value has been steady for 8 frames (max 1.5 s), resetting the page scroll each time, plus a 600 ms timer and window scroll events. iOS doesn't always send a final resize event on the first tap, which left the box behind the keyboard. Needs a check on a real iPhone, in Safari and the installed app.
- **Presenting mode is removed** (supersedes every Presenting note above): no Menu tile (Dark mode and Tours sit side by side), no Settings row, no tour steps, no header tag, no text or line scaling, no keep-awake, and PDF, Download, Share and Compare always show. An old saved `presenting` value is dropped on load.

### Timeline dates and About page (November 30, 2026)

- Supersedes the `DATE_PLACEHOLDER` note in "About this analysis pages": the Timeline (`timeline` in `src/config/aboutPages.ts`) has twelve dated steps from October 1 to December 3, single days spelled out ("October 1") and ranges short ("Oct 3–15"); ranges may overlap. `DATE_PLACEHOLDER` and the "Presented to the City" step are gone. The chatbot reads the timeline through `aboutText()`. Test: `__tests__/timeline.test.ts`.
- About Norman Flow (`src/app/about/team.tsx`): only the App version row (no Course row), and the "Built for the City of Norman…" line is centered across the full width.

### Pink-lavender pegasus design (December 1, 2026)

No numbers, rankings or tab bar changes. Supersedes the November 28 icon notes for the web/PWA and Android icons and the Welcome street drawing.

- **Icons:** `assets/images/icon.png` is the new 1024×1024 app icon (white pegasus on pink-lavender). `favicon.png` (96), `public/icons/` (32, 180, 192, 512, maskable 192/512) and the root `apple-touch-icon(-precomposed).png` are resized from it; icon links and the manifest use `?v=3`, and `sw.js` is `v6`. Android's adaptive icon uses the pink-lavender background (`android-icon-background.png`, `backgroundColor` `#D0A2DC`) with the existing pegasus foreground. The iOS Icon Composer bundle (`assets/norman-flow.icon`) is unchanged; it only matters for native builds, which don't ship.
- **Loading screen (`StartupScreen`):** `assets/images/bg-tall.jpg` fills the whole window (cover, centered; an absolutely positioned `Image`, because react-native-web's `ImageBackground` sized itself to the picture's pixel height), with the white `FlappingPegasus` on top (feather lines `#C9A3E6`) and all text on a white card, so contrast doesn't depend on the picture. Timing is unchanged. `splashBackground` `#D5A9DE` (the picture's average color) is the fallback while it loads, the `expo-splash-screen` color in `app.json` and the manifest `background_color`. The splash view is now full width.
- **Welcome / tour picker:** the street drawing (`WelcomeScene`) is deleted. The card keeps its 400 × 190 proportions (up to 480 wide) and shows `assets/images/bg-pink-lavender.jpg` with the full-colour pegasus (`Logo`, 120 on phones, 150 on desktop) centered. Title, tour options and buttons are unchanged and sit on the page background.
- **Chatbot header:** the tile next to "Chatbot" is the app icon (`assets/images/app-icon-small.png`, 132 px shown at 44×44, 14px corners). The tab bar's Chatbot icon (`PegasusGlyph`) is unchanged.
- Test: `__tests__/pegasus-branding.test.ts`.
- **Update (December 1, 2026):** the icons and backgrounds were rebuilt from the original PNGs (`NormanFlow_app_icon.png`, `NormanFlow_background_pink_lavender.png`, `NormanFlow_background_tall.png`) instead of the compressed copies. The Install Norman Flow sheet's header shows the app icon (`AppIcon` in `ui.tsx`, rounded like a home-screen icon) instead of the pegasus; the install banner keeps the pegasus.
- **Install sheet screenshots (December 1, 2026):** iPhone Safari steps only. Step 1 (iOS 26, "Tap the More button (⋯)… may look like this instead:") shows the "··· More" chip, then `assets/images/install-more-button.png` (Safari's page-menu button, 120px wide, rounded border). The Add step shows `assets/images/install-add-sheet.png` full width with "What it looks like." and alt text. `GuideStep.image` in `src/config/installGuides.ts`; the iPad and other guides have none (tested in `__tests__/install-platform.test.ts`). Images sit in a sized box with an absolutely filled `Image` (react-native-web otherwise uses the picture's pixel height).
- **Picked iPhone steps (December 1, 2026):** `installGuide(p, { picked })`. When iPhone is chosen under "Installing on another device?" (or the iOS version can't be read), step 1 is "If you see a ⋯ or this button next to the address bar, tap it first. On older iPhones, skip to Share." with the "··· More" chip and the page-menu button image; the old iOS 26 note is gone. A detected iOS 26 iPhone keeps its own step 1; a detected older iPhone still starts at Share.

### Basemap tiles on Home (December 1, 2026)

- `GoogleBasemap` no longer hides the map until Google's `tilesloaded` event: it's visible as soon as Google draws (only a failed map is hidden). "Ready" (which stops the 12 s error clock and shows the attribution) comes from `tilesloaded`, `idle` with a drawn tile, or a loaded street tile found by the 1 s check. Before, a missed `tilesloaded` left the street map hidden over a gray card.
- The map is created only once its box has a size (a `ResizeObserver` creates it later if needed), and later size changes trigger Google's `resize` and re-apply the camera, so a card laid out after the script loads still gets tiles.
- No CSP, service worker or map-style change was involved: the CSP sets no `img-src`, and the worker skips every Google host. Checked on the live site in a fresh profile (Chrome), and locally with a Maps key on Home and the full map. Not checked in Safari.

### Page color behind the app, strip only on scroll, back arrows, shorter tours (December 1, 2026)

Supersedes "Navy page behind the app" and the always-on `#nf-status` notes above.

- **Behind the app:** `html`/`body` are the page color (`#EEF0FB` first paint in `+html.tsx` and `webApp.css`; `syncWebChrome(statusBar, dark, installedTop, c.background)` keeps it in sync with the app color and Dark mode), so pages without a tab bar run to the bottom edge with no navy band. On phone tab screens, `tabBarBehind(c.header)` (tabs layout, `useFocusEffect`) sets `html[data-tabs]` so the color behind the app matches the tab bar (no seam under it); it's cleared on other pages, on desktop and while typing in the chat.
- **Status-bar strip:** `#nf-status` is `display: none` until content scrolls under it (`html[data-scrolled]`, set by `trackScrolledTop` in `webApp.web.ts` from vertical scrollers outside sheets; reset to the top on every route change). At the top, each page's own header is behind the clock, so nothing shades the header while it's in view. The tour picker has no navy band: `SafeTopBand color={c.background}` and `pageColorTop(c.background)` put the page color behind the status bar while it's open.
- **Back arrows:** every pushed page (all `InfoPage`s, data pages, Add new data, Analysis review) has the back arrow on the left; X is only for popups and sheets (the tour picker keeps its X, which asks "Skip the tour?"). `InfoPage`'s `back` prop is ignored.
- **Tours:** every step in the three tours is 1–2 short sentences about what you can do or learn, with no notes on how the screen was built. `__tests__/tour-text.test.ts` enforces two sentences, 180 characters and a list of banned build-detail phrases.
- Checked in the browser at phone size with a simulated 47px status bar. Not checked on a real iPhone: Safari's own top fade can't be tested here.

### Home: ward shortcuts and "For you" (December 1, 2026)

No numbers or rankings changed.

- **Rankings by ward** (`WardShortcuts`, `src/components/ForYou.tsx`): Ward 1–8 chips under Home's number cards (four per row on phones). A chip sets the store's `ward` and a `rankFocus` with `kind: "combined"`, then opens Rankings (`openWardRankings` in `src/services/homePins.ts`).
- **For you** (`ForYou`): at the very bottom of Home under its own heading. **Pinned** (roads as "road · From → To" via `roadLabel`, wards as "Ward N rankings", six at most) then **Recently viewed** (the last three road pages, newest first; `noteRoadPage` on the road page). The ⋯ menu has Edit pins (move up/down, remove), Clear recently viewed and Hide from Home. Hidden, or with nothing pinned or viewed, the section isn't drawn at all. Menu → Settings → "Show ‘For you’ on Home" brings it back.
- **Pin to Home** (`PinButton`): on road pages, and in the Rankings toolbar for a ward (not Citywide). When six are pinned it says so instead of adding.
- **Saved:** `homePins`, `recentViews` and `forYouHidden` in the store (device), cleaned on load by `normalizePins`/`normalizeRecent` (`src/analysis/homePrefs.ts`, pure). Signed in, `src/services/cloud/homePrefs.ts` syncs them to `public.home_prefs` (one row per account, RLS on select/insert/update/delete; SQL in `homePrefsTableSql` and the "Home preferences" block of `supabase/schema.sql`). On sign-in the account's row replaces the device's; an account with no row takes the device's; changes save 600 ms after they stop. Until the SQL is run, everything stays on the device.
- Tours: "Rankings by ward" and "Pin to Home" steps in the presentation and detailed tours. The chatbot's app guide has both. Tests: `__tests__/home-for-you.test.tsx`.

### Ward lists first; "Notes on the data" (December 1, 2026)

From the City's brief. No numbers or rankings changed.

- **Ward first:** every ward picker lists Ward 1–8 first and "All wards (for reference)" last (Rankings' Ward sheet, At a glance, Data layers → Ward focus; the map filter says "All wards"). Rankings, Home's Ranked roads card and the map's ward focus open on the last ward picked (Ward 1 the first time; `mapScopeWard` defaults to 1). The toolbar summary, PDF title and At a glance say "All wards" instead of "Citywide".
- **"Across all wards":** the all-wards list is reference only. Key findings shows the top road in each ward first and "#1 across all wards (combined, for reference)" last; road pages list each ward's ranks before All wards; the map's road card shows ward Combined ranks first; Compare explains the ranking within a shared ward when both roads are in one; chatbot answers and tours say "across all wards". `cityRules` and the proxy prompt tell the AI to lead with the ward lists (redeploy the Worker).
- **Notes on the data** (supersedes "Recommendations"): the Menu row and page (route still `/about/recommendations`) are "Notes on the data" / "Improving the data behind the lists", and the page starts with `notesIntro` ("The City asked for ranked lists, not recommendations. …"). The four items and their "Based on" lines are unchanged. Tours, Help, the chatbot (FAQ, `cityRules`, proxy) and the app guide never call them recommendations; "recommendations" stays a Menu search keyword. Test: `__tests__/ward-first.test.ts`.
- Unchanged on purpose: the Excel export's "Citywide" sheet and file name, the Excel tool's own sheet names, and crash pages' "Citywide" scope (crash counts, not rankings).

### Tap to top, crash page rename, stat details, timeline, red Sign out (December 1, 2026)

No numbers or rankings changed.

- **Tap the current tab to scroll to the top** (`src/services/tabScroll.ts`): Home, Ranks, Chatbot and the Menu tab register their scroll view with `useTabScrollTop(path, ref)`; the phone tab bar and the desktop sidebar call `scrollTabToTop(path)` when the tapped tab is already showing. Smooth scroll; nothing happens at the top. Group pages (`/section/...`) don't register.
- **"When and where crashes happen"** (supersedes "How crashes happen"; route still `/about/patterns`): time of day, day of week, month and season, intersection or along the road, by year. The reasons chart left the page; a "See crash reasons →" link opens Crash reasons (keeping the ward). Renamed in the Menu, `menuGroups`, tours, the app guide and the road page link; "how crashes happen" stays a search keyword.
- **Data tiles:** every tile in `src/config/dataPages.ts` has a `detail` line (roads and miles, boundary segments, lane checks, ranked and collector counts, road types).
- **Units:** the Glossary says "within about 490 feet of the road"; the hotspot FAQ says "within about 650 feet".
- **Timeline:** fifteen steps, adding the Colab notebook (Oct 20 – Nov 21), Excel tool (Nov 7–26), "Ran the rankings" (Nov 21–23) and the Power BI dashboard (Nov 24 – Dec 1). The Ideas-doc placeholder is gone.
- **Sign out and Delete account (`CriticalButton` in `ui.tsx`):** full width, 52px, bold. Sign out: 1.5px `dangerText` border, red text and icon on `dangerText` at 10% (`signOutTint`). Delete account (`solid`): solid `danger` fill, white text, `dangerText` border so it stays outlined on dark pages. Both keep their confirm dialogs. Used on the account page, the account sheet, Saved versions and the Menu (guests still get the outline Sign in button). `__tests__/critical-buttons.test.tsx` checks contrast in every app color, light and dark.

### Installed iPhone app height, chatbot retries and thinking, answer coverage (December 1, 2026)

No numbers or rankings changed.

- **Gap under the tab bar in the installed iPhone app:** Expo's `ScrollViewStyleReset` sets `html, body, #root { height: 100% }`. In standalone mode with `black-translucent` and `viewport-fit=cover`, iOS makes that 100% (and 100vh) one status-bar height short while the page still starts at the top, so the app ended 47–62px above the bottom and the tab bar floated over the color behind the app. It was not double safe-area padding: the tab bar adds the home-indicator inset once (`tabBarHeight`, from `useSafeAreaInsets`). `fitInstalledAppHeight` (`webApp.web.ts`) sets html, body and #root to the screen height in the current orientation, only on iOS in standalone mode and only when the root comes up short (`installedAppHeight` in `src/services/appHeight.ts`, pure). Rechecked on resize and rotation. The chat keyboard inset measures from the app's height, not `innerHeight`. Don't switch to 100vh, 100dvh or a bottom min-height (short in the same way). `__tests__/app-height.test.ts` keeps this in place.
- **Proxy (`proxy/src/index.js`, needs `npx wrangler deploy`):** `generate` retries the main model after 0.5 s and 1.5 s on 500/503 (or a dropped connection), then tries `gemini-2.5-flash` once; 429 is returned as before. Thinking is on (`thinkingLevel: "low"` for Gemini 3, `thinkingBudget: 1024` for 2.5), `maxOutputTokens` 4096 (was 2048; long road lists were cut off), thought parts are never returned. The 120-word rule is unchanged. The app waits 30 s (`aiChat.ts`) and shows the existing "Thinking…" bubble. Tests: `__tests__/proxy-retry.test.ts`.
- **Built-in answers:** ward and all-ward "#1 / top / most / highest" questions answer from the list asked about (V/C, collisions or combined), with ties; "Are there any ties in Ward N?" lists tied groups per list; "when did…" questions answer from the matching Timeline step. New FAQ entries: LOS E, divided vs. undivided capacity, collector roads (live count), how crashes were placed, the 23,595 → 17,981 crash steps, the partial 2026 year, the watch list's location and the timeline. `{collectorSegments}` fills like `{noCountSegments}`. `__tests__/chat-coverage.test.ts` runs 54 real questions on the bundled data and fails on "not sure" or a wrong answer.
- **AI context (`buildChatContext`):** every ward's V/C, collision and combined lists (before, only combined), the same three lists across all wards, a tie-aware "#1 ON EACH LIST" line per ward, and the Glossary. With only the combined list the model misread 6 of 24 ward #1 questions; with this context it got all of them. The proxy's rules tell it to read ranks from there, never work them out. The context is about 86 KB, under the Worker's 250 KB limit (tested).

### Tours without the greeting step (December 1, 2026)

The "Your greeting" step was removed from the presentation and detailed tours, along with the `home-greeting` tour target. The greeting on Home is unchanged. Step counts ("Step N of M") come from the tour lists, so they update on their own.
- **Step order (December 1, 2026):** the presentation tour starts Welcome, Sign in, Install, Offline, Home (Offline mentions signing in). "Moved since the last update" comes right after the step that explains updating the data ("Updating the data" in the presentation tour, "Upload new data" in the detailed tour). A step shouldn't mention a feature a later step introduces.

### User watch line (December 1, 2026)

No numbers or rankings changed. Supersedes "Watch line is V/C 0.80 everywhere" where it says the number is fixed.

- **Setting:** `watchLine` in the store (default 0.80, the team's suggestion), saved on the device and synced to the account's `prefs` like the ward settings (`src/services/cloud/prefs.ts`). Read it with `useWatchLine()` (`src/store/useFlow.ts`); in analysis code pass it as a parameter (React Compiler caches values read from module variables, so never read the store inside pure functions).
- **Control (`src/components/WatchLineControl.tsx`):** "Watch line (V/C)" with − / + (0.05 steps), a number box (0.05 to 1.50, 2 decimals), "Reset to 0.80" and "Roads at or above this V/C show on the Watch list. Over capacity stays at 1.0." Bad input (blank, letters, out of range) shows a short message and keeps the last good value. At the top of the Watch list page and in Menu → Settings.
- **Helpers (`src/config/watchLine.ts`):** `parseWatchLine`, `cleanWatchLine`, `stepWatchLine`, `formatWatchLine`, `isOnWatchList(vc, line)`, `isCloseToCapacity(vc, line)` (empty when the line is 1.0 or more), `isOverOnWatchList`, and `fillWatchLine(text, line)` for help text written with `{watchLine}` / `{watchLineNote}`. `watchLevels.overCapacity` stays 1.0. `watchListGroups(results, line)` (`src/analysis/watchList.ts`) is the Watch list.
- **Follows the setting:** Watch list rows and count, Home's Watch list card and Key findings, Ward at a glance, status pills (`capacityStatus(vc, line)`), road pages and Compare (`roadDetail(..., line)`), the map's watch filter (`filterSegments(..., line)`), the road page V/C chart's dashed line, What changed (each summary stores the line it used), the Rankings PDF (Status column and a "Watch line V/C …" header line), the Menu's Watch list subtitle, tours (`ctx.watchLineLabel`), the Glossary, FAQ and app guide text, the built-in chatbot answers (`ChatData.watchLine`) and the AI context ("WATCH LINE: set by the user: …; default … 0.80").
- **Stays 0.80 on purpose:** Notes on the data (`watchLineRecommendation`, the team's suggestion) and the Excel tool's own Watch List sheet.
- **Proxy:** uses the number on the DATA's "WATCH LINE" line and says it's the user's setting when it isn't 0.80 (redeploy the Worker). Tests: `__tests__/watch-line-setting.test.tsx` (0.80 → 5 roads, 1 over; 0.75 → 6; 0.70 → 9; save, reload, account prefs, reset, the control, chat) and `watch-line.test.ts`.

### City admins, citizen feedback, the inbox and smoother tours (December 1, 2026)

No numbers or rankings changed. Supersedes "User watch line" where it says anyone can set the watch line.

- **SQL:** `supabase/migrations/20261201_admin_feedback.sql` (run after `schema.sql`; steps in `docs/admin-setup.md`). `profiles.role` ('user'/'admin') and `profiles.watch_line`; `is_admin()`; the `guard_profile_write` trigger (security invoker, so `current_user` is the caller) stops anyone setting or changing a role from the API and non-admins setting a watch line; `feedback` table (anyone inserts; admins select and update `status` only, via a column grant; no delete; senders read their own; 10 a day per account); private `feedback-photos` bucket (images, 2 MB, 3 per message folder, admins read via signed URLs). Roles are set only in the Supabase dashboard; there is no role-changing code in the app.
- **Admins have exactly two extra powers:** their own watch line (only their view) and the Inbox (read, mark read/unread, archive, reply by email). Nothing else.
- **Watch line:** `effectiveWatchLine(state)` / `useWatchLine()` = the admin's `cloudUser.watchLine`, else 0.80 for everyone (guests and non-admins always 0.80). Not saved on the device or in auth metadata (users can write their own metadata). `saveAdminWatchLine` writes `profiles.watch_line` (null = 0.80). `WatchLineControl` renders nothing for non-admins; it's on the Watch list page and in Settings → Admin (`AdminGroup` in `MenuScreen.tsx`; add more admin settings there).
- **Role in the app:** `loadProfile` reads `role` and `watch_line` (falls back if the SQL hasn't run); `useIsAdmin()`; the account page shows "Admin · City of Norman".
- **Feedback (`src/app/feedback.tsx`, `src/services/feedback.ts`, `feedbackLimits.ts`, `feedbackPhotos.web.ts`):** Menu → Send feedback to the City, and "Report something about this road" on road pages (`?segment=`). Category, subject, message (2,000), optional road (`RoadPicker`, shared with Compare), my location or a dropped pin (`PinPicker`), up to 3 photos (canvas re-encode to JPEG, 1600px, under 2 MB, which drops EXIF), optional name and email. The emergency note at the top; "Sent to the City inbox." after sending, no reply promise. Device limit: a minute between sends, 5 a day (`feedbackLog`, saved). "My reports" for signed-in senders. Nothing touches the rankings.
- **Inbox (`src/app/inbox/index.tsx`, `[id].tsx`, `AdminOnly`):** Menu → Inbox (admins only, unread badge from `InboxWatcher` in the tab layout). List like email (bold unread, category, subject, first line, thumbnail, date), filters (All, Unread, each category, Archived) and search; Realtime plus refresh on focus. A message: full text, sender or "Guest", date, road link or pin with Open in Maps, photos full screen and swipeable, Mark unread / Archive / Move to inbox / Reply by email. Opening marks it read. Non-admins see "This page is for City of Norman admins." and nothing is fetched.
- **Chatbot:** never sees or discusses feedback (`cityRules`, the proxy prompt, and the FAQ "How do I send feedback to the City?"). The app guide has Send feedback and Admin.
- **Tours:** one screen at a time in the order people use the app (Home, Rankings, a road page, the map, Menu pages in Menu order, Chatbot, account and Settings); a "Now on …" phrase where the screen changes; the term-by-term steps are replaced by one "The Glossary" step. Steps can need an account or admin (`needs`); `tourStepsFor(mode, access)` filters them, and the Admin tour (Inbox, Settings → Admin, the Watch list box) shows only to admins. The runner navigates when the page or its road changes, waits up to 5 s for the highlight to load and lay out, scrolls it into view (targets without a scroll ref are scrolled with `scrollIntoView` on the web), and only then shows the card; Back returns to the previous step's page. `__tests__/tour-flow.test.ts` checks routes, that each highlight is registered on its route, screen grouping, the Glossary step and guest/admin filtering. Clicked through every tour at phone and desktop size.
- **Tests:** `supabase-rls.test.ts` runs the SQL on PGlite (`@electric-sql/pglite`, dev dependency) through `__tests__/support/rls-checks.mjs` (a child process; jest can't load PGlite). `feedback-inbox.test.tsx` and `watch-line-setting.test.tsx` cover the app side.

### Editing feedback for 20 minutes (December 1, 2026)

- **SQL:** `supabase/migrations/20261202_feedback_edits.sql` (new file; the earlier migration is unchanged): `edited_at`, `edit_key_hash` (hex SHA-256, column not selectable by anyone), `edit_feedback(...)` (security definer; the sender's account or a guest's key, `now() - created_at <= 20 minutes`, no status parameter, read → new on edit, archived stays), and a storage insert policy for the report's own folder within 20 minutes. The authorization check is wrapped in `coalesce(…, false)`: comparing a guest report's NULL `user_id` let a signed-in stranger through before (caught by the tests).
- **App:** `sendFeedback` returns a `SentReport` (guests get a random 64-hex key; only its hash is sent; falls back to no key if the column is missing). `sentReports` in the store (device only, last day). The confirmation shows `EditCountdown` and "Edit report"; `/feedback?edit=<id>` opens the same form for a device or account report; `editFeedback` uploads new photos to free names (0–9) and calls the function. Menu → My reports (`/reports`, signed in or after this device sent one) lists reports with Edit while the time lasts, then "Sent · can't be edited." The inbox shows "Edited" on the row and "Edited · <time>" on the message, and reloads the message on Realtime changes.
- **Tests:** `supabase-rls.test.ts` (19 vs 21 minutes, wrong key, no key, someone else's report, admins, status, photos) and `feedback-inbox.test.tsx` (edit flow, countdown, inbox Edited). Tests that open the inbox message page leave loads running, so they `settle()` and the admin one runs last.

### Saved accounts, switching, website password reset and privacy notes (December 1, 2026)

- **Recent accounts (`src/services/cloud/recentAccounts.ts`, pure):** up to 5 per device in `recentAccounts` (saved): display name, username, masked email (`x•••@gmail.com`), color, `hasSession`. Never a password or full email.
- **Sessions per account (`sessionVault.ts` → expo-secure-store on phones; `sessionVault.web.ts` → localStorage `nf-account-session:<id>`):** saved on every auth event (refreshed tokens too) by `rememberSession` in `session.ts`, outside the auth callback.
- **Switching (`switchAccount`, `useSwitchAccount` in `AccountSheets.tsx`):** `setSession` with the saved tokens; an invalid one is deleted and the account asks for its password (the sign-in sheet opens with its username filled in). Going straight from one account to another first clears that account's Home pins, recently viewed, cached versions and inbox count (`clearForAccountSwitch` in `homePrefs.ts`, without saving the empty values to either account); profile, role and admin watch line reload for the new one, and chats follow `useChats.owner`. "Add another account" signs in without signing out (the current session is already saved). "Sign in as…" sits at the top of the sign-in sheet; Switch account is on the Account page and in the account sheet; ⋯ → Remove from this device (`removeAccount`: deletes the saved session, best-effort logout, drops it from the list; the current one signs out like Sign out).
- **Sign out (`signOut`):** `scope: "local"`, deletes that account's saved session, keeps it listed (needs its password), then switches to the next account with a session, or guest.
- **Password reset:** every reset email (`sendPasswordReset`, the username function too) uses `resetPasswordUrl` = `https://normanflow.netlify.app/reset-password`, never an app link. `src/app/reset-password.tsx` reads the link (an `error`/`error_code` in the address → "expired or used" with Send a new link; no session within 6 s → the same), asks for the new password with `NewPasswordFields`, saves with `finishPasswordReset` (`updateUser`, then `signOut({ scope: "global" })`, deletes the saved session and marks it as needing a password), then shows the success text and Sign in. The recovery notice sheet doesn't open on that page. Supabase URL settings: `supabase/README.md`.
- **Privacy notes (`src/config/privacy.ts`):** `privacyShort` under the sign-in form and the create-account password; `privacyFull` in a card above Sign out on the Account page, as the FAQ "Can you see my password?" and in the app guide (so the AI says the same); `feedbackContactNote` under the feedback form's name and email. `PrivacyNote` is muted text with a small lock, never a warning color.
- **Tests:** `account-switching.test.tsx` (remember, switch with separate data and admin role, expired session, sign out to next, remove, 5-account limit, reset URL, reset page and expired link) and `privacy-notes.test.ts`.

### Chatbot deep links, source rows, tappable numbers, Sign in, edge-to-edge chips (December 1, 2026)

No numbers or rankings changed.

- **Deep links (`src/analysis/chatDeepLinks.ts`, pure):** `links` builds paths with parameters: `/ranks?ward=5&list=collisions`, `/search?layer=hotspots&ward=5&road=<id>`, `/road?id=`, `/about/glossary?term=`, `/about/sources?source=`, `/data/<topic>?stat=`, `/about/watch`, `/about/excel`. The screens read them: Rankings turns `ward`/`list` into a `rankFocus` (and the saved ward), the map turns `layer`/`ward`/`road` into visible layers (ranking layers stay pick-one; a ward also turns on Ward boundaries), `mapScopeWard` (zooms) and `selected`; each clears its parameters after use. Glossary, Sources and Data pages scroll to and highlight the item for 4 s (`useScrollHighlight`, `highlightStyle` in `src/components/useScrollHighlight.ts`); a linked Glossary term opens.
- **Chatbot buttons:** `pageLinks(question, answer)` = `answerLinks` (most useful first, at most 3): crash "where" questions → "See Ward N crash hotspots" then "Ward N collision ranking"; ranking questions → the ward's list then that layer on the map; watch line → Watch list; "what is / mean" → the Glossary term first; data questions → the Data page; Excel tool → its page. The app guide's buttons follow for "how do I" questions; a general "Open the Menu" never pushes out a specific button.
- **Tappable text (`linkifyText`, `LinkedText` in chat.tsx):** road names (→ road page), "Ward N" (→ that ward's list), page names (Watch list, Glossary, Data layers, Rankings, Sources…) and V/C ratios / plural crash counts (→ the explanation, for the one road the line names). "top 10 crash segments" isn't a count.
- **How I got this:** "Data used: …" then each source as its own row (`answerSources`: "Crash count: Data → Collisions", "Crash records: Sources → City police crash records", "Ward lines: Sources → City Council ward boundaries", "V/C: Glossary → V/C ratio", the ranked list…), opening the exact stat, entry or term. The AI's own notes show only when no row was found. Saved with chats (`sourceRows`).
- **Explanations (`src/analysis/explainMetric.ts`, `src/components/ExplainMetric.tsx`):** `Explainable` (a small ⓘ) and `openExplain(kind, id?)` open `ExplainSheet` (root layout, store `explain`, not saved). V/C: the definition, the road's math ("18,075 ÷ 17,100 = 1.06", 3 decimals when 2 would round onto a line), its highest count and year, capacity and lane type, and what 1.0 and the watch line mean. Collisions: "Police-recorded crashes placed on this segment, 2016–2026.", the road's count and one line on placement. Counts only; "More in the Glossary →". Used on ranking rows (the value is a sibling of the row button, never nested), the expanded card, road page tiles, the Watch list, the map's segment card, Home's Over capacity and Watch list cards (ⓘ in the corner, general explanation) and chat answers (dotted underline).
- **Sign in buttons:** `Button accent`: the card fill, a 1.5px `primaryText` border, bold label and icon, normal button size (46px). Menu, account sheet, guest notice, Account page and the reset page. The sign-in form's submit button stays filled.
- **Chip rows:** `BleedScroll` (`src/components/ChipRow.tsx`) scrolls edge to edge on phones (negative margin by the `ScreenInset`, the same padding inside), so the first chip lines up with the page and the last scrolls fully into view; desktop keeps it in the column. Used by `ChipRow` (Inbox filters, At a glance, Crash reasons, When and where), the Glossary categories and A–Z bar, and Chatbot Questions topics. Rankings and the map filters wrap instead of scrolling.
- Tests: `__tests__/chat-deep-links.test.tsx`, `bleed-chips.test.tsx`, Sign in checks in `critical-buttons.test.tsx`.

### One tap sends (December 1, 2026)

- **Why it took two taps on iPhone:** tapping a button while the keyboard was open first moved focus off the text box; the keyboard closed, the page moved (the tab bar came back, the keyboard space went away), and the tap never reached the button.
- **`src/services/keyboard.ts`:** `keepInputFocus` (web: `onMouseDown` → `preventDefault()`, so the press doesn't take focus from the text box; pointer and click events still reach the button) and `dismissKeyboard()` (web: blurs the focused input; native: `Keyboard.dismiss()`).
- **Chat Send:** uses `keepInputFocus`, is disabled while a message is sending (`thinking`) or the box is blank, and `send` has a `sending` ref so a quick second tap can't send twice. It clears the box, then closes the keyboard so the answer is visible. The Return key calls the same `send` (`blurOnSubmit={false}`; `send` closes the keyboard). The messages scroll view keeps `keyboardShouldPersistTaps="handled"`.
- **Every `Button`** (feedback Send/Save changes, Sign in, Create account, reset links, Save name/username, Change password, Save new password, presets…) does the same: keeps the text box focused while pressed, acts, then closes the keyboard. While a press's promise hasn't settled, more taps do nothing. Use `Button` for new submit buttons, or add `keepInputFocus` and `dismissKeyboard()` to a custom one.
- Tests: `__tests__/one-tap-send.test.tsx`. Checked in the browser at phone size (focus stays through the press, one send, box cleared, then blurred); a real iPhone check in Safari and the installed app is still needed.

### Inbox on an older database, map after going back, map marker colors (December 1, 2026)

No numbers or rankings changed.

- **Feedback reads on an older database:** `listFeedback`, `getFeedback` and `myReports` go through `readFeedback` (`src/services/feedback.ts`): they ask for `baseColumns` plus `newerColumns` (`edited_at`), and if the database says a column or table doesn't exist (42703, PGRST204, 42P01, PGRST205) they ask again with `baseColumns` only and fill the newer fields with null. Add a column from a new migration to `newerColumns`, never to `baseColumns`. If it still fails they throw `FeedbackLoadError` (`detail`: `setupIncomplete`, "Database setup incomplete: run the latest SQL in supabase/migrations", for a missing column, else the database's message); the Inbox and a message show it as a small line under the error (`loadErrorParts`, `testID inbox-error-detail`). My reports shows only the friendly message. Test: `__tests__/feedback-older-schema.test.ts`.
- **Map after going back:** while another screen is on top (Layers, a road page, Import, a modal) the stack hides the map screen with `display: none`, so it measures 0 × 0. `ScreenTransition` is now plain RN Animated (no Reanimated keyframe, which could replay or stick when a hidden screen was shown again and left pages shifted 16px), fills the screen box with `StyleSheet.absoluteFill`, runs once and then drops its transform and opacity (a leftover transform would also change how fixed-position children are placed). The map screen's root (phone and desktop, `testID map-screen`) is `absoluteFill` too, and `GoogleBasemap` ignores 0 × 0 resizes instead of telling Google to resize to nothing. Checked in the browser: Layers, Filters panel, a road page and Home → map and back, phone and desktop. Test: `__tests__/map-return-layout.test.tsx`. Not checked on a real iPhone.
- **Marker colors:** numbered map markers use their own tokens (`src/theme/index.ts`): crash hotspots `crashMarker` (dark red; colorblind blue), ward top-5 badges `markerWard` `#1F2A44`, number `markerText` and ring `markerRing` white. Dark mode and app colors never override them (ward badges used `ink`, which is white in dark mode, so they were white on white in every app color). Web and native maps. Test: `__tests__/map-markers.test.ts` (every app color, light and dark, normal and colorblind: number 4.5:1 on the fill, marker 3:1 against the map).

### Readable in every theme, smooth desktop zoom, map opens at its view, /landing (December 1, 2026)

No numbers or rankings changed.

- **Contrast audit (`__tests__/contrast-audit.test.ts`):** loops every app color × light/dark × normal/colorblind (44 themes) over the color pairs the app draws: body, muted, link and delete text on page, card, grouped list and controls; header and tab bar; main and accent buttons, chips and the Inbox badge; status pills; rank shields; V/C chip edges; chat bubbles; split bars; chart bars, donut, lines and the dashed watch line; legend swatch edges; marker numbers, the Over capacity tag, ward labels and popups. Text needs 4.5:1, shapes 3:1. Map markers must show (fill or ring 3:1) on the light map, the dark map and satellite imagery, and the ring must show against the fill. Data colors (status, heat, segment, ward, medal, V/C chip, marker colors) must be identical in every app color. Font choice and Bold text don't change colors. Add new color pairs to `pairs()` there.
- **Fixes it found (`buildTheme`):** `primaryOutline` is now 3:1 against the page as well as cards (it failed on the tinted page in Purple, Yellow, Navy and Green); `barFull` and `donutCounted` are darkened (lightened in dark mode) to 3:1 on cards (Yellow, Orange, Green bars were 2.0–2.8); colorblind dark mode uses sky blue `#56B4E9` for `vcChipUnder`. New `swatchEdge` (= muted) outlines legend swatches and color ramps (`MapLegend`), so light data shades show on the card. `CrashPointDots` uses `markerText`/`markerRing`.
- **Desktop zoom (`MapSurface` in `RoadMap.tsx`):** three causes of the jump-in / bounce-back / settle. (1) `live` (the gesture's running zoom and center) was synced from state in a passive effect, which ran after newer wheel events and put an older zoom back; it's now a layout effect (`useIsoLayoutEffect`), synced right after each commit. (2) A zoom set from code (+ / −, ward focus, zoom to fit) showed the new zoom for one frame before the glide restarted from the old one; now the glide (`glide` state: zoom and center together) starts from what's showing (`setLiveZoom(from)`). (3) The first frame's timestamp can be earlier than the glide's start, which made progress negative and the first step go backwards; the clock starts at the first frame and `glideProgress` (`src/components/mapGlide.ts`) clamps to 0–1. The user's wheel, pinch or drag stops a glide (`stopGlide`). The map draws its own layers and moves Google's basemap to match (`gestureHandling: "none"`), so the app, not Google, owns zoom and center; wheel and pinch over the map never scroll or zoom the page (`touch-action: none`, `overscroll-behavior: none`, non-passive wheel listener). Tests: `__tests__/map-zoom.test.ts`.
- **Map opens at its view:** the first view (a road opened from elsewhere, else the focused ward, else the whole city) is worked out in a layout effect before the first paint and applied with `Focus.instant` (no glide); the surface is measured before paint too. The map sits in a `map-fade` wrapper that stays at opacity 0 until it's measured, fitted and the basemap has drawn (or 1.2 s), then fades in over 160 ms (no fade under Reduce motion). Same for the Home map card and for returning to the map. `data-zoom` on the wrapper is the zoom shown (used in browser checks).
- **/landing (`src/app/landing.tsx`):** a standalone page with the 24 ward lists from `assets/data/downloads/Norman Ward Rankings (24 Lists).xlsx` (also a download, `wardRankingsXlsx`), shown as they are: hero in the header color with "Open the Norman Flow app" (`router.replace("/")`), key numbers, a ward picker (4 × 2 on phones), Combined / V/C ratio / Collisions, the rows (rank shield with ties, road, from → to, score with V/C and crash ranks, V/C with traffic and capacity, or crash count), a "ranked lists only" note, the download, and a second call to action. The root layout skips the loading screen, its fade, the push animation and `DesktopPage` for it; the tab layout (and Welcome) never mounts there. Data: `assets/data/derived/landing-rankings.json` (`src/config/landing.ts`), rebuilt with `node scripts/build-landing-rankings.cjs` when the workbook changes (sections and columns found by title). `__tests__/landing.test.tsx` checks every ward and list against the app's own rankings (ranks with ties, V/C to 12 places, crashes, combined scores) and the page's ward/list switching and button.

### /landing: the City's 24 ranked lists with "Try your own numbers" (December 1, 2026)

Supersedes the "/landing" bullet in the section above. The app's own data and rankings never change.

- **What it is (`src/app/landing.tsx`):** "City of Norman: Ranked Road Segments by Ward", Ward 1–8, and Traffic volume (V/C) / Collisions / Combined / All 3 lists (stacked like the City's workbook). Columns as in the workbook (V/C to 3 decimals with the app's fixed status pills at the 0.80 watch line, regardless of any admin setting). Desktop: tables with sortable column headers (rank order by default; a second tap reverses). Phones: one stacked row per segment, with sort chips. No citywide list, no recommendations, no staff names. "Explore in the Norman Flow app →" with "See the map, road details and more." at the top and bottom. Footer: data sources, "Built by Team LINGGO", data date.
- **Separate from the app:** the root layout renders `/landing` without the loading screen, the phone width cap, the offline banner, tours, the install, what-changed, explain and sign-in sheets, and doesn't start the app's data loading until someone leaves `/landing` (`dataStarted`). The tab layout (tab bar, Welcome, install banner) never mounts. Light/dark is the page's own switch (saved as `nf-landing-dark`, default from the system), applied with `ThemeOverride` (`src/theme/index.ts`; Navy, not colorblind), so the app's settings aren't touched.
- **Data and ranking (`src/analysis/landing.ts`):** `assets/data/derived/landing-segments.json` (361 segments: the 119 ranked from the rankings CSV plus 242 without a count; collector roads left out), built by `node scripts/build-landing-data.cjs`. Segments without a count get a default LOS E capacity from their lane text (4 lanes with unknown divider: undivided). `rankAll` ranks each ward with the app's `rankSegments` (no new ranking logic); `applyOverrides` recalculates V/C only for edited segments, keeping the City's full-precision V/C otherwise. `__tests__/landing.test.tsx` checks the starting lists against `__tests__/fixtures/Norman Ward Rankings (24 Lists).xlsx`: every ward, list, row, rank (ties 1, 1, 3), V/C to 12 places, volume, capacity, miles, crashes and scores (161 rows per list type).
- **Edits (`src/services/landingEdits.ts`):** Edit mode puts inputs on Daily volume, LOS E capacity and Collisions; "Add new data" finds a segment in the ward (including ones with no count yet) to add a traffic count (the highest count is kept, City rule), add extra crashes, or pick a lane type (sets capacity); "Upload CSV" reads the template (Ward, Road, From, To, Daily volume, Capacity, Collisions; blank keeps the value; "Download template" is filled with current values; per-row errors). `checkValue` rejects blanks, letters, negatives, decimals and values over the limits (volume 300,000, capacity 1,000–300,000, collisions 50,000). After any change all 24 lists re-rank; changed cells are tinted with their own reset; ranks show ↑/↓/New against the City's ranks. Undo (50 steps), Reset to City data (confirm), and named saved versions (load, delete). All in localStorage (`nf-landing-edits-v1`); the banner "You’re viewing your own edits, not the City’s data. Reset to City data anytime." shows while any edit is on. Nothing is sent anywhere.
- **Downloads and print:** Excel (one sheet per ward in the workbook's layout; SheetJS loaded only on click via `import("xlsx")`, `listsWorkbook`) and CSV (all 24 lists), both marked "Edited version" in the file name and first row when edits are on. Print / Save as PDF prints the current ward's three lists only (print CSS hides `data-noprint` parts; each list starts a new page).

### Presentation tour in the team's order (December 1, 2026)

Supersedes the presentation tour lists in the earlier tour notes. The short, detailed and admin tours are unchanged.

- **Order (`presentationSteps` in `src/config/tours.ts`, 22 steps):** Home summary cards (`home-data`) → Home map card (`home-map`) → full map, Layers button (`map-layers`, resets the map view) → Lindsey St's map card (`map-card`, selects the story road) → Rankings list picker (`ranks-metrics`) → ward picker on Ward 7 (`ranks-wards`) → Lindsey St's page: Now (`road-now`), Segment/lanes (`road-segment`), Crashes by year (`road-crashes`), police-recorded reasons (`road-reasons`), Share and Compare (`road-actions`) → How a score is calculated (`score-example`) → Chatbot Questions (`chat-questions`) → map search with "linsey" typed in, highlighting "Did you mean…?" (`map-did-you-mean`) → Downloads (`downloads-tools`) → Update data: Add new data (`menu-update`) and Restore original rankings (`update-restore`) → Settings (`menu-appearance`) → Menu account row (`menu-account`) → Send feedback to the City (`menu-feedback`) → the City's inbox (no highlight; the real inbox is never opened) → the Chatbot tab (`tab-chat`, tab bar on phones, sidebar on desktop).
- **One road, one ward:** `TourContext.storyRoadId` is Lindsey St, Berry Rd → Jenkins Ave (else the first over-capacity road); road steps open it, the map step selects it, and Rankings steps set Ward 7.
- **Step setup:** `TourStep.setup(ctx)` returns store values (`selected`, `ward`, `rankCitywide`, `mapReset`) that `CoachTour` sets once when the step starts, before its page opens; `TourStep.searchDemo` opens the map search (`RoadSearch demoQuery`) with that text typed in.
- **Targets:** `useTourTarget` keeps one entry per mounted view and highlights the newest one still mounted, so a copy that unmounts (the desktop sidebar is drawn on the tabs and on the map page) never clears the one on screen.
- **Picker:** the Presentation tour is first (`tourModesFor`, Welcome). Every step shows for guests; nothing needs an account or admin.
- **Tests:** `__tests__/tour-flow.test.ts` checks the exact order with routes and targets, that every target is registered on its page (tab screens include the tabs layout), the story road and Ward 7, the "linsey" demo, and guest access. The presentation tour is exempt from the "no jumping back" rule: it follows the team's order (back to the map for search, back to Home at the end).

### Map zoom controls, pin map zoom, chatbot wording, no feedback video (December 2, 2026)

- **No video in feedback:** feedback has photos only (up to 3); there was never a video option, storage bucket or policy, so no cleanup migration is needed. `__tests__/zoom-chat-feedback.test.ts` fails if "video" appears in the feedback form, services, inbox or migrations.
- **Map zoom (`src/components/mapGlide.ts`, `RoadMap.tsx`):** one place for the steps: `zoomIn`/`zoomOut` (×/÷ 1.4, used by + / − and the keyboard), `doubleTapZoom` (×2; Shift + double-click ÷2), `wheelZoom` (mouse wheel and trackpad scroll gentle, trackpad pinch via ctrl+wheel 4× faster per pixel, Firefox line deltas × 16), all clamped to `minZoom` 0.5 – `maxZoom` 1024. Double-click now zooms on desktop (touch double-tap already did). While Safari's own trackpad pinch (gesture events) runs, wheel events are ignored, so a pinch never zooms twice and fights itself. Glides (+ / −, double-tap, ward or road focus) have a `glideFallbackMs` (450 ms) timer that lands them if animation frames stall. The only `preventDefault`s on the map stop the page (scroll, bounce, browser zoom), never the map's own zoom; the map, not Google's layer, owns zoom (`gestureHandling: "none"`). The zoom-on-open fix is kept. The Home map card stays non-interactive on purpose (one finger scrolls the page; a tap opens the full map), and road pages have no map of their own ("Show on map").
- **Pin map (`PinPicker`):** + / − buttons step through 1×, 2×, 4×, 8× (`pinZooms`), zooming in around the pin (or the middle); taps go through the zoomed view (`pinView`), so the pin lands where tapped. No pinch or wheel zoom on this small map.
- **Chatbot wording:** opening message "Hi! Ask me about the data or how to find certain things in the app.", subtitle "Ask about the data or how to find things in the app.", placeholder "Ask about the data or the app…", and the presentation tour's Chatbot step "Ask about the data, or how to find something in the app. Try a suggested question."

### Admin-only pages, tours that open what they describe, Menu search by meaning, Compare versions (December 2, 2026)

Rankings and the bundled data are unchanged.

- **Admin-only (`useIsAdmin`):** Update data (the group, `/section/update`, `/import`, saved versions, restore, Data files, Analysis settings), the Excel tool, Colab and Downloads pages, the Timeline & lessons learned, Analysis review (`/diagnostics`, lane checks) and every raw data file. Routes are wrapped in `AdminOnly`; Menu entries in `adminOnlyEntries` and the whole Update data section are filtered out of the Menu and its search; `OpenFileButton` hides raw files (`isRawDataFile`: CSV, GeoJSON, KMZ, spreadsheets, notebook, guide) from everyone else (the ACOG PDF stays); Data layers' Source files and Add data, and the "add data" empty-state actions, are admin-only. The chatbot gets `admin` (`ChatData.admin`, `buildChatContext({admin})`, `pageLinks(q, a, admin)`): admin-only guide entries (`adminOnly` in `appGuide.ts`, `guideFor`) and FAQ answers (`adminOnly`, `faqsFor`) are left out for everyone else, who get the `citizenOnly` answer ("Updating the data is done by City of Norman staff…"); the Timeline is only in the admin AI context (`aboutText(admin)`) and admin "when did…" answers. Citizens keep Home, Map, Rankings, road pages, Watch list, Key findings, Year by year, How a score is calculated, Glossary, Crash data and reasons, Sources, Send feedback, My reports, Settings, Help and Account.
- **Tours:** the detailed tour is for everyone (no admin steps): it opens what it describes (`TourStep.mapPanel` opens Data layers or Filters on the map; each layer card is a target `layer-<id>`, the Filters panel `filters-panel`, zoom and reset `map-zoom`, the header buttons together `home-buttons`), has no repeats (one Save as PDF / Download step; Share, Google Maps and Compare in one), and says where things are with **bold** names (`RichText` in `CoachTour`). The admin tour adds Update data, Restore, Upload, the Excel tool, Colab, Downloads, Analysis review and the Timeline; the presentation tour's Downloads and Update data steps are `needs: "admin"` (guests get 19 steps, admins 22); the short tour ends on the Menu. The card never hangs: it shows within 2 s even when its page or highlight doesn't load (`findTries`, `lateFor`), sits on the opposite side of the screen from its highlight, trims a tall highlight where the card starts, and on the web draws inside the topmost open panel (`topLayerPortal`, redrawn when `<dialog>`s open or close). **Pause** hides the tour and shows a floating **Resume tour (step N)** pill (`TourResumePill`, store `tourPaused`, not saved); the step list opens scrolled to the current step. `useTourTarget` keeps an entry per mounted view (newest still mounted wins). `__tests__/tour-click-through.test.tsx` renders the real card and clicks through every step of every tour as a guest, a signed-in user and an admin (each card shows, Next, Done closes), plus Back, Pause/Resume and Finish.
- **Menu search by meaning (`searchMenu` in `src/services/menuSearch.ts`):** intents (`menuIntents`: "pothole"/"road breaking apart" → Send feedback, "definitions"/"what does V/C mean" → Glossary, "crashes" → Crash data, "upload" → Add new data (admins), "dark" → Dark mode, "worst road" → Rankings…), synonyms and typo-tolerant words; the top 3 show, each with a one-line reason. Search-only entries for Send feedback, Rankings and Map.
- **Numbers follow the data:** Glossary definitions use `{segments}`, `{roads}`, `{ranked}`, `{noCount}`, `{collectors}`, `{overCapacity}` filled by `glossaryNumbers(results)` (page and AI context); tour text uses `TourContext`. `__tests__/tour-numbers-follow-data.test.ts` changes the data and the watch line and checks the text follows, and that no totals are typed into tour or Glossary text.
- **Open in Google Maps (`GoogleMapsButton`):** on the map card and road pages, `https://www.google.com/maps/search/?api=1&query=LAT,LNG` at the segment's midpoint along its line (`segmentMidpoint`, `src/analysis/mapsLink.ts`); phones open the Maps app.
- **Compare versions (admins):** Menu → Update data → Compare versions (`compareMode`, saved) shows a floating **Compare** button and "Viewing: …" label (`CompareVersionsButton`). Versions are the Original (City FY26 data) and each upload in order (`dataVersions`, labels "Added 2027" from the file name, `versionLabel`). Picking one swaps the whole app's `results` (Rankings with ↑/↓ against the version before, Home cards, map colors, road pages, charts, the watch list) with a short fade; the real results wait in `compareStash` and are what gets saved, and come back with the current version, turning Compare off, or new files. Side by side shows a ward's top 10 combined for two versions with arrows. Map geometry still comes from the loaded files.
- **Our ideas:** "Notes on the data" is now **Our ideas: improving the data** (Menu row, page title "Our ideas"): a one-line intro and four bullets with their live numbers.
- **Charts:** V/C by year puts the line labels ("Over capacity 1.0", "Watch line 0.80") in a right-hand gutter, nudged apart (`referenceLabelYs`), puts each value above or below its point so it never touches a line (`pointLabelY`), and leaves room at the top. The crash bar for the last year of the records keeps its dashed style, is labeled "'26*", and has a visible note "2026 (through Aug 11): Partial year, not comparable to full years." (`crashDataEnd`, `partialYearNote`).
- **Map style:** "Basemap" is now **Map style** everywhere (button label, tours, app guide, Glossary term).
- **The update path:** `__tests__/update-path-2027.test.ts` builds an Excel tool workbook (Segments plus the three ranking sheets, ranked with the app's own code) with a 2027 count on Chautauqua Ave, uploads it with a segment map that adds a segment, and checks segments (384), all 24 lists (Ward 7's V/C list now leads with Chautauqua Ave), over capacity (1 → 2), the watch list, road pages, tour numbers and the chatbot, then that Restore original brings everything back.

### Raw counts and crashes straight from the City, honest rejections, live numbers (December 2, 2026)

Supersedes the "Advanced (calculate in app)" switch and the raw-file rejections described above; the bundled rankings are unchanged.

- **Matching rules (`src/analysis/rawMatch.ts`):** a line-by-line port of the Colab notebook's `rebuild_volumes.py` (counts: road-name cores and aliases, "NB 2,009vpd / SB 1,889vpd" summed, typo rows dropped, count coordinates or the midpoint of the From/To intersections, nearest same-road segment within 150 m, 15 m fallback onto any segment) and `assign_crashes.py` (crashes: private property out, "From" moved Distance feet in Direction along its own street, "At" counts for both roads and for both segments at a boundary within 30 m, 150 m limit, bad coordinates located from the two street names, duplicates by Year|AccidentNumber|datetime keeping the best placement), and `countUsable` (build_verified.py: State Highway 9, one direction on a two-way road, Collector class left out). `__tests__/raw-parity.test.ts` runs the notebook's own Python on the same inputs (an FY2027 sheet built from the real FY26 counts, and 2,500 real crash locations as a police export) and checks every match is identical (100 count values, 3,430 crash placements). It needs `NORMAN_FLOW_PYTHON` pointing at a Python with pandas, numpy and openpyxl, and is skipped without one.
- **Applying (`src/analysis/rawUpdate.ts`, `src/services/rawImport.ts`):** `detectSheet` recognizes a sheet by its columns and values, never the file name: counts need a road column (ON / ON_ROAD…) and a daily volume (LATEST, AADT, Daily volume… or cells with "vpd"); crashes need an accident or report number, a date or year, and a street, cross street, distance, direction or latitude/longitude. Column names are the Excel tool's Settings sheet aliases plus common spellings, matched ignoring case and punctuation. The count year comes from a year column, the sheet name, title cells above the header, then the file name ("FY27", "FY 2027", "2027", "fiscal year 2027"); with none, the preview asks "Which year is this count?". `applyCounts` keeps each segment's highest usable count (adding the year), gives a segment its first count a capacity from its City lane text (`laneFacility`, segkmz.facility), never ranks collector roads; `applyCrashes` merges by accident number (crashes already loaded are skipped), places the rest and adds them to each segment's collisions and to the hotspot points. `rerank` ranks every ward and citywide with `rankSegments` (the Excel tool's rules; `__tests__/excel-parity.test.ts`), so the results pass the pipeline's rank check. A row added for a segment's first count has `source: newCountSource`, which `validateJoin` accepts. The import keeps only the re-ranked results (`DatasetFile.countYear` records the year, whether it's in the rankings, and each segment's volume); the raw rows (`DatasetFile.raw`) live only during the preview.
- **Old and repeated years:** a year older than every loaded year, or more than 5 years older than the newest (`isOldYear`), defaults to **Keep as history only** (no rank changes); **Use in rankings** warns "This may raise ranks based on 2013 traffic." A year already loaded asks **Replace FY2026 counts** or **Keep both** (replace uses the year-by-year volumes to drop that year's value when it set the highest count). `rankingYearsLabel` ("Rankings use FY19–FY26 counts") replaces "City of Norman data through FY26" in the dataset banner, export headers, Update data and the import screen.
- **Preview (`RawPreviewCard`):** "FY2027 traffic counts: 412 rows, 405 matched to segments, 7 not matched" (with the list), "Crash data: 2,310 new crashes, 18 duplicates skipped, 95 outside Norman" (plus placed, already loaded, parking lots), and "12 segments change rank in 5 wards"; Confirm, then the What changed sheet. Confirm waits until a year is picked.
- **Rejections (`checkUpload`, `detectRawUpload` in `src/services/files.ts`):** files are checked before reading: empty, larger than 40 MB (`maxUploadBytes`), contents that don't match the type (zip/OLE/text signatures: a renamed .txt), password-protected workbooks (an OLE "EncryptedPackage"), and unknown types. Anything that isn't a Norman Flow file gets `notOursMessage` ("This file isn’t a Norman Flow file, so nothing was changed. Choose the Norman Flow Excel tool (after Update Rankings) or a Norman map file."); "looks like raw traffic data" only when it really has count or volume columns, saying which column is missing. Nothing from a rejected file is kept or shown. Tests: `__tests__/raw-uploads.test.ts` (unusual names, a year only in a title cell, asking for the year, old and repeated years, a crash export with different column names that overlaps loaded crashes, an unrelated spreadsheet, a tax form, a class schedule, empty, renamed, huge and password-protected files).
- **Numbers follow the data:** FAQ answers no longer use the FY26 cleaning numbers or date range: the cleaning answer is in words, and `{crashDates}` / `{lastCrashYear}` come from the loaded crash points (`crashDates` in `src/analysis/chat.ts`); "Why is 2026 a partial year?" is now "Why is the last crash year partial?". The test loads 2027 crashes and a first count on an unranked road, then checks every FAQ answer, tour step and Glossary entry shows the new numbers and none of the old ones.
- **Partial year:** `partialCrashYear(dates)` (from the loaded crash records) gives "2026 is a partial year. Crashes only run through Aug 11, 2026, so it isn’t comparable to full years." under the crash chart (in chart and table view), as a hover tooltip on the partial bar (web), in the table's "(partial year)" label and in the Rankings PDF.

### /landing: Show top X, Upload data on the shared engine, nothing saved (December 2, 2026)

Supersedes the "Edits", "saved versions" and localStorage notes in "/landing: the City's 24 ranked lists". The bundled rankings are unchanged.

- **Show top (`TopPicker` in `src/app/landing.tsx`):** Top 3 / 5 / 10 / 20 / All or a typed number, for every ward and list, the "All 3 lists" view and print. `topRows` / `topLists` (`src/analysis/landing.ts`) keep every row tied at the cutoff; each list shows `countNote` ("Showing top 10 of 24 · Includes ties.", or "Showing all 5" when the list is shorter). The choice lasts only while the page is open. Excel and CSV exports follow it (file name "… - Top 10", first rows "Top 10 in each list. Includes ties.", `topNote`); "Export all rows" (shown once a top is picked) exports and prints every row.
- **Upload data (`src/components/LandingUpload.tsx`):** accepts what the app accepts, by contents (`parseFile` with `advanced: false`): new-year count files, crash exports, the Excel tool workbook and the Colab results CSV, plus the page's edit template CSV (recognized by its "Ward,Road,From,To" header, `readTemplate`). Counts, crashes and results go through `applyLandingUpload` (`src/analysis/landingUpload.ts`), which turns the page's edits into the app's rankings rows and calls the app's own `applyRawUploads` / `rerank`, so /landing, the app and the Excel tool give the same ranks (`__tests__/landing-upload.test.ts`: a count file then a crash file, and the Excel tool workbook, ranked by both). The City's files load on the first upload only (`loadLandingBase`, `src/services/landingBase.ts`). Preview first (`RawPreviewCard`: year, older year "Keep as history only" / "Use in rankings", same year replace/keep, matched and unmatched, crash counts; plus "N segments will change rank in M wards"), then Apply. Not ours: `notOursMessage`; a map file: `mapFileMessage`. "Files stay on your device." sits under the button; nothing is uploaded anywhere.
- **Nothing saved:** `src/services/landingEdits.ts` is in memory only (no localStorage, no saved versions); state is `{overrides, addedCrashes, history}`, so Undo and Reset also undo uploaded crashes. While edits or uploads are on, the banner reads `editsBanner` ("Your changes aren’t saved…") with Export Excel, Export CSV, Print PDF, Undo and Reset to City data. A refresh or closing the tab gets the browser's leave warning (`beforeunload`); the "Explore in the Norman Flow app →" links ask `leaveWarning` ("Leave? Your changes will be lost. Export first?") with Export Excel / Stay / Leave. Exports start with `editedNote` ("Edited version: not City data"). Only the dark-mode choice is kept in the browser.
- **Call to action:** "See the map, road details and more." then "Sign in there to save versions across devices."
- **Known difference (not from this page):** uploading the FY26 count workbook again (as another year) raises Boyd St #02 and Flood Ave #01 above the team's final CSV volumes, because the app's raw matching (the notebook's `rebuild_volumes.py` rules) places a different FY26 row on them than the team's verified volumes. The app gives the same result; the team should check those two matches.
- Tests: `__tests__/landing.test.tsx` (Top X with ties, exports with and without "Export all rows", banner, leave dialog, nothing stored), `landing-page-upload.test.tsx` (rejection, template preview → Apply → arrows → Undo, older-year choice → Apply → Reset), `landing-upload.test.ts`. jest runs as a phone, so the browser's own refresh warning and Print PDF were checked in the browser.

### Presentation QR code: /qr and the /landing pop-up (December 2, 2026)

- **/qr (`src/app/qr.tsx`):** a large QR code for https://normanflow.netlify.app/landing (62% of the screen height, never wider than the screen), "Want a simple, clean view? Scan for all 24 ward lists.", the link written out and a small "Open landing page →" button. It stands on its own like /landing: the root layout treats `/qr` the same way (no app data loading, tab bar, sidebar, banners, tours or sheets). It follows the system light/dark mode (Navy); the code itself is always navy on white.
- **Generated in the app (`src/components/QrCode.tsx`):** `qrPath` uses the `qrcode` package (`QRCode.create`, error correction M) and draws the dark modules as one SVG path on a white square with a 4-module quiet zone; `LandingQr` is the shared prompt + code + link + button. The link and wording live in `src/config/qr.ts`; change the link there and the code follows.
- **/landing:** a QR button in the header (left of the dark mode switch) opens `QrPopup` (`src/components/QrPopup.tsx`, December 2, 2026; supersedes the "Share this page" sheet): only the landing page QR, black on white with its 4-module quiet zone, 300px on phones and 360px on desktop (`qrPopupSize`, never wider than the screen), in a centered white card over a dimmed page. An X in the corner, a tap outside or Esc closes it. No title, link, buttons or navigation, so the ward, Top X and uploaded data stay as they were. Chrome's BarcodeDetector read the 300px code as the landing link.
- **Kept out of everything else:** no Menu item, search entry, tour step, app guide or chatbot mention. `<meta name="robots" content="noindex, nofollow">` on the page and `X-Robots-Tag: noindex, nofollow` for `/qr` in `public/_headers` (robots.txt doesn't block it, so crawlers can see the noindex).
- Tests: `__tests__/qr.test.tsx` (exact link, level M, quiet zone, the page, the pop-up, no links to /qr elsewhere in `src/` or `proxy/src`, noindex). In the browser, Chrome's BarcodeDetector read the rendered code as exactly the landing link.

### Full audit: fixes, error screen, Page not found, Demo reset (December 2, 2026)

No rankings or data changed.

- **How it was checked:** a browser script opened every route (tabs, map, layers, road pages, Compare, Account, Welcome, feedback, reports, reset-password, the six data pages, every Menu group page and About page, /landing, /qr, the admin pages and an unknown address) in a sized iframe at 390×844, 820×1180, 1440×900 and 1920×1080, in every app color light and dark, with Easy-read + Bold + Extra large, as guest, signed-in and admin. It flagged sideways scrolling, text off screen or cut off, overlapping text, low contrast, a tab bar not at the bottom, and console errors. `src/services/devHooks.ts` exposes the store and router as `window.__flow` / `window.__router` for this, in development web builds only (`__DEV__`). After a hot reload `__flow` can point at an old store copy: reload the page before trusting a sweep.
- **Fixed:** shared `Button` and `TourSpot` have `maxWidth: "100%"` (the road page's "Compare with <road · from → to>" button ran 70px off a phone screen; long labels now wrap). `html`/`body` have `overflow-x: clip`, so the 16px slide-in of the map and Data layers no longer makes the page scroll sideways for 200ms. Glossary headings show in Title Case through `glossaryTitle` (display only; `term` is unchanged for search, links and the chatbot). /landing has its own tab title (it kept /qr's after "Open landing page"). /qr's SafeAreaView no longer pads the top with the page color (full-bleed rule). "Home preferences not synced" logs the reason instead of "[object Object]". A code comment's example email is now pat@example.com.
- **Error screen (`src/components/PageError.tsx`):** exported from the root layout as Expo Router's `ErrorBoundary`; any page that crashes shows "Something went wrong on this page", Try again and Go to Home, with the error's message small underneath.
- **Page not found (`src/app/+not-found.tsx`):** "Page not found" with Go to Home, its own tab title and noindex.
- **Demo reset (admins, Menu → Settings → Admin, `src/services/demoReset.ts`):** after "Reset this device for a demo?" it stops Compare versions, restores the bundled FY26 data and drops the undo copy, clears tour progress, Home pins and recently viewed (like an account switch, so not saved to the account), and resets appearance, map and list settings. It keeps sign-in, saved versions, sent feedback, remembered accounts, custom capacity presets and the account's own preferences (they're only saved by their controls).
- **Not changed (listed in the audit report instead):** checker false positives (map ward-label halos, screen-reader-only text, SVG shield fills, the sidebar pill cross-fade); the inbox has no flags, favorites or trash (not features); the installed iPhone app, real sign-in, password reset email, feedback submission and the Excel tool's macros need a real device, accounts or Excel; the FY27 sample files aren't on this machine (FY27-style files are generated in the tests).
- Tests: `__tests__/audit-additions.test.tsx`.

### Add new data wording: the City's own files first (December 2, 2026)

Wording only; uploads, matching and ranking are unchanged.

- **Add new data & re-rank (`src/app/import.tsx`, wording in `src/config/addData.ts` and `importNote`):** under "Current rankings · Rankings use FY19–FY26 counts": "When a new year of traffic counts or crash reports comes in, add the files here. The app re-ranks every ward for you." The upload box is "Add your data" (`addDataText`, then `addDataAlso` listing the Excel tool, Colab's CSV and map files) with "Choose files". The steps card "A few taps, no manual cleanup" lists `addDataSteps`; the "Colab's norman_flow_rankings.csv works too." line is gone. Restore original rankings is unchanged.
- **The Excel tool and Colab are other options, never required steps:** the Menu's Update data note (`officialNote`) and the Add new data hint, the "Upload new data" and "The Excel tool" tour steps, the FAQ ("How do I add a file?", "How do I update the data next year?", the Excel tool answers), the Glossary (Excel tool, Google Colab), the app guide, the chatbot's AI context (an "ADDING NEW DATA" block before the optional "EXCEL TOOL" block), `excelToolNotice` and the last Excel tool step, the Colab page, Downloads, `notOursMessage` and the new-segments message. `__tests__/audit-additions.test.tsx` fails if "after Update Rankings" or similar required-first wording comes back.

### Finalize data: admins publish the official rankings for everyone (December 3, 2026)

Rankings logic is unchanged; this decides which data everyone sees. SQL: `supabase/migrations/20261203_official_data.sql` (steps in `docs/admin-setup.md` §1c).

- **Data layers:** `DatasetFile.source` is `"base"` (bundled FY26), `"official"` (the published version, with `official: {id, label, publishedAt}`) or `"uploaded"` (this device's own uploads), in that order in `files`, so `combine()` layers them as before. `isPersonalUpload` / `isFoundation` (`src/store/useFlow.ts`) replace the old "not base" checks wherever the app means "your uploads" (data chip, banner, Home, Rankings PDF, saved versions, Restore original rankings, Compare versions' Original, import). Restore original rankings keeps the official data. An admin's unpublished upload still changes only their own view.
- **Finalize data (`src/components/OfficialAdmin.tsx`, bottom of the Account page, admins only):** enabled only when `differsFromOfficial(files)` (the admin's uploads change a rank, the crash records or the count years), else "Upload new data in Update data first." Three `ConfirmDialog`s, each with Cancel (`finalizeSteps`); the third shows `planFinalize`'s summary (years, segments, police-recorded crashes, ranked roads, over capacity, rank changes per ward), the Excel tool note (`excelInStepNote`) and needs `FINALIZE` typed. `ConfirmDialog` now takes `children` and `disabled` actions.
- **Publishing (`src/services/officialData.ts`):** `planFinalize` takes every non-bundled file (official + the admin's uploads, preview rows stripped), ranks them with the default settings, labels them from the new count and crash years (`officialLabel`, `src/analysis/officialData.ts`: "FY2027 counts + 2027 crashes") and builds the /landing segment list (`landingSegmentsFrom`). `finalizeData` uploads `<id>/dataset.json` and `<id>/landing.json`, then calls `publish_official_version` (adds the row and makes it current in one transaction, only if both files exist); on any failure it removes what it uploaded and nothing changes.
- **Everyone:** the root layout calls `checkOfficial()` once the app is ready and `watchOfficial()` (realtime on `official_versions`, coming back to the foreground, every `officialCheckMs` = 4 min). A newer current version is downloaded, checked (`readOfficialDataset`) and ranked before `applyOfficial` swaps files and results in one `setState` (with ↑/↓ arrows and What changed); the files persist with the rest of the app's data, so they work offline. Any failure or no connection keeps the last good version. `OfficialToast` shows "New official data published: <label>. Rankings updated." for 6 s.
- **Labels:** `currentDataLabel(files)` (`src/services/dataset.ts`) gives "<label> · Published <date>" for official data (else "Rankings use FY19–FY26 counts") in "Current rankings · …" (banner, Menu, import note, export headers); `dataChipText`/`dataUpdatedDate` take the official info.
- **/landing:** shows a cached copy (`nf-landing-official` in localStorage) and checks `fetchOfficialLanding()` on load, on coming back to the tab and every 4 minutes ("original" goes back to the bundled lists; a failed check keeps what's shown). It never switches under the visitor's unsaved changes; it waits until they're reset. The hero line, ward summary line, footer and Excel export use the official label. Uploads there go on top of the official files (`fetchOfficialFiles`), and the upload bridge now prefers the last file of each kind (`combineBase`).
- **Official versions:** the same Admin section lists every version (who published it and when; the original FY26 data is "Bundled with the app. Always kept.") with "Make this the official version again" (one confirmation, `set_official_version`).
- **Tests:** `__tests__/official-data.test.tsx` (non-admin UI and direct call refused, finalize → a guest's app and /landing match the admin's ranks, a failed upload changes nothing, restoring the original and back, an open app switches on a realtime event with the toast, each dialog cancels, FINALIZE required, identical data keeps the button off) and the "official data" checks in `__tests__/support/rls-checks.mjs` (the real SQL on Postgres).

### Tour highlights placed below the status bar (December 3, 2026)

Supersedes "scrolls it into view" in the earlier tour notes (the old code scrolled each item to 32px below its scroll view's top, which on an iPhone web page is under the status bar).

- **Placement (`src/components/tourPlacement.ts`, used by `CoachTour`):** the free space runs from the top obstruction (`topObstruction()`: the safe area, measured from CSS `var(--nf-safe-top, env(safe-area-inset-top))`, or the bottom of any fixed or sticky bar along the top, skipping the tour's own `data-tour-overlay` layer) to the tour card's top (the card sits at the bottom; `safeBottomPx()` for the home indicator), with `edgePad` (16px) at both ends (`freeSpace`). An item that fits is centered there (`targetTop`); a taller one has its top 16px below the safe area. On the web, `scrollIntoSpace` scrolls the item's nearest vertical scroll container by the difference (`scrollPlan`); native uses the screen's ScrollView the same way.
- **Room at the bottom:** when the page can't scroll far enough, a spacer (`data-tour-spacer`) is added to the end of that scroll container for the rest of the tour; `clearTourSpacers()` removes them when the tour ends or pauses (`CoachTour`, when `tour` becomes null).
- **Re-measuring:** after the scroll (next frame, 120ms, 450ms), when fonts finish loading or an image loads (`onLateLayout`), and on rotate or resize and once the card's real height is known (effect dependencies).
- **Card and highlight:** `cardSide` keeps the card at the bottom unless the item is fixed low on the screen (the tab bar, the chat box, the map card), then it goes at the top. The card's top limit and the highlight's clip use the measured edges (`edges`), so neither goes under the status bar, and the highlight never goes behind the card.
- **Checked:** every presentation step (22, as an admin) and every detailed step (54) at 390×844 with a simulated 47px status bar, and the presentation tour again in dark mode with Easy-read, bold and extra-large text and a 59px status bar: every highlight starts below the status bar and ends above the card. Tests: `__tests__/tour-placement.test.ts`.

### Tour placement rebuilt; City admin tools steps (December 3, 2026)

Supersedes "Tour highlights placed below the status bar" where it puts the card at the bottom, and the presentation tour's Search, Settings and "The City's inbox" steps.

- **Placement (`src/components/tourPlacement.ts`, `CoachTour`):** the free space runs from below the status bar / notch and the status strip to above the phone tab bar and the home indicator (`screenEdges`, measured from CSS and two known elements; no page-wide scans), 16px in from each. The item is scrolled to the middle (`targetTop`), moved down only as far as needed for the card to fit right above it; the card sits right next to the item, above when there's room, else below (`cardPlacement`), 12px from the highlight's outline (`cardGap`, `ring` 9 = 6px padding + 3px outline), with an arrow on its edge pointing at the item (`tour-arrow-up/down`, `arrowLeft`). An item too tall to fit with the card shows its top part, card below. A fixed item low on the screen (the tab bar, the chat box) gets the card right above it. The outline stays 3px inside the screen. Temporary bottom room (`data-tour-spacer`) as before, cleared when the tour ends or pauses.
- **Timing:** the card is laid out invisibly first (its real height, read from the DOM on each measure), then `whenSettled` waits for the item to stop moving (the page's slide-in, the map's first layout; animation frames plus a timer, at most 1.2s) before scrolling, and again before showing. `watchTarget` re-measures on any scroll, size change, fonts loading and every 250ms while the step shows, only re-drawing when something moved; a card that changes height re-places the item. Hidden from screen readers until placed.
- **Targets:** `getTourTarget` prefers the newest copy of an id that's on screen (hidden copies in closed sheets used to win). Targets carry `data-tour-target` on the web. Step 14 is the map's search bar (`map-search`; nothing typed). Settings is two steps, `menu-appearance` (only the App color / Font / Text size block) and `settings-display` (Dark mode, Bold text, Colorblind). Restore targets only its row. Account is the Account row in the Menu list. Nothing targets the Admin section, Demo reset or Sign out.
- **City admin tools (after Send feedback):** "The City's inbox" and "Open a report" always use the sample screen `/tour-admin?view=inbox|report` (`src/app/tour-admin.tsx`: three made-up reports labeled Sample, placeholder photos, every button disabled, nothing loaded; a real inbox would show real names and emails). "Watch line" and "Finalize data" are the real controls for admins (`watch-line-settings` in Settings → Admin, `finalize-data` on the Account page; Finalize is disabled while any tour runs) and the sample screen for everyone else (steps with `needs: "notAdmin"`). The sample page sends you to the Menu when no tour is running. Presentation tour: 23 steps for guests and regular accounts, 26 for admins.
- **Checked** in the browser at 390×844 with a simulated 47px status bar (59px for the large-text run): every presentation step as admin (forward), guest (forward), a regular account (backward) and admin in dark mode with Easy-read bold extra-large text (backward). Each highlight is on its exact element below the status bar, each card 12px from it with an arrow and on screen. Map steps show their highlight about 0.5–0.7s after the map opens. Tests: `__tests__/tour-placement.test.ts`, `tour-flow.test.ts`, `tour-click-through.test.tsx`.

### Passing Inbox reports along (December 2, 2026)

No data or ranking changes. City admins only.

- **Where:** each report has a "Pass it along" section, and the Inbox list has **Select** (checkboxes on the rows, Select all / Clear, Done) with the same actions for the selected reports. `ShareActions` (`src/components/ReportShare.tsx`) renders nothing for non-admins.
- **Actions (`src/services/reportShareActions.ts`):** **Email** opens the admin's own mail app with a `mailto:` link that has no recipient (`emailLink` in `src/analysis/reportShare.ts`). The subject is "Norman Flow report: [category] – [road or coordinates]" (several reports: "Norman Flow reports: N reports"). The body has the message, the date sent, the location as text, the ward, a Google Maps link (the pin, else the pinned road's midpoint), the pinned road, the photo links and "Photo links expire in 7 days." It is shortened past 8,000 characters with a note to use the PDF. The app never sends email. **Share** shows on phones and tablets when the browser has Web Share: it opens the system share sheet with the text, and with up to 10 photos as files when `navigator.canShare` accepts them. The photos are fetched while the reports are prepared, because the share sheet has to open straight from the tap. Elsewhere the button is **Copy as text**. **Download PDF** (`src/services/reportPdf.ts`) makes one page per report with the subject, date, category, status, location, ward, a clickable "Open in Google Maps" link with the URL, the message and up to 3 photos embedded as JPEG. Other formats are redrawn as JPEG in the browser. There is no map image (that would need a map key). **Export CSV** uses the selected reports, or every report in the current filter when nothing is selected. Columns: Date (local, "2026-12-01 09:05"), Category, Status, Message, Location, Latitude, Longitude, Road / segment, Ward, Photo count. It has a UTF-8 byte order mark for Excel, and cells that would run as formulas are prefixed with '.
- **Privacy:** "Include sender’s contact info" (`ContactCheckbox`) starts off, with "Only share contact info with City staff who need it." Name and email go into the email, share text, PDF ("From", "Email") and CSV ("Sender name", "Sender email") only when it's ticked. Photo links are 7-day signed links (`createSignedUrls(paths, photoLinkSeconds)`), never public bucket links (`getPublicUrl` is banned by test). No staff emails, keys or passwords are in the app or the files.
- **Server checks:** every action calls `requireAdminServer()` first, which asks the database's `is_admin()`. Share does this while preparing, not after the tap. Signing photo links is refused by the storage rule "Admins read feedback photos" (`is_admin()`), and the feedback rows themselves are readable only by admins. No SQL changes.
- **Tour:** the sample Inbox and report screens (`src/app/tour-admin.tsx`) show the checkbox and the four buttons, all disabled. The sample report is compact (location and photos side by side, no Archive/Reply row) so it fits beside the tour card. The "Open a report" step adds "Admins can email, share or export a report to pass it along."
- **Tour placement fixes found while checking:**
  - An item near the top of a short page that can't sit low enough for the card above it now scrolls to the top with the card below (`scrollPlan`).
  - The bottom spacer grows until the page really scrolls that far, for content stretched to fill the screen.
  - For 1.5 s after placing, an item that a page's entrance animation pushed under the top edge is scrolled back into place (`CoachTour`).
- Tests: `__tests__/report-share.test.tsx` covers:
  - the email (no recipient, content, contact only when ticked);
  - the CSV (columns, quoting, formula guard, contact columns);
  - the PDF (pages, embedded JPEG, Maps link, cross-references, contact);
  - 7-day signed links, and the server admin check refusing every action;
  - no buttons for non-admins;
  - the tour's disabled sample buttons and step text;
  - no staff emails, `service_role` or public links in `src/`.

  The tour placement cases are in `__tests__/tour-placement.test.ts`.

### Chatbot: team answer, hidden password question, wider knowledge (December 2, 2026)

No data or ranking changes.

- **Hidden questions:** `Faq.hidden` keeps an entry answerable but never suggested. `suggestedFaqs(admin)` (`src/config/faq.ts`) feeds the chat's starter chips and `QuestionList` (Questions sheet, Menu → Help → Chatbot tips). "Can you see my password?" is hidden (it was the second starter chip).
- **Team (`src/config/teamKnowledge.ts`):**
  - `teamAnswer`: "Norman Flow was made by LINGGO Analytics & Consulting: Chloé Li, Mariazucena (Susi) Gonzalez and Nicole Nguyen, MIS students at the University of Oklahoma, for the City of Norman. Menu → About → About Norman Flow has more about us." The path is the About page's real name; there is no "Team" row.
  - `teamQuestion` matches who made / built / created / designed / developed, creators, makers, developers, the app or project team (not "the team's …"), LINGGO, about us and "who are you guys".
  - `answerQuestion` checks it before the logo. The logo regex never matches creator / made / built (tested).
  - The AI context starts with `teamContext()`: names only, no emails or phone numbers.
- **AI context:** `aboutAppContext` (`src/analysis/chatContext.ts`) covers:
  - what the app is for and who uses it (City staff and council, residents, City admins, judges);
  - the Excel tool, Colab, Power BI, Google My Maps and /landing (with /qr);
  - the 150 m (about 490 ft) match distance;
  - the admin tools (Update data, Inbox with Email / Share / PDF / CSV, personal watch line, Finalize data);
  - feedback and My reports (20 minutes to edit);
  - what the app does not do;
  - when it doesn't know, say so and point to the Menu page.

  Proxy `SYSTEM_RULES`: the logo reference is never for who made the app; makers come from the TEAM section; and an answer it doesn't know points to a Menu page instead of answering another question. **Redeploy the Worker** (`cd proxy && npx wrangler deploy`) to apply the prompt changes. The context changes apply without a redeploy.
- **Offline answers (FAQ):** new entries:
  - What is Norman Flow for and who uses it?
  - Email, share or export a report from the Inbox (before the feedback entry, whose keywords include "inbox").
  - What can City admins do?
  - Landing page, Power BI, Google My Maps, Colab notebook.
  - Match distance, and what the app doesn't do.
  - Restore original rankings, add new data, and saved versions (admins).
  - "What is the Excel tool?" for non-admins.

  Other changes:
  - Feedback now also matches "My reports" and "edit my report".
  - "How do I add a file?" now answers with "Add new data & re-rank" and is placed before the Sources entry, which used to catch "where do I add new data".
  - "Which file types work?" is updated to what the import now takes.
  - The non-admin "Can I update the data?" answer names the Excel tool, Colab, Restore original rankings and saved versions.
- **Built-in answers (`src/analysis/chat.ts`):**
  - "Why is Lindsey St over capacity?" and "What's the V/C on <road>?" give that road's own math ("18,075 ÷ 17,100 = 1.06") from `explainMetric`. "Over capacity" questions show only the road's over-capacity segments, else its highest.
  - "What is <term>?" falls back to the Glossary entry (longest matching term).
  - The "don't know" answer points to the Menu search, the Glossary and Chatbot tips.
- **Tests:** `__tests__/chat-questions.test.ts` runs the quick question list in basic mode, as admin and non-admin. It also checks:
  - team before logo, no contact details;
  - the password question is never suggested but still answered;
  - the AI context sections and the proxy prompt.

  Use object rows in `it.each`: with 2-item rows Jest reads a third parameter as `done` and the test hangs.
- **AI mode:** the same list was sent to the deployed proxy with the new context, but Gemini returned 503 (unavailable) for every request on December 2, 2026. The app then shows the basic answers above. Rerun it once Gemini is back and after redeploying the Worker.

### Admin Inbox: shared messages, personal inbox state (December 2, 2026)

Supersedes the Inbox's use of `feedback.status` in "City admins, citizen feedback, the inbox and smoother tours". `feedback.status` itself is unchanged and senders' My reports still read it.

- **SQL:** `supabase/migrations/20261204_admin_inbox_state.sql`. It is safe to run again and must be run after the earlier feedback files (`docs/admin-setup.md` §1d). It adds `public.feedback_admin_state`: `(feedback_id, admin_id)` primary key, `read_at`, `archived`, `starred`, `note` (≤ 2,000), `deleted_at`, `purged_at` (Empty deleted) and `updated_at` (trigger).
  - RLS: select, insert, update and delete only where `admin_id = auth.uid() and is_admin()`.
  - Grants: nothing for `anon`.
  - The table is added to the Realtime publication.
  - No keys, passwords or emails.
- **Rules:** every admin sees every message, including admins created later (they read `feedback` directly). A missing state row means unread, not archived, not starred. One admin's actions never change another admin's inbox. The shared message is never deleted from the app.
- **Code:**
  - `src/analysis/inboxState.ts` (pure): `withStates`, views `inbox` / `starred` / `archived` / `deleted`, `inView`, `unreadIn`, `applyAction`, `beforeDate`, `parseDay`, the 30-day Deleted folder (`inDeleted`, `deletedDaysLeft`, `gone`) and `sharedNote`.
  - `src/services/feedback.ts`: `listFeedback` and `loadAdminStates` page through everything (1,000 at a time), `saveAdminStates(adminId, states)` upserts the admin's own rows, `unreadCount` is per admin, and `watchFeedback` also listens to `feedback_admin_state`. `setFeedbackStatus` was removed. A missing table shows `stateTableMissing`.
  - `src/components/AdminInbox.tsx`: `useAdminInbox()` (optimistic changes, reverted on error, live reload) and one shared Undo toast (`showInboxToast`, `undoInbox`, `UndoToast`). The toast lasts 5 s after a delete or archive and works across the list and a message.
- **Inbox (`src/app/inbox/index.tsx`):**
  - View chips Inbox / Starred / Archived / Deleted, with per-admin unread counts, then the filter chips and search.
  - **Select** adds checkboxes. Select all takes the current view and filter. Bulk actions: Mark read, Mark unread, Archive / Unarchive, Star / Unstar and Delete, or Restore in Deleted. Email / Share / PDF / CSV stay.
  - The **⋯ Inbox menu** has "Delete messages before a date" (YYYY-MM-DD; shows the count; optional "Only messages I’ve already read"; confirm) and Empty Deleted (confirm).
  - Deleted rows show "N days left".
- **Message page:** opening it marks it read for that admin (no toast). It has Mark read / unread, Star, Archive or Move to inbox, Delete or Restore, Reply, a private **Your note** with Save note, and Pass it along.
- **Tour, guide, chatbot:**
  - The sample inbox shows checkboxes (disabled).
  - The "City’s inbox" and "Reading feedback" steps use the shared-inbox wording.
  - The app guide, FAQ ("Does deleting a message in the Inbox delete it for everyone?", plus the admin and Inbox answers) and the chatbot context say "Every admin sees every message. Read, archive, star, notes and delete are just for you."
- **Tests:**
  - `supabase-rls.test.ts` (PGlite, real SQL) covers:
    - A reads, archives and deletes, and B still has all three unread;
    - B can't see, add, change or delete A's rows;
    - restore and empty-deleted change only A's rows, and nobody can delete the shared message;
    - an admin C created later sees every past message, unread;
    - a regular account gets no rows and can't insert, and a guest gets permission denied;
    - the migration re-runs.
  - `admin-inbox-state.test.tsx` covers the same per admin in the app (separate fake states for A, B and C), Select and Select all, bulk Delete with Undo, Restore from Deleted, delete-before-date with the read-only option and confirm, Empty Deleted, and non-admins.

### Reverting official versions with full warnings (December 2, 2026)

Adds to "Finalize data". No rankings logic changed.

- **SQL:** `supabase/migrations/20261205_official_switches.sql`. It is safe to run again (`docs/admin-setup.md` §1e).
  - `public.official_switches` records `switched_at`, `switched_by(_name)`, `from_version_id` / `from_label`, `to_version_id` / `to_label` and `is_revert_to_original`.
  - RLS: admins select; no direct writes for anyone.
  - `set_official_version()` now refuses the version that's already official and records the switch in the same transaction as the change, so either both happen or nothing changes.
  - Nothing is deleted: every version stays in `official_versions`.
- **UI (`src/components/OfficialAdmin.tsx`, Account → Official versions):**
  - "Revert everyone to the original FY26 rankings" at the top (red outline; off while the original is current or a tour runs), and "Make this the official version again" on each earlier version. The original row has no button of its own.
  - Both run the same four steps (`revertSteps`):
    1. Who is official now (label, date, who published) and what you switch to.
    2. The Finalize-style summary from current to target, made by `planSwitch` (downloads the target, ranks both, `officialSummary`). Continue waits for it.
    3. Every phone, installed app, website and /landing switch within a few minutes.
    4. Type `REVERT` exactly (no trimming).
  - Cancel is listed first on every step and gets focus on the web (`ConfirmDialog` focuses `data-dialog-default="cancel"`, testID `dialog-cancel`).
  - The latest switches show as `switchLine`: "Reverted to Original FY26 data by <name> on <date>" / "Made official again: <label> by …".
- **Toast:** `checkOfficial` shows `switchToastText` ("Rankings updated to: Original FY26 data") when the new current version is the original or older than the device's. `makeOfficial` (online only; "Nothing was changed: …" on failure) switches this device with the same toast.
- **Wording:** the Finalize data tour step ("…Admins can also switch everyone back to an earlier version or the original rankings, with the same warnings."), the app guide, a FAQ ("Can admins switch everyone back to the original rankings?"), the admins FAQ and the chatbot context.
- **Tests:**
  - `supabase-rls.test.ts` (real SQL):
    - revert to the original records who did it, and nothing is deleted;
    - FY2027 is made official again, then FY26 again;
    - the current version is refused;
    - users and guests can't switch or read the log, and nobody inserts into it.
  - `official-data.test.tsx`:
    - the four-step UI with Cancel on each step, REVERT typed exactly, the summary, the toast and the recorded line;
    - another device and /landing switch back;
    - FY2027 is made official again through the same steps, then FY26;
    - no controls for users or guests.

### Fix file format (December 2, 2026)

No data or ranking changes. Menu → Update data → Fix file format (`/fix-format`, admins only) and a "Fix file format" button on /landing (opens a sheet).

- **What it does (`src/services/formatFix.ts`, pure):** it takes a correct count or crash file whose layout differs and writes it in the accepted layout.
  - **Accepted layouts (`layouts`):**
    - counts: the City's FY26 export columns `LOCAL_ID … NEW COUNT`, sheet `FY<yy>` when the year is known, else `Sheet1`;
    - crashes: the crash export columns `Year … CauseCode`, sheet `Base_Data`.
  - **Reading (`readBook`):** CSV with `raw: true` (cells stay text), xlsx/xls with `cellDates: false, cellNF: true`. Header = first of the first 10 rows with 3+ text cells. Rows above it are titles (read only for the year). Every row after it up to the last non-empty one is kept, blanks included.
  - **Kind:** the importer's `detectSheet` first, else the better column match.
  - **Matching (`matchColumns`):** by name (exact 1, abbreviations like `street_nm` 0.9, a small typo 0.7), then by values for unclear headers (lat/lon ranges, "vpd" counts, accident numbers, dates, From/At, directions, Loc IDs; 80% of samples). Each source column is used once.
  - **Writing (`buildFormatted`):** copies cell objects as they are (type, value, number format), keeps row order and count, leaves a missing optional column empty, and puts extra columns at the end under their own names. Output is `<name>_formatted.xlsx`.
  - **Check (`checkFormatted`):** reads the new file back and compares every copied cell (type + exact value), the header, the row count and that there are no extra rows. `checkLine` gives "Checked: X rows × Y columns, 0 values changed."
- **Screen (`src/components/FixFormatTool.tsx`):**
  - Help text `formatHelp`, then "Choose a file" (.xlsx, .xls or .csv; `checkUpload`).
  - The file name and kind, with "This is traffic counts / police crash reports" to switch.
  - "Your column → Accepted column" rows with 3 samples, and a picker sheet listing each column with samples plus "Not in my file".
  - Missing required columns are shown in red ("Values are never made up").
  - The check, with the first 10 changed cells listed.
  - **Download fixed file** and **Use this file to re-rank** are off while a required column is missing or any value changed. Re-rank hands the file to `/import` through `src/services/pendingImport.ts`, read once on opening. On /landing it goes into `LandingUploadPanel` through the `incoming` prop.
- **Typo check (`src/services/formatClean.ts`; optional, suggestions only):** `suggestFixes` flags:
  - street words not on the City's street list with one clear close match ("Linsey St" → "Lindsey St"). The list comes from study roads, From/To and crash report streets (`cityStreets` in `src/app/fix-format.tsx`, `landingStreets` on /landing);
  - stray spaces;
  - inconsistent capitalization (the most common spelling wins);
  - impossible values: negative counts, coordinates outside Norman, dates outside the file's range, and a Year that disagrees with the crash date;
  - duplicate rows;
  - blanks in required columns.

  Each group can be approved (or "Approve all N"), skipped, or approved row by row. `applyFixes` writes a separate `<name>_cleaned.xlsx` with only the approved fixes and a "Change log" sheet (row, column, original value, new value, reason), plus a change-log CSV download. Row removals happen only when approved and are logged. The `_formatted` file and the original are never changed. Everything runs on the device.
- **Wording:** the Update data tour steps, the app guide (Update data), a FAQ ("What if my file’s columns are in a different order or named differently?") and the chatbot context.
- **Tests (`__tests__/fix-format.test.tsx`):** FY27-style counts (the FY26 rows) and 2027 crashes (Excel tool `Raw_Collisions` rows with new numbers) in six layouts each: shuffled columns, renamed headers (`street_nm`, `lat_dd`…), header on row 3, an extra column, CSV, and another sheet name. Each comes out in the accepted layout with 0 values changed and re-ranks exactly like the same data in the accepted layout. Also covered:
  - leading zeros ("0035"), blanks and row order;
  - a tampered cell is caught and named;
  - a missing required column stays empty and is listed;
  - the original bytes are untouched;
  - the typo check (suggest, approve, `_cleaned` + log, removal only when approved, the fixed file unchanged);
  - the screen (mapping, samples, check, download, hand-off, "Not in my file" turning download off).
- Checked in the browser at phone size with a CSV that has a title row, a stray space, a misspelled street, content-only lat/long and an extra column: mapping, "0 values changed", typo suggestions, the cleaned file and the hand-off to Review your update.

### Presentation tour trimmed; tour card below the iPhone status bar (December 2, 2026)

Supersedes the presentation tour list and "above when there's room" in "Tour placement rebuilt".

- **Presentation tour:** "How a score is calculated", "App color, font and text size", "Dark mode and colorblind colors" and the closing "Ask the chatbot" step are gone (the short and detailed tours keep theirs). The Chatbot appears once ("The Chatbot"), and the tour ends on the City admin tools (The City’s inbox, Open a report, Watch line, Finalize data) with Done. 19 steps for guests and regular accounts, 22 for admins; the step counter and the step list follow.
- **Top edge:** iPhone Safari in a tab reports no top inset but draws its status bar and blur over the page, so `screenEdges` keeps `iphoneStatusBar` (62px) clear there (`iphoneSafariTop`: iPhone user agent, not standalone, portrait). The installed app and other devices use the measured inset. The card's top is never above the top edge + 8px (`safeGap`).
- **Card side (`cardPlacement`, `targetTop`):** the item is scrolled to the middle of the free space, moved up only as far as needed for the card to fit under it. An item in the upper half gets the card below (arrow up), one in the lower half above (arrow down), else whichever side fits. An item near the top of a page that can't scroll stays put with the card below it.
- **Check after every placement (`placementProblems`, `replaceCard`):** if the card overlaps the whole item (its outline, not the cut highlight) or starts above the top edge + 8px, it's re-placed on the other side, using the 16px margins if needed; if it still can't fit, development builds log `Tour step "<target>": …` once (`warnPlacement` in `CoachTour`). Only an item taller than the screen minus the card (at Extra large text) still shows its top part with the highlight cut above the card.
- **Tab bar:** `screenEdges` checks every `aria-label="Main sections"` element and uses the visible one (it used to read a hidden copy, so on Home the card could run over the tab bar).
- **Smaller highlights so each fits beside the card:** Home's "The big picture" is the three number cards (not the ward chips and buttons), road pages' crash and reasons steps are the chart and the reason bars, the Update data step is the Add new data and Fix file format rows (Fix file format now sorts right after Add new data), Downloads is the first file, and the sample Inbox is the message rows.
- Tests: `__tests__/tour-placement.test.ts`, `tour-flow.test.ts`.

### /landing: light page with navy buttons (December 2, 2026)

Colors only, and only on /landing; layout, lists, Top X, uploads, Fix file format and exports are unchanged. The app's colors are unchanged (tested).

- **How:** `ThemeOverride` takes `landing: true` (set only by `src/app/landing.tsx`), and `useTheme` then passes the Navy theme through `landingTheme` (`src/theme/landing.ts`). Light: page `#F6F7FB`, white cards with a `#E3E6EF` edge (`cardBorder`, read by `cardStyle`), a white header with navy text and icons (QR and dark-mode buttons white with a navy edge), ink `#161A33`, muted `#4D5270`. Main buttons (Export Excel / CSV, Upload data, the CTA, selected ward, list, Top X and sort chips) are navy `#263577` with white bold text, pressed `#1A2558` (`primaryPressed`). Unselected chips and outline buttons are white with a navy edge and navy text (`outlineBorder`, `outlineFill`, `outlineText`, read by `Button`). The toast and the edits banner are white cards (the banner with a navy left edge). Dark mode keeps the app's dark navy page with navy `#3A4BA8` buttons, a `#9AA6EC` edge and white text. These extra tokens are undefined in `buildTheme`, so other screens look the same.
- **Browser colors:** /landing calls `syncWebChrome` itself (white theme color and status strip in light mode, navy behind the installed app's white clock); the root layout skips it on /landing and puts the app's colors back when you leave.
- Status pills and ↑/↓ rank changes keep their colors. `__tests__/landing-colors.test.ts` checks 4.5:1 text, white-on-navy buttons, darker pressed, 3:1 button edges and readable pills in light and dark, and that the app's Navy theme has none of the landing tokens.

### Presentation tour start screen on every app open (December 2, 2026)

Supersedes the first-visit-only Welcome push in the tab layout.

- **`/start` (`src/app/start.tsx`):** "Presentation tour", `presentationTourDescription` (`src/config/tours.ts`), a big **Start tour** (Presentation tour at step 1, `welcomeSeen` set) and a quieter **Go home** (Home, no tour). No other tour choices; Short, Detailed and Admin stay on Home's help button and Menu → Tours (`/welcome`).
- **When:** the tab layout pushes `/start` once `hydrated`, if `takeStartScreen()` (`src/services/launch.ts`) says so: the app was opened at its home address (`launchPath`, read when the bundle loads, before any navigation; "/" is also the manifest's `start_url`, so the installed app gets it), and it hasn't shown during this open (a module flag). Switching tabs, going back, returning from the background or entering the app from /landing don't show it again; a full reload or reopening the app does. /landing, /qr, shared road and ward links, /reset-password and any other direct link open where they point.
- **Order:** the tabs build under the loading screen, so the start screen is what the loading screen fades into. The install banner waits while `/start` is showing (`pathname === "/start"` in `InstallBanner`). Works offline and in light and dark mode (theme tokens only).
- The tour picker's Presentation description uses the same constant (the old one still listed scores and settings). Tests: `__tests__/start-screen.test.tsx`.

### Presentation tour shortened to 14 steps (December 2, 2026)

Supersedes the presentation tour lists above. The short, detailed and admin tours are unchanged.

- **Order (`presentationSteps`):** The big picture, Every segment by ward, The full map, Tap a segment, Search (right after, on the same page, so the map stays mounted), Rankings (target `ranks-wards`: the list and ward pickers together; "All 24 lists are here…", Ward 7 selected but not named), Add new data (admin), Restore original rankings (admin), Account, Send feedback to the City, The City’s inbox (sample), Watch line, Finalize data (real controls for admins, samples for everyone else), and The Chatbot last (its button says Done). 14 steps for admins, 12 for everyone else. Removed: the old Rankings and Ward 7 steps (merged), the road page steps (A road’s page, Lanes, Crashes by year, Police-recorded reasons, Share and Compare), Downloads and Open a report.
- **Search shows right away:** the 1.5 s wait came from the tour trying to scroll the map's fixed search bar below the top edge. `scrollIntoSpace` now returns whether the page really moved, and the tour shows the card at once when it can't scroll; it also skips the second settle wait when nothing scrolled, looks for the target 50 ms after the step starts (was 120) and settles after 3 checks (was 4). `ScreenTransition` skips its entrance while a tour runs. Search follows Tap a segment on the same page, so the map isn't mounted again; its setup only clears the selected road.
- `presentationTourDescription` (start screen and tour picker) and the app guide's Tours entry (also sent to the chatbot) describe the new order.

### No counts in tour text (December 2, 2026)

Supersedes the tour notes above that fill step text from the loaded data (`buildTourContext` numbers, "Steps can have … bodies built from `buildTourContext`", "tour text uses `TourContext`").

- Tour step text never shows counts or data values (ranked roads, over capacity, watch list, segments, crash totals, the #1 road, the watch line number), so it never goes out of date when new data is added. The numbers stay on the screens themselves. "The big picture" reads: "Home gives you the most important numbers at a glance: how many roads are ranked, how many are over capacity, and how many are on the watch list." The watch line steps say "the default" instead of 0.80.
- `TourContext` is still used for `setup` and `params` (the story road, the #1 road's page). The only digits left are fixed parts of the app: 24 lists, the top 10 and 20 filters, #1 and the City's original FY26 data.
- `__tests__/tour-numbers-follow-data.test.ts` checks that every tour reads the same whatever data and watch line are loaded, and lists the only digits allowed.

### Presentation tour: the full map behind the card (December 2, 2026)

- **Why it looked blank:** step 3 opened the map on the saved ward focus (Ward 1 at first, zoomed about 3×, other wards faded), under a dark 0.68 dim. On the live site the map also stayed hidden until the street tiles loaded (up to 1.2 s).
- **Set up a step early:** "Every segment, by ward" (step 2) sets no ward focus, no crash year and no selected road; `CoachTour` then builds the map screen in the background (`router.prefetch("/search")`, guarded) and starts Google's map script (`preloadBasemap` in `GoogleBasemap.tsx`; nothing without a key or offline). Step 3 sets the same again plus `mapReset`, so Back and a restarted tour land on all of Norman too.
- **What it shows:** steps 3–5 share one layers object (`presentationLayers`: Road segments and Ward boundaries on), so the map is never rebuilt between The full map, Tap a segment and Search. Step 3 also has `lowerCity: 0.18`: on phones (`homeOffset` on `RoadMap`) the map area reaches 36% below the screen, which moves its middle down so the whole city shows below the tour card; nothing is blank at the top. Desktop is unchanged.
- **Never blank:** during any tour the map shows its roads and wards (bundled) as soon as it's measured, without waiting for street tiles, and the "Map couldn't load" message is hidden. A map built while hidden keeps measuring itself until it has a real size, and its first view is placed again once it does.
- **Light dim:** map steps use `mapShade` (`rgba(24,12,20,0.28)`); other pages keep 0.68. Only the highlighted button gets the bright outline.
- A step's `setup` now runs again when a tour is started over (before, ending on step 3 and restarting skipped it).
- Tests: `__tests__/tour-map.test.ts`. Checked in the browser at 375×812 and 1440×900, offline, and after a reload straight into the tour; not on a real iPhone or the installed app.

### Direct links, data years and the offline chatbot (December 2, 2026)

- **Direct links and refreshes:** `src/app/section/[group].tsx` has `generateStaticParams` (every Menu group without an `href`: about, crashes, data, findings, help, how-it-works, settings, update), so each gets its own HTML file; `data/[topic].tsx` already had one. `inbox/[id].tsx` (admin message ids) can't be listed, so `public/_redirects` (`/*  /index.html  200`, copied into `dist/netlify`) sends any other path to the app, which shows the route or its own "Page not found". Netlify serves real files first (no `!`), so /landing, /qr, sw.js and icons are unaffected. Add `generateStaticParams` to any new `[param]` route. Test: `__tests__/static-routes.test.ts`.
- **Data years, named apart (`src/analysis/dataYears.ts`):** traffic counts are fiscal count years, crashes are calendar dates, so they're always written "Traffic counts FY19–FY26 · Crashes 2016–Aug 2026" (`dataYearsText`, `countYearsText`, `crashRangeText`; from the count years in the rankings and the loaded crash records). `rankingYearsLabel(files)` returns it (banner "Current rankings · …", export headers, Update data, the import note); `DataYearsLine` (`src/components/DataYears.tsx`) shows it on How it works and the score page; Glossary `{countYears}`/`{crashYears}` and FAQ placeholders fill from the loaded data; the AI context has a "DATA YEARS" line; a FAQ answers why the two differ. Test: `__tests__/data-years.test.ts`.
- **Offline chatbot:** `askChat({ offline })` skips the AI request when the app's `online` flag or `navigator.onLine` is false, and falls back to the built-in answers on any failure. The chat shows `fallbackNote` ("Offline: answering from the app’s data." / "AI unavailable: answering from the app’s data."). New built-in answers: "#1 in Ward N" with no list named gives #1 on all three lists; two roads compared by name ("Why does Robinson St rank above Main St?") list each road's ranked segments with ranks and scores and say whose best segment ranks higher and why (`compareRoads`); "What's on the watch list?" lists the roads; "How many crashes on <road>?" lists each segment's count. Test: `__tests__/offline-chat.test.ts` (each question offline and with the AI failing).

### Start screen main button (December 2, 2026)

"Start tour" on `/start` is `Button solid`: the screen's one main action, a solid dark shade of the app color (`solidButton`: the header color on dark headers, the deep shade on light ones, navy `#263577` for Navy) with white bold 16px text (`onSolidButton`). Dark mode keeps the light accent fill with dark text, which stands out on the dark page. "Go home" stays the smaller borderless text button under it. `__tests__/start-screen.test.tsx` checks 4.5:1 text and 3:1 against the page in every app color.

### Landing page to app and back (December 2, 2026)

- **Explore in the Norman Flow app** (`openApp` in `src/app/landing.tsx`) calls `requestStartScreen()` (`src/services/launch.ts`) and `router.push("/")`, so the tab layout shows the Presentation tour start screen like the app's main link does, still once per app open (`startShown`); a second Explore in the same open goes straight Home. Other links from /landing are unchanged.
- **Back to /landing:** the push keeps /landing in the history (and mounted under the app), so the browser's Back returns to it as it was. In the app: "Back to the landing page" (small link under Go home on /start, `testID="start-landing"`) and Menu → About → **Landing page (simple lists)** (the way back in the home-screen app); both `router.push("/landing")`. The About group summary is "Team • Version • Landing page"; the app guide has a `landing` entry.
- /landing keeps its ward and Show top choice in `sessionStorage` (`nf-landing-view`, cleared when the tab or app closes; its edits are still never stored). Its tab title is set only while it's on screen (`useFocusEffect`), and the root layout puts "Norman Flow" back when leaving /landing or /qr.
- Tests: `__tests__/start-screen.test.tsx`.

### Start screen on every open, clearer tour buttons, finalized data as the new base (December 2, 2026)

Supersedes "Presentation tour start screen on every app open" where it says returning from the background or Back/Forward don't show it, and the Official versions buttons in "Reverting official versions with full warnings".

- **Start screen (`src/services/launch.ts`, `src/components/StartScreenGate.tsx`):** `/start` shows on every app open: a new tab, reopening the home-screen app, a reload of any app page (Home, Map, Rankings, Menu, About pages…), and coming back with Back/Forward from another site (`watchReopen` listens for `pageshow` with `persisted`, from the back-forward cache, and starts a new open at that page). Never when switching tabs or pages inside the app. Direct links open where they point (`directLinks`: /landing, /qr, /road, /compare, /reset-password, /start, /welcome, /tour-admin), except /landing's Explore button (`requestStartScreen`). `StartScreenGate` (root layout, not on /landing or /qr) pushes `/start` once the store is hydrated and navigation is ready; the tab layout no longer does it.
- **Tour buttons (`CoachTour`):** Next/Done is `Button solid` (the start screen's Start tour style: dark app color, white bold text); Back and Pause are white (`c.surface`) with a thin `c.muted` border; Finish tour is plain text; the "Step X of N" pill is `solidButton` with `onSolidButton` text and chevrons. `__tests__/tour-buttons.test.ts` checks 4.5:1 text, 3:1 borders and the main button against the card in every app color, light and dark.
- **Finalized data is the base:** Restore goes back to the latest official version (the files with `source: "official"` are kept by `restoreOfficial`), and is named for it: `restoreLabel(files)` / `useRestoreLabel()` → "Restore official rankings (FY27)" (`officialYear`, `versionYear`, `labelCountYears` in `src/services/dataset.ts`; "FY26" before anything is finalized). Dialog wording comes from `restoreText(year)` (`dialogs.restoreOriginal` is the FY26 text). `differsFromOriginal` only counts personal uploads, so on the official version Restore says "You’re already on the official FY27 rankings." The dataset banner's action reads "Show official".
- **Official year selector (Account → Admin → Official versions, admins only):** a dropdown (`testID official-year`, sheet of `official-year-<id>` radios) listing every finalized version newest first, the original last, named by `versionName` ("FY27", "FY26 (original)"), then "Make <year> official for everyone". The same four warnings; the word is `switchWord(to, current)`: REVERT going back (the original or an earlier publish), CONFIRM going forward. The version list keeps who/when, no per-row buttons; the switch log is unchanged. Nothing is deleted. Regular users and guests never see it.
- Wording: FAQ, Glossary, app guide, chatbot context and tour steps ("Restore official rankings", the finalize step's year picker). Tests: `start-screen.test.tsx`, `tour-buttons.test.ts`, `official-data.test.tsx` (selector REVERT/CONFIRM round trip, Restore returning to FY27, `versionName`/`switchWord`).

### /landing: red "Revert to original data" beside Upload data (December 2, 2026)

- `LandingUploadPanel` takes `trailing`, drawn in the Upload data row; /landing passes a solid red `Button danger` "Revert to original data" (`revertLabel`, RotateCcw icon). Always shown; disabled (faded) with the note "You’re viewing the original data" (`originalNote`, `testID landing-original-note`) until an edit or upload is on. On phones it wraps under Upload data; on wider screens it's in the same row.
- It opens the existing "Reset to City data?" confirm (Cancel / Reset), which clears edits and uploads (`pushEdit(edits, {})`, so Undo still works), keeps the ward and Top X, and shows "Back to the City’s data." The lists go back to the current official data (or the bundled lists before any finalize).
- The changes banner and the Try your own numbers panel use the same "Revert to original data" label. Upload data is unchanged. Tests: `landing-page-upload.test.tsx`, `landing.test.tsx`.

### Presentation tour: the City's inbox is admins only (December 3, 2026)

Supersedes "The City’s inbox … always use the sample screen" for non-admins and the 14 / 12 step counts above.

- "The City’s inbox" step has `needs: "admin"`: admins see it (still the sample inbox, since a real inbox shows real names and emails); guests and regular accounts skip it. The presentation tour is 14 steps for admins and 11 for everyone else. Step numbers come from `tourStepsFor`, so there are no gaps.
- No tour shows a sample inbox or sample report to non-admins. `/tour-admin` only renders during a tour, and its `inbox` and `report` views (`adminViews`) only for admins; anyone else is sent to the Menu.
- The real Inbox (`/inbox`, `/inbox/<id>`) stays behind `AdminOnly`, which now says "Admins only. This page is for City of Norman admins." with **Go to Menu**, and loads nothing. The database's `is_admin()` checks are unchanged. Tests: `tour-flow.test.ts`, `admin-inbox-state.test.tsx`, `feedback-inbox.test.tsx`.

### Count years listed, admin Menu search (December 3, 2026)

Supersedes every "FY19–FY26" for traffic counts above.

- **Count years are listed, never a range** (they aren't consecutive): `countYearsText` gives "FY19, FY21, FY23, FY25, FY26" from the loaded count years (FY27 appears once loaded), and `countYearsLong` gives "5 count years: FY19, …" where there's room (How it works' `DataYearsLine`: "Traffic counts, 5 count years: … · Crashes 2016–Aug 2026"). Crashes stay a range ("2016–Aug 2026"). This flows into the landing header, the dataset banner (Explore Norman, Rankings, Home), Update data, exports and PDFs (`rankingYearsLabel`), the Glossary and FAQ placeholders, the Finalize/switch summaries ("Years included: …"), and the AI context (told never to write a count-year range). `__tests__/data-years.test.ts` fails on any "FYxx–FYyy" in `src/` or `proxy/src`.
- **Admin Menu search:** for admins, search-only entries (`section: "Admin"`) find Finalize data and Official versions (final, finalise, official, publish, revert, restore, base data, year selector → `/account`), the Inbox (inbox, feedback, reports, messages → `/inbox`) and Watch line (watch line, threshold, 0.80 → `/section/settings`). Partial words match ("final", "offic", "inbo"); a title that starts with the word ranks first (`searchMenu`).
- **Everyone else:** those entries don't exist for them. When a search finds nothing and looks like an admin tool (`isAdminWord` in `src/services/menuSearch.ts`), the Menu says "That’s for City admin accounts." (`adminOnlyNote`) instead of "Nothing in the menu matches". The no-results hint now suggests “data”, “map” or “ward” (the team video isn't added yet, so "video" found nothing). Tests: `menu-redesign.test.tsx`.

### Presentation tour: every admin tool for everyone, as samples (December 3, 2026)

Supersedes "Presentation tour: the City's inbox is admins only" and the step counts above.

- **Same steps for everyone (16):** The big picture, Every segment by ward, The full map, Tap a segment, Search, Rankings, Add new data (with Fix file format), What happens when you import, Restore official rankings, Account, Send feedback, The City’s inbox, Open a report, Watch line, Finalize data, The Chatbot. Admins get the real Update data, Restore, Watch line and Finalize data controls (only pointed at, never run); guests and regular accounts get read-only twins (`needs: "notAdmin"`). The import preview, the Inbox and a report are samples for everyone (a real preview needs a real import; a real inbox shows real names and emails).
- **Samples (`src/app/tour-admin.tsx`, views `update`, `preview`, `restore`, `inbox`, `report`, `watch`, `finalize`):** labeled "Sample", made-up data only (three sample reports with fake senders, sample locations and placeholder photos), every button disabled, nothing loaded from or sent to the server, nothing saved. The page renders only while the Presentation tour is running (`tour.mode === "presentation"`); opened by URL, after the tour ends, during another tour, or after Pause (which clears `tour`), it goes to the Menu.
- **Outside the tour nothing changed:** Menu rows, Menu search and direct links show admin tools only to admins; `/inbox` says "Admins only" for everyone else; the server's `is_admin()` checks are unchanged.
- Start screen and tour picker description mention the sample screens. Tests: `tour-flow.test.ts` (same titles and count for guest, user and admin; samples only in the presentation tour; no real admin routes for non-admins; the page's gate and no server calls), `report-share.test.tsx` (every sample button disabled).

### Official changes: a 10-minute wait and a reason (December 3, 2026)

- **SQL:** `supabase/migrations/20261206_official_cooldown.sql` (safe to run twice; `docs/admin-setup.md` §1f). Adds `reason` to `official_versions` and `official_switches`; `official_check_cooldown()` (behind `pg_advisory_xact_lock`, not callable directly) refuses any finalize or switch within 10 minutes of the last one (the bundled original doesn't count) with `cooldown:<name>|<UTC time>|<minutes left>`; `official_clean_reason` needs 3–200 characters. `publish_official_version(…, p_reason)` and `set_official_version(p_id, p_reason)` replace the old signatures, which are dropped.
- **App (`src/services/officialData.ts`):** `finalizeData(plan, reason)` and `makeOfficial(id, reason)` require a reason (`reasonOk`); `rpcWithReason` falls back to the old functions until the SQL is run. `cooldownText` turns the server's refusal into "The official rankings were just changed by … at …. You can change them again in X minutes."; `activeCooldown(versions, switches)` works out the same from the history.
- **UI (`OfficialAdmin.tsx`):** a "Reason (shown in Official versions)" box on the last Finalize step (with FINALIZE) and the last switch step (with REVERT/CONFIRM); the button stays off until both are filled. While the wait is on, the note shows (`official-cooldown`, rechecked every 30 s) and Finalize and the year switch are off. Version rows show "Reason: “…”"; `switchLine` adds the switch's reason.
- Tests: the "10-minute wait and a reason" checks in `__tests__/support/rls-checks.mjs` (real SQL) and `__tests__/official-data.test.tsx` (the mock server enforces the same wait and reason).

### Detailed tour: every page and button, in sections (December 3, 2026)

Supersedes the detailed tour lists in the earlier tour notes ("no admin steps", the old order).

- **Sections (`tourSections` in `src/config/tours.ts`):** Home, Map, Rankings, Road page, Search & Chatbot, Data & Updates, Settings & Account, Feedback, Admin tools, Help & About. Each step has `section`; the step list (tap "Step N of M") shows each section as a heading that jumps to its first step (`tour-section-<name>`), and the card's small line reads "Detailed tour · <section>". Screens stay together within a section; a later section may come back to a screen (`tour-flow.test.ts` checks this per section and per guest / account / admin).
- **Coverage (`covers`):** each step lists the Menu item keys (MenuScreen `key:`), Menu groups (`group:<id>`) and extra pages it explains. `__tests__/detailed-tour-coverage.test.ts` fails if a page in `src/app`, a Menu item or a Menu group has no step (route or `covers`). Pages left out on purpose are listed there with a reason (layouts, `+html`, `+not-found`, `/tour-admin`, `/reset-password`, `/qr`). When you add a page or Menu row, add a step or a `covers` entry.
- **Admin tools:** `both()` gives admins the real screen and everyone else a read-only Sample twin (`needs: "notAdmin"`). New sample views in `src/app/tour-admin.tsx`: `fixformat` (`demo-fix-format`), `manage` (`demo-manage`: Data files, What changed, Analysis settings, Compare versions; `demo-saved`), `tools` (`demo-tools`: Excel, Colab, Downloads; `demo-review`: Analysis review, Timeline). The report sample is for everyone (a real message has a real person's details). `/tour-admin` now renders while the Presentation **or Detailed** tour runs, otherwise it goes to the Menu.
- **New highlights:** `menu-search`, `menu-group-list` (any Menu group page's list), `update-tools` (Update data rows after Add new data / Fix file format), `settings-more` (For you, Reset appearance), `fix-format-tool`, `reports-list`, `team-page`. `/compare` opens with the story road beside the citywide #1 (`compareRoads`).
- **No data changes:** steps only navigate and set view state (`selected`, `ward`, `rankCitywide`, `mapReset`, `mapScopeWard`, `mapCrashYear`; tested). Finalize data is disabled while any tour runs.
- 85 steps for guests, 87 signed in, 91 for admins (the step counter follows `tourStepsFor`).

### Chatbot: "Was AI used?" answer and a pinned header (December 3, 2026)

- **AI-use answer:** `aiUseAnswer` / `aiUseQuestion` in `src/config/teamKnowledge.ts`. The answer is exactly "Yes, AI was used to help debug the app and to suggest changes to the design to make it more user-friendly." Don't add detail and never say no AI was used. It matches AI, A.I., ChatGPT, Claude, Gemini, artificial intelligence and "built with AI" when the question is about making or building the app ("did you use AI?", "did Claude build this?"). Questions about the chatbot's own AI or the rankings ("Does the chatbot use AI?") go to their own answers. `aiUseFaq` is first in `faqs`, hidden from suggestions, and checked before the team answer in `answerQuestion`. The AI context (`teamContext`, "AI USE") and the proxy's `SYSTEM_RULES` give the same sentence (redeploy the Worker). Tests: `__tests__/chat-ai-use.test.ts`.
- **Pinned Chatbot header (supersedes "the Chatbot header … scroll with their page" in "Scrolling headers, no pinned top"):** the header (icon, Chatbot, subtitle, ? and account buttons, Questions / Chats / New chat) is drawn above the messages' ScrollView instead of inside it. It stays at the top and only the messages scroll. On phones `HeaderBand` starts with the `safeTop()` spacer, so the title sits below the status bar or notch. No `position: fixed/sticky` is involved (`full-bleed-header.test.ts`).

### Ward ranks per ward, citywide for reference (December 3, 2026)

No numbers or rankings changed.

- **One wording everywhere (`src/analysis/rankLines.ts`, pure):** one line per ward the segment is in, using that ward's own three lists: "Ward 4: V/C #1 · Collisions #4 · Combined #3"; a list the segment isn't on reads "not ranked" ("Combined not ranked"). Then "Citywide (for reference): V/C #1 · Collisions #5 · Combined #2". `segmentRankLines(results, segment, { withTies })` builds both; `wardRankLine`, `citywideRankLine`, `rankParts`, `ranksIn`.
- **Map segment card (`SegmentCard`):** the ward lines (13px medium), then the citywide line in smaller gray text (11px muted). Replaces "Ward N: Combined #…" and "Across all wards: …".
- **Road page (`src/app/road.tsx`, Ranks):** the same lines (15px bold) with ties marked "(tie)", then the citywide line (12px muted). Replaces the ranks table.
- **Chatbot:** the built-in segment answer (`segmentRankSummary`) gives the ward lines (plus "(score V/C rank + collision rank = score)") and the citywide line. The AI context (`segmentRanksRule` in `chatContext.ts`) and the proxy's `SYSTEM_RULES` ask for the same lines (redeploy the Worker).
- **Excel export:** All segments has "Ward ranks" (the ward lines, one per line in the cell) and "Citywide (for reference)" ("V/C #… · Collisions #… · Combined #…"); unranked segments read "Not ranked".
- Tests: `__tests__/rank-lines.test.tsx`.

### Rankings: Ward dropdown first (December 3, 2026)

Supersedes "row 1 is the Ranking and Ward dropdowns" in the earlier Rankings notes.

- The Rankings toolbar is Ward (left) then the list (right), as in the Excel tool; the list sheet is ordered V/C ratio, Collisions, Combined (`kinds` in `src/config/rankingOptions.ts`; the default list is still Collisions). The summary line reads "Ward 7 · Combined · 5 ranked". The tour target `ranks-wards` still wraps both dropdowns.
- Ward first everywhere the two appear together: /landing and the map's Filters already were; the Rankings PDF file name is `Norman-Flow-Ward-7-Combined.pdf`; tour text and the app guide say ward, then list.

### Import reports and the split Add new data tour step (December 3, 2026)

No rankings logic changed; the report is built from the same matching that re-ranks.

- **What a report is (`src/analysis/importReport.ts`, pure):** for each raw traffic count or crash file, `used` (each row with the segment it went to; counts also the volume used) and `skipped` tables grouped by reason, every row with "Row in your file" plus key columns (counts: Loc ID, road, from, to, volume, lat/long; crashes: accident number, date, street, cross street, At/From, distance, direction, lat/long). Count reasons: not matched to a segment, collector road, typo or no number, only one direction counted, State Highway 9, duplicate count (a higher count for the same segment kept; names the row kept), no road name. Crash reasons: duplicates skipped (names the row kept), parking lot / private property, outside Norman, missing or invalid location, not on a study segment, already loaded, no accident number. Every non-blank data row appears exactly once (rows used on two segments are listed per segment).
- **Built by:** `applyCounts` / `applyCrashes` (`report.detail`, `src/analysis/rawUpdate.ts`); `placeCrashes` now also returns `dropped` (duplicate row → row kept).
- **Row numbers are the file's rows:** `detectRawUpload` reads sheets with `blankrows: true` and the sheet's starting row (`!ref`), and `detectSheet(rows, sheet, file, firstRow)` numbers rows before skipping blanks. (Before, blank rows shifted the numbers.) `DatasetFile.raw.sheet` is the sheet name.
- **Storage:** `supabase/migrations/20261207_import_reports.sql` (`public.import_reports`, admins only via `is_admin()`, select/insert/delete, no update; a trigger sets `created_by`, `created_by_name` and `created_at`). `src/services/importReports.ts`: `setDrafts` (the import preview), `saveImportReports` (on Confirm), `listImportReports`, `loadImportReport`. If the server doesn't take a report (signed out, offline, SQL not run) it stays in memory on that device for the visit and the list says so (`saveError`). Reports are never saved on the device (they can hold every row of a large file).
- **Where:** Menu → Update data → **Import reports** (`/import-reports`, newest first) → `/import-report?id=<id>` (`ImportReportView`); "See full report" on each raw file's import preview (`?id=preview:<file name>`, before Confirm) and on What changed (`lastImportReports`, saved; cleared by any other change). Download Excel (Summary, Used, then one sheet per reason, sheet names cut to Excel's 31 characters) and Download CSV (one file, a Reason column first, BOM, formula guard). `AdminOnly` on both pages.
- **Tours:** the Presentation tour's Add new data step is now two: "Add new data" (highlights only the Add new data & re-rank row, `menu-update`) and "Fix file format" (only its row, `update-fixformat`; samples `demo-update` and `demo-fixformat-row`), then "What happens when you import", whose sample card adds the cleaning lines (duplicates, parking-lot crashes, outside Norman, not matched) and a disabled See full report. 17 steps for everyone. The Detailed tour's Data & Updates section adds "Import reports" (real list for admins; the read-only sample report `/tour-admin?view=importreport`, target `demo-import-report`, from `src/config/sampleImportReport.ts`, for everyone else).
- Tests: `__tests__/import-report.test.ts` (FY27-style files with a title row and blank rows: row numbers match the file, every row once, used volumes = the ranking's, duplicates name the row kept, each crash reason, Excel sheets and CSV), `import-report-pages.test.tsx`, and the "import reports" checks in `__tests__/support/rls-checks.mjs`.

### Excel tool: Data Report and File Format Guide (December 3, 2026)

No ranking changes.

- `assets/data/downloads/Norman_Flow_Macro_Enabled.xlsm` is the team's new workbook, byte for byte (6,682,014 bytes; `excelToolFile.updated` 2026-12-03). It adds two visible sheets, **Data Report** (what the last Update Rankings used and left out, and why; COUNTIF formulas on the hidden Traffic Counts columns O/P and Collision Assignments column L) and **File Format Guide** (accepted column names, examples, renamed columns, why a row isn't used), plus Start Here links in B32 and B33. Same macros, buttons, formulas and rankings.
- The import only needs Segments and the three ranking sheets (`isExcelToolWorkbook`); any other sheets are allowed and ignored. Tests: `excel-tool-file.test.ts` (sheets, links, formulas, the notebook's copy) and `excel-tool-import.test.ts` (the new file is recognized; a calculated workbook with the two sheets imports exactly as before).
- **Colab notebook:** `build_verified.py` (in `Norman_Flow_Rankings_Tool_clean.ipynb`) writes both sheets and the two Start Here links from `GUIDE_SHEETS`, a JSON literal (valid Python) copied from the workbook's XML: every cell's text or formula, style, merges, column widths, row heights, links, tab color and no gridlines. If the team changes those sheets, regenerate `GUIDE_SHEETS` from the new workbook. The notebook's Traffic Counts and Collision Assignments use the same columns, so the formulas work there. Its workbook has no Settings sheet, so the File Format Guide's "Open Settings" link has nowhere to go in the notebook's file.
- Described in `excelToolSheets`, `excelToolFeatures`/`excelToolAbout` (also sent to the chatbot), Downloads, the app guide and the download's how-to.

### Presentation tour: no "Open a report" step (December 3, 2026)

Supersedes the step counts above. "Open a report" (`/tour-admin?view=report`, target `demo-report`) left the Presentation tour; "The City’s inbox" is followed by "Watch line" for everyone (the real Settings → Admin control for admins, the sample for everyone else). The Presentation tour is 16 steps for guests, regular accounts and admins. The Detailed tour keeps "Open a report", and the sample report screen is unchanged. Tests: `tour-flow.test.ts`, `report-share.test.tsx`.

### /landing: one "Explore in the Norman Flow app →" (December 3, 2026)

The header's top call to action (`landing-cta-top`, with "See the map, road details and more." and "Sign in there to save versions across devices.") is gone; the header ends with the title and data years line. The bottom one (`landing-cta-bottom`) is unchanged: same text and look, opens the start screen, and asks first when there are unsaved changes. Tests: `landing.test.tsx`.

### /landing: sort chips on desktop too (December 3, 2026)

`SortChips` (in `src/app/landing.tsx`) is the one sort chip row for both layouts: on phones above the rows (testIDs `sort-${kind}-${col}`), on desktop above each table (`sort-desktop-${kind}-${col}`), with the clickable column headers kept (`sort-${kind}-${col}`). Chips and headers share one sort state, so the active chip and the header arrow always match. Same chips, labels, order, colors, ↑/↓ and accessibility labels as before; every column but the road segment. Hidden when printing (`noPrint`, now on phones too). As before, sorting is off in "All 3 lists". Test: `landing.test.tsx` ("desktop: sort chips…").

### Tour steps 11 and 12 always highlight something (December 3, 2026)

- **Account (Presentation step 11, `menu-account`):** the Account row in the Menu list when sign-in is available. When it isn't (not set up, or the health check hasn't answered yet), the Menu now shows a plain "Using as a guest" line (`menu-guest-line`, not a link) where "Signed in as… / Sign in" would be, and the target is attached to it. Exactly one view carries the target at a time.
- **Send feedback (step 12, `menu-feedback`):** the "Send feedback to the City" row is always in the Menu list now (it used to be hidden without sign-in); the feedback page already says when sending isn't set up and turns Send off.
- **Late highlights:** `onTourTargetChange` (`src/components/tourTargets.ts`) is called whenever a target's view mounts or unmounts. `CoachTour` listens, and when the current step's target gets a different view (the page finished loading, or the Menu swapped the guest line for the Account row) it measures and places again, even after the ~2 s search gave up. The highlight ring has `testID="tour-highlight"`. Tests that mock `tourTargets` must include `onTourTargetChange`.
- Checked in the browser at 375×812 and 1280×800, as a guest and as an admin (store only), with sign-in available and not, and with sign-in becoming available mid-step: the item is fully on screen inside the ring, and the card sits beside it without covering it. Test: `__tests__/tour-account-step.test.tsx`.

### Capacity tools and Combined weighting (December 4, 2026)

Personal what-ifs on top of the official rankings; the bundled ranks don't change at the defaults. None of this is in the Presentation tour.

- **Combined weighting (`src/analysis/rankings.ts`, `weighting.ts`):** Score = V/C weight × V/C rank + Collisions weight × collision rank, weights add to 100%. Ranked on integer points (`w × vcRank + (100 − w) × collisionRank`), score = points ÷ 50, so 50/50 is exactly the plain sum (all 8 wards and citywide tested). Lowest first, same ties. `settings.combinedWeight` (default 50); `reweight(results, w)` re-ranks only the Combined lists (no pipeline rerun), so the slider is live. Always rank citywide with `cityLists(results)`, never `rankSegments(results.segments)`, so the weighting applies there too. `Results.dataOfficial` is the data's own official status; `official` = that and weight 50. Finalize data always uses 50/50. Scores show one decimal when not 50/50 (`scoreText`).
- **Control (`CombinedWeighting` in `src/components/CapacityTools.tsx`):** slider (5% steps), − / +, number box, quick buttons Official 50 / 50, 70 / 30 V/C, 30 / 70 Collisions. On Rankings above the Combined list (only on Combined), Menu → Data, and next to the Combined list on /landing (`control` prop: the landing page's own state, never saved). `WhatIfBanners` shows "Custom weighting: … – not the official rankings" with Back to official 50/50 (Home, map, Rankings, road pages, landing). Rankings arrows compare against the 50/50 ranks.
- **Capacity level:** `settings.capacityLevel` "e" (LOS E – road is full (official), default) or "c" (LOS C – traffic flows comfortably). `applyCapacityTools` (`src/analysis/roadChanges.ts`) scales each segment's capacity by its row's c/e; the 3-lane City row has no LOS C value and keeps LOS E (`noLosC`, noted). Banner "Showing LOS C capacities – not the official rankings".
- **Road changes:** `settings.roadChanges` (personal, saved, synced in saved versions) and `settings.officialRoadChanges` (from Supabase; personal wins per segment). `Change road type` (road page, Rankings row menu, map card) opens `RoadChangeSheet` (root layout): ACOG type (one-way takes lanes), current and new capacity and V/C, optional reason and start/end dates. Lane overrides are migrated into road changes (`migrateLaneOverrides`, reason "Moved from a lane override") in the pipeline and the store merge; the old lane override UI is gone. `rankingVersion` is 4.
- **Road changes page (`src/app/road-changes.tsx`, Menu → Data; admins also under Update data):** each change with old → new type, capacity, V/C and rank change per ward (`wardRankChanges`, `src/analysis/roadChangeEffects.ts`), reason, dates, Edit, Undo, Before vs after (`/compare?a=id&b=id&mode=change`, `BeforeAfter`), Undo all; "Construction ended – change back?" after an end date (never automatic). Tags (`ChangeTag`): Changed, Construction (cone, when a reason or dates are set) or Official road change, with the original type, on Rankings rows, the map card, road pages, landing rows and exports. Map layer `changes` ("Road changes", `roadChangeLine`).
- **Official road changes:** `supabase/migrations/20261208_official_road_changes.sql` (everyone reads; admins publish/remove only through `publish_road_change` / `remove_official_road_change`, reason required, same 10-minute wait as Finalize data, history kept; replaces `official_last_change()`, so rerun it after 20261206 if that's rerun). `src/services/officialRoadChanges.ts` loads and watches them; the page's Make official… runs two warnings and a final step with a reason and FINALIZE.
- **Saved, shared, exported:** all three are in `settings` (saved versions), road links add `&w=`/`&los=c` (`whatIfParams`), Rankings reads `?w=`. Excel Run info lists weighting, capacity level and road changes, the dataset header adds the what-if line, ward sheets get a Road change column; the PDF prints the weighting; landing exports note weighting and LOS C.
- **Chatbot:** FAQ entries (LOS C vs LOS E, construction, weighting) and live answers in `src/analysis/chatWhatIf.ts` (which roads have changes, a road's V/C at LOS C, a road's Combined rank at another weighting), checked before other intents. The AI context has a "WHAT-IFS IN USE" line and a rule never to suggest building, narrowing, widening or closing roads; the proxy's `SYSTEM_RULES` mirrors it (redeploy the Worker). Glossary: LOS C, Capacity level, Road change, Combined weighting. App guide entries `capacity-level`, `road-changes`, `weighting`. Detailed tour: Combined weighting (Rankings), Change road type (road page), Road changes (Data & Updates).
- Tests: `__tests__/combined-weighting.test.ts`, `capacity-tools.test.ts`, `capacity-chat.test.ts`, and the "official road changes" checks in `__tests__/support/rls-checks.mjs`.
- **Phone check fixes (December 4, 2026):** Capacity level also sits on Rankings above the V/C and Combined lists. On phones the Combined breakdown ("V/C #4 + crashes #3") is under the length line in the row's left column, so it never runs into the status pill or the ↑/↓ chip; desktop keeps it in the Score column. With a custom weighting the ↑/↓ chips compare with the official 50/50, say so in their label and don't open What changed (the "Changes since the last update" line hides). Road changes is the front map layer (`defaultMapLayerOrder` starts with `changes`) so a changed road shows over the ranking colors. Landing Combined scores use `scoreText` with the weighting.
- **Service worker v7 (December 4, 2026):** `public/sw.js` `VERSION` is `v7`, so installed copies drop caches from before the new Excel tool workbook.

### Bug check fixes (December 4, 2026)

- **Street search:** a misspelled street type or direction ("stret", "avenu") counts as optional, like a missing one (`misspelledMinor` in `src/services/fuzzy.ts`), so "linsey stret" suggests Lindsey St.
- **Chatbot:** the Glossary is under Menu → How it works (chat answers, AI context and proxy rules said Data). The proxy tries `gemini-2.5-flash` straight away when the main model answers 404 (not found), and never passes raw or cut-off JSON on: a complete `"answer"` field is kept, otherwise it answers 502 so the app uses its built-in answers. The app does the same check itself (`readAnswer` in `src/services/aiChat.ts`), so a reply like `{"answer": "…` never shows in the chat even from an older Worker. Redeploy the Worker for the proxy part.
- **Tab bar in phone browser tabs (`browserTabHeight`, `src/services/appHeight.ts`):** Chrome on Android (and other phone browsers) size `height: 100%` as if the address bar were hidden, so the tab bar sat behind the address bar and scrolling the page moved it. `fitInstalledAppHeight` now also shrinks html, body and #root to `innerHeight` in a browser tab when the page's rendered height (`getBoundingClientRect`, not `clientHeight`, which reports the viewport) is taller, and scrolls the page back to the top. Rechecked on resize and rotation; a page that already fits is untouched. Still no `100vh`/`100dvh` (short in the installed iPhone app). Not checked on a real Android phone or iPhone.
- **The page never scrolls (`lockPageScroll`, `src/services/webApp.web.ts`):** body is pinned to the screen (`position: fixed`, inset 0, `overflow: hidden`, html `overflow: hidden`), set from code because webApp.css may only have the status bar strip fixed. Only scroll views inside a screen scroll, so a drag can't slide the tab bar or the top buttons away (iPhone let the whole page move, e.g. on the Chatbot). A page scroll is put back to the top, except while a text box has focus (iPhone may move the page to show it above the keyboard); it's reset when focus leaves.
- **Map screen (`screenLock`, `src/app/search.tsx`):** `overflow: hidden` (the zoomed map's drawing made the screen 4px taller) and, on the web, `touch-action: none`, so a drag that starts on the search bar or a map button never pans anything. Lists inside it (search results, panels) are their own scrollers and still scroll.
- **Menu header pinned on phones (`MenuScreen`):** the navy header (title, ? and account buttons) and the "Search the menu" box sit above the scroll view, like the Chatbot; only the tiles and the Menu list below scroll. Group pages (`/section/...`) and desktop are unchanged.

### Cleaning choices on the import preview (December 4, 2026)

Default results are unchanged; App only (the Excel tool and the Colab notebook are untouched).

- **What a change is (`src/analysis/cleaning.ts`, pure):** every row an import cleans or can't use, as a `CleanChange` (kind, row in the file, record, original value, what the app did, why). Crash kinds: duplicate crashes removed, already loaded, parking-lot crashes, no accident number, street names standardized (written differently from the City's road name), and three that can't be undone into something usable (no usable location, outside Norman, not near a study road). Count kinds: street names standardized, one-direction counts, plus fixed ones (blank counts, lower counts, collector roads, State Highway 9, not matched, no road name). `cleanKinds` holds each kind's summary line, `keepNote` (shown next to Keep original) or `fixed` text ("Can’t be placed – no location").
- **Choices:** `CleanChoices` = `{ kinds, rows }` ("keep" per kind, "keep"/"accept" per change id `<kind>:<row>`); `{}` = accept everything (the team's rules). `chooseKind`, `chooseRow`, `keepAllOriginal`, `keeps`, `keeper`. `applyCounts(…, clean)` / `applyCrashes(…, clean)` (`rawUpdate.ts`) list the changes from the default run (stable whatever is chosen) and re-run only when something is kept: a kept duplicate or already-loaded crash counts again, a kept parking-lot crash is placed like any other (`placeCrashes` `options`), a kept no-number crash is placed without a duplicate check, a kept street name only matches a road spelled the same (case and spaces ignored), a kept one-direction count is used. `RawChoice.clean` carries them through `applyRawUploads`.
- **Preview (`CleaningChoices` in `RawPreviewCard`):** Summary (one line per kind, Accept / Keep original or the fixed text) or Full details (every change, grouped, search, "Show all (N)" then 200 at a time, per-row choices), Accept all / Keep all original, Download cleaning report (`src/services/cleaningReport.ts`, CSV of every change with "Accepted", "Kept original" or "Can’t be changed"). Matched rows, crash totals and the rank changes (`RankMoves.list`, each ward/list old → new) update live. The import button is now **Import**, under "Nothing changes until you press Import. Your file stays exactly as it is." (`importNothingChanges`).
- **Saved:** `cleaningRecord` (per kind: total and kept rows) goes in the import report body (`ImportReportBody.cleaning`, jsonb, no SQL needed; shown as "Cleaning choices" on the report page and in the Excel Summary sheet), on the imported `DatasetFile.cleaning` (so saved versions and Finalize data carry it; Finalize's summary lists it), and in the rankings export's Run info ("Cleaning choices"). The ranks already reflect the choices.
- **Help:** `src/config/cleaningHelp.ts` (FAQ "What did the import clean?", "Can I keep a duplicate?", admins only; AI context; app guide entry `cleaning`), Glossary "Cleaning choices", detailed tour step "Choose what the import cleans" (sample `demo-cleaning` on `/tour-admin?view=preview`, the read-only Summary card, also shown in the Presentation tour's existing import step).
- `rankChanges` now keeps whole segment keys (they contain " | "), so its segment count is exact. Tests: `__tests__/cleaning-choices.test.tsx`.

### Installed iPhone app pushed down (December 4, 2026)

Supersedes "The page never scrolls (`lockPageScroll`)" where it pins body everywhere.

- **Cause:** `lockPageScroll` pinned `body` with `position: fixed; top: 0`. In the installed iPhone app (black-translucent status bar), iOS starts fixed elements below the status bar while the page starts at the top, so the fixed body began about 59px down (on top of the header's own safe-area padding, a double gap) and, with its full-screen height from `fitInstalledAppHeight`, its bottom (half the tab bar) fell off the screen under the home indicator.
- **Fix (`src/services/webApp.web.ts`):** in standalone mode body is never fixed; html and body get `overflow: hidden` and `overscroll-behavior: none` (the page is exactly the screen's height, so it can't scroll). Browser tabs keep the fixed body, and drop it if a browser ever offsets it from the top edge. Rechecked on resize and display-mode change.
- **No jump on load:** `fitScreen()` (height fit + scroll lock) runs when the module loads, before React's first paint, not in an effect. The app's `SafeAreaProvider` (the one that replaces the loading screen) gets `initialMetrics={initialSafeArea()}` (`src/services/safeAreaMetrics.web.ts`, read from CSS `env()`), so it draws on its first frame with the right insets instead of drawing nothing for a frame. The loading screen's provider keeps no initial metrics so its first render matches the pre-rendered HTML.
- The top inset is applied once (the header's `safeTop()` spacer) and the bottom inset once (the tab bar's padding). Tested in `__tests__/app-height.test.ts`. Real-phone check still needed: browsers on a computer can't reproduce iOS's standalone layout or `env()` insets.
