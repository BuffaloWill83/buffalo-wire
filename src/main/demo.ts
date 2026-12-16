// Offline demo data (run with BW_DEMO=1) so the UI can be tried without network access.
import { existsSync, readFileSync } from 'node:fs'
import type { FeedItem } from 'truehorn'

const h = (n: number) => Date.now() - n * 3600_000

export const DEMO_ITEMS: FeedItem[] = [
  { sourceId: 'tribstar', url: 'https://demo.test/tribstar/warming-centers', title: 'Vigo County opens warming centers ahead of cold snap', publishedAt: h(3.5), categories: [],
    description: `Vigo County will open three warming centers in Terre Haute on Wednesday as overnight lows drop near 10 degrees, the county emergency management agency said.
The centers will stay open from 6 p.m. to 8 a.m. through Sunday.
"Nobody should have to ride out this cold in a car or a tent," said agency director Sam Ortiz.` },
  { sourceId: 'mywabashvalley', url: 'https://demo.test/mywabashvalley/warming', title: 'Terre Haute warming centers to open Wednesday as temperatures fall', publishedAt: h(2.2), categories: [],
    description: `Three warming centers in Terre Haute will open Wednesday at 6 p.m., Vigo County emergency management said.
Overnight lows are forecast near 10 degrees through the weekend.
The centers will stay open through Sunday.` },
  { sourceId: 'bbc-world', url: 'https://demo.test/bbc/riverton-floods', title: 'Flash floods kill 12 in Riverton', publishedAt: h(5), categories: [],
    description: `Flash floods in the town of Riverton killed 12 people on Monday, the state emergency office said.
Rescue crews pulled 40 residents from flooded homes overnight, and 3,000 homes lost power.
"The water rose faster than anyone expected, and we are still searching neighborhoods," said Governor Ana Ruiz.
The National Weather Service had issued a flood warning on Sunday after 8 inches of rain fell in six hours.
Officials said the dam upstream was not damaged.` },
  { sourceId: 'npr', url: 'https://demo.test/npr/riverton', title: 'Riverton floods: at least 12 dead as rescuers search homes', publishedAt: h(4), categories: [],
    description: `At least 12 people died after flash floods swept through Riverton on Monday, according to state officials.
Governor Ana Ruiz said: "The water rose faster than anyone expected, and we are still searching neighborhoods."
About 3,000 homes were without power Monday evening, the utility company said.
Forecasters said 8 inches of rain fell in six hours, overwhelming storm drains.` },
  { sourceId: 'cbs', url: 'https://demo.test/cbs/riverton-flooding', title: 'Riverton flash flooding kills 20, hospital officials say', publishedAt: h(3), categories: [],
    description: `Flash flooding in Riverton has killed 20 people, local hospital officials told CBS News on Monday.
Emergency workers rescued 40 residents from homes overnight.
The governor declared a state of emergency for three counties.` },
  { sourceId: 'guardian', url: 'https://demo.test/commentisfree/riverton', title: 'The Guardian view on the Riverton floods: a failure of planning', publishedAt: h(2), categories: [],
    description: `We should have seen the Riverton flash floods coming. Frankly, the response has been a disgrace.
It is shameful that leaders ignored years of warnings about the levees. You deserve better than this reckless planning.` },
  { sourceId: 'fed', url: 'https://demo.test/fed/rates', title: 'Federal Reserve issues FOMC statement', publishedAt: h(8), categories: [],
    description: `The Federal Open Market Committee decided to lower the target range for the federal funds rate by 0.25 percentage point to 3.5 to 3.75 percent.
Job gains have slowed this year, and the unemployment rate has edged up to 4.4 percent, the Committee said in a statement on Wednesday.
Inflation has moved up since earlier in the year and remains somewhat elevated.` },
  { sourceId: 'cnbc', url: 'https://demo.test/cnbc/fed-cuts', title: 'Fed cuts rates by a quarter point, signals caution', publishedAt: h(7), categories: [],
    description: `The Federal Reserve on Wednesday cut its benchmark rate by 0.25 percentage point, to a range of 3.5 to 3.75 percent.
The unemployment rate has risen to 4.4 percent, the central bank said in its statement.
Stocks rose after the decision, with the S&P 500 gaining 0.7 percent.
"We are well positioned to wait and see how the economy evolves," Fed Chair Jerome Powell told reporters.` },
  { sourceId: 'ap', url: 'https://demo.test/ap/fed', title: 'Federal Reserve lowers key rate for third time this year', publishedAt: h(7.5), categories: [],
    description: `The Federal Reserve cut its key interest rate by a quarter point on Wednesday to about 3.6 percent.
"We are well positioned to wait and see how the economy evolves," Chair Jerome Powell told reporters at a news conference.
The unemployment rate has climbed to 4.4 percent, its highest level in four years.` },
  { sourceId: 'ars', url: 'https://demo.test/ars/battery', title: 'New sodium battery plant to open in Ohio with 1,200 jobs', publishedAt: h(10), categories: [],
    description: `A battery maker said on Tuesday it will build a $1.4 billion sodium-ion cell factory near Columbus, Ohio, creating 1,200 jobs.
Production is scheduled to begin in 2028, the company said in a statement.
Sodium-ion cells avoid lithium and cobalt, though they store less energy per kilogram.` },
  { sourceId: 'rpi', url: 'https://demo.test/rpi/pi-ai-kit', title: 'Raspberry Pi launches AI HAT+ 2 with 40 TOPS accelerator', publishedAt: h(1.5), categories: [],
    description: `Raspberry Pi on Tuesday launched the AI HAT+ 2, an add-on board for the Raspberry Pi 5 that delivers 40 TOPS of neural network performance, the company said.
The board costs $110 and runs small local AI models, including 1.5 billion parameter language models, without a cloud connection.
Shipping begins this week through approved resellers.` },
  { sourceId: 'hackaday', url: 'https://demo.test/hackaday/pi-hat', title: 'Hands-on: Raspberry Pi AI HAT+ 2 runs local language models', publishedAt: h(0.8), categories: [],
    description: `The new Raspberry Pi AI HAT+ 2 adds a 40 TOPS accelerator to the Raspberry Pi 5, and the board sells for $110.
In our tests it ran a 1.5 billion parameter model at about 9 tokens per second while drawing under 6 watts.
Software support is still limited to a handful of model formats, the company said.` },
  { sourceId: 'gamedev', url: 'https://demo.test/gamedev/godot', title: 'Godot 4.6 beta adds faster 2D renderer, release planned for February', publishedAt: h(6), categories: [],
    description: `The Godot Engine team released the first beta of Godot 4.6 on Monday, adding a rewritten 2D renderer that the team says is up to 30 percent faster.
The stable release is planned for February, according to the project's roadmap.
More than 400 contributors worked on this version, the Godot Foundation said.` },
  { sourceId: 'polygon', url: 'https://demo.test/polygon/review-skyline', title: 'Skyline Drift review: a gorgeous racer with too few tracks', publishedAt: h(9), categories: [],
    description: `Skyline Drift is the best-looking racer I have played this year, but its 12 tracks wear thin quickly.
The handling model is superb and the soundtrack is wonderful. I wish there were more to do after the campaign ends.` },
  { sourceId: 'verge', url: 'https://demo.test/verge/skyline-release', title: 'Skyline Drift is out now on PC and consoles', publishedAt: h(11), categories: [],
    description: `Skyline Drift launched on Tuesday for PC, PlayStation 5 and Xbox Series X, priced at $39.99.
The studio said the game includes 12 tracks at launch, with 4 more coming in a free update in March.` },
  { sourceId: 'spacecom', url: 'https://demo.test/space/lunar-lander', title: 'Private lunar lander set to launch Thursday after two delays', publishedAt: h(3), categories: [],
    description: `A privately built lunar lander is set to launch on Thursday at 2:15 a.m. Eastern time after two weather delays, the company said.
The lander carries 9 science payloads, including 4 from NASA, and is expected to touch down near the Moon's south pole 10 days after launch.` },
  { sourceId: 'nasa', url: 'https://demo.test/nasa/clps', title: 'NASA science payloads ready for commercial lunar delivery', publishedAt: h(2.5), categories: [],
    description: `NASA said its 4 science payloads are integrated and ready for launch aboard a commercial lunar lander on Thursday.
The instruments will study the lunar surface near the Moon's south pole for about 10 days, the agency said.` },
  { sourceId: '3dpi', url: 'https://demo.test/3dpi/metal', title: 'Open-source firmware brings input shaping to budget 3D printers', publishedAt: h(14), categories: [],
    description: `An open-source firmware project released version 2.0 on Monday, adding input shaping support for more than 60 budget 3D printer models.
The developers said print speeds can double without visible ringing on supported machines.` },
  { sourceId: 'espn', url: 'https://demo.test/espn/rapids', title: 'Riverton Rapids clinch playoff spot with 27-20 win over Lakeport', publishedAt: h(20), categories: [],
    description: `The Riverton Rapids clinched a playoff spot on Sunday with a 27-20 win over the Lakeport Owls at Harbor Field.
Quarterback Dana Wells threw for 284 yards and 2 touchdowns, and the defense forced 3 turnovers.` },
  { sourceId: 'espn', url: 'https://demo.test/espn/owls-injury', title: 'Owls place starting center on injured reserve', publishedAt: h(16), categories: [],
    description: `The Lakeport Owls placed starting center Marcus Hale on injured reserve on Monday with an ankle injury, the team said.
Hale will miss at least four games.` },
  { sourceId: 'espn', url: 'https://demo.test/espn/nascar-charter', title: 'NASCAR team adds second Cup Series charter for next season', publishedAt: h(6), categories: [],
    description: `A NASCAR Cup Series team said on Tuesday it bought a second charter and will run two full-time cars next season.
Its new driver will be named after the holidays.` },
  { sourceId: 'espn', url: 'https://demo.test/espn/f1-calendar', title: 'Formula 1 confirms 24-race calendar with new night Grand Prix', publishedAt: h(9), categories: [],
    description: `Formula 1 confirmed a 24-race calendar for next season, adding a night race and moving two Grand Prix weekends.
Teams begin testing in late February.` },
  { sourceId: 'espn', url: 'https://demo.test/espn/ufc-card', title: 'UFC Fight Night card set: Rivera vs. Okafor headlines Saturday', publishedAt: h(4), categories: [],
    description: `Marco Rivera and Daniel Okafor will headline Saturday's UFC Fight Night in a middleweight bout.
Weigh-ins are Friday morning.` },
  { sourceId: 'espn', url: 'https://demo.test/espn/wwe-raw', title: 'WWE announces Raw lineup ahead of Royal Rumble build', publishedAt: h(7), categories: [],
    description: `WWE announced three matches for next Monday's Raw as the build toward the Royal Rumble begins.
Tickets for the event go on sale Friday.` },
  { sourceId: 'espn', url: 'https://demo.test/espn/power-slap', title: 'Power Slap returns in January with heavyweight title on the line', publishedAt: h(11), categories: [],
    description: `Power Slap will hold its first event of the year in January, headlined by a heavyweight title match.
The card will stream live.` },
  { sourceId: 'espn', url: 'https://demo.test/espn/pacers-guard', title: 'Riverton Comets guard cleared to return for NBA road trip', publishedAt: h(3), categories: [],
    description: `The Riverton Comets said their starting guard is cleared to play and will join the team for a four-game road trip.
He missed three weeks with a hamstring strain.` },
  // Rumor Watch examples (fictional companies)
  { sourceId: 'verge', url: 'https://demo.test/verge/arcwell-handheld', title: "Arcwell's next handheld reportedly delayed to 2028", publishedAt: h(26), categories: [],
    description: `Arcwell has pushed its next handheld console to 2028, according to people familiar with the company's plans.
The device was expected to launch late next year.` },
  { sourceId: 'engadget', url: 'https://demo.test/engadget/arcwell-denies', title: 'Arcwell denies report that its handheld is delayed', publishedAt: h(5), categories: [],
    description: `Arcwell denied a report that its next handheld had slipped to 2028, telling Engadget the schedule has not changed.
The company did not give a release date.` },
  { sourceId: 'tomshw', url: 'https://demo.test/tomshw/nimbus-leak', title: 'Leaked benchmark shows Nimbus X2 laptop chip with 16 cores', publishedAt: h(9), categories: [],
    description: `A leaked benchmark listing shows an unannounced Nimbus X2 laptop processor with 16 cores and a 5.1 GHz boost clock.
Nimbus has not commented on the listing.` },
  { sourceId: 'polygon', url: 'https://demo.test/polygon/ironvale', title: 'Studio Lantern reportedly cancels Ironvale sequel, sources say', publishedAt: h(30), categories: [],
    description: `Studio Lantern has cancelled its Ironvale sequel after two years of development, sources familiar with the project said.` },
  { sourceId: 'gamedev', url: 'https://demo.test/gamedev/ironvale-confirmed', title: 'Studio Lantern confirms Ironvale sequel cancelled', publishedAt: h(4), categories: [],
    description: `Studio Lantern confirmed on Tuesday that it has cancelled the Ironvale sequel, saying the team will move to a new project.
About 40 developers worked on the game, the studio said.` },
  // Opportunities (fictional programs)
  { sourceId: 'hackaday', url: 'https://demo.test/hackaday/open-hw-challenge', title: 'Open Hardware Challenge opens with $50,000 in prizes', publishedAt: h(12), categories: [],
    description: `The Open Hardware Challenge opened on Monday with $50,000 in prizes for open-source hardware projects, including Raspberry Pi and ESP32 builds.
Entries close March 1, the organizers said.` },
  { sourceId: 'gamedev', url: 'https://demo.test/gamedev/winter-jam', title: 'Winter indie game jam opens to solo developers', publishedAt: h(15), categories: [],
    description: `A winter game jam for solo indie game developers opened on Tuesday, with a theme to be announced at the start.
Submissions close Jan. 12, the organizers said. Games made in Godot, Unity or Unreal Engine are eligible.` },
  { sourceId: '3dpi', url: 'https://demo.test/3dpi/slicer-open', title: 'Popular slicer goes open source under the GPL', publishedAt: h(18), categories: [],
    description: `The developers of a popular 3D printer slicer released its full source code under the GPL on Monday.
The project said community builds for Windows, macOS and Linux are available now.` },
  { sourceId: '3dpi', url: 'https://demo.test/3dpi/recycled-petg', title: 'Filament maker launches recycled PETG line', publishedAt: h(22), categories: [],
    description: `A filament maker launched a PETG filament made from 100 percent recycled bottles on Tuesday, priced at $22 per kilogram.
The company said the material prints at the same temperatures as standard PETG.` },
  { sourceId: 'polygon', url: 'https://demo.test/polygon/hollow-crown', title: 'Hollow Crown enters early access on Steam next week', publishedAt: h(13), categories: [],
    description: `The indie strategy game Hollow Crown enters early access on Steam next week at $19.99, its developer said.
The early access period is expected to last about a year.` }
]

// Sample photos for demo mode only (illustrative, not from the stories).
// Sources: scikit-image sample data (rocket, Hubble deep field: NASA/public domain)
// and OpenCV sample images (aerial, building, board).
const DEMO_PHOTOS: Record<string, string> = {
  'riverton-floods': 'flood', riverton: 'flood', 'riverton-flooding': 'flood',
  rates: 'gov', 'fed-cuts': 'gov', fed: 'gov',
  'pi-ai-kit': 'board', 'pi-hat': 'board',
  'lunar-lander': 'rocket', clps: 'space',
  battery: 'plant'
}

export function withDemoPhotos(items: FeedItem[], dir: string): FeedItem[] {
  const cache = new Map<string, string | undefined>()
  const load = (name: string) => {
    if (!cache.has(name)) {
      const file = `${dir}/${name}.jpg`
      cache.set(name, existsSync(file) ? `data:image/jpeg;base64,${readFileSync(file).toString('base64')}` : undefined)
    }
    return cache.get(name)
  }
  return items.map((it) => {
    const photo = DEMO_PHOTOS[it.url.split('/').pop() ?? '']
    const imageUrl = photo ? load(photo) : undefined
    return imageUrl ? { ...it, imageUrl } : it
  })
}
