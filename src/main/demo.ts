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
Sodium-ion cells avoid lithium and cobalt, though they store less energy per kilogram.` }
]
