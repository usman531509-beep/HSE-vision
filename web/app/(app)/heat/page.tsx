import type { Metadata } from 'next';
import { Suspense } from 'react';
import { HeatView } from '@/components/views/heat';

export const metadata: Metadata = { title: 'Heat risk' };

/* The heat view reads the site clock (useNow), which is only known per request, so it sits inside Suspense
   instead of being prerendered at build time. */
export default function Page() {
  return <Suspense><HeatView /></Suspense>;
}
