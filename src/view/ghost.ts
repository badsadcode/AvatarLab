/** A see-through copy of the character in another pose: how the animation looked before somebody changed it. Shares its geometry with the original. */
import * as THREE from 'three';

export class Ghost {
  group = new THREE.Group(); private bones: THREE.Bone[]; private pairs: [THREE.SkinnedMesh, THREE.SkinnedMesh][] = [];
  // pushed back a little, so it stays hidden wherever both are in the same place
  private mat = new THREE.MeshLambertMaterial({ color: 0x7db4ff, emissive: 0x24446e, transparent: true, opacity: 0.24, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3 });
  constructor(private of: THREE.Bone[], root: THREE.Object3D, skeleton: THREE.Skeleton, meshes: Iterable<THREE.SkinnedMesh>) {
    this.bones = of.map(b => { const o = new THREE.Bone(); o.name = b.name; return o; }); of.forEach((b, i) => { const p = of.indexOf(b.parent as THREE.Bone); (p < 0 ? this.group : this.bones[p]).add(this.bones[i]); }); const sk = new THREE.Skeleton(this.bones, skeleton.boneInverses);
    for (const m of meshes) { if (m.userData.part?.material.kind === 'lash') continue; const g = new THREE.SkinnedMesh(m.geometry, this.mat); g.bind(sk, new THREE.Matrix4()); g.frustumCulled = false; g.renderOrder = 5; this.group.add(g); this.pairs.push([m, g]); } void root;
  }
  pose(rot: THREE.Quaternion[], root: THREE.Vector3, pelvis: THREE.Vector3) { this.of.forEach((b, i) => { this.bones[i].position.copy(b.position); this.bones[i].quaternion.copy(rot[i]); }); this.bones[0].position.copy(root); this.bones[1].position.copy(pelvis); for (const [m, g] of this.pairs) g.visible = m.visible; this.group.updateMatrixWorld(true); }
  dispose() { this.group.removeFromParent(); this.mat.dispose(); }
}
