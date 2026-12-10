/** Curated fixed-date marketing calendar (India + global). Lunar festivals are
 * excluded because their dates shift every year; owners can use "Custom event". */
export interface MarketingEvent {
  id: string;
  label: string;
  month: number;
  day: number;
  region: "India" | "Global";
  hint: string;
}

export interface UpcomingEvent extends MarketingEvent {
  date: Date;
  daysAway: number;
}

const EVENTS: MarketingEvent[] = [
  { id: "new-year", label: "New Year", month: 1, day: 1, region: "Global", hint: "fresh start, new beginnings" },
  { id: "makar-sankranti", label: "Makar Sankranti / Pongal", month: 1, day: 14, region: "India", hint: "harvest festival, kites, sweets" },
  { id: "republic-day", label: "Republic Day", month: 1, day: 26, region: "India", hint: "national pride, freedom sale" },
  { id: "valentines", label: "Valentine's Day", month: 2, day: 14, region: "Global", hint: "gifts for couples, romantic offers" },
  { id: "womens-day", label: "International Women's Day", month: 3, day: 8, region: "Global", hint: "celebrate women, special offers" },
  { id: "baisakhi", label: "Baisakhi", month: 4, day: 13, region: "India", hint: "harvest celebration, festive deals" },
  { id: "earth-day", label: "Earth Day", month: 4, day: 22, region: "Global", hint: "sustainability, eco-friendly products" },
  { id: "labour-day", label: "Labour Day", month: 5, day: 1, region: "Global", hint: "thank workers, long-weekend sale" },
  { id: "mothers-day", label: "Mother's Day Season", month: 5, day: 8, region: "Global", hint: "gifts for mom, gratitude" },
  { id: "fathers-day", label: "Father's Day Season", month: 6, day: 15, region: "Global", hint: "gifts for dad, gratitude" },
  { id: "yoga-day", label: "International Yoga Day", month: 6, day: 21, region: "Global", hint: "wellness, healthy living" },
  { id: "monsoon-sale", label: "Monsoon Season Sale", month: 7, day: 1, region: "India", hint: "monsoon essentials, rainy-day deals" },
  { id: "friendship-day", label: "Friendship Day Season", month: 8, day: 1, region: "Global", hint: "celebrate friends, group offers" },
  { id: "independence-day", label: "Independence Day", month: 8, day: 15, region: "India", hint: "freedom sale, national pride" },
  { id: "back-to-school", label: "Back to School", month: 8, day: 20, region: "Global", hint: "school supplies, student offers" },
  { id: "teachers-day", label: "Teachers' Day", month: 9, day: 5, region: "India", hint: "thank teachers, appreciation offers" },
  { id: "gandhi-jayanti", label: "Gandhi Jayanti", month: 10, day: 2, region: "India", hint: "peace, simplicity, values-driven offers" },
  { id: "halloween", label: "Halloween", month: 10, day: 31, region: "Global", hint: "spooky themes, costume offers" },
  { id: "singles-day", label: "Singles' Day (11.11)", month: 11, day: 11, region: "Global", hint: "biggest shopping event, flash deals" },
  { id: "childrens-day", label: "Children's Day", month: 11, day: 14, region: "India", hint: "kids' offers, family fun" },
  { id: "black-friday", label: "Black Friday Season", month: 11, day: 27, region: "Global", hint: "doorbuster deals, limited stock" },
  { id: "christmas", label: "Christmas", month: 12, day: 25, region: "Global", hint: "holiday gifts, festive offers" },
  { id: "new-years-eve", label: "New Year's Eve", month: 12, day: 31, region: "Global", hint: "year-end party, countdown deals" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Next occurrence of every event within the window, soonest first. */
export function upcomingEvents(days = 120, from: Date = new Date()): UpcomingEvent[] {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const result: UpcomingEvent[] = [];
  for (const event of EVENTS) {
    for (let year = start.getFullYear(); year <= start.getFullYear() + 1; year++) {
      const date = new Date(year, event.month - 1, event.day);
      const daysAway = Math.round((date.getTime() - start.getTime()) / DAY_MS);
      if (daysAway < 0 || daysAway > days) continue;
      result.push({ ...event, date, daysAway });
      break;
    }
  }
  return result.sort((a, b) => a.daysAway - b.daysAway);
}

export function formatEventDate(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}
