"""Poses, expressions and moving props. Everything is set directly for one moment in time. Runs inside Blender."""

import math

import bpy
from characters import BONES, JOINTS, link, paint, rock
from mathutils import Matrix, Quaternion, Vector

X, Y, Z = Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))
ARM, LEG = ("arm", "forearm", "hand"), ("thigh", "shin", "foot")


def joint(name, side=""):
    point = Vector(JOINTS[name])
    if side == ".R":
        point.x *= -1
    return point


def _bones():
    for name, start, end, parent in BONES:
        if name.endswith(".L"):
            for side in (".L", ".R"):
                over = parent[:-2] + side if parent.endswith(".L") else parent
                yield name[:-2] + side, joint(start, side), joint(end, side), over
        else:
            yield name, joint(start), joint(end), parent


SKELETON = list(_bones())
HEAD = {name: head for name, head, _, _ in SKELETON}
TAIL = {name: tail for name, _, tail, _ in SKELETON}
PARENT = {name: parent for name, _, _, parent in SKELETON}


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def ramp(t, start, end):
    """0 before `start`, 1 after `end`, smooth in between."""
    return ease((t - start) / (end - start))


def mix(a, b, t):
    return a + (b - a) * t


def turned(rotation, pivot):
    return Matrix.Translation(pivot) @ rotation.to_matrix().to_4x4() @ Matrix.Translation(-pivot)


def angles(pitch=0.0, roll=0.0, yaw=0.0):
    """Degrees. pitch > 0 leans forward, yaw > 0 turns to the character's left, roll > 0 tilts to their left."""
    r = math.radians
    return Quaternion(Z, r(yaw)) @ Quaternion(X, r(pitch)) @ Quaternion(Y, r(roll))


def basis(direction, normal):
    direction = direction.normalized()
    normal = (normal - direction * normal.dot(direction)).normalized()
    return Matrix((direction, normal, direction.cross(normal))).transposed()


