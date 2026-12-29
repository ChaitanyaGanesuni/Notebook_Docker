"""Procedural backgrounds and compositing for the mock image provider."""

import cv2
import numpy as np

from src.models import CharacterProfile

from .placeholder_figures import draw_figure, smooth_polygon

# sky top, sky horizon, haze, light tint on objects, ambient level, sun/moon colour or None, god-ray strength
LIGHTING = {
    "golden_hour": ((58, 62, 104), (250, 164, 84), (236, 158, 100), (1.12, 0.96, 0.78), 0.92, (255, 226, 160), 0.55),
    "dawn_rays": ((92, 112, 158), (255, 206, 158), (246, 204, 176), (1.10, 1.00, 0.90), 1.0, (255, 240, 206), 0.7),
    "moonlit_night": ((10, 16, 44), (48, 78, 128), (54, 82, 128), (0.66, 0.82, 1.18), 0.62, (226, 236, 255), 0.25),
    "storm_night": ((10, 13, 30), (54, 64, 92), (58, 68, 96), (0.68, 0.80, 1.08), 0.58, None, 0.0),
    "lamp_glow": ((14, 14, 32), (112, 62, 34), (104, 60, 40), (1.12, 0.88, 0.66), 0.72, None, 0.25),
    "lamp_and_moon": ((10, 14, 42), (52, 60, 112), (50, 58, 104), (1.10, 0.90, 0.74), 0.68, None, 0.2),
    "divine_light": ((74, 48, 52), (255, 198, 96), (255, 196, 110), (1.18, 1.02, 0.80), 1.0, (255, 242, 196), 1.0),
}
INTERIORS = {"temple_sanctum", "palace_court"}
_KEYWORDS = {
    "ruined_temple": ("ruin",), "temple_sanctum": ("sanctum", "shrine", "inside", "garbha"),
    "temple_courtyard": ("temple", "courtyard", "mandir"), "himalaya": ("himalaya", "mountain", "snow", "kailash", "peak"),
    "forest": ("forest", "jungle", "tree"), "village": ("village", "hut", "town"),
    "ocean_shore": ("ocean", "sea", "beach", "shore"), "lotus_lake": ("lake", "lotus", "river", "ghat", "pond"),
    "palace_court": ("palace", "court", "throne", "hall"),
}


def closest_environment(text: str) -> str:
    """Map a free-text environment to the nearest one that can be drawn."""
    if text in _KEYWORDS:
        return text
    lowered = text.lower()
    return next((key for key, words in _KEYWORDS.items() if any(w in lowered for w in words)), "temple_courtyard")


def _rgb(colour) -> np.ndarray:
    return np.asarray(colour, np.float32) / 255


