/**
 * Works out when a maintenance window ends from the text shown on the maintenance
 * screen, e.g. dateText "วันที่ 13 ธ.ค. 2569 ถึง วันที่ 14 ธ.ค. 2569" and
 * timeText "เวลา 20.00 น. ถึง เวลา 05.00 น.". Times are Thailand time (UTC+7).
 * Returns null when no date can be read, so maintenance then stays on until switched off.
 */
const TH_MONTHS: string[][] = [
  ['ม.ค.', 'มกราคม'],
  ['ก.พ.', 'กุมภาพันธ์'],
  ['มี.ค.', 'มีนาคม'],
  ['เม.ย.', 'เมษายน'],
  ['พ.ค.', 'พฤษภาคม'],
  ['มิ.ย.', 'มิถุนายน'],
  ['ก.ค.', 'กรกฎาคม'],
  ['ส.ค.', 'สิงหาคม'],
  ['ก.ย.', 'กันยายน'],
  ['ต.ค.', 'ตุลาคม'],
  ['พ.ย.', 'พฤศจิกายน'],
  ['ธ.ค.', 'ธันวาคม'],
];

type Ymd = { y: number; m: number; d: number };
type Hm = { h: number; min: number };

function parseDates(text: string): Ymd[] {
  const out: Ymd[] = [];
  const re = /(\d{1,2})\s*([ก-๙.]+)\s*(\d{4})/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const name = match[2].replace(/\s/g, '');
    const m = TH_MONTHS.findIndex((names) => names.includes(name));
    if (m < 0) continue;
    let y = Number(match[3]);
    if (y > 2400) y -= 543; // Buddhist Era
    out.push({ y, m, d: Number(match[1]) });
  }
  return out;
}

function parseTimes(text: string): Hm[] {
  const out: Hm[] = [];
  const re = /(\d{1,2})[.:](\d{2})/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text))) {
    const h = Number(match[1]);
    const min = Number(match[2]);
    if (h <= 24 && min < 60) out.push({ h, min });
  }
  return out;
}

/** Thailand wall-clock time to a UTC Date. */
function bangkok(day: Ymd, t: Hm): Date {
  return new Date(Date.UTC(day.y, day.m, day.d, t.h - 7, t.min));
}

export function getMaintenanceEnd(dateText?: string | null, timeText?: string | null): Date | null {
  const dates = parseDates(dateText || '');
  if (dates.length === 0) return null;
  const times = parseTimes(timeText || '');
  const startDay = dates[0];
  const endDay = dates[dates.length - 1];

  if (times.length === 0) return bangkok({ ...endDay, d: endDay.d + 1 }, { h: 0, min: 0 }); // end of the last day
  const endTime = times[times.length - 1];
  const end = bangkok(endDay, endTime);

  // One date with a window crossing midnight ("20.00 ถึง 05.00", or "ถึง 00.00"): ends the next day
  if (dates.length === 1 && times.length >= 2) {
    const start = bangkok(startDay, times[0]);
    if (end.getTime() <= start.getTime()) return new Date(end.getTime() + 24 * 60 * 60 * 1000);
  }
  return end;
}

/** True while maintenance is switched on and its end time (if readable) has not passed. */
export function isMaintenanceActive(
  enabled: boolean,
  dateText?: string | null,
  timeText?: string | null,
  now: Date = new Date()
): boolean {
  if (!enabled) return false;
  const end = getMaintenanceEnd(dateText, timeText);
  return !end || now.getTime() < end.getTime();
}
