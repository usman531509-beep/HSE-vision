/* Where the sun is: the cosine of the solar zenith angle for a place and instant, by the NOAA general solar
   position equations (good to about a minute of time, plenty for hourly weather). */

const DEG = Math.PI / 180;
const DAY_MS = 86_400_000;

/** Cosine of the solar zenith angle at `utcMs`; 0 or below means the sun is down. */
export function cosZenith(lat: number, lon: number, utcMs: number): number {
  const d = new Date(utcMs);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const hour = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  const dayOfYear = Math.floor((utcMs - yearStart) / DAY_MS);
  const g = ((2 * Math.PI) / 365) * (dayOfYear + (hour - 12) / 24);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const solarMinutes = hour * 60 + eqTime + 4 * lon;
  const hourAngle = (solarMinutes / 4 - 180) * DEG;
  return Math.sin(lat * DEG) * Math.sin(decl) + Math.cos(lat * DEG) * Math.cos(decl) * Math.cos(hourAngle);
}
