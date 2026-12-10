/* Outdoor WBGT from ordinary weather data, by the Liljegren et al. (2008) method: the physics model behind the
   Argonne WBGT code, recommended by OSHA and used by the US National Weather Service. It solves for the natural
   wet-bulb and black-globe temperatures from air temperature, humidity, wind, pressure and sunshine, then takes
   WBGT = 0.7 Tnwb + 0.2 Tg + 0.1 Ta (ISO 7243). Pure functions; temperatures in kelvin inside, °C at the edges.
   Reference: Liljegren JC et al., J. Occup. Environ. Hyg. 5(10):645-655, 2008. */

/** One hour of site weather, as the forecast gives it. */
export interface Weather {
  /** Air temperature, °C. */
  temp: number;
  /** Relative humidity, %. */
  rh: number;
  /** Wind speed at 2 m, m/s. */
  wind: number;
  /** Surface pressure, hPa. */
  pressure: number;
  /** Global horizontal irradiance, W/m². 0 in the shade or at night. */
  solar: number;
  /** Share of `solar` arriving as a direct beam, 0–1. */
  direct: number;
  /** Cosine of the solar zenith angle; 0 or below when the sun is down. */
  cosZenith: number;
}

const STEFAN_B = 5.6696e-8;
const CP = 1003.5;
const M_AIR = 28.97;
const M_H2O = 18.015;
const R_AIR = 8314.34 / M_AIR;
const PRANDTL = CP / (CP + 1.25 * R_AIR);
const RATIO = (CP * M_AIR) / M_H2O;
const KELVIN = 273.15;
/** Wick and globe of the standard instruments, and a typical ground. */
const WICK = { emis: 0.95, albedo: 0.4, d: 0.007, l: 0.0254 } as const;
const GLOBE = { emis: 0.95, albedo: 0.05, d: 0.0508 } as const;
const SURFACE = { emis: 0.999, albedo: 0.45 } as const;
/** Heat transfer needs some air movement; below this, still air is assumed. m/s. */
const MIN_SPEED = 0.13;
/** Sun lower than 89.5° from overhead counts as down: the beam terms blow up at the horizon. */
const COS_ZENITH_MIN = 0.00873;
const CONVERGENCE = 0.02;
const MAX_ITER = 50;

/** Saturation vapour pressure over water, hPa, with the enhancement factor for moist air. */
const esat = (tk: number): number => 1.004 * 6.1121 * Math.exp((17.502 * (tk - KELVIN)) / (tk - 32.18));
const dewPoint = (e: number): number => {
  const z = Math.log(e / (6.1121 * 1.004));
  return KELVIN + (240.97 * z) / (17.502 - z);
};
const viscosity = (tk: number): number => {
  const omega = ((tk / 97 - 2.9) / 0.4) * -0.034 + 1.048;
  return (2.6693e-6 * Math.sqrt(M_AIR * tk)) / (3.617 * 3.617 * omega);
};
const conductivity = (tk: number): number => (CP + 1.25 * R_AIR) * viscosity(tk);
const diffusivity = (tk: number, hpa: number): number => {
  const pcrit13 = (36.4 * 218) ** (1 / 3);
  const tcrit512 = (132 * 647.3) ** (5 / 12);
  const tcrit12 = Math.sqrt(132 * 647.3);
  const mmix = Math.sqrt(1 / M_AIR + 1 / M_H2O);
  return (0.000364 * (tk / tcrit12) ** 2.334 * pcrit13 * tcrit512 * mmix) / (hpa / 1013.25) * 1e-4;
};
/** Latent heat of evaporation, J/kg. */
const evaporation = (tk: number): number => ((313.15 - tk) / 30) * -71100 + 2.4073e6;
/** Emissivity of the sky, from near-surface vapour pressure. */
const skyEmissivity = (tk: number, rh: number): number => 0.575 * (rh * esat(tk)) ** 0.143;
const density = (tk: number, hpa: number): number => (hpa * 100) / (R_AIR * tk);

