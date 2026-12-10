'use client';

import { cx } from '../../ui';

/** What the user is waiting for, one label per finished step (code, then the scene's four assets in any order). */
const STAGES = ['Loading the 3D engine', 'Fetching site models', 'Setting up light and sky', 'Laying out the yard', 'Placing sensors', 'Starting the data flow'] as const;
/** Area tiles on the iso plate: column, row. Same 3 × 2 layout as the six areas on site. */
const TILES = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] as const;
const TILE = { w: 34, h: 17 } as const;
const PLATE = { x: 143, y: 118 } as const;
const ORB = { x: 160, y: 58 } as const;
/** Sensors at the plate edge, each sending a signal arc up into the engine. */
const SENSORS = [
  { x: 52, y: 128, c: '94 40' },
  { x: 274, y: 120, c: '238 34' },
  { x: 214, y: 174, c: '238 110' },
] as const;
const TILE_DELAY_S = 0.3;
const SPIN = 'origin-center [transform-box:fill-box] motion-safe:animate-orbit';

function tilePoints(col: number, row: number): string {
  const cx0 = PLATE.x + (col - row) * TILE.w;
  const cy0 = PLATE.y + (col + row) * TILE.h;
  return `${cx0},${cy0 - TILE.h} ${cx0 + TILE.w},${cy0} ${cx0},${cy0 + TILE.h} ${cx0 - TILE.w},${cy0}`;
}

/**
 * Cover for the 3D card while three.js and the site assets load: a small drawing of what is coming (sensors signalling
 * the engine over the site plate) and real progress, so the wait reads as work being done, not a frozen box.
 */
export function SceneLoader({ done, total }: { done: number; total: number }) {
  const share = total ? done / total : 0;
  const stage = STAGES[Math.min(done, STAGES.length - 1)];
  return (
    <div role="status" aria-live="polite" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-5 bg-sunk">
      <svg viewBox="0 0 320 210" className="h-auto w-[min(360px,80%)]" aria-hidden="true">
        {TILES.map(([c, r], i) => (
          <polygon
            key={i}
            points={tilePoints(c, r)}
            className={cx('stroke-paper stroke-2 motion-safe:animate-tile', i % 3 === 1 ? 'fill-teal/40' : 'fill-sage')}
            style={{ animationDelay: `${i * TILE_DELAY_S}s` }}
          />
        ))}
        <line x1={ORB.x} y1={ORB.y + 14} x2={ORB.x} y2={PLATE.y + TILE.h} className="stroke-teal/60" strokeWidth={1.5} strokeDasharray="2 4" />
        {SENSORS.map((s, i) => (
          <g key={i}>
            <path d={`M${s.x} ${s.y} Q ${s.c} ${ORB.x} ${ORB.y}`} fill="none" className="stroke-teal motion-safe:animate-signal" strokeWidth={1.5} strokeLinecap="round" strokeDasharray="4 8" />
            <rect x={s.x - 4} y={s.y - 10} width={8} height={12} rx={2} className="fill-ink" />
            <circle cx={s.x} cy={s.y - 13} r={2.5} className="fill-teal motion-safe:animate-pulse" style={{ animationDelay: `${i * 0.4}s` }} />
          </g>
        ))}
        <circle cx={ORB.x} cy={ORB.y} r={26} className="fill-teal/20 motion-safe:animate-pulse" />
        {/* The tilt sits on the group: a CSS animation on the ellipse itself would replace its transform attribute. */}
        <g transform={`rotate(-18 ${ORB.x} ${ORB.y})`}>
          <ellipse cx={ORB.x} cy={ORB.y} rx={34} ry={10} fill="none" className={cx('stroke-teal', SPIN)} strokeWidth={1.25} strokeDasharray="40 8" />
        </g>
        <g transform={`rotate(24 ${ORB.x} ${ORB.y})`}>
          <ellipse cx={ORB.x} cy={ORB.y} rx={30} ry={9} fill="none" className={cx('stroke-teal/70 [animation-direction:reverse]', SPIN)} strokeWidth={1} strokeDasharray="28 10" />
        </g>
        <circle cx={ORB.x} cy={ORB.y} r={12} className="fill-teal" />
        <circle cx={ORB.x - 3.5} cy={ORB.y - 3.5} r={4} className="fill-paper/70" />
      </svg>
      <div className="flex w-[min(280px,70%)] flex-col items-center gap-2">
        <span className="text-[13px] text-ink-2">{stage}…</span>
        <span className="h-1 w-full overflow-hidden rounded-full bg-line-2">
          <span className="block h-full rounded-full bg-ink transition-[width] duration-500 ease-out" style={{ width: `${Math.max(6, share * 100).toFixed(0)}%` }} />
        </span>
        <span className="text-[11.5px] text-muted tabular-nums">{Math.round(share * 100)}% · step {Math.min(done + 1, total)} of {total}</span>
      </div>
    </div>
  );
}
