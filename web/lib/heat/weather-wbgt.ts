/* From the live weather series to WBGT, in the sun and in the shade, by the Liljegren method.
   The forecast gives wind at 10 m and radiation as the mean of the hour before; both are put right here. */
import { liljegren } from './liljegren';
import type { Conditions, WeatherSeries } from './outlook/series';
import { cosZenith } from './solar';
import type { Exposure, HourlyWbgt } from './wbgt';

const HOUR_MS = 3_600_000;
/** A worker stands in the 2 m layer: power-law profile for open ground in neutral air. */
const WIND_2M = (2 / 10) ** 0.25;
/** Forecast calm is rarely still air at a workplace; a light breeze keeps the model out of its stagnant extreme. m/s. */
const MIN_WIND = 0.5;

/** WBGT, °C, for conditions at a moment. Shade drops the sunshine; the air is the same. */
export function wbgtOf(c: Conditions, cza: number, exposure: Exposure): number {
  return liljegren({
    temp: c.temp,
    rh: c.rh,
    pressure: c.pressure,
    wind: Math.max(c.wind * WIND_2M, MIN_WIND),
    solar: exposure === 'shade' ? 0 : c.solar,
    direct: c.solar > 0 ? c.direct / c.solar : 0,
    cosZenith: cza,
  }).wbgt;
}

/** UTC instant of a (fractional) site-local hour index of the series. */
const utcOf = (s: WeatherSeries, hour: number): number => Date.parse(`${s.start}T00:00:00Z`) + hour * HOUR_MS - s.utcOffset * 1000;

const at = (s: WeatherSeries, i: number): Conditions => ({
  temp: s.temp[i], rh: s.rh[i], wind: s.wind[i], pressure: s.pressure[i], solar: s.solar[i], direct: s.direct[i],
});

/** Hourly WBGT in sun and shade for `count` hours from hour `from`. The sun is placed mid-way through the hour its radiation covers. */
export function wbgtHours(s: WeatherSeries, from: number, count: number): HourlyWbgt {
  const out: HourlyWbgt = { sun: [], shade: [] };
  for (let i = from; i < from + count; i++) {
    const c = at(s, i);
    const cza = cosZenith(s.lat, s.lon, utcOf(s, i - 0.5));
    out.sun.push(wbgtOf(c, cza, 'sun'));
    out.shade.push(wbgtOf(c, cza, 'shade'));
  }
  return out;
}

/** WBGT from the latest 15-minute conditions. */
export function currentWbgt(s: WeatherSeries): Record<Exposure, number> {
  const cza = cosZenith(s.lat, s.lon, Date.parse(`${s.current.time}:00Z`) - s.utcOffset * 1000);
  return { sun: wbgtOf(s.current, cza, 'sun'), shade: wbgtOf(s.current, cza, 'shade') };
}
