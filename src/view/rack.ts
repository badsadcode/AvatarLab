/** A set of props standing in the scene: one group per rigid piece, moved to where the clip wants it. */
import * as THREE from 'three';
import type { PropNode, Sock } from '../core/props-kit';
import type { Part } from '../core/types';

/** pieces big enough to hide the character: they turn to glass while they stand between it and the camera */
const TALL = /^(Wall|Door|Window|Shelf|Wardrobe|Ledge|Cliff|Climbing wall|Holds|Crate|Car boot|Lid|Console|Workbench)/;
export class Rack {
  readonly group = new THREE.Group(); readonly pieces: { n: PropNode; g: THREE.Group; meshes: THREE.Mesh[]; tall: boolean; k: number }[] = []; private ray = new THREE.Raycaster();
  constructor(nodes: PropNode[], geometry: (p: Part) => THREE.BufferGeometry, private paint: (p: Part, old: THREE.Material) => THREE.Material, private gone: () => void = () => {}) {
    for (const n of nodes) { const g = new THREE.Group(), meshes: THREE.Mesh[] = []; g.name = n.name; g.matrixAutoUpdate = false; for (const p of n.parts) { const m = new THREE.Mesh(geometry(p), paint(p, new THREE.Material())), glass = p.material.kind === 'glass'; m.userData.part = p; m.castShadow = !glass; m.receiveShadow = true; m.name = p.name; if (glass) m.renderOrder = 2; g.add(m); meshes.push(m); } this.group.add(g); this.pieces.push({ n, g, meshes, tall: TALL.test(n.name), k: 1 }); }
  }
  /** t = clip time, bones = where the character's bones are in the world */
  move(t: number, bone: (name: string) => THREE.Matrix4) { this.group.updateMatrixWorld(true); const inv = this.group.matrixWorld.clone().invert(), sock: Sock = b => inv.clone().multiply(bone(b)); for (const { n, g } of this.pieces) { const m = n.at(t, sock); g.visible = !!m; if (m) { g.matrix.copy(m); g.updateMatrixWorld(true); } } }
  /** see-through while it hides at least two of these points */
  clear(from: THREE.Vector3, points: THREE.Vector3[]) {
    for (const p of this.pieces) { if (!p.tall || !p.g.visible) continue; let n = 0; for (const q of points) { const d = q.clone().sub(from), l = d.length(); this.ray.set(from, d.divideScalar(l)); this.ray.near = 0; this.ray.far = l - 0.12; for (const m of p.meshes) (m.material as THREE.Material).side = THREE.DoubleSide; if (this.ray.intersectObjects(p.meshes, false).length) n++; }
      const k = n > 1 ? 0.16 : 1; for (const m of p.meshes) { const a = m.material as THREE.Material, part = m.userData.part as Part; a.side = part.material.doubleSided ? THREE.DoubleSide : THREE.FrontSide; if (k === p.k || part.material.kind === 'glass') continue; a.transparent = k < 1; a.opacity = k; a.depthWrite = k === 1; a.needsUpdate = true; m.castShadow = k === 1; } p.k = k; }
  }
  repaint() { for (const p of this.pieces) { p.k = 1; for (const m of p.meshes) m.material = this.paint(m.userData.part, m.material as THREE.Material); } }
  /** extent of the pieces in the scene */
  box(names?: RegExp) { const b = new THREE.Box3(); this.group.updateMatrixWorld(true); for (const p of this.pieces) if (p.g.visible && (!names || names.test(p.n.name))) b.union(new THREE.Box3().setFromObject(p.g, true)); return b; }
  dispose() { this.gone(); this.group.removeFromParent(); for (const p of this.pieces) for (const m of p.meshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }
}
