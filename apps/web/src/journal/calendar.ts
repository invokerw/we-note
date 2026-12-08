import { HolidayUtil, Solar } from "lunar-typescript";

export function describeDay(solar: Solar) {
  const key = solar.toYmd();
  const lunar = solar.getLunar();
  const lunarMonth = `${lunar.getMonthInChinese()}月`;
  const lunarDay = lunar.getDayInChinese();
  const festivals = [...lunar.getFestivals(), ...solar.getFestivals()];
  const term = lunar.getJieQi();
  const holiday = HolidayUtil.getHoliday(key);
  const duty = holiday ? (holiday.isWork() ? "班" : "休") : undefined;
  const schedule = holiday && `${holiday.getName()}${holiday.isWork() ? "调休上班" : "放假"}`;
  const label = festivals[0] || term || (lunar.getDay() === 1 ? lunarMonth : lunarDay);
  return {
    key, day: solar.getDay(), label, duty, lunar: lunarMonth + lunarDay, festival: festivals.join("、"), solarTerm: term,
    special: festivals.length > 0 || !!term,
    detail: [key, `农历${lunarMonth}${lunarDay}`, ...festivals, term, schedule].filter(Boolean).join(" · "),
  };
}

// Calendar cells are civil dates. Stepping by calendar days keeps DST transitions out of the grid math.
export function monthDays(year: number, month: number) {
  const first = Solar.fromYmd(year, month, 1);
  let date = first.next(-((first.getWeek() + 6) % 7));
  const days = [];
  do {
    days.push(describeDay(date));
    date = date.next(1);
  } while (date.getMonth() === month || days.length % 7 !== 0);
  return days;
}