class Actor:
    """Poses a character. Positions are in the world; angles are relative to the parent bone."""

    def __init__(self, character, at=(0, 0, 0), facing=0.0, scale=1.0):
        self.who, self.scale = character, scale
        self.place(at, facing)
        self.reset()

    def place(self, at, facing=None):
        rig = self.who.rig
        rig.location = at
        if facing is not None:
            rig.rotation_euler = (0, 0, math.radians(facing))
        rig.scale = (self.scale,) * 3
        self.world = Matrix.Translation(Vector(at)) @ rig.rotation_euler.to_matrix().to_4x4() @ Matrix.Scale(self.scale, 4)

    def reset(self):
        self.turns, self.reaches, self.offset = {}, {}, Vector((0, 0, 0))

    def turn(self, bone, pitch=0.0, roll=0.0, yaw=0.0):
        self.turns[bone] = angles(pitch, roll, yaw)

    def local(self, point):
        return self.world.inverted() @ Vector(point)

    def local_direction(self, direction):
        return (self.world.to_3x3().inverted() @ Vector(direction)).normalized()

    def reach(self, limb, side, target, bend, direction=None, normal=None, curl=0.0):
        """Put a wrist or ankle at `target`, with the elbow or knee towards `bend` (both in the world)."""
        self.reaches[(limb, side)] = (self.local(target), self.local(bend), self.local_direction(direction) if direction else None,
                                      self.local_direction(normal) if normal else None, curl)

    def _limb(self, done, limb, side, goal, hint, direction, normal, curl):
        upper, lower, end = (f"{part}.{side}" for part in limb)
        base = done[PARENT[upper]]
        start = base @ HEAD[upper]
        a, b = (TAIL[upper] - HEAD[upper]).length, (TAIL[lower] - HEAD[lower]).length
        to_goal = goal - start
        distance = min(max(to_goal.length, abs(a - b) + 1e-3), (a + b) * 0.9995)
        axis = to_goal.normalized()
        side_way = hint - start
        side_way = (side_way - axis * side_way.dot(axis)).normalized()
        along = (a * a - b * b + distance * distance) / (2 * distance)
        elbow = start + axis * along + side_way * math.sqrt(max(0.0, a * a - along * along))
        wrist = start + axis * distance

        def swing(parent, bone, begin, finish):
            before = parent.to_quaternion() @ (TAIL[bone] - HEAD[bone])
            rotation = before.rotation_difference(finish - begin) @ parent.to_quaternion()
            return Matrix.Translation(begin) @ rotation.to_matrix().to_4x4() @ Matrix.Translation(-HEAD[bone])

        done[upper] = swing(base, upper, start, elbow)
        done[lower] = swing(done[upper], lower, elbow, wrist)
        rest_direction = (TAIL[end] - HEAD[end]).normalized()
        rest_normal = Vector((-1 if side == "L" else 1, 0.15, 0)) if limb is ARM else Vector((0, 0, -1))
        if direction is None:
            rotation = done[lower].to_quaternion() @ self.turns.get(end, Quaternion())
        else:
            if normal is None:
                normal = done[lower].to_quaternion() @ rest_normal
            rotation = (basis(direction, normal) @ basis(rest_direction, rest_normal).transposed()).to_quaternion()
            if limb is ARM:  # share the twist with the forearm so the wrist does not collapse
                line = (wrist - elbow).normalized()
                now = done[lower].to_quaternion() @ rest_normal
                want = rotation @ rest_normal
                now, want = now - line * now.dot(line), want - line * want.dot(line)
                if now.length > 0.2 and want.length > 0.2:
                    angle = now.angle(want) * (1 if now.cross(want).dot(line) > 0 else -1)
                    done[lower] = turned(Quaternion(line, angle * 0.6), elbow) @ done[lower]
        done[end] = Matrix.Translation(wrist) @ rotation.to_matrix().to_4x4() @ Matrix.Translation(-HEAD[end])
        if limb is ARM:
            fold = rest_direction.cross(rest_normal).normalized()
            for bone, share in ((f"fingers.{side}", 1.0), (f"tips.{side}", 1.2)):
                done[bone] = done[PARENT[bone]] @ turned(Quaternion(fold, math.radians(curl * share)), HEAD[bone])

    def apply(self):
        rig, done = self.who.rig, {}
        for bone, _, _, parent in SKELETON:
            if bone in done:
                continue
            base = done[parent] if parent else Matrix.Translation(self.offset)
            part, _, side = bone.partition(".")
            limb = ARM if part == "arm" else LEG if part == "thigh" else None
            if limb and (limb[0], side) in self.reaches:
                self._limb(done, limb, side, *self.reaches[(limb[0], side)])
                continue
            done[bone] = base @ turned(self.turns.get(bone, Quaternion()), HEAD[bone])
        for bone, _, _, parent in SKELETON:
            rest = rig.data.bones[bone].matrix_local
            base = done[parent] if parent else Matrix.Identity(4)
            pose = rig.pose.bones[bone]
            pose.rotation_mode = "QUATERNION"
            pose.matrix_basis = rest.inverted() @ base.inverted() @ done[bone] @ rest
        self.done = done

    def point(self, bone, rest_point):
        """Where a point of the resting body is now, in the world. Call after apply()."""
        return self.world @ (self.done[bone] @ Vector(rest_point))

    def face(self, look=(0.0, 0.0), blink=0.0, mouth=0.0, sad=0.0, smile=0.0, brows=0.0, frown=0.0):
        """look = (degrees to the character's left, degrees up); brows > 0 raises them; frown > 0 angry, < 0 worried."""
        keys = self.who.body.data.shape_keys.key_blocks
        for name, value in (("open", mouth), ("blink", blink), ("sad", sad), ("smile", smile)):
            keys[name].slider_max = 1.5
            keys[name].value = value
        self.who.mouth.data.shape_keys.key_blocks["open"].value = mouth
        self.who.mouth.hide_render = mouth < 0.05
        for hair in self.who.jaw:
            hair.data.shape_keys.key_blocks["open"].value = mouth
        for eye in self.who.eyes.values():
            eye.rotation_euler = (math.radians(-look[1]), 0, math.radians(look[0]))
        for side, brow in self.who.brows.items():
            sign = 1 if side == "L" else -1
            place, rotation = self.who.brow_rest[side]
            brow.location = place + Vector((0, -0.002 * abs(brows), 0.012 * brows - 0.006 * max(0, frown)))
            brow.rotation_euler = (rotation.x, rotation.y - sign * math.radians(16 * frown), rotation.z)

    def look_at(self, target):
        """Eye angles that aim at a world point. Call after apply()."""
        middle = self.done["head"] @ Vector((0, -0.085, 1.63))
        way = self.done["head"].to_quaternion().inverted() @ (self.local(target) - middle)
        return (math.degrees(math.atan2(way.x, -way.y)), math.degrees(math.atan2(way.z, math.hypot(way.x, way.y))))


def blinks(t, times):
    return max((max(0.0, 1 - abs(t - when) / 0.10) for when in times), default=0.0)


def talking(t):
    """A mouth that opens and closes like speech, used when no recording is available."""
    return max(0.0, 0.55 * abs(math.sin(t * 9.3)) + 0.35 * math.sin(t * 5.1 + 0.7)) * (0.35 if math.sin(t * 2.2) < -0.75 else 1)


def flicker(t, seed=0):
    return 1 + 0.10 * math.sin(t * 11 + seed * 2.1) + 0.07 * math.sin(t * 23.7 + seed * 5.3) + 0.04 * math.sin(t * 41 + seed)


