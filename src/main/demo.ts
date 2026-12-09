// Offline demo data (run with BW_DEMO=1) so the UI can be tried without network access.
import type { FeedItem } from 'truehorn'

const h = (n: number) => Date.now() - n * 3600_000

export const DEMO_ITEMS: FeedItem[] = [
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
  { sourceId: 'espn', url: 'https://demo.test/espn/bills', title: 'Bills clinch playoff spot with 27-20 win over Chiefs', publishedAt: h(20), categories: [],
    description: `The Buffalo Bills clinched a playoff spot on Sunday with a 27-20 win over the Kansas City Chiefs at Highmark Stadium.
Quarterback Josh Allen threw for 284 yards and 2 touchdowns, and the defense forced 3 turnovers.` }
]
