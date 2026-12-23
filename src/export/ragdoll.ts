/** Ragdoll and hit shapes as a small JSON file, and a Godot script that shows how to use it. The measuring happens in core/bodyshapes.ts. */
import { makeRig } from '../core/anim';
import { bodyContacts, bodyShapes } from '../core/bodyshapes';
import type { AnyHuman } from '../core/base';
import { buildCharacter } from '../core/character';
import type { Recipe } from '../core/types';
import { boneName, type BoneNaming } from './names';

export const SHAPES_ABOUT = 'Solids for ragdolls and hit tests. Metres, kg, degrees; right-handed axes as in the GLB (+Y up, facing +Z). position and rotation (quaternion x y z w) are the middle of the solid in the space of its bone. box: size is the full width, height, depth. capsule: size is radius, full height with the caps, along its own Y. Joints: 0 degrees is the bind pose. hinge: turn the bone about axis (bone space; axisInParent is the same axis in the space of the skeleton bone above) between min and max. cone: axis is the direction it opens around (bone space), swing is measured from it to the side, and centre is the local rotation of the bone in the middle of its reach. mass 0: only for hits, moves with its parent. ignore: pairs that must not collide. standing: an upright cylinder around the standing person, arms included. In a crowd, the solids do not include the scale of the person, mass and standing do. Hats, hair, capes, bags and things in the hands are left out.';
/** `scale`: size of a node above the skeleton. The solids are in bone space and do not include it; mass and standing do */
export function shapeSheet(h: AnyHuman, r: Recipe, naming: BoneNaming, scale = 1) {
  const c = buildCharacter(h, r, { noCull: true }), solids = bodyShapes(c.body, c.parts.filter(p => p.kind === 'body'), c.parts.filter(p => p.kind === 'garment'), r), k = bodyContacts(makeRig(c.body, c.parts), solids), n = (b: string) => boneName(b, naming), m = (v: number) => +v.toFixed(3);
  return { mass: +(solids.reduce((a, s) => a + s.mass, 0) * scale ** 2).toFixed(1), standing: { height: m(k.height * scale), radius: m(k.radius * scale) }, solids: solids.map(s => ({ ...s, bone: n(s.bone), parent: s.parent && n(s.parent), mass: +(s.mass * scale ** 2).toFixed(2) })), ignore: k.ignore.map(p => p.map(n)) };
}
export const shapeFile = (h: AnyHuman, r: Recipe, naming: BoneNaming) => JSON.stringify({ about: SHAPES_ABOUT, version: 1, bones: naming, ...shapeSheet(h, r, naming) }, null, 1);

