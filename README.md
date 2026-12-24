# Buffalo Wire

A Buffalo Studios product. A facts-first news and intelligence reader for Windows, powered by the
Truehorn engine. It pulls articles from RSS feeds, reads the full
article text, flags opinion pieces, writes short extractive summaries, and cross-checks numbers and
quotes across independent outlets. Each story gets a **Corroborated**, **Single source** or
**Conflicting** badge.

Everything runs on your PC with plain code. No AI model and no paid API is needed. If
[Ollama](https://ollama.com) is installed, Buffalo Wire starts it when needed and can also write a short "why it
matters" note with a small local model (optional, off if Ollama isn't there).

## Run it on Windows

You need **Node.js 22 LTS or newer** (https://nodejs.org) and **Git** (https://git-scm.com).
Electron and SQLite come with the app, so there is nothing else to install (no Visual Studio,
no Python, no GPU).

```powershell
# 1. Get the code into E:\BuffaloWire
git clone https://github.com/<your-account>/buffalo-wire.git E:\BuffaloWire
#    (or unzip the zip into E:\BuffaloWire)
cd E:\BuffaloWire

# 2. Install dependencies (first time only, a few minutes)
npm install

# 3. Start the app
npm start
```

The first refresh starts a couple of seconds after the window opens and takes a minute or two
while it reads ~20 feeds. After that it refreshes every 30 minutes (change it in Settings).

### Build an installer to share with friends

```powershell
npm run dist
```

This creates `release\BuffaloWire-Setup-0.6.0.exe` and `release\latest.yml`. The installer is
one-click: friends double-click it, it installs per-user (no admin needed), adds Start menu and
desktop shortcuts, and opens Buffalo Wire. The first launch shows a short setup screen (look,
topics, projects, weather place, alerts, optional local AI). It works on ordinary PCs with no GPU.
The installer isn't code-signed, so Windows SmartScreen will say "Windows protected your PC":
click **More info → Run anyway**.

`npm run dist:dir` builds an unpacked folder (`release\win-unpacked\Buffalo Wire.exe`) without an
installer, which is quicker for testing.

`npm run dist:cross` builds the same installer from Linux or macOS without Wine (see
`scripts/build-installer.cjs`).

### Updates for friends (no GitHub needed)

1. Put `latest.yml` and `BuffaloWire-Setup-x.y.z.exe` from `release\` in any web folder you can
   share by plain HTTPS link (your own site, a NAS, any static host).
2. In Buffalo Wire, **Settings → Updates**, paste that folder's address and Save. Friends do the same once.
3. For each new version, bump `"version"` in `package.json`, run `npm run dist`, and replace both
   files in the folder. Installed apps check at startup, download in the background and install on restart.

Once the private `buffalo-wire` GitHub repo exists, this can switch to GitHub Releases instead.

### Animated logo

Drop the Buffalo Studios animated logo into `brand\` (shipped with the installer) or into
`%APPDATA%\Buffalo Wire\brand` (no rebuild). Name it `splash.*` for the startup screen and
`logo.*` for the title bar and About. MP4, WebM, GIF, APNG, WebP, PNG, SVG and Lottie `.json`
all work. Without files, the built-in "W" logo is used. See `brand\README.md`.

### Other commands

| Command | What it does |
| --- | --- |
| `npm test` | Runs the pipeline and database tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Compiles to `out\` without packaging |

Try the UI with built-in sample stories and no network (PowerShell):

```powershell
$env:BW_DEMO=1; $env:BW_DATA_DIR="$env:TEMP\bw-demo"; npm start
```

Your data (one SQLite file) lives in `%APPDATA%\Buffalo Wire\buffalo-wire.db`. Set `BW_DATA_DIR`
to keep it somewhere else, e.g. `E:\BuffaloWire\data`.

## Running in the background (v0.6)

- **Tray and alerts:** closing the window keeps Buffalo Wire in the tray, checking feeds. Windows
  notifications cover breaking news, Project Radar matches, followed stories (new confirmed details
  or a rumor status change), NWS weather warnings, briefings and feeds that keep failing. The first
  run is silent so you don't get a burst of old alerts. Each kind can be turned off in Settings.
- **Briefings:** morning and evening (default 7:00 and 18:00) notifications that open My Briefing.
- **Start with Windows:** off by default; starts hidden in the tray.
- **Weather:** National Weather Service forecast and alerts for your place (default Terre Haute, IN; NWS alerts for Vigo County).
- **Backups:** one copy of the database a day (keeps 7) in `%APPDATA%\Buffalo Wire\backups`.
  Settings → Backups can restore one; the current data is kept as `buffalo-wire.before-restore.db`.
- **Sources:** paste a site, feed, `r/subreddit`, `github.com/owner/repo` (release notes) or a
  YouTube `@handle` on the Sources page. Reddit and YouTube are *community* sources: they surface
  leads but never count as confirmation. The Health column flags feeds that fail or go quiet.
- **My Places:** Terre Haute, IN is the default place: Tribune-Star, WTHI News 10, MyWabashValley
  (WTWO/WAWV), a Google News search for Terre Haute and r/TerreHaute, plus NWS alerts for Vigo County.
  The local feed addresses could not be tested from the build machine; Sources → Health shows any
  that fail on the first run. Add more places (any city, state or country) in Settings → My Places.
- **Reading tools:** themes (Buffalo Bronze, Light, Pure Black, High Contrast, Match Windows) with a
  custom accent and glass per theme; compact or roomy layout; reading mode on any article (Esc to
  leave); mute words; saved searches that alert ("Alert me" on Search); "While you were away" after
  two hours or more away; source balance and a timeline on every story.
- **Project Radar:** your own projects (BISON, Dead Reckoning, WonderHome, …) start with no
  keywords, so they can't match anything until you add a few on the Project Radar page.

## Optional: local AI notes with Ollama

**One click:** Settings → Local AI → *Set up local AI* installs Ollama (via winget, or opens the
official installer) and downloads `qwen3:4b`. The manual steps below still work.

1. Install Ollama from https://ollama.com/download.
2. In a terminal: `ollama pull qwen3:4b` (about 2.5 GB; runs well on a 6 GB GTX 1660 SUPER, and on CPU
   on PCs without a GPU, just slower). Backup model: `ollama pull phi4-mini`.
3. Open a story and press **Write the analysis**. Top stories are also written ahead of time. If the larger `qwen3:8b` is installed too, it goes over finished analyses in the background and takes out lines that swap who did what.

The model gets three jobs:

- **Analysis notes.** After writing a note, it checks each sentence against the article, and Buffalo Wire
  drops the ones it can't back up. A separate rule drops lines that give one side's action to the other. Tap any
  line to see the article sentence behind it. This catches most mistakes, not all of them.
- **Ask your news.** Answers a question from the articles on this PC only, with a link behind every line. Lines
  the articles don't back are removed. While the graphics card is busy you get the matching passages instead.
- **A second opinion on opinion.** After each refresh it reads recent articles the opinion rules were unsure
  about (up to 40 at a time) and decides whether each is reporting or the writer's own views. This waits
  while something else is working the graphics card or has filled its memory, such as a game or a training run.

Settings → *Optional local AI* lets you turn it off, change the model order, or point at another
Ollama address. If Ollama isn't running, the app simply hides the feature.

## How it works

```
RSS feeds ──► fetch article page ──► Readability text extraction
                                          │
            opinion check ◄───────────────┤  URL/section/headline/byline cues,
                                          │  schema.org type, subjective-language density
            extractive summary ◄──────────┤  LexRank + lead bias + "checkable sentence" score
            fact candidates ◄─────────────┤  numbers with context, attributed quotes, official attributions
            near-duplicate check ◄────────┘  SimHash (headlines) + MinHash (body, catches wire copy)
                                          │
                 cluster into stories (TF-IDF, 48h window)
                                          │
     cross-check facts across independent owners ──► Corroborated / Single source / Conflicting
                                          │
            rank for you: recency × coverage × your interests, minus opinion
```

- **Independence**: outlets with the same owner (Sources page) count once, and syndicated wire copy
  counts as the outlet it was copied from.
- **Conflicting** means two independent outlets gave different numbers for what looks like the same
  thing (e.g. a death toll of 12 vs 20). "At least 12" vs "15" is not a conflict.
- **Official sources** = official feeds (UN, WHO, Fed, NASA by default) plus distinct official bodies
  quoted ("police said", "according to the Department of …").
- **Search** uses SQLite FTS5 with BM25 ranking over everything pulled in the last 14 days.
- **Personalization**: add interests on the Interests page; ▲/▼ on a story nudges learned interests
  (▼ also hides that story).

Accuracy is good enough to be useful, not perfect: the opinion filter and fact matcher are rules and
word lists, so expect some misses. Every badge links back to the outlets so you can check.

## Screens

Home (lead story, developing strip, briefing, trending topics, project matches, Rumor Watch and
Opportunities, category sections, releases/reviews/development, discoveries), My Briefing, Breaking
News, Discover, Project Radar, **Opportunities**, **Rumor Watch**, Live Monitor, Categories
(follow/hide/reorder, plus your own keyword categories), the **Technology, Sports, Gaming and 3D
Printing centers**, Saved Articles, Reading History, Self-check, universal Search and
Settings.

- **Article screen** separates Verified facts, Reported claims, Disputed items, Analysis (optional local
  model) and Speculation. If the story is on Rumor Watch, a banner says so and nothing in it is shown
  as verified.
- **Rumor Watch** finds leaks, unnamed-source reports and unconfirmed claims. It tracks each one as
  Unverified, Developing, Partially confirmed, Confirmed, Disputed, Debunked or Unresolved, and keeps
  the history after the articles age out.
- **Opportunities** finds grants, contests and game jams, betas, open-source and free releases, deals,
  events and calls for submissions. It reads deadlines and puts matches to your projects first.
- **Sports Center** shows scores, schedules and standings from ESPN's public JSON feed (unofficial;
  pick leagues and favorite teams in Settings). In demo mode it shows made-up teams labeled
  Illustrative.
- **Why you see this.** Every recommended story lists its reasons: Project Radar, your interests, a
  followed category, a preferred source, or coverage.
- **Personalization and privacy.** You can mark sources as preferred or blocked, make custom
  categories and export all your data as JSON (Settings > Privacy). Everything is stored on this PC.
  Profiles and sync are planned.
- **States.** Loading skeletons, empty states, an offline banner, per-screen error recovery and
  inline errors for things like unavailable scores.

Project Radar starts with Will's projects (BISON, Native AI development, Dead Reckoning, WonderHome,
RetroSnap, Keepsake Studio, Skateboard Studio) and generic topics. The personal projects have no
keywords yet, so they match nothing until you add some. Remove any you don't want; that matters
before you share the app.

See [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) for the design system and
[packages/truehorn/README.md](packages/truehorn/README.md) for using Truehorn from other apps.

## Changing the look

All colors, fonts, spacing, radii and shadows are tokens in `src/renderer/src/theme.css` (dark and light), so a new
visual design can be applied there without touching components. Component styles are in
`src/renderer/src/styles.css`. The logo is `build/icon.svg` (regenerate the PNG with
`npx electron scripts/render-icon.cjs`, then make `build/icon.ico` from it). Fonts (Inter and
Source Serif 4) are bundled, so the app looks the same offline.

## Code layout

```
packages/truehorn/      The pipeline ("Truehorn"), plain TypeScript with no Electron code.
  src/feeds.ts          RSS/Atom fetch + parse
  src/extract.ts        Readability extraction + page metadata
  src/opinion.ts        Opinion classifier, sentence subjectivity/factuality
  src/summarize.ts      LexRank extractive summaries
  src/facts.ts          Number/quote/official-attribution extraction
  src/dedupe.ts         SimHash + MinHash
  src/cluster.ts        Story clustering
  src/corroborate.ts    Cross-outlet fact checking and badges
  src/rank.ts           Personal ranking
  src/pipeline.ts       run(): the whole pipeline over a pluggable store
  src/ai/               Optional model socket (ModelProvider) + Ollama provider
  src/sources.ts        Default feed list
  test/                 Pipeline tests (fixtures, no network)
src/main/               Electron main process: SQLite store (node:sqlite), app service, IPC
src/preload/            Safe bridge between UI and main
src/renderer/           React UI
```

Truehorn only talks to storage through the `TruehornStore` interface, so it can be lifted into its
own engine later without touching the app.

## Known limits (prototype)

- Some sites block or paywall full-text reads; those articles fall back to the feed's description
  (marked "feed text") and give weaker summaries and fact checks.
- Default feeds are a starting point. Feed URLs change; a failing feed shows "error" on the Sources page.
- English only for now.
