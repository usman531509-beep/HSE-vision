/* The worker figure: CC0 Kenney "Mini Characters" worker (hard hat, hi-vis; public/heat/workers, licence beside it),
   scaled to a 1.6 m person, with a soft contact shadow and, for someone new to the heat, a lime ring. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { disposeTree } from './assets';
import { canvasTexture, token } from './kit';

const MODEL_URL = '/heat/workers/character-worker.glb';
/** The model is 0.824 units tall; this makes a worker 1.6 m, in scale with the equipment. */
export const SCALE = 1.6 / 0.824;
const SHADOW = { size: 0.75, opacity: 0.32 } as const;

export interface WorkerKit {
  /** A new figure, its own skeleton, and the clips it can play. */
  figure: (isNew: boolean) => { root: THREE.Group; body: THREE.Object3D };
  clips: Map<string, THREE.AnimationClip>;
  dispose: () => void;
}

/** Loads the model once; every worker is a skinned clone sharing its geometry, materials and texture. */
export async function loadWorkerKit(): Promise<WorkerKit> {
  const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
  gltf.scene.traverse((o) => {
    const map = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map;
    // The colour map is a palette of flat swatches: nearest filtering keeps each colour clean.
    if (map) { map.magFilter = THREE.NearestFilter; map.minFilter = THREE.NearestFilter; map.generateMipmaps = false; }
  });
  const blobTex = canvasTexture(64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,1)');
    r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
  });
  // A soft contact shadow: the site's shadow map is drawn once, so moving people cannot use it.
  const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: SHADOW.opacity, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ color: token('lime'), transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide });
  const plane = new THREE.PlaneGeometry(SHADOW.size, SHADOW.size);
  const ring = new THREE.RingGeometry(0.3, 0.38, 40);
  const decal = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = y;
    m.renderOrder = 2;
    return m;
  };

  return {
    figure: (isNew) => {
      const root = new THREE.Group();
      const body = cloneSkinned(gltf.scene);
      body.scale.setScalar(SCALE);
      root.add(body, decal(plane, blobMat, 0.012));
      // Someone still acclimatising wears a lime ring, the colour the app uses for "new to the heat".
      if (isNew) root.add(decal(ring, ringMat, 0.014));
      return { root, body };
    },
    clips: new Map(gltf.animations.map((a) => [a.name, a])),
    dispose: () => {
      disposeTree(gltf.scene);
      [blobTex, blobMat, ringMat, plane, ring].forEach((o) => o.dispose());
    },
  };
}
