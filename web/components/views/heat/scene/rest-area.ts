/* The rest area beside the site: a shade canopy, plastic chairs, a water dispenser and a table, where crews go
   for the rest part of their work-rest cycle. The canopy casts real shade (it is in the static shadow map).
   Layout is in metres, scene axes; the site slab ends at x = -7.8, so the area sits just off its left edge. */
import * as THREE from 'three';
import { CHAIR } from '@/lib/heat/crew-plan';
import { place, type Models } from './assets';
import { token } from './kit';

/** Canopy footprint (x from, x to, z from, z to) and height. */
const CANOPY = { x0: -11.4, x1: -8.8, z0: -4.5, z1: 1.3, h: 2.5, sag: 0.14 } as const;
const POLE_R = 0.035;
const WATER_AT = { x: -9.35, z: -4.05 } as const;
const TABLE_AT = { x: -10.4, z: -4.05 } as const;
/** Rest area name tag, above the canopy's front edge. */
export const REST_LABEL_AT: [number, number, number] = [(CANOPY.x0 + CANOPY.x1) / 2, CANOPY.h + 0.5, CANOPY.z1];
/** Natural colours of the water and its bottle. Not UI tokens: these describe the world, not the interface. */
const NATURE = { water: 0x4f9fcf, steel: 0x9aa3a6 } as const;

function sagGeometry(w: number, d: number, sag: number): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, d, 16, 24);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = (2 * p.getX(i)) / w, v = (2 * p.getY(i)) / d;
    // Cloth hangs lowest in the middle, flat at the frame.
    p.setZ(i, -sag * (1 - u * u) * (1 - v * v));
  }
  g.computeVertexNormals();
  return g;
}

/** Canopy, water dispenser and bottles: drawn here, so the shade is there before any model downloads. */
export function buildShelter(root: THREE.Object3D): { dispose: () => void }[] {
  const steel = new THREE.MeshStandardMaterial({ color: NATURE.steel, roughness: 0.45, metalness: 0.7 });
  const cloth = new THREE.MeshStandardMaterial({ color: token('sage'), roughness: 0.95, side: THREE.DoubleSide });
  const body = new THREE.MeshStandardMaterial({ color: token('paper'), roughness: 0.4 });
  const water = new THREE.MeshStandardMaterial({ color: NATURE.water, roughness: 0.08, transparent: true, opacity: 0.78 });
  const pole = new THREE.CylinderGeometry(POLE_R, POLE_R, 1, 10);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const jug = new THREE.CylinderGeometry(1, 1, 1, 24);
  const w = CANOPY.x1 - CANOPY.x0, d = CANOPY.z1 - CANOPY.z0;
  const cx = (CANOPY.x0 + CANOPY.x1) / 2, cz = (CANOPY.z0 + CANOPY.z1) / 2;
  const add = (m: THREE.Mesh, shadow = true): THREE.Mesh => { m.castShadow = shadow; m.receiveShadow = true; root.add(m); return m; };

  for (const x of [CANOPY.x0, CANOPY.x1]) {
    for (const z of [CANOPY.z0, CANOPY.z1]) {
      const p = add(new THREE.Mesh(pole, steel));
      p.scale.y = CANOPY.h;
      p.position.set(x, CANOPY.h / 2, z);
    }
    // Side rails along the long edges hold the cloth.
    const rail = add(new THREE.Mesh(pole, steel));
    rail.scale.y = d;
    rail.rotation.x = Math.PI / 2;
    rail.position.set(x, CANOPY.h, cz);
  }
  const tarp = add(new THREE.Mesh(sagGeometry(w, d, CANOPY.sag), cloth));
  tarp.rotation.x = -Math.PI / 2;
  tarp.position.set(cx, CANOPY.h, cz);

  // Office-style water dispenser: white body, tap, upturned blue bottle.
  const stand = add(new THREE.Mesh(box, body));
  stand.scale.set(0.32, 0.95, 0.32);
  stand.position.set(WATER_AT.x, 0.475, WATER_AT.z);
  const tap = add(new THREE.Mesh(box, steel), false);
  tap.scale.set(0.05, 0.05, 0.08);
  tap.position.set(WATER_AT.x + 0.17, 0.72, WATER_AT.z);
  const bottle = add(new THREE.Mesh(jug, water));
  bottle.scale.set(0.14, 0.42, 0.14);
  bottle.position.set(WATER_AT.x, 0.95 + 0.25, WATER_AT.z);
  const neck = add(new THREE.Mesh(jug, water), false);
  neck.scale.set(0.05, 0.08, 0.05);
  neck.position.set(WATER_AT.x, 0.99, WATER_AT.z);

  // Personal water bottles waiting on the table.
  for (let i = 0; i < 4; i++) {
    const b = add(new THREE.Mesh(jug, i % 2 ? steel : water), false);
    b.scale.set(0.035, 0.22, 0.035);
    b.position.set(TABLE_AT.x - 0.3 + i * 0.18, 0.53 + 0.11, TABLE_AT.z + (i % 2 ? 0.08 : -0.06));
  }
  return [steel, cloth, body, water, pole, box, jug];
}

/** Chairs and the table, from the downloaded models; goes in the site group so HD models can replace them. */
export function furnishRest(root: THREE.Object3D, models: Models): void {
  for (let i = 0; i < CHAIR.count; i++) {
    // The chair's front is +z in the model; a quarter turn faces it at the site.
    const c = place(models, 'plastic_monobloc_chair_01', { at: [CHAIR.x, CHAIR.z0 + i * CHAIR.step], size: 0.88, rotY: Math.PI / 2 });
    if (c) root.add(c);
  }
  const t = place(models, 'small_wooden_table_01', { at: [TABLE_AT.x, TABLE_AT.z], size: 0.53 });
  if (t) root.add(t);
}
