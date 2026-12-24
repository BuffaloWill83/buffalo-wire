# Buffalo Wire design system

Buffalo Studios · Project Clearhorn · Buffalo Wire, powered by Truehorn. Tagline: **Beyond the Headlines.**

This is the reference for anyone extending the app or producing new designs, whether in ChatGPT, Figma or code. All values live in `src/renderer/src/theme.css`. Change the tokens there and the whole app follows. Component styles are in `src/renderer/src/styles.css`.

## 1. Principles

- **Editorial, not dashboard.** Lead with headlines, photography and type. Avoid gauges, neon, gradients used as decoration, oversized empty panels and stacks of rounded cards.
- **Evidence is always visible.** Every story shows how well it is supported. Speculation, rumor and model output are never styled like facts.
- **Real data only.** Sections with nothing to show say so plainly. Sample data appears only in demo mode, under a banner that says it is illustrative.
- **Explain every recommendation.** Each recommended story carries a "Why" line (Project Radar, your interests, a followed category, a preferred source, coverage).
- **Dense but calm.** Use small radii, hairline rules and generous type. Every pixel should carry information.

## 2. Color

Matte charcoal and black surfaces with Buffalo bronze, copper and amber accents. Light mode overrides the same tokens under `[data-theme='light']`.

| Token | Dark | Light | Use |
| --- | --- | --- | --- |
| `--bg` | #0c0c0c | #f4f1ec | App background |
| `--bg-elev` | #121211 | #ece8e1 | Sidebar, intelligence panel |
| `--surface` / `--surface-2` | #171615 / #1e1d1b | #fbfaf7 / #f1ede6 | Cards, inputs, hover |
| `--line` / `--line-strong` | #2a2825 / #3a3733 | #ddd6cb / #c9c0b3 | Hairline rules, borders |
| `--text` / `-2` / `-3` / `-4` | #efebe5 → #615b53 | #1b1916 → #a39a8e | Primary to faint text |
| `--bronze` | #b8834f | #8f5f2f | Rules, section accents, card top borders |
| `--copper` | #c56d3a | #a5532a | Secondary accent (deadlines) |
| `--amber` | #e9a53c | #b9771a | Active state, primary button, links, kickers |
| `--live` | #e4574a | | Live and breaking dots only |

**Evidence colors**, which are reserved for evidence and never used for decoration:

| Meaning | Token | Style |
| --- | --- | --- |
| Verified fact / corroborated / confirmed | `--ok` | Solid border |
| Reported claim / single source | `--warn` | Solid |
| Disputed / conflicting | `--bad` | Solid; Debunked adds a strike-through |
| Rumor (unverified) | `--analysis` | **Dashed** border |
| Analysis (local model) | `--analysis` | Labeled "Analysis" |
| Speculation | `--text-3` | Dashed and muted. Never bold, never green |
| Official source | `--info` | Tag |

The dashed border means "not established." It is used only for rumor, speculation and pending states.

## 3. Typography

| Role | Font | Size / weight |
| --- | --- | --- |
| Lead headline | Source Serif 4 (bundled) | `--head-lead` 36px, 700. Shrinks to 28px on narrow windows |
| Article headline | Source Serif 4 | `--head-article` 42px, 700 |
| Page title | Source Serif 4 | `--head-page` 30px, 700 |
| Card / tile title | Source Serif 4 | 16–19px, 650 |
| UI, body, meta | Inter (bundled) | 11.5–16px, 400–650 |
| Eyebrow / section label / kicker | Inter | 10.5–12px, 650–700, uppercase, letter-spacing 0.06–0.12em |
| Numbers | Inter, tabular | Scores, counts, times |

Headlines are always serif and UI is always sans. Body copy in article summaries uses the serif at 17–18px.

## 4. Layout and navigation

