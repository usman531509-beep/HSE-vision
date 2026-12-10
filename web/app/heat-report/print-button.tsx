'use client';

import { btn } from '@/components/ui';

/** Prints the report; the browser's print dialog also saves it as PDF. */
export function PrintButton() {
  return <button type="button" className={btn('dark', 'sm')} onClick={() => window.print()}>Print or save PDF</button>;
}
