'use client';

/* In-app alarms: when a new camera alert or heat alarm arrives, or one is handed up the ladder because nobody acted,
   a card pops up in the corner with a chime, the bell shakes, and (if the person allowed it) the desktop shows it
   while the tab is in the background. One provider for the whole app, mounted by the shell. The cards are not modal:
   they never take focus from someone's work, and stay until dismissed or followed, because an alarm must not vanish
   unseen. */
import Link from 'next/link';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { plural, type Ringing } from '@/lib/notifications';
import { hrefOf } from '@/lib/pages';
import { playChime } from './chime';
import { Chip, cx, FILL, Icon } from './ui';

const SOUND_KEY = 'vhse-alarm-sound';
const SEEN_KEY = 'vhse-alarms-rung';
/** Enough to remember a long shift's alarms without growing forever. */
const SEEN_MAX = 300;
const SHOWN_MAX = 3;
/** More than this arriving at once (opening the app after a busy hour) become one card, not a wall of them. */
const GROUP_FROM = 3;

/** Many alarms at once as one card: how many, and where to go. */
function grouped(fresh: Ringing[]): Ringing {
  const camera = fresh.filter((r) => r.kind === 'camera').length;
  const heat = fresh.length - camera;
  const parts = [camera ? plural(camera, 'camera alert') : '', heat ? plural(heat, 'heat alarm') : ''].filter(Boolean);
  return {
    key: `group:${fresh.map((r) => r.key).join('|')}`,
    kind: camera ? 'camera' : 'heat',
    tone: 'act',
    title: `${plural(fresh.length, 'alarm')} need someone`,
    detail: `${parts.join(' and ')} waiting. Newest: ${fresh[0].title}.`,
    href: camera ? hrefOf('triage') : hrefOf('heat'),
    at: fresh[0].at,
  };
}

export type DesktopAlerts = 'unsupported' | 'default' | 'granted' | 'denied';

interface AlarmsApi {
  sound: boolean;
  toggleSound: () => void;
  desktop: DesktopAlerts;
  enableDesktop: () => Promise<void>;
  playExample: () => void;
  /** Goes up each time something rings, so the bell can shake. */
  ringTick: number;
}

const AlarmsContext = createContext<AlarmsApi | null>(null);

export function useAlarms(): AlarmsApi {
  const api = useContext(AlarmsContext);
  if (!api) throw new Error('useAlarms must be used inside AlarmProvider');
  return api;
}

/** One minute of real time per this many ms in the example, so the whole ladder plays in about ten seconds. */
const EXAMPLE_STEP_MS = 3500;
const EXAMPLE: Omit<Ringing, 'key' | 'at' | 'href'>[] = [
  { kind: 'camera', tone: 'act', title: 'New camera alert at Dock 1 aisle', detail: 'Someone in a no-go area · High. The area supervisor gets a chat message now.' },
  { kind: 'camera', tone: 'act', title: 'Still not checked at Dock 1 aisle', detail: 'Nobody decided in 15 minutes, so it is passed to the Site HSE officer.' },
  { kind: 'camera', tone: 'act', title: 'Still not checked at Dock 1 aisle', detail: 'Nobody decided in 30 minutes, so it is passed to the Plant manager.' },
  { kind: 'camera', tone: 'low', title: 'Alarm stopped', detail: 'Someone pressed Accept in Triage. The messages stop and an incident is filed.' },
];

function readSeen(): Set<string> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(SEEN_KEY) ?? '[]') as string[]);
  } catch (err) {
    console.warn('[alarms] could not read which alarms already rang:', err);
    return new Set();
  }
}

function saveSeen(seen: Set<string>): void {
  try {
    sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-SEEN_MAX)));
  } catch (err) {
    console.warn('[alarms] could not save which alarms rang:', err);
  }
}

const desktopState = (): DesktopAlerts => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

