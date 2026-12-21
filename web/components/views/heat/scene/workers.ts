/* Crews on site: workers (./worker-model.ts) who work at their machines and walk to the shade for the rest part of
   their area's work-rest band, or straight out when the band says Stop. Routes and timing: lib/heat/crew-plan.ts. */
import * as THREE from 'three';
import { CHAIR, HOUR_MIN, routeToRest, routeToWork, wantedPlace, type CrewMember, type Gesture, type Place } from '@/lib/heat/crew-plan';
import { loadWorkerKit, SCALE, type WorkerKit } from './worker-model';

/** In the model's sit clip the hips end 0.03 units above its feet, so this lifts them onto the chair seat. */
const SIT_Y = CHAIR.seat - 0.03 * SCALE;
const SLAB = { halfW: 7.8, halfD: 4.7, top: 0.08 } as const;
const SPEED = { walk: 1.5, hurry: 2.1 } as const;
/** The walk clip covers 0.62 model units per 0.67 s cycle (two steps, legs swing ±60°, measured), so its speed on the
    ground is this; the clip is played faster or slower to match the real pace and feet do not slide. */
const CLIP_WALK_MS = (0.62 * SCALE) / 0.667;
const TURN_PER_S = 8;
const FADE_S = 0.3;
const SEAT_S = 0.45;
/** At work, a short pause every few seconds (straighten up, look round), so nobody hammers away like a machine. */
const PAUSE = { every: 9, for: 1.6 } as const;

type Clip = Gesture | 'idle' | 'walk' | 'sit';
type Mode = 'at-work' | 'at-rest' | 'walking' | 'seating' | 'standing-up';

interface Worker {
  m: CrewMember;
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<Clip, THREE.AnimationAction>;
  clip: Clip | null;
  mode: Mode;
  /** Where the current walk ends. */
  goal: Place;
  route: THREE.Vector2[];
  step: number;
  /** Seating and standing up: progress 0 to 1. */
  tween: number;
  work: number;
}

export interface Crew {
  /** Minutes of work per hour per area, from its band (new workers get their own, stricter, band). */
  setWork: (work: Record<string, { all: number; newcomer: number }>) => void;
  tick: (dt: number, t: number) => void;
  /** Reduced motion: put everyone where their band says, without walking. */
  settle: (t: number) => void;
  resting: () => number;
  dispose: () => void;
}

const floorY = (x: number, z: number): number => (Math.abs(x) <= SLAB.halfW && Math.abs(z) <= SLAB.halfD ? SLAB.top : 0);
const yawTo = (from: THREE.Vector2, to: THREE.Vector2): number => Math.atan2(to.x - from.x, to.y - from.y);