- **Top bar** (48px): logo and wordmark, one box for search and questions, weather pill, breaking pill (only when real stories qualify), Truehorn status (live refresh progress, opens Self-check). The Windows caption buttons are drawn by the system on the right.
- **Sidebar** (216px, collapses to 60px, remembered): eleven entries, defined in `nav.ts`. Pages that belong together share an entry and show as tabs at the top of the page (`.subnav`): Home (Home, Briefing, Breaking, Live wire), Ask your news, Local, U.S., World, Sports, Topics (Discover, Technology, Gaming, 3D Printing, All topics), Following (Following, Project Radar, Saved, History), Watch lists (Deal, Rumor, Opportunities), Weather, Settings (Settings, Sources, Interests, Self-check). Add a new page to a group before adding a twelfth entry. Refresh sits at the bottom.
- **Right now panel** (312px, collapsible, remembered): weather, live developments, Project Radar. Only on Home and Briefing.
- **Content**: max width 1180px. Pages start with a masthead (eyebrow, serif title, one-line description).
- **Article screen**: headline, byline and evidence badge, a Rumor Watch banner when relevant, the summary, then the local AI's analysis (or one status line: ready, waiting for the graphics card, not enough information), facts grouped by evidence label, timeline, and a folded outlet comparison. Each analysis line opens the article sentence behind it (`.proof`); a wavy underline means none was found. The rail holds one coverage box; empty boxes are left out.

## 5. Components

| Component | Notes |
| --- | --- |
| `StoryImage` | Uses the outlet photo when one exists. Otherwise it shows a typeset plate (category plus a proper noun from the headline) on `--image-bg` with a bronze rule. Images never appear broken. |
| `Tile` | Image, kicker, serif title (3-line clamp), evidence row. Hover lightens the title. |
| Lead story | 1.35 : 1 image-to-text grid. Up to 3 summary points, evidence row, source avatars. |
| `StoryBadge` | Corroborated / Single source / Conflicting. A tracked rumor shows its Rumor Watch status instead. |
| `Evidence` | Verified fact, Reported claim, Disputed, Rumor, Analysis, Speculation. |
| `RumorStatusPill` | 7 statuses, uppercase, dashed unless Confirmed. |
| `WhyLine` | Bronze info icon plus 1–3 plain reasons. The full list shows on hover. |
| `LiveTag` | Breaking, Live or Developing, each with a pulsing dot. |
| Section head | Uppercase label, optional note, right-aligned link. |
| Chips / segmented | Used for filters, leagues and theme. The active state is amber on a soft amber fill. |
| Opportunity card | Kind labels, serif title, first summary line, deadline with days left, project match. |
| Score card | Abbreviation, team, record and score in tabular serif. A live game gets a red left rule. |
| Source avatar | Initials on a hue derived from the name. Official sources get a blue ring. |

## 6. Responsive rules

- Below 1180px: the lead story stacks and the intelligence panel can be collapsed.
- Below 1100px: center links go to two columns; Rumor Watch rows and split sections stack.
- Below 900px: grids go to one or two columns and the sidebar should be collapsed.
- Tile grids use `auto-fit` on Home (rows fill completely) and `auto-fill` in centers (tiles keep their size).

## 7. Motion

- Page fade-in: 250ms, `--ease` (0.2, 0.7, 0.2, 1). The intelligence panel slides in.
- Hover: 120–150ms color and background changes only. Nothing bounces or scales except a slow 600ms photo zoom.
- Live dots pulse at 1.6s. Skeletons shimmer at 1.5s.
- `prefers-reduced-motion` turns all animation off.

## 8. States

| State | Treatment |
| --- | --- |
| Loading | `Skeleton` blocks shaped like the content (hero, tiles, lines), plus a top-bar progress bar showing the phase ("Checking feeds 12/35"). |
| Empty | `Empty`: icon, one-line title, one sentence on how to fill it. No illustrations or fake samples. |
| Error (screen) | `ErrorBoundary`: "This screen hit a problem", the message, Try again or Go to Home. Other screens keep working. |
| Error (section) | `InlineError`: red-tinted row with detail and Retry (for example, scores unavailable). |
| Offline | Amber banner at the top of content: "You're offline. Showing stories saved on this PC." |
| Unreachable feeds | Truehorn status in the top bar shows "N feeds unreachable". Details are under Self-check and Sources. |
| Demo | Amber banner: "Demo mode: these are made-up sample stories… illustrative, not real news." |
| Planned features | Labeled "Planned" in plain text. Never mocked up with sample data. |