class ScenePainter:
    def __init__(self, width: int, height: int, lighting: str, seed: int):
        self.w, self.h = width, height
        self.rng = np.random.default_rng(seed)
        self.lighting = lighting if lighting in LIGHTING else "golden_hour"
        top, horizon, haze, tint, self.ambient, sun, self.rays = LIGHTING[self.lighting]
        self.top, self.horizon, self.haze = _rgb(top), _rgb(horizon), _rgb(haze)
        self.tint = np.array(tint, np.float32)
        self.sun = None if sun is None else _rgb(sun)
        self.yy, self.xx = np.mgrid[0:height, 0:width].astype(np.float32)
        self.yy /= height
        self.xx /= width
        self.sun_at = (float(self.rng.uniform(0.3, 0.7)), 0.3)
        self.image = np.zeros((height, width, 3), np.float32)
        self.grain = self.noise(26, 3) * 2 - 1  # shared surface texture

    # --- building blocks -----------------------------------------------------------------------------

    def noise(self, scale: float, octaves: int = 4, stretch: float = 1.0) -> np.ndarray:
        """Smooth fractal noise in 0..1; `scale` is the number of blobs across the width."""
        total, weight = np.zeros((self.h, self.w), np.float32), 0.0
        for octave in range(octaves):
            cells = scale * 2**octave
            grid = self.rng.random((max(2, int(cells * self.h / self.w)) + 2, max(2, int(cells / stretch)) + 2), np.float32)
            amplitude = 0.55**octave
            total += amplitude * cv2.resize(grid, (self.w, self.h), interpolation=cv2.INTER_CUBIC)
            weight += amplitude
        return np.clip(total / weight, 0, 1)

    def blend(self, colour, alpha: np.ndarray) -> None:
        colour = np.asarray(colour, np.float32)
        self.image += (colour - self.image) * alpha[..., None]

    def glow(self, x: float, y: float, radius: float, colour, strength: float = 1.0) -> None:
        """Additive light. Limited to its own neighbourhood, so many small lamps stay cheap."""
        reach = radius * 3.2
        x0, x1 = (int(np.clip((x + s * reach) * self.w, 0, self.w)) for s in (-1, 1))
        y0, y1 = (int(np.clip(y * self.h + s * reach * self.w, 0, self.h)) for s in (-1, 1))
        if x0 >= x1 or y0 >= y1:
            return
        dx = self.xx[y0:y1, x0:x1] - x
        dy = (self.yy[y0:y1, x0:x1] - y) * self.h / self.w
        falloff = np.exp(-(dx**2 + dy**2) / (2 * (radius * 0.8) ** 2))
        self.image[y0:y1, x0:x1] += np.asarray(colour, np.float32) * (strength * falloff)[..., None]

    def shape(self, points) -> np.ndarray:
        mask = np.zeros((self.h, self.w), np.uint8)
        pts = np.asarray(points, float) * (self.w * 16, self.h * 16)
        cv2.fillPoly(mask, [np.int32(pts)], 255, cv2.LINE_AA, 4)
        return mask.astype(np.float32) / 255

    def solid(self, points, colour, texture: float = 0.15, haze: float = 0.0, shade=None) -> None:
        """A lit, textured shape; haze pushes it into the distance. `shade` maps (x, y) grids to brightness."""
        pts = np.asarray(points, float) * (self.w, self.h)
        x0, y0 = np.clip(np.floor(pts.min(0)).astype(int) - 2, 0, (self.w, self.h))
        x1, y1 = np.clip(np.ceil(pts.max(0)).astype(int) + 3, 0, (self.w, self.h))
        if x0 >= x1 or y0 >= y1:
            return
        mask = np.zeros((y1 - y0, x1 - x0), np.uint8)
        cv2.fillPoly(mask, [np.int32((pts - (x0, y0)) * 16)], 255, cv2.LINE_AA, 4)
        area = (slice(y0, y1), slice(x0, x1))
        light = 1 + texture * self.grain[area]
        if shade is not None:
            light = light * shade(self.xx[area], self.yy[area])
        surface = _rgb(colour) * self.tint * self.ambient * light[..., None]
        surface = surface * (1 - haze) + self.haze * haze * (0.55 + 0.45 * self.ambient)
        self.image[area] += (surface - self.image[area]) * (mask[..., None].astype(np.float32) / 255)

    @staticmethod
    def round_shade(cx: float, half_width: float, gain=None):
        """Shading that makes a flat vertical shape read as a cylinder lit from the left."""
        def shade(x, y):
            t = np.clip((x - cx) / half_width, -1, 1)
            light = 0.42 + 0.78 * np.clip(np.cos((t + 0.38) * 1.35), 0, 1) + 0.16 * np.clip(t - 0.55, 0, 1)
            return light if gain is None else light * gain(x, y)
        return shade

    # --- scenery ---------------------------------------------------------------------------------------

    def sky(self, horizon: float = 0.62) -> None:
        t = np.clip(self.yy / horizon, 0, 1)[..., None] ** 1.4
        self.image[:] = self.top * (1 - t) + self.horizon * t
        cloud = self.noise(3.0, 5, stretch=0.6)
        cover = np.clip((cloud - 0.48) * 3.2, 0, 1) * np.clip(1.15 - self.yy / horizon, 0, 1)
        if self.lighting == "storm_night":
            self.blend(self.horizon * 0.95, cover * 0.75)
            self.blend(_rgb((8, 10, 24)), np.clip((0.5 - cloud) * 3, 0, 1) * 0.6)
        else:
            self.blend(np.minimum(self.horizon * 1.08, 1), cover * 0.5)
        if self.lighting in ("moonlit_night", "storm_night"):
            for _ in range(90 if self.lighting == "moonlit_night" else 0):
                x, y = self.rng.uniform(0, 1), self.rng.uniform(0, horizon * 0.75)
                self.glow(x, y, self.rng.uniform(0.0012, 0.003), (0.8, 0.88, 1.0), self.rng.uniform(0.3, 1.0))
        if self.sun is not None:
            x, y = self.sun_at
            moon = self.lighting == "moonlit_night"
            self.glow(x, y, 0.3, self.sun, 0.22 if moon else 0.26)
            self.glow(x, y, 0.045 if moon else 0.06, self.sun, 0.9 if moon else 0.7)
        if self.lighting == "storm_night":
            self.lightning()

    def lightning(self) -> None:
        x, y = self.rng.uniform(0.15, 0.85), 0.0
        points = [(x, y)]
        while y < 0.42:
            x += self.rng.uniform(-0.055, 0.055)
            y += self.rng.uniform(0.02, 0.05)
            points.append((x, y))
        layer = np.zeros((self.h, self.w), np.float32)
        pts = np.int32(np.array(points) * (self.w, self.h))
        cv2.polylines(layer, [pts], False, 1.0, max(2, self.w // 300), cv2.LINE_AA)
        halo = cv2.GaussianBlur(layer, (0, 0), self.w / 45)
        halo = halo / (halo.max() + 1e-6)
        self.image += np.array([0.62, 0.72, 1.0], np.float32) * (0.38 * halo + layer)[..., None]
        self.glow(points[0][0], 0.05, 0.5, (0.36, 0.42, 0.62), 0.5)

    def ridge(self, base: float, height: float, colour, haze: float, roughness: float = 1.0, snow: bool = False) -> None:
        n = 220
        xs = np.linspace(-0.02, 1.02, n)
        profile = np.zeros(n)
        for octave in range(6):
            cells = int(3 * 2**octave)
            knots = self.rng.random(cells + 2)
            profile += np.interp(xs * cells, np.arange(cells + 2), knots) * (0.5 / max(roughness, 0.1)) ** octave
        profile = (profile - profile.min()) / np.ptp(profile)
        ys = base - height * profile
        outline = [(-0.02, 1.0), *zip(xs, ys, strict=True), (1.02, 1.0)]
        self.solid(outline, colour, 0.3, haze)
        if snow:
            line = np.interp(self.xx, xs, ys)
            depth = self.yy - line
            facets = self.noise(18, 4, stretch=0.5)
            cover = np.clip(1 - depth / (height * (0.25 + 0.5 * facets)), 0, 1) * (depth > 0)
            snow_colour = _rgb((236, 240, 250)) * self.tint * (0.55 + 0.45 * self.ambient)
            self.blend(snow_colour * (1 - haze) + self.haze * haze, cover * 0.88 * (0.55 + 0.45 * facets))

    def ground(self, top: float, colour, far=None) -> None:
        depth = np.clip((self.yy - top) / (1 - top), 0, 1)
        near = _rgb(colour) * self.tint * self.ambient
        distant = (self.haze if far is None else _rgb(far)) * (0.35 + 0.4 * self.ambient)
        fine = 1 + 0.3 * (self.noise(14, 5, stretch=2.6) - 0.5) * 2
        surface = (distant * (1 - depth[..., None]) + near * depth[..., None]) * fine[..., None]
        self.image += (surface - self.image) * np.clip((self.yy - top) * 260, 0, 1)[..., None]

    def water(self, top: float) -> None:
        depth = np.clip((self.yy - top) / (1 - top), 0, 1)
        mirrored = cv2.flip(self.image, 0)
        shift = int((2 * top - 1) * self.h)
        reflection = np.roll(mirrored, shift, axis=0)
        ripples = self.noise(9, 5, stretch=7.0)
        body = self.top * 0.75 + np.array([0.01, 0.06, 0.08], np.float32)
        mix = reflection * (0.62 - 0.35 * depth[..., None]) + body * (0.45 + 0.35 * depth[..., None])
        mix = mix * (0.72 + 0.6 * ripples)[..., None]
        glints = np.clip((ripples - 0.62) * 5, 0, 1) * (0.55 - 0.3 * depth)
        mix = mix + (self.sun if self.sun is not None else self.haze) * glints[..., None] * 0.55
        self.image += (mix - self.image) * np.clip((self.yy - top) * 260, 0, 1)[..., None]

    def tower(self, cx: float, base: float, width: float, height: float, colour, haze: float, broken: float = 0.0) -> None:
        """A curved nagara-style temple spire with horizontal carving and a finial."""
        half = width / 2
        levels = np.linspace(0, 1, 26)
        curve = half * (1 - levels**2.3) ** 0.62
        curve = np.maximum(curve, half * 0.12)
        ribbed = curve * (1 + 0.045 * (np.arange(26) % 2))
        keep = levels <= 1 - broken
        ys = base - height * levels[keep]
        left = list(zip(cx - ribbed[keep], ys, strict=True))
        right = list(zip(cx + ribbed[keep], ys, strict=True))
        if broken:
            right[-1] = (right[-1][0], right[-1][1] + height * 0.09)
        shade = self.round_shade(cx, half, lambda x, y: 0.86 + 0.14 * np.sign(np.sin(y * 26 * np.pi / height)))
        self.solid(left + right[::-1], colour, 0.28, haze, shade)
        plinth = [(cx - half * 1.22, base + height * 0.11), (cx - half * 1.22, base), (cx + half * 1.22, base),
                  (cx + half * 1.22, base + height * 0.11)]
        self.solid(plinth, colour, 0.28, haze, self.round_shade(cx, half * 1.4))
        door_top = base - height * 0.2
        door = [(cx - half * 0.25, base + height * 0.1), (cx - half * 0.25, door_top), (cx, door_top - height * 0.05),
                (cx + half * 0.25, door_top), (cx + half * 0.25, base + height * 0.1)]
        self.blend(_rgb((255, 158, 62)) if not broken else _rgb((40, 26, 24)), self.shape(door) * (0.85 - haze * 0.5))
        if not broken:
            self.glow(cx, base - height * 0.06, width * 0.24, (1.0, 0.55, 0.2), 0.42 * (1 - haze))
            tip = base - height
            self.solid([(cx - half * 0.2, tip), (cx - half * 0.1, tip - height * 0.035), (cx, tip - height * 0.13),
                        (cx + half * 0.1, tip - height * 0.035), (cx + half * 0.2, tip)], (232, 176, 72), 0.05, haze * 0.6)

    def pillar(self, cx: float, width: float, top: float, bottom: float, colour) -> None:
        half = width / 2
        shade = self.round_shade(cx, half, lambda x, y: 0.9 + 0.1 * np.sign(np.sin(y * 190)) * ((y * 7) % 1 < 0.3))
        self.solid([(cx - half, top), (cx + half, top), (cx + half, bottom), (cx - half, bottom)], colour, 0.25, 0, shade)
        for y, extra, thick in ((top, 1.5, 0.028), (top + 0.045, 1.22, 0.014), (bottom - 0.05, 1.22, 0.014), (bottom - 0.02, 1.5, 0.03)):
            wide = half * extra
            self.solid([(cx - wide, y), (cx + wide, y), (cx + wide, y + thick), (cx - wide, y + thick)], colour, 0.2, 0,
                       self.round_shade(cx, wide, lambda x, y: 1.12))

    def tree(self, cx: float, base: float, scale: float, haze: float) -> None:
        bark, leaf = (74, 54, 44), (52, 78, 48)
        lean = self.rng.uniform(-0.05, 0.05) * scale
        half = 0.045 * scale
        self.solid([(cx - half * 1.8, base), (cx - half * 0.8, base - 0.2 * scale), (cx - half + lean, base - 0.46 * scale),
                    (cx + half + lean, base - 0.46 * scale), (cx + half * 0.8, base - 0.2 * scale), (cx + half * 1.8, base)],
                   bark, 0.4, haze, self.round_shade(cx, half * 1.4))
        for _ in range(int(9 * scale) + 5):
            x, y = cx + lean + self.rng.normal(0, 0.13 * scale), base - self.rng.uniform(0.4, 0.66) * scale
            r = self.rng.uniform(0.07, 0.13) * scale
            angles = np.linspace(0, 2 * np.pi, 26, endpoint=False)
            radii = r * self.rng.uniform(0.82, 1.14, 26)
            ratio = self.w / self.h
            bottom, tall = y + r * ratio, 2 * r * ratio
            outline = smooth_polygon(np.stack([x + radii * np.cos(angles), y + radii * np.sin(angles) * ratio], 1), 2)
            self.solid(outline, leaf, 0.55, haze,
                       lambda gx, gy, bottom=bottom, tall=tall: 0.66 + 0.62 * np.clip((bottom - gy) / tall, 0, 1))
        for _ in range(int(6 * scale)):  # hanging roots
            x = cx + lean + self.rng.normal(0, 0.12 * scale)
            y = base - 0.42 * scale
            self.solid([(x - 0.002, y), (x + 0.002, y), (x + 0.001, y + self.rng.uniform(0.08, 0.24) * scale)], bark, 0.2, haze)

    def hut(self, cx: float, base: float, size: float, haze: float) -> None:
        wall, thatch = (176, 122, 82), (150, 108, 62)
        h = size * 0.32
        self.solid([(cx - size / 2, base), (cx - size / 2, base - h), (cx + size / 2, base - h), (cx + size / 2, base)], wall, 0.2,
                   haze, self.round_shade(cx, size * 0.62))
        self.blend(_rgb((255, 168, 78)) * (0.5 + 0.5 * (self.ambient < 0.8)),
                   self.shape([(cx - size * 0.1, base), (cx - size * 0.1, base - h * 0.68), (cx + size * 0.1, base - h * 0.68),
                               (cx + size * 0.1, base)]) * 0.8 * (1 - haze))
        self.solid([(cx - size * 0.68, base - h * 0.86), (cx - size * 0.3, base - h * 1.6), (cx, base - h * 1.95),
                    (cx + size * 0.3, base - h * 1.6), (cx + size * 0.68, base - h * 0.86)], thatch, 0.55, haze,
                   self.round_shade(cx, size * 0.75))

    def boulder(self, cx: float, base: float, size: float, haze: float = 0.0) -> None:
        angles = np.linspace(np.pi, 2 * np.pi, 16)
        radii = size * self.rng.uniform(0.82, 1.12, 16)
        ratio = self.w / self.h
        points = np.stack([cx + radii * np.cos(angles), base + radii * np.sin(angles) * ratio * 0.8], 1)
        light = self.round_shade(cx, size * 1.3, lambda x, y: 0.55 + 0.75 * np.clip((base - y) / (size * ratio * 0.8), 0, 1))
        self.solid(points, (122, 108, 104), 0.45, haze, light)

    def lamp(self, x: float, y: float, size: float = 0.014) -> None:
        self.glow(x, y - size * 0.6, size * 4.2, (1.0, 0.5, 0.16), 0.33)
        self.solid([(x - size, y), (x + size, y), (x + size * 0.6, y + size * 0.42), (x - size * 0.6, y + size * 0.42)],
                   (170, 92, 52), 0.05)
        self.glow(x, y - size * 0.42, size * 0.55, (1.0, 0.82, 0.42), 1.1)

    # --- environments ------------------------------------------------------------------------------------

    def paint(self, environment: str) -> None:
        getattr(self, f"_{environment}")()

    def _ruined_temple(self):
        self.sky(0.6)
        self.ridge(0.62, 0.16, (70, 78, 82), 0.62)
        self.tree(0.05, 0.72, 0.9, 0.34)
        self.tower(0.5, 0.66, 0.44, 0.42, (134, 116, 104), 0.12, broken=0.22)
        self.tower(0.87, 0.67, 0.2, 0.2, (124, 108, 98), 0.24, broken=0.35)
        self.ground(0.68, (86, 74, 60))
        self.tree(1.0, 0.8, 1.05, 0.0)
        for x, s in ((0.1, 0.09), (0.24, 0.05), (0.8, 0.065)):
            self.boulder(x, 0.79, s)

    def _temple_courtyard(self):
        self.sky(0.62)
        self.ridge(0.62, 0.1, (92, 84, 92), 0.68)
        self.tower(0.15, 0.65, 0.24, 0.3, (190, 140, 98), 0.3)
        self.tower(0.86, 0.65, 0.24, 0.27, (190, 140, 98), 0.3)
        self.tower(0.5, 0.67, 0.42, 0.5, (204, 146, 98), 0.08)
        self.ground(0.69, (150, 112, 82))
        for k in range(5):  # steps
            y = 0.69 + k * 0.014
            self.solid([(0.3 - k * 0.03, y), (0.7 + k * 0.03, y), (0.7 + k * 0.03, y + 0.011), (0.3 - k * 0.03, y + 0.011)],
                       tuple(c * (1.1 - 0.12 * k) for c in (196, 146, 104)), 0.2)
        for x in (0.08, 0.2, 0.8, 0.92):
            self.lamp(x, 0.78, 0.018)

    def _interior(self, stone, back):
        self.image[:] = _rgb(back) * self.tint * self.ambient * (0.5 + 0.7 * self.noise(16, 4))[..., None]
        vault = np.clip(1 - self.yy / 0.32, 0, 1)
        self.blend(_rgb((12, 10, 22)), vault * 0.8)
        self.ground(0.7, stone, far=tuple(c * 0.8 for c in stone))
        lines = np.abs(np.sin((self.xx - 0.5) / np.clip(self.yy - 0.62, 0.05, 1) * 9)) < 0.03
        self.blend(_rgb((20, 14, 20)), lines * (self.yy > 0.7) * 0.35)

    def _temple_sanctum(self):
        self._interior((128, 92, 72), (112, 78, 66))
        arch = [(0.27, 0.72), (0.27, 0.36), (0.33, 0.27), (0.43, 0.215), (0.5, 0.18), (0.57, 0.215), (0.67, 0.27), (0.73, 0.36), (0.73, 0.72)]
        self.solid([(0.5 + (x - 0.5) * 1.2, 0.72 + (y - 0.72) * 1.09) for x, y in arch], (170, 118, 78), 0.3)
        self.blend(_rgb((56, 26, 26)), self.shape(arch) * 0.95)
        bright = {"divine_light": 0.95, "lamp_glow": 0.55, "lamp_and_moon": 0.42}.get(self.lighting, 0.22)
        self.glow(0.5, 0.46, 0.26, (1.0, 0.62, 0.24), bright)
        if self.lighting == "lamp_and_moon":  # cold light falling in from an unseen doorway on the right
            self.glow(1.0, 0.45, 0.42, (0.22, 0.42, 0.95), 0.75)
        for x, w in ((0.17, 0.085), (0.83, 0.085), (0.035, 0.13), (0.965, 0.13)):
            self.pillar(x, w, 0.12, 0.76 if w < 0.1 else 0.86, (170, 122, 86))
        if self.lighting in ("moonlit_night", "storm_night"):
            return
        for x in np.linspace(0.1, 0.9, 9):
            self.lamp(float(x), 0.775 + 0.03 * abs(float(x) - 0.5), 0.015)
        for x in (0.3, 0.7):
            self.lamp(x, 0.42, 0.014)

    def _palace_court(self):
        self._interior((176, 124, 86), (158, 104, 76))
        for x in (0.3, 0.7):
            self.glow(x, 0.3, 0.2, (1.0, 0.68, 0.34), 0.34)
        for x, w in ((0.26, 0.055), (0.74, 0.055), (0.13, 0.085), (0.87, 0.085), (-0.005, 0.14), (1.005, 0.14)):
            self.pillar(x, w, 0.14, 0.7 + w * 1.3, (206, 146, 98))
        for x in (0.36, 0.5, 0.64):
            sway = 0.012
            self.solid([(x - 0.045, 0.0), (x + 0.045, 0.0), (x + 0.045 + sway, 0.2), (x + sway, 0.245), (x - 0.045 + sway, 0.2)],
                       (158, 34, 44), 0.12, 0, self.round_shade(x, 0.06))
        self.blend(_rgb((150, 34, 40)) * self.tint * self.ambient,
                   self.shape([(0.43, 0.7), (0.57, 0.7), (0.78, 1.0), (0.22, 1.0)]) * 0.85)

    def _himalaya(self):
        self.sky(0.66)
        self.ridge(0.62, 0.34, (120, 132, 162), 0.55, 0.95, snow=True)
        self.ridge(0.69, 0.27, (84, 96, 126), 0.24, 1.0, snow=True)
        mist = np.exp(-((self.yy - 0.66) / 0.05) ** 2) * (0.45 + 0.55 * self.noise(4, 4, stretch=3))
        self.blend(self.haze * (0.6 + 0.4 * self.ambient), mist * 0.75)
        self.ground(0.73, (176, 186, 206), far=(206, 214, 230))
        for x, s in ((0.05, 0.12), (0.95, 0.14), (0.8, 0.05)):
            self.boulder(x, 0.84, s)

    def _forest(self):
        self.sky(0.7)
        for x, scale, haze in ((0.3, 0.85, 0.66), (0.7, 0.9, 0.62), (0.5, 0.75, 0.72), (0.08, 1.05, 0.4), (0.92, 1.1, 0.38)):
            self.tree(x, 0.7, scale, haze)
        self.ground(0.69, (72, 74, 48))
        self.tree(-0.02, 0.86, 1.45, 0.0)
        self.tree(1.03, 0.88, 1.5, 0.0)

    def _village(self):
        self.sky(0.6)
        self.ridge(0.61, 0.13, (104, 112, 92), 0.55)
        for x, s, haze in ((0.32, 0.17, 0.42), (0.66, 0.18, 0.38), (0.9, 0.3, 0.12), (0.08, 0.32, 0.1)):
            self.hut(x, 0.67 + (0.42 - haze) * 0.13, s, haze)
        self.tree(0.5, 0.67, 0.62, 0.44)
        self.ground(0.705, (158, 118, 80))
        for x in (0.2, 0.83):
            self.boulder(x, 0.78, 0.035)

    def _ocean_shore(self):
        self.sky(0.56)
        self.ridge(0.565, 0.035, (90, 92, 112), 0.6)
        self.water(0.56)
        foam = self.noise(7, 4, stretch=6)
        for y in (0.7, 0.755):
            crest = np.exp(-((self.yy - y - 0.012 * np.sin(self.xx * 9 + y * 60)) / 0.006) ** 2)
            self.blend(_rgb((240, 244, 248)) * (0.45 + 0.55 * self.ambient), crest * np.clip(foam * 1.7 - 0.4, 0, 1) * 0.8)
        self.ground(0.79, (196, 158, 112), far=(170, 140, 110))
        for x, s in ((0.03, 0.17), (0.2, 0.08), (0.98, 0.19), (0.82, 0.07)):
            self.boulder(x, 0.83, s)

    def _lotus_lake(self):
        self.sky(0.56)
        self.ridge(0.57, 0.12, (84, 104, 104), 0.5)
        self.tree(0.0, 0.6, 0.62, 0.35)
        self.tree(1.0, 0.6, 0.66, 0.35)
        self.water(0.58)
        for _ in range(26):
            y = self.rng.uniform(0.63, 0.98)
            size = 0.022 + (y - 0.6) * 0.11
            x = self.rng.uniform(0, 1)
            if y > 0.72 and 0.3 < x < 0.7:
                continue
            ratio = self.w / self.h
            a = np.linspace(0, 2 * np.pi, 24, endpoint=False)
            self.solid(np.stack([x + size * 1.5 * np.cos(a), y + size * 0.42 * np.sin(a) * ratio], 1), (58, 104, 70), 0.3)
            if self.rng.random() < 0.6:
                for k in (-2, 2, -1, 1, 0):
                    tip_x, tip_y = x + k * size * 0.42, y - size * (0.95 - 0.16 * abs(k)) * ratio
                    self.solid([(x - size * 0.16, y), (tip_x - size * 0.2, (y + tip_y) / 2), (tip_x, tip_y),
                                (tip_x + size * 0.2, (y + tip_y) / 2), (x + size * 0.16, y)],
                               (238, 148 + 14 * (2 - abs(k)), 178), 0.08)

    # --- characters and finish ------------------------------------------------------------------------------

    def defocus(self, amount: float) -> None:
        """Soften the background so the characters stand out."""
        self.image = cv2.GaussianBlur(self.image, (0, 0), max(0.3, amount * self.w / 1000))

    def halo(self, x: float, y: float, radius: float) -> None:
        self.glow(x, y, radius * 1.5, (1.0, 0.72, 0.34), 0.5)
        dx, dy = self.xx - x, (self.yy - y) * self.h / self.w
        distance = np.sqrt(dx**2 + dy**2)
        ring = np.exp(-((distance - radius) / (radius * 0.05)) ** 2)
        spokes = 0.5 + 0.5 * np.cos(np.arctan2(dy, dx) * 32)
        fan = np.exp(-((distance - radius * 1.12) / (radius * 0.16)) ** 2) * spokes
        self.image += np.array([1.0, 0.82, 0.46], np.float32) * (0.7 * ring + 0.35 * fan)[..., None]

    def place(self, profile: CharacterProfile, x: float, foot: float, height: float, flip: bool, shadow: bool = True) -> None:
        """Composite a figure whose square canvas is `height` of the frame tall, standing at `foot`."""
        size = int(height * self.h)
        figure = draw_figure(profile, min(1400, max(360, int(size * 1.4))))
        figure = cv2.resize(figure, (size, size), interpolation=cv2.INTER_AREA)
        if flip:
            figure = figure[:, ::-1]
        if shadow:
            spread = height * self.h / self.w
            dark = np.exp(-(((self.xx - x) / (0.24 * spread)) ** 2 + ((self.yy - foot + 0.012) / (0.022 * height / 0.5)) ** 2) * 1.6)
            self.image *= (1 - 0.6 * dark)[..., None]
        left, top = int(x * self.w - size / 2), int(foot * self.h - size * 0.965)
        x0, y0, x1, y1 = max(0, left), max(0, top), min(self.w, left + size), min(self.h, top + size)
        if x0 >= x1 or y0 >= y1:
            return
        part = figure[y0 - top:y1 - top, x0 - left:x1 - left]
        light = self.tint * (0.42 + 0.58 * self.ambient)
        alpha = part[..., 3:]
        region = self.image[y0:y1, x0:x1]
        region[:] = region * (1 - alpha) + np.minimum(part[..., :3] * light, 1.25) * alpha

    def weather(self, environment: str) -> None:
        if self.lighting == "storm_night" and environment not in INTERIORS:
            if environment == "himalaya":
                self._particles(420, (0.92, 0.95, 1.0), 0.0015, 0.0045, 0.75)
            else:
                streaks = self.rng.random((self.h, self.w), np.float32) ** 90
                length = max(9, self.h // 45)
                kernel = np.zeros((length, length), np.float32)
                cv2.line(kernel, (int(length * 0.62), 0), (int(length * 0.38), length - 1), 1.0, 1)
                rain = cv2.filter2D(streaks, -1, kernel)
                self.image += np.array([0.5, 0.58, 0.72], np.float32) * (np.clip(rain, 0, 1) * 0.42)[..., None]
        elif self.lighting in ("divine_light", "lamp_glow", "lamp_and_moon"):
            self._particles(110, (1.0, 0.66, 0.26), 0.0012, 0.0036, 1.0)
        elif environment == "himalaya":
            self._particles(110, (1.0, 1.0, 1.0), 0.0012, 0.003, 0.5)
        else:
            self._particles(60, (1.0, 0.86, 0.6), 0.001, 0.0026, 0.55)

    def _particles(self, count: int, colour, smallest: float, largest: float, strength: float) -> None:
        for _ in range(count):
            self.glow(self.rng.uniform(0, 1), self.rng.uniform(0.05, 0.98), self.rng.uniform(smallest, largest), colour,
                      strength * self.rng.uniform(0.25, 1.0))

    def finish(self) -> np.ndarray:
        image = self.image
        if self.rays:
            sx, sy = self.sun_at if self.sun is not None else (0.5, 0.1)
            angle = np.arctan2(self.yy - sy, (self.xx - sx) * self.w / self.h)
            knots = self.rng.random(64).astype(np.float32)
            beams = np.interp((angle + np.pi) / (2 * np.pi) * 63, np.arange(64), knots) ** 2.4
            distance = np.sqrt((self.xx - sx) ** 2 + (self.yy - sy) ** 2)
            fade = np.clip(1 - distance / 0.95, 0, 1) * np.clip(distance * 6, 0, 1)
            tint = self.sun if self.sun is not None else np.array([1.0, 0.66, 0.34], np.float32)
            image += tint * (0.36 * self.rays * beams * fade)[..., None]
        fog = self.noise(3, 4, stretch=2.2)
        image += (self.haze - image) * (np.clip(fog - 0.42, 0, 1) * 0.34 * np.clip(self.yy * 1.3, 0, 1))[..., None]
        bright = np.clip(image - 0.72, 0, 1)
        image += cv2.GaussianBlur(bright, (0, 0), self.w / 38) * 0.75
        vignette = np.clip(((self.xx - 0.5) / 0.75) ** 2 + ((self.yy - 0.46) / 0.78) ** 2, 0, 1)
        image *= (1 - 0.52 * vignette**1.3)[..., None]
        image += self.rng.normal(0, 0.008, image.shape).astype(np.float32)
        image = np.clip(image, 0, None)
        image = image * (1 + image * 0.12) / (1 + image * 0.42)  # soft highlight roll-off
        return (np.clip(image * 1.17, 0, 1) * 255).astype(np.uint8)


# Figure canvas height as a share of the frame, and where the feet stand, for each framing.
_FRAMING = {"wide shot": (0.36, 0.775), "medium shot": (0.5, 0.86), "close-up": (0.98, 1.24), "extreme close-up": (2.0, 2.24), "low angle": (0.55, 0.85),
            "high angle": (0.42, 0.8), "over the shoulder": (0.6, 0.95)}
# Relative sizes, so a child is smaller than a king and a squirrel is tiny next to Rama.
_STATURE = {"child": 0.72, "squirrel": 0.5, "krishna": 0.9, "woman": 0.92, "elephant": 1.2, "nandi": 0.98, "shiva": 1.12, "vishnu": 1.1}
_DIVINE = {"shiva", "vishnu", "krishna", "archer_blue"}


def paint_scene(width: int, height: int, environment: str, lighting: str, camera_angle: str,
                characters: list[CharacterProfile], seed: int) -> np.ndarray:
    environment = closest_environment(environment)
    painter = ScenePainter(width, height, lighting, seed)
    painter.paint(environment)
    framing, foot = _FRAMING.get(camera_angle, _FRAMING["medium shot"])
    painter.defocus({"extreme close-up": 9.0, "close-up": 7.0, "medium shot": 3.0, "over the shoulder": 4.0}.get(camera_angle, 1.4))

    cast = characters[:3]
    if len(cast) > 1 and "close-up" in camera_angle:
        framing, foot = 0.62, 0.98
    slots = {0: [], 1: [0.5], 2: [0.3, 0.71], 3: [0.52, 0.21, 0.86]}[len(cast)]
    shrink = {0: 1, 1: 1, 2: 0.88, 3: 0.8}[len(cast)]
    # Draw the main character last when three share the frame, so nobody covers them.
    order = sorted(range(len(cast)), key=lambda i: (len(cast) == 3 and i == 0, slots[i]))
    for i in order:
        profile = cast[i]
        stature = 1.0 if len(cast) == 1 and "close-up" in camera_angle else _STATURE.get(profile.placeholder_figure, 1.0)
        size = framing * shrink * stature * (0.8 if len(cast) == 3 and i else 1.0)
        if profile.placeholder_figure in _DIVINE and painter.lighting in ("divine_light", "lamp_glow", "dawn_rays"):
            head = 0.30 if profile.placeholder_figure == "shiva" else 0.20
            painter.halo(slots[i], foot - size * (0.965 - head), size * 0.2 * height / width)
        # Two characters face each other; behind a central one, side characters turn outwards to stay visible.
        flip = slots[i] < 0.4 if len(cast) == 3 else slots[i] > 0.6
        painter.place(profile, slots[i], foot - (0.035 if len(cast) == 3 and i else 0), size, flip)
    painter.weather(environment)
    return painter.finish()


def paint_character_reference(width: int, height: int, profile: CharacterProfile, seed: int) -> np.ndarray:
    painter = ScenePainter(width, height, "golden_hour", seed)
    painter.rays = 0.0
    painter.image[:] = np.array([0.36, 0.27, 0.23], np.float32) * (1.15 - 0.6 * np.abs(painter.xx - 0.5))[..., None]
    painter.glow(0.5, 0.42, 0.42, (0.5, 0.33, 0.2), 0.7)
    painter.ground(0.8, (120, 88, 70), far=(128, 96, 78))
    painter.place(profile, 0.5, 0.88, min(0.62, 0.95 * width / height), flip=False)
    return painter.finish()
