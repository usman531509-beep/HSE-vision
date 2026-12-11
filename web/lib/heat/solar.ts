/* Where the sun is, by the NOAA general solar position equations (good to about a minute of time, plenty for
   hourly weather): the zenith cosine the WBGT needs, and elevation and compass bearing for the 3D day replay. */

const DEG = Math.PI / 180;
const DAY_MS = 86_400_000;

/** Solar declination and hour angle at `utcMs`, radians. */
function solarAngles(lon: number, utcMs: number): { decl: number; hourAngle: number } {
  const d = new Date(utcMs);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const hour = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;
  const dayOfYear = Math.floor((utcMs - yearStart) / DAY_MS);
  const g = ((2 * Math.PI) / 365) * (dayOfYear + (hour - 12) / 24);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const solarMinutes = hour * 60 + eqTime + 4 * lon;
  return { decl, hourAngle: (solarMinutes / 4 - 180) * DEG };
}

/** Cosine of the solar zenith angle at `utcMs`; 0 or below means the sun is down. */
export function cosZenith(lat: number, lon: number, utcMs: number): number {
  const { decl, hourAngle } = solarAngles(lon, utcMs);
  return Math.sin(lat * DEG) * Math.sin(decl) + Math.cos(lat * DEG) * Math.cos(decl) * Math.cos(hourAngle);
}

/** Sun elevation above the horizon and compass bearing (clockwise from north), radians. */
export interface SunPosition { elevation: number; azimuth: number }

export function sunPosition(lat: number, lon: number, utcMs: number): SunPosition {
  const { decl, hourAngle } = solarAngles(lon, utcMs);
  const phi = lat * DEG;
  const elevation = Math.asin(Math.max(-1, Math.min(1, cosZenith(lat, lon, utcMs))));
  // Bearing from south, turned to bearing from north.
  const fromSouth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi));
  return { elevation, azimuth: (fromSouth + Math.PI) % (2 * Math.PI) };
}
