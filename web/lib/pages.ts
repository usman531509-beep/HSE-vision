import {
  BookOpen, Box, Cctv, ChartColumn, ClipboardCheck, FileLock2, Files, GraduationCap, LayoutDashboard, ListChecks, ListTodo, MessageSquareText, Mic, ShieldAlert, ShieldCheck, Thermometer, TriangleAlert, type LucideIcon,
} from 'lucide-react';
import { hiras, sopKpis, voiceKpis, type Kpi } from './data';
import type { NavCount } from './notifications';

export interface PageDef { id: string; href: string; nav: string; title: string; icon: LucideIcon }

export const PAGES: PageDef[] = [
  { id: 'control', href: '/', nav: 'Overview', title: 'Control room', icon: LayoutDashboard },
  { id: 'ask', href: '/ask', nav: 'Ask IonHSE', title: 'Ask IonHSE', icon: MessageSquareText },
  { id: 'cameras', href: '/camera', nav: 'Cameras', title: 'Cameras', icon: Cctv },
  { id: 'triage', href: '/camera/triage', nav: 'Triage', title: 'Triage', icon: ListChecks },
  { id: 'voice', href: '/voice', nav: 'Voice reporting', title: 'Voice reporting', icon: Mic },
  { id: 'spatial', href: '/spatial', nav: 'Spatial view', title: 'Spatial view', icon: Box },
  { id: 'heat', href: '/heat', nav: 'Heat risk', title: 'Heat risk', icon: Thermometer },
  { id: 'incidents', href: '/incidents', nav: 'Incidents', title: 'Incidents', icon: TriangleAlert },
  { id: 'hira', href: '/hira', nav: 'Hazard & risk', title: 'Hazard ID & risk assessment', icon: ShieldAlert },
  { id: 'permits', href: '/permits', nav: 'Permits & lockout', title: 'Permits & lockout', icon: FileLock2 },
  { id: 'inspections', href: '/inspections', nav: 'Inspections', title: 'Inspections', icon: ClipboardCheck },
  { id: 'actions', href: '/actions', nav: 'Follow-up actions', title: 'Follow-up actions', icon: ListTodo },
  { id: 'compliance', href: '/compliance', nav: 'Compliance', title: 'Compliance', icon: ShieldCheck },
  { id: 'sop', href: '/sop', nav: 'SOP & documents', title: 'SOP & document control', icon: Files },
  { id: 'training', href: '/training', nav: 'Training', title: 'Training', icon: GraduationCap },
  { id: 'reports', href: '/reports', nav: 'Reports', title: 'Reports', icon: ChartColumn },
  { id: 'guide', href: '/guide', nav: 'User guide', title: 'User guide', icon: BookOpen },
];

/** Pages reached from a module rather than the sidebar; `parent` stays lit in the nav. */
export const SUBPAGES: { id: string; href: string; title: string; parent: string }[] = [
  { id: 'camera-setup', href: '/camera/setup', title: 'Camera setup', parent: 'cameras' },
];

/** A page's address by its id, so links never repeat a path. */
export function hrefOf(id: string): string {
  const page = [...PAGES, ...SUBPAGES].find((p) => p.id === id);
  if (!page) throw new Error(`No page with id ${id}`);
  return page.href;
}

/** The page at a path: its id (tour), title, and the nav item to highlight. */
export function pageForPath(pathname: string): { id: string; title: string; nav: string } {
  const sub = SUBPAGES.find((p) => p.href === pathname);
  if (sub) return { id: sub.id, title: sub.title, nav: sub.parent };
  const page = PAGES.find((p) => p.href === pathname) ?? PAGES[0];
  return { id: page.id, title: page.title, nav: page.id };
}

/** A headline figure a page shows, as a number. Throws if the figure is gone, so a renamed KPI is caught at once. */
function kpiCount(kpis: Kpi[], label: string): number {
  const n = Number(kpis.find((k) => k[0] === label)?.[1]);
  if (Number.isNaN(n)) throw new Error(`No numeric KPI "${label}" for the sidebar count`);
  return n;
}

/** Sidebar counts of the sample-data pages, read from the figures those pages show so the two never disagree.
    Live counts (triage, incidents, heat) come from the notification summary; follow-up actions from the board. */
export const SAMPLE_COUNTS: Partial<Record<string, NavCount>> = {
  voice: [kpiCount(voiceKpis, 'Waiting for approval'), 'watch'],
  hira: [hiras.filter((h) => h.review === 'Overdue').length, 'act'],
  sop: [kpiCount(sopKpis, 'Review overdue'), 'act'],
};
