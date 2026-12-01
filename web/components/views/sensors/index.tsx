'use client';

/* Sensor map: live built-in and external sensor readings for every section of a plant, with alerts raised when a value
   crosses its limit. */
import { useState } from 'react';
import { LEVEL_LABEL, levelOf, limitsText, PLANTS, type Level, type LiveSensor, type Section } from '@/lib/iot/live';
import type { IndustryKey } from '@/lib/iot/sensor-map';
import { btn, Card, Chip, cx, meta, Num, PageHead, Panel, segBtn, segWrap } from '../../ui';
import { useLive, type Alert, type Reading } from './use-live';

const TONE: Record<Level, 'low' | 'watch' | 'act'> = { normal: 'low', warn: 'watch', alarm: 'act' };
const RANK: Record<Level, number> = { normal: 0, warn: 1, alarm: 2 };
const TILE: Record<Level, string> = { normal: 'bg-sunk', warn: 'bg-watch-bg', alarm: 'bg-act-bg' };
const BAR: Record<Level, string> = { normal: 'bg-low', warn: 'bg-watch', alarm: 'bg-act' };

const worst = (sensors: LiveSensor[], r: Record<string, Reading>): Level =>
  sensors.reduce<Level>((w, s) => (RANK[r[s.id]?.level ?? 'normal'] > RANK[w] ? r[s.id].level : w), 'normal');

export function SensorsView() {
  const [plant, setPlant] = useState<IndustryKey>('textile');
  const { sections, readings, alerts, test, ack } = useLive(plant);
  const [picked, setPicked] = useState<string | null>(null);
  const sec = sections.find((s) => s.id === picked) ?? sections[0];
  const all = sections.flatMap((s) => s.sensors);
  const count = (l: Level) => all.filter((s) => readings[s.id]?.level === l).length;
  const choosePlant = (k: IndustryKey) => { setPlant(k); setPicked(null); };

  return (
    <>
      <PageHead
        title="Sensor map"
        desc="Live built-in and external sensor readings for every section. An alert is raised when a value crosses its limit."
        tools={
          <div className={segWrap} role="group" aria-label="Plant">
            {PLANTS.map((p) => <button key={p.key} type="button" className={segBtn} aria-pressed={p.key === plant} onClick={() => choosePlant(p.key)}>{p.name}</button>)}
          </div>
        }
        aside={
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <Stat label="Sections" value={sections.length} />
            <Stat label="Sensors" value={all.length} />
            <Stat label="Warnings" value={count('warn')} tone={count('warn') ? 'watch' : undefined} />
            <Stat label="Alarms" value={count('alarm')} tone={count('alarm') ? 'act' : undefined} />
          </div>
        }
      />
      <Panel>
        <Alerts alerts={alerts} onOpen={(id) => setPicked(id)} onAck={ack} />

        <div className="grid grid-cols-[280px_minmax(0,1fr)] items-start gap-(--gutter) max-nav:grid-cols-1">
          <Card title="Sections">
            <SectionList title="Production" sections={sections.filter((s) => !s.utility)} readings={readings} alerts={alerts} current={sec.id} onPick={setPicked} />
            <SectionList title="Utilities" sections={sections.filter((s) => s.utility)} readings={readings} alerts={alerts} current={sec.id} onPick={setPicked} />
          </Card>
          <SectionView sec={sec} readings={readings} onTest={test} />
        </div>
      </Panel>
    </>
  );
}

