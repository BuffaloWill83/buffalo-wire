// Tells sports news from other news, for people who switch sports off.
import { GENERAL_CATEGORIES } from './sources'

export const SPORTS_CATEGORIES = new Set(['Sports', 'Fight Sports'])

/** Leagues, events and roles that hardly ever appear in a headline about something else. */
const TITLE = /\b(NFL|NBA|WNBA|NHL|MLB|NCAA|NASCAR|IndyCar|Formula 1|UFC|WWE|AEW|PGA Tour|LIV Golf|Power Slap|Super Bowl|World Series|Stanley Cup|World Cup|Premier League|Champions League|Major League (Baseball|Soccer)|March Madness|Heisman|(college|high school) (football|basketball|baseball)|footballers?|football (match|club)|softball|(test|Twenty20) cricket|Manchester (United|City)|quarterback|linebacker|touchdown pass(es)?|playoffs?)\b/i
/** Outlets file sports under their own section, so the address is the best sign there is. */
const SECTION = /\/(sports?|nfl|nba|wnba|mlb|nhl|nascar|ncaa[a-z-]*|golf|tennis|soccer|football|baseball|basketball|boxing|mma|college-(football|basketball)|high-school-sports)(\/|$)/i
const HOST = /^([a-z0-9-]+\.)*(espn|cbssports|foxsports|nbcsports|si|bleacherreport|mmafighting|mmajunkie|theathletic)\.com$/i

function sportsUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return HOST.test(u.hostname) || /^sports?\./i.test(u.hostname) || SECTION.test(u.pathname)
  } catch {
    return false
  }
}

/**
 * True for a sports story, whichever outlet it came from. The headline is only trusted for general
 * and local news: "NBA 2K review" is gaming news, and a new way to stream games is technology news.
 */
export function isSportsStory(title: string, category: string, urls: string[] = []): boolean {
  if (SPORTS_CATEGORIES.has(category)) return true
  if (!GENERAL_CATEGORIES.has(category) && category !== 'Local') return false
  if (urls.length && urls.filter(sportsUrl).length * 2 >= urls.length) return true
  return TITLE.test(title)
}