## 9. Liquid glass (default on)

Settings > Appearance > Glass effect. The sidebar and intelligence panel float as frosted panes with 12px corners. Panels, cards, chips and score cards become translucent (`--glass`, `--glass-strong`) and use `backdrop-filter: blur(24px) saturate(150%)`. Each one gets a brighter top edge (`--glass-edge-top`) and a 1px inner highlight (`--glass-shine`).

Behind the panes there is a very faint bronze and copper ambient light (`--ambient-a/b`), so the blur has something to catch. This is the only gradient in the app.

- **Windows 11 22H2 and later:** the window uses the system acrylic backdrop (`backgroundMaterial: 'acrylic'`), so the desktop shows through, blurred. The caption-button strip is transparent.
- **Older Windows:** the effect is CSS only, over the ambient backdrop.
- **Readability:** text sits on surfaces at least 46% opaque, and evidence colors are unchanged.
- **Turning it off:** this restores the solid matte surfaces.

## 10. v0.6 components

- **Splash** (`components/BrandMark.tsx`): plays `brand/splash.*` once (max 4 s), otherwise draws the
  built-in "W" with a stroke animation, then the wordmark and "Beyond the Headlines". Respects reduced motion.
- **BrandMark**: one slot for the Buffalo Studios logo (title bar 24 px, About 96 px, Welcome 64 px).
  Video, image or Lottie; falls back to the built-in logo on any error.
- **Weather pill** (top bar): temperature and current conditions; turns amber or red for
  Moderate / Severe warnings. **Weather alerts strip** on Home and a **Weather** section at the
  top of the intelligence panel. Demo weather is always tagged *illustrative*.
- **Health chips** (Sources): Healthy (green), Error / Quiet (amber), Failing (red), Not checked / Off (grey).
- **Welcome** (first run): one glass card, five numbered steps, single primary action "Start reading".
- **Follow story** button sits beside Save in the article bar; followed stories are listed on Saved Articles.

## 11. Brand art

- **App icon:** bronze buffalo under a glass tile, from Will's ChatGPT design. Source `build/icon-source.png`;
  `build/icon.png` (512) and `build/icon.ico` (16–256) for the installer, window and tray; `src/renderer/src/assets/app-icon.png`
  in the app. Below 24 px it reads as a bronze tile, so a simplified small icon may be worth drawing later.
- **Glass waves background:** `src/renderer/src/assets/splash-bg.jpg` behind the splash and the Welcome screen.
- A Buffalo Studios animated logo dropped in `brand/` (splash.*, logo.*) still takes priority over both.

## 12. Themes and motion

- **Themes:** Buffalo Bronze (default), Light, Pure Black, High Contrast, Prairie Dusk, Midnight Steel, Wabash, Ember,
  Paper, Code Rain, Match Windows. Each is a `[data-palette]` block in `theme.css`; glass is remembered per theme; any accent overrides.
- Code Rain is an original terminal look: black, muted phosphor green, monospace headlines (body text stays in the UI font),
  green-tinted glass, and a faint falling-characters canvas (`components/CodeRain.tsx`) on the splash and behind every page (fainter on an open story). Settings → Rain intensity (Subtle / Normal / Bold), Rain speed (Slow / Normal / Fast) and Rain color (six presets, green default); the rain is stronger in the margins than down the reading column.
  It runs at about 18 fps, pauses when the window is hidden, and draws one still frame under reduced motion.
  Stampede and Hoofprint palettes are to be added from those projects' colors.
- **Motion:** View Transitions crossfade page and theme changes (0.28 s); an opened story's photo morphs into the
  article header (`story-photo`, 0.42 s); the intelligence panel slides in and out; "N new stories" pill after a refresh;
  press feedback (scale 0.96) on controls; lists and grids fade in with a 40 ms stagger; the splash lifts away (fade,
  slight zoom, blur) while the app comes into focus. All of it is off with Windows "reduce motion".