function hSphere(tk: number, hpa: number, speed: number): number {
  const re = (Math.max(speed, MIN_SPEED) * density(tk, hpa) * GLOBE.d) / viscosity(tk);
  const nu = 2 + 0.6 * Math.sqrt(re) * PRANDTL ** 0.3333;
  return (nu * conductivity(tk)) / GLOBE.d;
}

function hCylinder(tk: number, hpa: number, speed: number): number {
  const re = (Math.max(speed, MIN_SPEED) * density(tk, hpa) * WICK.d) / viscosity(tk);
  const nu = 0.281 * re ** 0.6 * PRANDTL ** 0.44;
  return (nu * conductivity(tk)) / WICK.d;
}

/** Solves x = step(x) by damped iteration, as the reference code does. Throws rather than return a wrong number. */
function solve(start: number, step: (x: number) => number, what: string): number {
  let prev = start;
  for (let i = 0; i < MAX_ITER; i++) {
    const next = step(prev);
    if (!Number.isFinite(next)) break;
    if (Math.abs(next - prev) < CONVERGENCE) return next;
    prev = 0.9 * prev + 0.1 * next;
  }
  throw new Error(`Liljegren ${what} did not converge`);
}

interface State { ta: number; rh: number; hpa: number; speed: number; solar: number; fdir: number; cza: number }

function globe(s: State): number {
  const sky = 0.5 * (skyEmissivity(s.ta, s.rh) * s.ta ** 4 + SURFACE.emis * s.ta ** 4);
  const sun = (s.solar / (2 * STEFAN_B * GLOBE.emis)) * (1 - GLOBE.albedo) * (s.fdir * (1 / (2 * s.cza) - 1) + 1 + SURFACE.albedo);
  return solve(s.ta, (tg) => {
    const h = hSphere(0.5 * (tg + s.ta), s.hpa, s.speed);
    return (sky - (h / (STEFAN_B * GLOBE.emis)) * (tg - s.ta) + sun) ** 0.25;
  }, 'globe temperature');
}

function wetBulb(s: State): number {
  const eair = s.rh * esat(s.ta);
  const tanZenith = Math.tan(Math.acos(s.cza));
  const ends = (0.25 * WICK.d) / WICK.l;
  const sun = (1 - WICK.albedo) * s.solar * ((1 - s.fdir) * (1 + ends) + s.fdir * (tanZenith / Math.PI + ends) + SURFACE.albedo);
  return solve(dewPoint(eair), (tw) => {
    const tref = 0.5 * (tw + s.ta);
    const h = hCylinder(tref, s.hpa, s.speed);
    const radiation = STEFAN_B * WICK.emis * (0.5 * (skyEmissivity(s.ta, s.rh) * s.ta ** 4 + SURFACE.emis * s.ta ** 4) - tw ** 4) + sun;
    const ewick = esat(tw);
    const schmidt = viscosity(tref) / (density(tref, s.hpa) * diffusivity(tref, s.hpa));
    return s.ta - (evaporation(tref) / RATIO) * ((ewick - eair) / (s.hpa - ewick)) * (PRANDTL / schmidt) ** 0.56 + radiation / h;
  }, 'wet-bulb temperature');
}

/** WBGT, °C, with the parts it is built from. */
export function liljegren(w: Weather): { wbgt: number; globe: number; wetBulb: number } {
  const up = w.cosZenith >= COS_ZENITH_MIN && w.solar > 0;
  const s: State = {
    ta: w.temp + KELVIN,
    rh: Math.min(Math.max(w.rh, 0), 100) / 100,
    hpa: w.pressure,
    speed: w.wind,
    solar: up ? w.solar : 0,
    fdir: up ? Math.min(Math.max(w.direct, 0), 0.9) : 0,
    cza: up ? w.cosZenith : 1,
  };
  const tg = globe(s) - KELVIN;
  const tw = wetBulb(s) - KELVIN;
  return { wbgt: 0.7 * tw + 0.2 * tg + 0.1 * w.temp, globe: tg, wetBulb: tw };
}