function shortestTurn(from: number, to: number): number {
  return ((to - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
}

export function createCrew(scene: THREE.Scene, members: CrewMember[], onReady: () => void): Crew {
  const workers: Worker[] = [];
  let kit: WorkerKit | null = null;
  let alive = true;
  let workByArea: Record<string, { all: number; newcomer: number }> = {};

  loadWorkerKit()
    .then((k) => {
      if (!alive) { k.dispose(); return; }
      kit = k;
      for (const m of members) {
        const { root, body } = k.figure(m.isNew);
        const mixer = new THREE.AnimationMixer(body);
        const actions = new Map<Clip, THREE.AnimationAction>();
        for (const name of ['idle', 'walk', 'sit', m.gesture] as Clip[]) {
          const clip = k.clips.get(name);
          if (clip) actions.set(name, mixer.clipAction(clip));
        }
        root.position.set(m.spot[0], floorY(m.spot[0], m.spot[1]), m.spot[1]);
        root.rotation.y = yawTo(new THREE.Vector2(...m.spot), new THREE.Vector2(...m.face));
        scene.add(root);
        const w: Worker = { m, root, mixer, actions, clip: null, mode: 'at-work', goal: 'work', route: [], step: 0, tween: 0, work: HOUR_MIN };
        // Each starts at a different point of its gesture, so a crew never moves in lockstep.
        play(w, m.gesture);
        mixer.update(m.phase * 2);
        workers.push(w);
      }
      onReady();
    })
    .catch((err: unknown) => console.error('[heat scene] workers failed to load, the site shows without crews:', err));

  function play(w: Worker, clip: Clip, speed = 1): void {
    const next = w.actions.get(clip) ?? w.actions.get('idle');
    if (!next) return;
    next.timeScale = speed;
    if (w.clip === clip) return;
    const prev = w.clip ? w.actions.get(w.clip) : undefined;
    next.reset().play();
    if (clip === 'sit') { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; }
    if (prev) next.crossFadeFrom(prev, FADE_S, false);
    w.clip = clip;
  }

  function workOf(w: Worker): number {
    const a = workByArea[w.m.area];
    return a ? (w.m.isNew ? a.newcomer : a.all) : HOUR_MIN;
  }

  function startWalk(w: Worker, goal: Place): void {
    const path = goal === 'rest' ? routeToRest(w.m.spot, w.m.slot) : routeToWork(w.m.spot, w.m.slot);
    w.goal = goal;
    w.route = path.map(([x, z]) => new THREE.Vector2(x, z));
    w.step = 0;
    if (w.mode === 'at-rest' && w.m.slot.seat) { w.mode = 'standing-up'; w.tween = 0; play(w, 'idle'); return; }
    w.mode = 'walking';
  }

  function arrive(w: Worker): void {
    if (w.goal === 'work') { w.mode = 'at-work'; play(w, w.m.gesture); return; }
    if (w.m.slot.seat) { w.mode = 'seating'; w.tween = 0; play(w, 'sit'); return; }
    w.mode = 'at-rest';
    play(w, 'idle');
  }

  function face(w: Worker, target: [number, number], dt: number): void {
    const want = yawTo(new THREE.Vector2(w.root.position.x, w.root.position.z), new THREE.Vector2(...target));
    w.root.rotation.y += shortestTurn(w.root.rotation.y, want) * Math.min(1, dt * TURN_PER_S);
  }

  function walk(w: Worker, dt: number): void {
    const hurry = w.work <= 0 && w.goal === 'rest';
    const speed = hurry ? SPEED.hurry : SPEED.walk;
    play(w, 'walk', speed / CLIP_WALK_MS);
    let budget = speed * dt;
    const pos = new THREE.Vector2(w.root.position.x, w.root.position.z);
    while (budget > 0 && w.step < w.route.length) {
      const target = w.route[w.step];
      const left = pos.distanceTo(target);
      if (left <= budget) { pos.copy(target); budget -= left; w.step++; continue; }
      pos.add(target.clone().sub(pos).multiplyScalar(budget / left));
      budget = 0;
    }
    const next = w.route[Math.min(w.step, w.route.length - 1)];
    w.root.position.set(pos.x, floorY(pos.x, pos.y), pos.y);
    if (next && pos.distanceTo(next) > 0.01) {
      const want = yawTo(pos, next);
      w.root.rotation.y += shortestTurn(w.root.rotation.y, want) * Math.min(1, dt * TURN_PER_S);
    }
    if (w.step >= w.route.length) arrive(w);
  }

  function tick(dt: number, t: number): void {
    for (const w of workers) {
      w.work = workOf(w);
      const want = wantedPlace(w.work, t, w.m.phase);
      if (w.mode === 'at-work' && want === 'rest') startWalk(w, 'rest');
      else if (w.mode === 'at-rest' && want === 'work') startWalk(w, 'work');
      else if (w.mode === 'walking' && w.goal === 'work' && w.work <= 0) {
        // Stop while heading back to work: turn round and go back to the shade the way they came.
        const end = w.m.slot.path[w.m.slot.path.length - 1];
        w.route = [...w.route.slice(0, w.step).reverse(), new THREE.Vector2(...end)];
        w.goal = 'rest';
        w.step = 0;
      }

      if (w.mode === 'walking') walk(w, dt);
      else if (w.mode === 'seating' || w.mode === 'standing-up') {
        w.tween = Math.min(1, w.tween + dt / SEAT_S);
        const k = w.mode === 'seating' ? w.tween : 1 - w.tween;
        const e = k * k * (3 - 2 * k);
        // Lower back from in front of the chair onto the seat (or rise and step forward off it).
        const front = w.m.slot.path[w.m.slot.path.length - 1], seat = w.m.slot.seat ?? front;
        w.root.position.set(THREE.MathUtils.lerp(front[0], seat[0], e), THREE.MathUtils.lerp(0, SIT_Y, e), THREE.MathUtils.lerp(front[1], seat[1], e));
        face(w, w.m.slot.face, dt);
        if (w.tween >= 1) {
          if (w.mode === 'seating') w.mode = 'at-rest';
          else { w.mode = 'walking'; }
        }
      } else {
        if (w.mode === 'at-work') play(w, (t + w.m.phase * PAUSE.every) % PAUSE.every < PAUSE.for ? 'idle' : w.m.gesture);
        face(w, w.mode === 'at-work' ? w.m.face : w.m.slot.face, dt);
      }
      w.mixer.update(dt);
    }
  }

  function settle(t: number): void {
    for (const w of workers) {
      w.work = workOf(w);
      const place = wantedPlace(w.work, t, w.m.phase);
      const seated = place === 'rest' && w.m.slot.seat !== undefined;
      const [x, z] = place === 'work' ? w.m.spot : (w.m.slot.seat ?? w.m.slot.path[w.m.slot.path.length - 1]);
      w.root.position.set(x, seated ? SIT_Y : floorY(x, z), z);
      w.root.rotation.y = yawTo(new THREE.Vector2(x, z), new THREE.Vector2(...(place === 'work' ? w.m.face : w.m.slot.face)));
      w.mode = place === 'work' ? 'at-work' : 'at-rest';
      w.goal = place;
      play(w, place === 'work' ? w.m.gesture : seated ? 'sit' : 'idle');
      w.mixer.update(1);
    }
  }

  return {
    setWork: (work) => { workByArea = work; },
    tick,
    settle,
    resting: () => workers.filter((w) => w.mode === 'at-rest' || w.mode === 'seating').length,
    dispose: () => {
      alive = false;
      for (const w of workers) { w.mixer.stopAllAction(); scene.remove(w.root); }
      kit?.dispose();
    },
  };
}