export function AlarmProvider({ ringing, children }: { ringing: Ringing[] | undefined; children: ReactNode }) {
  const [cards, setCards] = useState<Ringing[]>([]);
  const [sound, setSound] = useState(true);
  const [desktop, setDesktop] = useState<DesktopAlerts>('unsupported');
  const [ringTick, setRingTick] = useState(0);
  const seen = useRef<Set<string> | null>(null);
  const exampleTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    setDesktop(desktopState());
    try {
      setSound(localStorage.getItem(SOUND_KEY) !== 'off');
    } catch (err) {
      console.warn('[alarms] could not read the sound setting:', err);
    }
  }, []);

  const ring = useCallback((arrived: Ringing[]) => {
    if (!arrived.length) return;
    const fresh = arrived.length >= GROUP_FROM ? [grouped(arrived)] : arrived;
    setCards((now) => {
      // An example step replaces the step before it, so the example reads as one alarm moving up the ladder.
      const keep = fresh.some((r) => r.example) ? now.filter((c) => !c.example) : now;
      return [...fresh, ...keep.filter((c) => !fresh.some((f) => f.key === c.key))];
    });
    setRingTick((t) => t + 1);
    if (soundRef.current && fresh.some((r) => r.tone === 'act')) void playChime();
    if (document.hidden && desktopState() === 'granted') {
      for (const r of fresh) {
        try {
          new Notification(r.title, { body: r.detail, tag: r.key });
        } catch (err) {
          console.warn('[alarms] could not show a desktop alert:', err);
        }
      }
    }
  }, []);

  // Ring each step once per browser session, however many times the summary repeats it.
  useEffect(() => {
    if (!ringing) return;
    seen.current ??= readSeen();
    const fresh = ringing.filter((r) => !seen.current!.has(r.key));
    if (!fresh.length) return;
    for (const r of fresh) seen.current.add(r.key);
    saveSeen(seen.current);
    ring(fresh);
  }, [ringing, ring]);

  const playExample = useCallback(() => {
    exampleTimers.current.forEach(clearTimeout);
    const run = Date.now();
    exampleTimers.current = EXAMPLE.map((step, i) => setTimeout(() => ring([{
      ...step, key: `example:${run}:${i}`, href: hrefOf('triage'), at: new Date().toISOString(), example: true,
    }]), i * EXAMPLE_STEP_MS));
  }, [ring]);

  useEffect(() => () => exampleTimers.current.forEach(clearTimeout), []);

  const toggleSound = useCallback(() => {
    setSound((on) => {
      try {
        localStorage.setItem(SOUND_KEY, on ? 'off' : 'on');
      } catch (err) {
        console.warn('[alarms] could not save the sound setting:', err);
      }
      if (!on) void playChime();
      return !on;
    });
  }, []);

  const enableDesktop = useCallback(async () => {
    if (typeof Notification === 'undefined') return;
    try {
      setDesktop(await Notification.requestPermission());
    } catch (err) {
      console.warn('[alarms] could not ask for desktop alerts:', err);
    }
  }, []);

  const dismiss = useCallback((key: string) => setCards((now) => now.filter((c) => c.key !== key)), []);
  const api = useMemo(() => ({ sound, toggleSound, desktop, enableDesktop, playExample, ringTick }), [sound, toggleSound, desktop, enableDesktop, playExample, ringTick]);

  return (
    <AlarmsContext.Provider value={api}>
      {children}
      <AlarmCards cards={cards} onDismiss={dismiss} />
    </AlarmsContext.Provider>
  );
}

function AlarmCards({ cards, onDismiss }: { cards: Ringing[]; onDismiss: (key: string) => void }) {
  const shown = cards.slice(0, SHOWN_MAX);
  const more = cards.length - shown.length;
  return (
    <section aria-label="Alarms" className="pointer-events-none fixed top-[76px] right-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
      {shown.map((c) => <AlarmCard key={c.key} card={c} onDismiss={() => onDismiss(c.key)} />)}
      {more > 0 ? <p className="pointer-events-auto self-end rounded-[8px] bg-ink px-3 py-1.5 text-[12px] text-paper">{more} more in the bell</p> : null}
    </section>
  );
}

function AlarmCard({ card, onDismiss }: { card: Ringing; onDismiss: () => void }) {
  const stopped = card.tone === 'low';
  return (
    <div role={stopped ? 'status' : 'alert'} className="pointer-events-auto flex gap-3 rounded-lg bg-paper p-4 text-ink shadow-[0_20px_50px_-15px_rgb(0_0_0/0.4)] motion-safe:animate-tab-in">
      <span aria-hidden="true" className={cx('grid size-9 flex-none place-items-center rounded-[8px] text-paper', FILL[card.tone])}>
        <Icon name={stopped ? 'check' : card.kind === 'heat' ? 'thermo' : 'alert'} className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <p className="min-w-0 flex-1 text-[14px] leading-snug font-medium">{card.title}</p>
          {card.example ? <Chip tone="info">Example</Chip> : null}
        </div>
        <p className="mt-0.5 text-[12.5px] leading-snug text-muted">{card.detail}</p>
        <div className="mt-3 flex items-center gap-2">
          {stopped ? null : (
            <Link href={card.href} onClick={onDismiss} className="inline-flex h-9 items-center rounded-[8px] bg-ink px-3.5 text-[13px] font-medium text-paper hover:bg-ink/85">
              Check now
            </Link>
          )}
          <button type="button" onClick={onDismiss} className="inline-flex h-9 items-center rounded-[8px] px-3 text-[13px] font-medium text-ink hover:bg-sunk">
            {stopped ? 'Close' : 'Later'}
          </button>
        </div>
      </div>
    </div>
  );
}