class Flames:
    def __init__(self, flames):
        self.flames = flames
        self.energy = {name: lamp.data.energy for name, (_, lamp) in flames.items()}

    def update(self, t, wind=0.0, level=1.0, levels=None):
        for i, (name, (holder, lamp)) in enumerate(self.flames.items()):
            strength = (levels or {}).get(name, level)
            wave = flicker(t, i)
            gust = wind * (0.75 + 0.45 * math.sin(t * 7 + i))
            holder.scale = (wave * strength ** 0.5, wave * strength ** 0.5, max(0.02, (0.9 + 0.2 * math.sin(t * 13 + i * 3)) * strength ** 0.5 * (1 - 0.25 * wind)))
            holder.rotation_euler = (0.06 * math.sin(t * 6 + i), gust * 0.95 + 0.07 * math.sin(t * 5 + i), 0)
            lamp.data.energy = self.energy[name] * strength * wave * (1 - 0.35 * wind * abs(math.sin(t * 9 + i)))


def curve_through(points, steps):
    """A smooth line through the given points."""
    points = [Vector(p) for p in points]
    points = [points[0] * 2 - points[1], *points, points[-1] * 2 - points[-2]]
    out, spans = [], len(points) - 3
    for k in range(steps):
        s = min(k / (steps - 1) * spans, spans - 1e-6)
        i, u = int(s), s - int(s)
        a, b, c, d = points[i:i + 4]
        out.append(0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - 3 * c + d - a) * u ** 3))
    return out


class Rope:
    """A thick twisted rope whose path can change on every frame."""

    SIDES = 8

    def __init__(self, name="rope", radius=0.020, steps=150, turns=70, colour=(0.40, 0.21, 0.085)):
        self.radius, self.steps, self.turns = radius, steps, turns
        light, dark = paint("rope", colour, rough=0.9, variation=0.2), paint("rope_dark", tuple(c * 0.45 for c in colour), rough=0.95, variation=0.2)
        faces = [(i * self.SIDES + k, i * self.SIDES + (k + 1) % self.SIDES, (i + 1) * self.SIDES + (k + 1) % self.SIDES, (i + 1) * self.SIDES + k)
                 for i in range(steps - 1) for k in range(self.SIDES)]
        self.mesh = bpy.data.meshes.new(name)
        self.mesh.from_pydata([(0, 0, 0)] * (steps * self.SIDES), [], faces)
        self.mesh.materials.append(light)
        self.mesh.materials.append(dark)
        for n, polygon in enumerate(self.mesh.polygons):
            polygon.material_index = 1 if (n % self.SIDES) % 4 == 0 else 0
            polygon.use_smooth = False
        self.object = link(bpy.data.objects.new(name, self.mesh))

    def follow(self, points):
        path = curve_through(points, self.steps)
        length = sum((b - a).length for a, b in zip(path, path[1:], strict=False))
        twist = 2 * math.pi * length / (self.radius * 9) / self.steps
        flat, normal = [], None
        for i, point in enumerate(path):
            along = (path[min(i + 1, self.steps - 1)] - path[max(i - 1, 0)]).normalized()
            if normal is None:
                normal = along.orthogonal().normalized()
            normal = (normal - along * normal.dot(along)).normalized()
            other = along.cross(normal)
            for k in range(self.SIDES):
                angle = 2 * math.pi * k / self.SIDES + twist * i
                bulge = self.radius * (1.0 if k % 4 else 0.74)
                flat.extend(point + (normal * math.cos(angle) + other * math.sin(angle)) * bulge)
        self.mesh.vertices.foreach_set("co", flat)
        self.mesh.update()


class Motes:
    """Dust, embers or sparks drifting through a box."""

    def __init__(self, name, count, box, size, colour, glow, rise=0.12, sway=0.06, seed=1):
        import random
        rng = random.Random(seed)
        self.box, self.rise, self.sway = box, rise, sway
        material = paint(name, colour, glow=glow, variation=0.0)
        self.items = []
        for i in range(count):
            mote = rock(f"{name}_{i}", (0, 0, 0), (size * rng.uniform(0.5, 1.2),) * 3, material, 0, i)
            mote.visible_shadow = False
            for attribute in ("visible_diffuse", "visible_glossy"):
                setattr(mote, attribute, False)
            self.items.append((mote, [rng.random() for _ in range(4)]))

    def update(self, t, amount=1.0):
        (x0, y0, z0), (x1, y1, z1) = self.box
        for i, (mote, (a, b, c, d)) in enumerate(self.items):
            height = (c + t * self.rise * (0.5 + d)) % 1.0
            mote.location = (mix(x0, x1, a) + self.sway * math.sin(t * (0.8 + d) + i), mix(y0, y1, b) + self.sway * math.cos(t * (0.6 + a) + i), mix(z0, z1, height))
            mote.hide_render = i >= amount * len(self.items)