function SectionList({ title, sections, readings, alerts, current, onPick }: {
  title: string; sections: Section[]; readings: Record<string, Reading>; alerts: Alert[]; current: string; onPick: (id: string) => void;
}) {
  return (
    <nav aria-label={title}>
      <div className="mb-1 text-[12px] font-medium text-muted">{title}</div>
      <ul className="flex flex-col">
        {sections.map((s) => {
          const level = worst(s.sensors, readings);
          const open = alerts.filter((a) => a.sensor.section === s.id && !a.clearedAt).length;
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-current={s.id === current ? 'true' : undefined}
                onClick={() => onPick(s.id)}
                className="flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-[13.5px] hover:bg-sunk aria-[current]:bg-sage"
              >
                <span className={cx('size-2 flex-none rounded-[2px]', BAR[level])} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                {open ? <span className="flex-none rounded-[6px] bg-act px-1.5 text-[11px] font-semibold text-paper tabular-nums">{open}</span> : null}
                <span className="sr-only">{LEVEL_LABEL[level]}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function SectionView({ sec, readings, onTest }: { sec: Section; readings: Record<string, Reading>; onTest: (id: string) => void }) {
  const level = worst(sec.sensors, readings);
  const builtIn = sec.sensors.filter((s) => s.kind === 'built-in');
  const external = sec.sensors.filter((s) => s.kind === 'external');
  return (
    <div className="flex min-w-0 flex-col gap-(--gutter)">
      <Card title={<>{sec.name} <Chip tone={TONE[level]}>{LEVEL_LABEL[level]}</Chip></>} sub={`${builtIn.length} built-in · ${external.length} external`}>
        <Group title="Built-in sensors" sub="Already in the machines. Read from the PLC, DCS or panel." sensors={builtIn} readings={readings} onTest={onTest} />
        <Group title="External sensors" sub="New sensors added for safety." sensors={external} readings={readings} onTest={onTest} />
      </Card>
    </div>
  );
}

function Group({ title, sub, sensors, readings, onTest }: { title: string; sub: string; sensors: LiveSensor[]; readings: Record<string, Reading>; onTest: (id: string) => void }) {
  return (
    <section aria-label={title}>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[14px] font-medium">{title}</h3>
        <span className={meta}>{sub}</span>
      </div>
      {sensors.length ? (
        <div className="grid grid-cols-3 gap-2.5 max-nav:grid-cols-2 max-compact:grid-cols-1">
          {sensors.map((s) => <Tile key={s.id} s={s} r={readings[s.id]} onTest={() => onTest(s.id)} />)}
        </div>
      ) : <p className={meta}>None in this section.</p>}
    </section>
  );
}

function Tile({ s, r, onTest }: { s: LiveSensor; r?: Reading; onTest: () => void }) {
  const level = r?.level ?? 'normal';
  return (
    <div className={cx('flex min-w-0 flex-col gap-2 rounded-md p-3.5 transition-colors', TILE[level])}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <b className="block truncate text-[13.5px] font-medium" title={s.name}>{s.name}</b>
          <span className="block truncate text-[12px] text-muted">{s.machine} · <span className="font-mono">{s.code}</span></span>
        </div>
        <Chip tone={TONE[level]}>{LEVEL_LABEL[level]}</Chip>
      </div>
      <Num value={r?.text ?? '–'} className={cx('text-[24px]', level === 'alarm' && 'text-act-ink', level === 'warn' && 'text-watch-ink')} />
      <Spark s={s} history={r?.history ?? []} />
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate text-[11.5px] text-muted" title={limitsText(s.profile)}>{limitsText(s.profile)}</span>
        <button type="button" className="flex-none rounded-[6px] px-2 py-0.5 text-[11.5px] font-medium text-ink-2 ring-1 ring-line hover:bg-paper" onClick={onTest} aria-label={`Test alert on ${s.name}`}>Test</button>
      </div>
    </div>
  );
}

/** Last readings as bars: height from normal to alarm, colour by level. */
function Spark({ s, history }: { s: LiveSensor; history: number[] }) {
  const p = s.profile;
  const h = (v: number) => {
    if ('events' in p) return v > 0 ? 1 : 0.25;
    const x = (v - p.normal) / (p.alarm - p.normal);
    return Math.max(0.12, Math.min(1, 0.3 + 0.7 * x));
  };
  return (
    <div className="flex h-8 items-end gap-[2px]" aria-hidden="true">
      {Array.from({ length: 30 }, (_, i) => {
        const v = history[history.length - 30 + i];
        if (v === undefined) return <span key={i} className="h-[12%] flex-1 rounded-[1px] bg-track" />;
        return <span key={i} className={cx('flex-1 rounded-[1px]', BAR[levelOf(p, v)])} style={{ height: `${h(v) * 100}%` }} />;
      })}
    </div>
  );
}

function Alerts({ alerts, onOpen, onAck }: { alerts: Alert[]; onOpen: (section: string) => void; onAck: (id: string) => void }) {
  const open = alerts.filter((a) => !a.clearedAt).sort((a, b) => RANK[b.level] - RANK[a.level]);
  const cleared = alerts.filter((a) => a.clearedAt).slice(0, 6);
  return (
    <Card title={<>Alerts <Chip tone={open.length ? 'act' : 'low'}>{open.length ? `${open.length} open` : 'All clear'}</Chip></>}>
      {alerts.length ? (
        <ul className="flex max-h-[300px] flex-col overflow-y-auto">
          {[...open, ...cleared].map((a) => (
            <li key={a.id} className={cx('flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-1 py-2.5 first:border-t-0', a.clearedAt && 'opacity-55')}>
              <span className="w-[64px] flex-none text-[12.5px] text-muted tabular-nums">{a.at}</span>
              <Chip tone={a.clearedAt ? 'low' : TONE[a.level]}>{a.clearedAt ? 'Cleared' : LEVEL_LABEL[a.level]}</Chip>
              <span className="min-w-0 flex-1">
                <b className="block text-[13.5px] font-medium">{a.section} · {a.sensor.name}</b>
                <span className={meta}>{a.sensor.machine} · {a.sensor.kind === 'built-in' ? 'Built-in' : 'External'} · {a.text}{a.clearedAt ? ` · back to normal ${a.clearedAt}` : ''}</span>
              </span>
              <span className="flex flex-none gap-1.5">
                <button type="button" className={btn('light', 'sm')} onClick={() => onOpen(a.sensor.section)}>Open</button>
                {!a.clearedAt ? (
                  a.ack ? <span className="h-8 px-2 text-[12.5px] leading-8 text-muted">Acknowledged</span>
                    : <button type="button" className={btn('dark', 'sm')} onClick={() => onAck(a.id)}>Acknowledge</button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : <p className={meta}>No alerts. Every sensor is inside its limits.</p>}
    </Card>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'act' | 'watch' }) {
  return (
    <div className="min-w-[88px]">
      <Num value={String(value)} className={cx('text-[40px]', tone === 'act' && 'text-act-ink', tone === 'watch' && 'text-watch-ink')} />
      <div className="mt-1 text-[13px] text-muted">{label}</div>
    </div>
  );
}
