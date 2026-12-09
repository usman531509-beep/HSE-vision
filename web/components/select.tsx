'use client';

/* The app's dropdown. A native <select> opens a menu drawn by the operating system that cannot be styled, so every
   dropdown uses this instead: a button showing the current choice that opens a styled list.
   Follows the WAI-ARIA "select-only combobox" pattern: focus stays on the button; arrow keys, Home and End move
   through the list; Enter or Space picks; Escape closes; typing jumps to a matching choice. The list is rendered at
   the end of the page so a card's rounded clipping never cuts it off, and opens upwards when there is no room below. */
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { fieldLabel } from './camera/fields';
import { cx, Icon } from './ui';

/** Choices as [value, label] pairs, in display order. */
export type SelectOptions<T extends string> = readonly (readonly [T, string])[];

interface SelectProps<T extends string> {
  /** What the choice is; always given, so screen readers announce it even when hidden. */
  label: string;
  /** Keep the label for screen readers only, when an icon or the row already says what the field is. */
  hideLabel?: boolean;
  /** Label above the field (default) or beside it. */
  layout?: 'stack' | 'inline';
  value: T;
  options: SelectOptions<T>;
  onChange: (value: T) => void;
  size?: 'md' | 'sm';
  /** `bare` has no well of its own, for a field styled by its container (the welcome page search bar). */
  variant?: 'field' | 'bare';
  disabled?: boolean;
  /** Id of a hint that explains the choice. */
  describedBy?: string;
  /** Classes for the wrapper, for width and flex. */
  className?: string;
}

const GAP = 4;
const EDGE = 8;
const MAX_LIST_H = 320;
const TYPEAHEAD_RESET_MS = 600;

const TRIGGER = {
  field: 'rounded-[8px] bg-sunk px-3.5 text-[13px] text-ink hover:bg-line aria-expanded:bg-line',
  bare: 'h-full bg-transparent',
} as const;

interface Place { left: number; minWidth: number; top?: number; bottom?: number; maxHeight: number }

/** Where the list goes: under the button, or above it when there is not enough room below. */
function placeUnder(button: HTMLElement): Place {
  const r = button.getBoundingClientRect();
  const below = window.innerHeight - r.bottom - EDGE;
  const above = r.top - EDGE;
  const left = Math.max(EDGE, Math.min(r.left, window.innerWidth - EDGE - r.width));
  if (below < 160 && above > below) return { left, minWidth: r.width, bottom: window.innerHeight - r.top + GAP, maxHeight: Math.min(MAX_LIST_H, above) };
  return { left, minWidth: r.width, top: r.bottom + GAP, maxHeight: Math.min(MAX_LIST_H, below) };
}

