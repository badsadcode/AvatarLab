/** A second person in the view: the partner of an animation for two. Only looked at, never edited or exported from here. */
import * as THREE from 'three';
import type { BodyState } from '../core/body';
import type { Part, Recipe } from '../core/types';

export class Guest {
  readonly group = new THREE.Group(); readonly meshes: THREE.SkinnedMesh[] = []; private bones: THREE.Bone[];
  constructor(readonly body: BodyState, parts: Part[], readonly recipe: Recipe, geometry: (p: Part) => THREE.BufferGeometry, private paint: (p: Part, old: THREE.Material) => THREE.Material) {
    this.bones = body.bones.map(x => { const o = new THREE.Bone(); o.name = x.name; return o; });
    body.bones.forEach((x, i) => { const o = this.bones[i]; (x.parent < 0 ? this.group : this.bones[x.parent]).add(o); o.position.copy(x.parent < 0 ? x.bindPos : x.offset); o.quaternion.copy(x.parent < 0 ? x.bindRot : body.bones[x.parent].bindRot.clone().invert().multiply(x.bindRot)); });
    this.group.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(this.bones, this.bones.map(x => x.matrixWorld.clone().invert()));
    for (const p of parts) { const m = new THREE.SkinnedMesh(geometry(p), paint(p, new THREE.MeshStandardMaterial())); m.userData.part = p; m.name = p.id; m.frustumCulled = false; m.receiveShadow = true; m.castShadow = p.material.kind !== 'lash'; this.group.add(m); m.bind(skeleton, new THREE.Matrix4()); this.meshes.push(m); }
  }
  pose(f: { rot: THREE.Quaternion[]; root: THREE.Vector3; pelvis: THREE.Vector3 }, at: { x: number; z: number; yaw: number }) { f.rot.forEach((q, i) => this.bones[i].quaternion.copy(q)); this.bones[0].position.copy(f.root); this.bones[1].position.copy(f.pelvis); this.group.position.set(at.x, 0, at.z); this.group.rotation.set(0, (at.yaw * Math.PI) / 180, 0); this.group.updateMatrixWorld(true); }
  repaint() { for (const m of this.meshes) m.material = this.paint(m.userData.part, m.material as THREE.Material); }
  dispose() { this.group.removeFromParent(); for (const m of this.meshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.skeleton.dispose(); } }
}