export const RAGDOLL_GD = `extends PhysicalBoneSimulator3D
## Ragdoll and hit test for characters exported from AvatarLab (Godot 4).
##
##   const Ragdoll = preload("res://people/avatar_ragdoll.gd")
##   var sheet = JSON.parse_string(FileAccess.get_file_as_string("res://people/Kael_Shapes.json"))
##   var ragdoll = Ragdoll.attach(skeleton, sheet)            # once, after other skeleton modifiers
##   var hit = Ragdoll.ray_hit(skeleton, sheet, from, to)     # {} or { bone, zone, point }
##   ragdoll.fall(velocity, push, point)                      # and ragdoll.recover() to get back up
##
## In a crowd, take the sheet from "shapes" of that person in the .crowd.json file.

var bodies := {}

static func attach(skeleton: Skeleton3D, sheet: Dictionary, layer := 1, mask := 1) -> PhysicalBoneSimulator3D:
	if not skeleton.is_inside_tree():
		push_error("Add the character to the scene before attaching a ragdoll, for example in _ready")
		return null
	var sim = new()
	sim.name = "Ragdoll"
	# physics bodies drop the scale of the nodes above them, so it goes into the shapes
	var scale := skeleton.global_basis.get_scale().x
	# Godot takes the pose at this moment as the middle of every joint, so the bones go there and back
	var before := []
	for i in skeleton.get_bone_count():
		before.append(skeleton.get_bone_pose_rotation(i))
	skeleton.reset_bone_poses()
	for s in sheet.solids:
		if s.joint and s.joint.type == "cone":
			skeleton.set_bone_pose_rotation(skeleton.find_bone(s.bone), _quat(s.joint.centre))
	skeleton.add_child(sim)
	for s in sheet.solids:
		if s.mass <= 0:
			continue
		var body := PhysicalBone3D.new()
		body.name = s.bone
		body.set("bone_name", s.bone)
		body.mass = s.mass
		body.friction = 0.9
		body.linear_damp = 0.15
		body.angular_damp = 1.5
		body.collision_layer = layer
		body.collision_mask = mask
		body.set_meta("zone", s.zone)
		var shape := CollisionShape3D.new()
		shape.shape = _shape(s, scale)
		shape.transform = _place(s, scale)
		body.add_child(shape)
		if s.joint and s.joint.type == "hinge":
			# the hinge turns about the Z axis of the joint, and Godot counts its limits the other way round
			body.joint_type = PhysicalBone3D.JOINT_TYPE_HINGE
			body.joint_rotation = Basis(Quaternion(Vector3.BACK, _vec(s.joint.axis).normalized())).get_euler()
			body.set("joint_constraints/angular_limit_enabled", true)
			body.set("joint_constraints/angular_limit_lower", -s.joint.max)
			body.set("joint_constraints/angular_limit_upper", -s.joint.min)
		elif s.joint:
			# the cone opens around the X axis of the joint
			body.joint_type = PhysicalBone3D.JOINT_TYPE_CONE
			body.joint_rotation = Basis(Quaternion(Vector3.RIGHT, _vec(s.joint.axis).normalized())).get_euler()
			body.set("joint_constraints/swing_span", s.joint.swing)
			body.set("joint_constraints/twist_span", s.joint.twist)
		sim.add_child(body)
		sim.bodies[s.bone] = body
	for pair in sheet.ignore:
		if sim.bodies.has(pair[0]) and sim.bodies.has(pair[1]):
			sim.bodies[pair[0]].add_collision_exception_with(sim.bodies[pair[1]])
	for i in before.size():
		skeleton.set_bone_pose_rotation(i, before[i])
	sim.active = false
	return sim

## Lets go. Every body gets the velocity (m/s), the one nearest to the point also the push (kg m/s).
func fall(velocity := Vector3.ZERO, push := Vector3.ZERO, point := Vector3.ZERO) -> void:
	active = true
	physical_bones_start_simulation()
	var nearest: PhysicalBone3D = null
	for b in bodies.values():
		b.apply_central_impulse(velocity * b.mass)
		if nearest == null or b.global_position.distance_squared_to(point) < nearest.global_position.distance_squared_to(point):
			nearest = b
	if nearest:
		nearest.apply_central_impulse(push)

func recover() -> void:
	physical_bones_stop_simulation()
	active = false

## Which part of the body does the line from one point to another (world space) meet first? Test a simple
## shape around the whole person before this one, see "standing" in the sheet.
static func ray_hit(skeleton: Skeleton3D, sheet: Dictionary, from: Vector3, to: Vector3) -> Dictionary:
	var best := {}
	var nearest := INF
	for s in sheet.solids:
		var at := skeleton.global_transform * skeleton.get_bone_global_pose(skeleton.find_bone(s.bone)) * _place(s)
		var a := at.affine_inverse() * from
		var b := at.affine_inverse() * to
		var hits := []
		if s.shape == "box":
			var size := _vec(s.size)
			var p = AABB(-size / 2, size).intersects_segment(a, b)
			if p != null:
				hits.append(p)
		else:
			var straight: float = s.size[1] - 2.0 * s.size[0]
			for list in [Geometry3D.segment_intersects_cylinder(a, b, straight, s.size[0]), Geometry3D.segment_intersects_sphere(a, b, Vector3.UP * straight / 2, s.size[0]), Geometry3D.segment_intersects_sphere(a, b, Vector3.DOWN * straight / 2, s.size[0])]:
				if not list.is_empty():
					hits.append(list[0])
		for p in hits:
			var point: Vector3 = at * p
			if from.distance_to(point) < nearest:
				nearest = from.distance_to(point)
				best = { "bone": s.bone, "zone": s.zone, "point": point }
	return best

static func _vec(a: Array) -> Vector3:
	return Vector3(a[0], a[1], a[2])

static func _quat(a: Array) -> Quaternion:
	return Quaternion(a[0], a[1], a[2], a[3]).normalized()

static func _place(s: Dictionary, scale := 1.0) -> Transform3D:
	return Transform3D(Basis(_quat(s.rotation)), _vec(s.position) * scale)

static func _shape(s: Dictionary, scale := 1.0) -> Shape3D:
	if s.shape == "box":
		var box := BoxShape3D.new()
		box.size = _vec(s.size) * scale
		return box
	var capsule := CapsuleShape3D.new()
	capsule.radius = s.size[0] * scale
	capsule.height = s.size[1] * scale
	return capsule
`;
