'use client';

import { createContext, use } from 'react';
import type { WeatherSeries } from '@/lib/heat/outlook/series';
import type { SiteForecast } from '@/lib/heat/site';

export interface Site {
  /** Today and tomorrow at the site's current time: what the engine and the cards plan from. */
  site: SiteForecast;
  /** The full live series the 7-day outlook predicts from. */
  series: WeatherSeries;
}

const SiteContext = createContext<Site | null>(null);

export const SiteProvider = SiteContext.Provider;

/** The live site forecast. Only cards inside the heat tab's loaded view can call it. */
export function useSite(): Site {
  const value = use(SiteContext);
  if (!value) throw new Error('useSite must be used inside the heat tab once the live forecast has loaded');
  return value;
}
