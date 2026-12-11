'use client';

/* The top-bar bell: how many things need someone, and a small panel listing them, each a link to its page.
   A non-modal popover tied to its button, so it is not a global dialog: it closes on Escape (focus goes back to
   the bell), on a click outside, when focus leaves it, and when one of its links is followed. */
import Link from 'next/link';
import { useEffect, useRef, useState, type FocusEvent } from 'react';
import { plural, type NotificationItem } from '@/lib/notifications';
import { useAlarms } from './alarms';
import type { NotificationsState } from './notifications';
import { cx, FILL, Icon } from './ui';

const PANEL_ID = 'bell-panel';
const TITLE_ID = 'bell-title';

/** "since 14:05" today, "since 9 Dec" before. */
function since(at: string): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return '';
  const today = d.toDateString() === new Date().toDateString();
  return `Since ${today ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' })}`;
}

export function Bell({ state, className }: { state: NotificationsState; className: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const items = state.summary?.items ?? [];
  const { ringTick } = useAlarms();
  const urgent = items.some((i) => i.tone === 'act');
  const label = items.length ? `Notifications, ${plural(items.length, 'thing')} ${items.length === 1 ? 'needs' : 'need'} you` : 'Notifications, all clear';

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: PointerEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  // Tabbing out of the panel closes it, like a menu.
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
  };

  return (
    <div ref={wrap} className="relative" onBlur={onBlur}>
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={label}
        aria-expanded={open}
        aria-controls={PANEL_ID}
        data-tour="shell-bell"
        onClick={() => setOpen((o) => !o)}
      >
        {/* Keyed by the ring count, so each new alarm restarts the swing. */}
        <span key={ringTick} className={cx('inline-flex origin-top', ringTick > 0 && 'motion-safe:animate-ring')}><Icon name="bell" /></span>
        {items.length ? (
          <span
            aria-hidden="true"
            className={cx(
              'absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-[5px] px-1 text-[10.5px] font-semibold tabular-nums ring-2 ring-paper',
              urgent ? 'bg-act text-paper' : 'bg-lime text-lime-ink',
            )}
          >
            {items.length > 9 ? '9+' : items.length}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          ref={panel}
          id={PANEL_ID}
          role="dialog"
          aria-labelledby={TITLE_ID}
          tabIndex={-1}
          className="absolute top-full right-0 z-50 mt-2 w-[min(360px,calc(100vw-2rem))] rounded-lg bg-paper p-2 text-ink shadow-[0_20px_50px_-20px_rgb(0_0_0/0.35)]"
        >
          <h2 id={TITLE_ID} className="px-3 pt-2 pb-1.5 text-[14px] font-medium">What needs you</h2>
          {items.length ? (
            <ul className="flex flex-col gap-0.5">
              {items.map((i) => <Row key={`${i.kind}-${i.title}`} item={i} onPick={() => setOpen(false)} />)}
            </ul>
          ) : (
            <p className="px-3 pb-3 text-[13px] text-muted">
              {state.summary ? 'All clear. Nothing needs you right now.' : 'Checking…'}
            </p>
          )}
          {state.error ? <p role="status" className="px-3 pt-1 pb-2 text-[12px] text-watch-ink">{state.error}</p> : null}
          <AlarmSettings onClose={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  );
}

function Row({ item, onPick }: { item: NotificationItem; onPick: () => void }) {
  return (
    <li>
      <Link href={item.href} onClick={onPick} className="flex gap-3 rounded-[8px] px-3 py-2.5 hover:bg-sunk">
        <span aria-hidden="true" className={cx('mt-1.5 size-2 flex-none rounded-[2px]', FILL[item.tone])} />
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-medium">{item.title}</span>
          <span className="block text-[12.5px] text-muted">{item.detail}</span>
          <span className="block text-[11.5px] text-soft">{since(item.at)}</span>
        </span>
      </Link>
    </li>
  );
}

const settingBase = 'inline-flex h-9 items-center gap-1.5 rounded-[8px] px-3 text-[12.5px] font-medium';
const setting = cx(settingBase, 'bg-paper text-ink hover:bg-line');

/** How alarms reach this person: sound, desktop pop-ups, and an example to see what happens. The example closes the
    panel first, so its cards are not hidden behind it. */
function AlarmSettings({ onClose }: { onClose: () => void }) {
  const { sound, toggleSound, desktop, enableDesktop, playExample } = useAlarms();
  return (
    <div className="mt-1 flex flex-col gap-2 rounded-[8px] bg-sunk/60 p-3">
      <p className="text-[12.5px] text-muted">New alerts pop up here with a sound. If nobody acts, they are passed up to a manager.</p>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" className={cx(settingBase, 'bg-ink text-paper hover:bg-ink/85')} onClick={() => { onClose(); playExample(); }}>
          <Icon name="play" className="size-3.5" />Play an example
        </button>
        <button type="button" className={setting} aria-pressed={sound} onClick={toggleSound}>
          {sound ? 'Sound on' : 'Sound off'}
        </button>
        {desktop === 'default' ? (
          <button type="button" className={setting} onClick={() => void enableDesktop()}>Show on my desktop too</button>
        ) : desktop === 'granted' ? (
          <span className="inline-flex h-9 items-center gap-1 px-1 text-[12.5px] text-muted"><Icon name="check" className="size-3.5" />Desktop alerts on</span>
        ) : desktop === 'denied' ? (
          <span className="inline-flex h-9 items-center px-1 text-[12.5px] text-muted">Desktop alerts are blocked in this browser&apos;s settings</span>
        ) : null}
      </div>
    </div>
  );
}