export function Select<T extends string>({
  label, hideLabel, layout = 'stack', value, options, onChange, size = 'md', variant = 'field', disabled, describedBy, className,
}: SelectProps<T>) {
  const id = useId();
  const labelId = `${id}-label`;
  const listId = `${id}-list`;
  const optionId = (i: number) => `${id}-opt-${i}`;
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<Place | null>(null);

  const selectedIndex = Math.max(0, options.findIndex(([v]) => v === value));
  const current = options.find(([v]) => v === value)?.[1] ?? '';

  const show = (at = selectedIndex) => {
    if (disabled || !options.length) return;
    setActive(at);
    setOpen(true);
    // Safari does not focus a clicked button; the keys only work while it has focus.
    button.current?.focus();
  };
  const hide = () => setOpen(false);
  const choose = (i: number) => {
    const option = options[i];
    hide();
    if (option && option[0] !== value) onChange(option[0]);
  };

  // Placed before paint so the list never flashes in the wrong spot, and kept beside the button while the page moves.
  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const follow = () => button.current && setPlace(placeUnder(button.current));
    follow();
    window.addEventListener('resize', follow);
    window.addEventListener('scroll', follow, true);
    return () => {
      window.removeEventListener('resize', follow);
      window.removeEventListener('scroll', follow, true);
    };
  }, [open]);

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  // A press anywhere else closes the list. Losing focus also closes it (onBlur), but a press on a part of the page
  // that cannot take focus does not always move focus away, so both are needed.
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!button.current?.contains(target) && !list.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);

  /** Typing letters jumps to the next choice that starts with them; a pause starts a new search. */
  const typeahead = (key: string): number | undefined => {
    const now = Date.now();
    const t = typed.current;
    t.text = now - t.at > TYPEAHEAD_RESET_MS ? key.toLowerCase() : t.text + key.toLowerCase();
    t.at = now;
    const from = open ? active : selectedIndex;
    // A single repeated letter cycles through the choices starting with it.
    const start = t.text.length === 1 ? from + 1 : from;
    for (let k = 0; k < options.length; k++) {
      const i = (start + k) % options.length;
      if (options[i][1].toLowerCase().startsWith(t.text)) return i;
    }
    return undefined;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const last = options.length - 1;
    const printable = e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        show();
      } else if (printable) {
        const i = typeahead(e.key);
        if (i !== undefined) show(i);
      }
      return;
    }
    const move = (to: number) => { e.preventDefault(); setActive(Math.max(0, Math.min(last, to))); };
    switch (e.key) {
      case 'ArrowDown': return move(active + 1);
      case 'ArrowUp': return move(active - 1);
      case 'Home': return move(0);
      case 'End': return move(last);
      case 'PageDown': return move(active + 10);
      case 'PageUp': return move(active - 10);
      case 'Enter':
      case ' ':
        e.preventDefault();
        return choose(active);
      case 'Escape':
        // Only the list closes, not a dialog the dropdown sits in.
        e.preventDefault();
        e.stopPropagation();
        return hide();
      case 'Tab':
        return hide();
      default:
        if (printable) {
          const i = typeahead(e.key);
          if (i !== undefined) setActive(i);
        }
    }
  };

  return (
    <div className={cx(layout === 'inline' ? 'flex items-center gap-2.5' : 'flex flex-col gap-1', className)}>
      <span id={labelId} className={hideLabel ? 'sr-only' : cx(fieldLabel, 'flex-none')}>{label}</span>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? optionId(active) : undefined}
        disabled={disabled}
        onClick={() => (open ? hide() : show())}
        onKeyDown={onKeyDown}
        // Clicking an option keeps focus here (see the list's onMouseDown), so losing focus means the user left.
        onBlur={hide}
        className={cx(
          'flex w-full min-w-0 items-center gap-2 text-left transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50',
          TRIGGER[variant],
          variant === 'field' && (size === 'sm' ? 'h-9' : 'h-11'),
        )}
      >
        <span className="min-w-0 flex-1 truncate">{current}</span>
        <Icon name="chevron" className={cx('size-4 flex-none text-muted transition-transform duration-150', open && 'rotate-180')} />
      </button>
      {open && place
        ? createPortal(
          <ul
            ref={list}
            id={listId}
            role="listbox"
            aria-labelledby={labelId}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            style={{ left: place.left, top: place.top, bottom: place.bottom, minWidth: place.minWidth, maxHeight: place.maxHeight }}
            className="fixed z-1000 max-w-[min(420px,calc(100vw-16px))] overflow-y-auto overscroll-contain rounded-sm bg-paper p-1 shadow-[0_2px_6px_rgb(0_0_0/0.06),0_16px_40px_-12px_rgb(0_0_0/0.22)]"
          >
            {options.map(([v, text], i) => {
              const selected = v === value;
              return (
                <li
                  key={v}
                  id={optionId(i)}
                  role="option"
                  aria-selected={selected}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(i)}
                  className={cx(
                    'flex min-h-9 cursor-pointer items-center gap-2 rounded-[6px] py-1.5 pr-3 pl-2 text-[13px] text-ink',
                    i === active && 'bg-sunk',
                    selected && 'font-medium',
                  )}
                >
                  {/* The tick, not only the weight, marks the current choice. */}
                  <span className="flex size-4 flex-none items-center justify-center">{selected ? <Icon name="check" className="size-4" stroke={2} /> : null}</span>
                  <span className="whitespace-nowrap">{text}</span>
                </li>
              );
            })}
          </ul>,
          document.body,
        )
        : null}
    </div>
  );
}
