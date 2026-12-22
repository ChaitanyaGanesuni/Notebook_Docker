"""Clay-style figures for the mock image provider.

Each figure is a stack of flat shapes. Every shape is inflated from its own silhouette (via a distance
transform) and lit with a warm key light and a cool rim light, which gives a simple 3D look with no model.
The same profile always produces the same figure, so characters stay consistent between scenes.
"""

from dataclasses import dataclass

import cv2
import numpy as np

from src.models import CharacterProfile

WHITE, INK, GOLD = (242, 236, 226), (38, 26, 28), (222, 168, 62)
_KEY = np.array([-0.45, -0.6, 0.66])
_RIM = np.array([0.85, -0.25, 0.2])


def hex_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def darker(colour, factor: float) -> tuple:
    return tuple(c * factor for c in colour)


def smooth_polygon(points, rounds: int = 3) -> np.ndarray:
    """Chaikin corner cutting: turns a rough outline into a soft one."""
    pts = np.asarray(points, float)
    for _ in range(rounds):
        after = np.roll(pts, -1, axis=0)
        pts = np.stack([0.75 * pts + 0.25 * after, 0.25 * pts + 0.75 * after], axis=1).reshape(-1, 2)
    return pts


def _catmull_rom(pts: np.ndarray, steps: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """A smooth curve through every point."""
    padded = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]])
    i = np.minimum(steps.astype(int), len(pts) - 2)
    t = (steps - i)[:, None]
    p0, p1, p2, p3 = padded[i], padded[i + 1], padded[i + 2], padded[i + 3]
    curve = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t**2 + (3 * p1 - p0 - 3 * p2 + p3) * t**3)
    return curve[:, 0], curve[:, 1]


class ClayCanvas:
    """RGBA canvas in unit coordinates: x and y run 0..1, y points down."""

    def __init__(self, size: int):
        self.size = size
        self.rgb = np.zeros((size, size, 3), np.float32)
        self.alpha = np.zeros((size, size), np.float32)

    def _mask(self, draw) -> np.ndarray:
        mask = np.zeros((self.size, self.size), np.uint8)
        draw(mask, self.size * 16)  # 4 fractional bits keep edges smooth
        return mask

    def add(self, draw, colour, depth: float = 0.08, gloss: float = 0.12, shadow: float = 0.35) -> None:
        mask = self._mask(draw)
        ys, xs = np.nonzero(mask)
        if not len(xs):
            return
        pad = max(6, self.size // 60)
        y0, y1 = max(0, ys.min() - pad), min(self.size, ys.max() + pad)
        x0, x1 = max(0, xs.min() - pad), min(self.size, xs.max() + pad)
        local = mask[y0:y1, x0:x1].astype(np.float32) / 255
        distance = cv2.distanceTransform((local > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
        radius = max(1.5, min(float(distance.max()), depth * self.size))
        height = radius * np.sqrt(np.clip(1 - (1 - np.minimum(distance, radius) / radius) ** 2, 0, 1))
        height = cv2.GaussianBlur(height, (0, 0), max(0.8, radius * 0.12))
        dx = cv2.Sobel(height, cv2.CV_32F, 1, 0, ksize=3) / 8
        dy = cv2.Sobel(height, cv2.CV_32F, 0, 1, ksize=3) / 8
        norm = np.sqrt(dx**2 + dy**2 + 1)
        normal = np.stack([-dx / norm, -dy / norm, 1 / norm], axis=-1)
        key = np.clip(normal @ (_KEY / np.linalg.norm(_KEY)), 0, 1)
        rim = np.clip(normal @ (_RIM / np.linalg.norm(_RIM)), 0, 1) ** 2.2
        spec = np.clip(normal @ np.array([-0.3, -0.45, 0.84]), 0, 1) ** 28
        base = np.asarray(colour, np.float32) / 255
        lit = base * (0.40 + 0.86 * key[..., None] * np.array([1.0, 0.93, 0.82]))
        lit = lit + rim[..., None] * (0.30 * base + 0.10) * np.array([0.55, 0.78, 1.15])
        lit = lit + gloss * spec[..., None]

        rgb, alpha = self.rgb[y0:y1, x0:x1], self.alpha[y0:y1, x0:x1]
        if shadow:  # soft contact shadow on whatever is already there
            offset = max(2, self.size // 160)
            cast = np.roll(cv2.GaussianBlur(local, (0, 0), self.size / 110), (offset, offset // 2), (0, 1))
            rgb *= 1 - shadow * cast[..., None]
        cover = local[..., None]
        rgb[:] = rgb * (1 - cover) + np.clip(lit, 0, 1.2) * cover
        alpha[:] = np.maximum(alpha, local)

    # --- shapes ---------------------------------------------------------------------------------

    def ellipse(self, cx, cy, rx, ry, colour, angle=0.0, **style):
        def draw(mask, k):
            cv2.ellipse(mask, (int(cx * k), int(cy * k)), (int(rx * k), int(ry * k)), angle, 0, 360, 255, -1,
                        cv2.LINE_AA, 4)
        self.add(draw, colour, **style)

    def polygon(self, points, colour, smooth=True, **style):
        pts = smooth_polygon(points) if smooth else np.asarray(points, float)

        def draw(mask, k):
            cv2.fillPoly(mask, [np.int32(pts * k)], 255, cv2.LINE_AA, 4)
        self.add(draw, colour, **style)

    def limb(self, points, radii, colour, **style):
        """A rounded tube through several points, with its own radius at each."""
        pts = np.asarray(points, float)
        length = np.linalg.norm(np.diff(pts, axis=0), axis=1).sum()
        count = int(np.clip(4 * length / min(max(r, 0.004) for r in radii), 40, 600))
        steps = np.linspace(0, len(pts) - 1, count)
        xs, ys = _catmull_rom(pts, steps)
        rs = np.interp(steps, np.arange(len(pts)), radii)

        def draw(mask, k):
            for x, y, r in zip(xs, ys, rs, strict=True):
                cv2.circle(mask, (int(x * k), int(y * k)), int(r * k), 255, -1, cv2.LINE_AA, 4)
        self.add(draw, colour, **style)

    def stroke(self, points, width, colour, **style):
        """A thin painted line, such as a brow or a tilak."""
        pts = np.asarray(points, float)

        def draw(mask, k):
            cv2.polylines(mask, [np.int32(pts * k)], False, 255, max(1, round(width * self.size)), cv2.LINE_AA, 4)
        self.add(draw, colour, **{"depth": 0.01, "gloss": 0.05, "shadow": 0.0, **style})

    def arc(self, cx, cy, rx, ry, start, end, width, colour, **style):
        angles = np.radians(np.linspace(start, end, 24))
        self.stroke(np.stack([cx + rx * np.cos(angles), cy + ry * np.sin(angles)], 1), width, colour, **style)

    def beads(self, points, radius, colour):
        for x, y in points:
            self.ellipse(x, y, radius, radius, colour, depth=radius, shadow=0.2)

    def rgba(self) -> np.ndarray:
        return np.dstack([np.clip(self.rgb, 0, 1), self.alpha])


@dataclass
class Person:
    skin: tuple
    cloth: tuple
    shawl: tuple | None = None
    hair: tuple = (40, 30, 30)
    hair_style: str = "short"  # short, bun, long, bald, veil, turban, crown, feather, band
    beard: str = ""  # "", short, long, moustache
    pose: str = "pray"  # pray, lotus, hold, bow, give
    bare_chest: bool = False
    accent: tuple = GOLD
    eyes: str = "calm"  # calm (half closed) or open
    tilak: str = ""  # "", lines, vertical, dot
    arms: int = 2
    head_scale: float = 1.0


def _back_hair(c: ClayCanvas, p: Person, x: float, y: float, r: float) -> None:
    """Hair and veils that fall behind the shoulders, drawn before the body."""
    hair = p.hair
    if p.hair_style in ("long", "crown", "band"):
        c.polygon([(x - r * 1.1, y - r * 0.5), (x, y - r * 1.25), (x + r * 1.1, y - r * 0.5), (x + r * 1.25, y + r * 1.5),
                   (x + r * 0.5, y + r * 1.8), (x - r * 0.5, y + r * 1.8), (x - r * 1.25, y + r * 1.5)], hair)
    if p.hair_style == "matted":
        for side in (-1, 1):
            c.limb([(x + side * r * 0.7, y - r * 0.5), (x + side * r * 1.15, y + r * 0.6), (x + side * r * 1.35, y + r * 1.9)],
                   [r * 0.3, r * 0.26, r * 0.12], hair)
    if p.hair_style == "veil":
        c.polygon([(x - r * 1.15, y + r * 1.6), (x - r * 1.2, y - r * 0.4), (x, y - r * 1.35), (x + r * 1.2, y - r * 0.4),
                   (x + r * 1.15, y + r * 1.6)], p.cloth)


def _head(c: ClayCanvas, p: Person, x: float, y: float, r: float) -> None:
    skin, hair = p.skin, p.hair
    for side in (-1, 1):  # ears
        c.ellipse(x + side * r * 0.9, y + r * 0.12, r * 0.15, r * 0.26, darker(skin, 0.92))
        if p.accent and p.hair_style in ("crown", "matted", "feather", "band"):
            c.ellipse(x + side * r * 0.95, y + r * 0.45, r * 0.1, r * 0.14, p.accent, gloss=0.5)
    c.polygon([(x - r * 0.86, y - r * 0.55), (x - r * 0.35, y - r * 1.02), (x + r * 0.35, y - r * 1.02),
               (x + r * 0.86, y - r * 0.55), (x + r * 0.84, y + r * 0.35), (x + r * 0.42, y + r * 1.02),
               (x - r * 0.42, y + r * 1.02), (x - r * 0.84, y + r * 0.35)], skin, depth=0.14, gloss=0.08)
    if p.beard == "long":
        c.polygon([(x - r * 0.72, y + r * 0.35), (x, y + r * 0.62), (x + r * 0.72, y + r * 0.35), (x + r * 0.6, y + r * 1.3),
                   (x, y + r * 2.5), (x - r * 0.6, y + r * 1.3)], hair, gloss=0.04)
    elif p.beard == "short":
        c.polygon([(x - r * 0.76, y + r * 0.3), (x - r * 0.3, y + r * 0.62), (x + r * 0.3, y + r * 0.62),
                   (x + r * 0.76, y + r * 0.3), (x + r * 0.5, y + r * 1.08), (x, y + r * 1.25), (x - r * 0.5, y + r * 1.08)],
                  hair, gloss=0.04)
    # face
    line = max(0.0022, r * 0.055)
    for side in (-1, 1):
        ex, ey = x + side * r * 0.4, y + r * 0.02
        c.ellipse(ex, ey - r * 0.04, r * 0.24, r * 0.17, darker(skin, 0.86), depth=0.012, gloss=0, shadow=0)
        if p.eyes == "open":
            c.ellipse(ex, ey, r * 0.21, r * 0.2, WHITE, depth=0.02, shadow=0)
            c.ellipse(ex, ey + r * 0.02, r * 0.12, r * 0.15, INK, depth=0.02, gloss=0.6, shadow=0)
            c.ellipse(ex - r * 0.04, ey - r * 0.05, r * 0.035, r * 0.035, (255, 255, 255), shadow=0)
        else:  # half-closed eyes under a heavy lid
            c.ellipse(ex, ey + r * 0.05, r * 0.2, r * 0.09, WHITE, depth=0.01, shadow=0)
            c.ellipse(ex, ey + r * 0.06, r * 0.085, r * 0.085, INK, depth=0.01, shadow=0)
            c.ellipse(ex, ey - r * 0.045, r * 0.22, r * 0.1, darker(skin, 0.96), depth=0.012, gloss=0.03, shadow=0)
        c.arc(ex, ey + r * 0.03, r * 0.215, r * 0.1 if p.eyes == "calm" else r * 0.2, 185, 355, line, INK)
        c.arc(ex, ey - r * 0.17, r * 0.27, r * 0.14, 200 if side < 0 else 215, 325 if side < 0 else 340, line * 1.5,
              darker(hair, 0.8) if p.beard else INK)
    c.limb([(x, y + r * 0.02), (x, y + r * 0.34)], [r * 0.06, r * 0.13], skin, shadow=0.12, gloss=0.1)
    c.arc(x, y + r * 0.5, r * 0.24, r * 0.13, 25, 155, line * 1.6, (150, 72, 62))
    if p.beard:
        for side in (-1, 1):
            c.limb([(x, y + r * 0.45), (x + side * r * 0.3, y + r * 0.48), (x + side * r * 0.46, y + r * 0.6)],
                   [r * 0.09, r * 0.085, r * 0.03], hair, shadow=0.15)
    if p.tilak == "lines":
        for k in range(3):
            c.stroke([(x - r * 0.36, y - r * (0.5 - k * 0.1)), (x + r * 0.36, y - r * (0.5 - k * 0.1))], line, WHITE)
    elif p.tilak == "vertical":
        c.stroke([(x - r * 0.09, y - r * 0.72), (x - r * 0.05, y - r * 0.24), (x + r * 0.05, y - r * 0.24),
                  (x + r * 0.09, y - r * 0.72)], line, (246, 214, 120))
    elif p.tilak == "dot":
        c.ellipse(x, y - r * 0.38, r * 0.07, r * 0.08, (196, 40, 36), shadow=0)

    # hair and headwear
    if p.hair_style in ("short", "long", "matted", "bun", "band", "feather", "veil"):
        c.polygon([(x - r * 0.98, y - r * 0.12), (x - r * 0.92, y - r * 0.85), (x, y - r * 1.3), (x + r * 0.92, y - r * 0.85),
                   (x + r * 0.98, y - r * 0.12), (x + r * 0.72, y - r * 0.55), (x, y - r * 0.82),
                   (x - r * 0.72, y - r * 0.55)], hair, gloss=0.1)
    if p.hair_style in ("matted", "bun"):
        c.ellipse(x, y - r * 1.42, r * 0.5, r * 0.44, hair)
        c.arc(x, y - r * 1.2, r * 0.44, r * 0.12, 0, 180, line * 2.2, p.accent, gloss=0.4)
    if p.hair_style == "bald":
        c.ellipse(x, y - r * 1.12, r * 0.16, r * 0.17, hair)
    if p.hair_style == "matted":
        c.arc(x + r * 0.42, y - r * 1.55, r * 0.26, r * 0.26, 20, 200, line * 2.4, (250, 246, 220), gloss=0.7)
    if p.hair_style == "turban":
        c.ellipse(x, y - r * 0.82, r * 1.08, r * 0.56, p.accent)
        c.arc(x, y - r * 0.6, r * 0.95, r * 0.5, 195, 330, line * 2, darker(p.accent, 0.72))
        c.arc(x, y - r * 0.4, r * 1.0, r * 0.55, 205, 345, line * 2, darker(p.accent, 0.72))
    if p.hair_style in ("feather", "band"):
        c.arc(x, y - r * 0.3, r * 0.92, r * 0.42, 195, 345, line * 3, GOLD, gloss=0.6)
    if p.hair_style == "feather":
        c.ellipse(x + r * 0.45, y - r * 1.45, r * 0.24, r * 0.48, (38, 128, 104), angle=20)
        c.ellipse(x + r * 0.5, y - r * 1.58, r * 0.13, r * 0.2, (60, 92, 190), angle=20, shadow=0)
    if p.hair_style == "crown":
        c.polygon([(x - r * 0.95, y - r * 0.5), (x - r * 0.8, y - r * 1.3), (x - r * 0.35, y - r * 1.55), (x, y - r * 2.2),
                   (x + r * 0.35, y - r * 1.55), (x + r * 0.8, y - r * 1.3), (x + r * 0.95, y - r * 0.5),
                   (x, y - r * 0.68)], GOLD, gloss=0.55)
        c.ellipse(x, y - r * 1.15, r * 0.16, r * 0.2, (178, 34, 52), gloss=0.8)
        c.arc(x, y - r * 0.42, r * 0.95, r * 0.3, 190, 350, line * 2.5, darker(GOLD, 0.75))


def _person(c: ClayCanvas, p: Person) -> None:
    x, r = 0.5, 0.088 * p.head_scale
    skin, cloth = p.skin, p.cloth
    chest = skin if p.bare_chest else cloth
    _back_hair(c, p, x, 0.30 if p.pose == "lotus" else 0.20, r)
    if p.pose == "lotus":
        head_y, shoulder_y, hip_y = 0.30, 0.45, 0.76
        for side in (-1, 1):
            c.limb([(x + side * 0.05, hip_y), (x + side * 0.25, hip_y + 0.06), (x + side * 0.08, hip_y + 0.115)],
                   [0.075, 0.066, 0.042], cloth)
        c.limb([(x - 0.12, hip_y + 0.125), (x + 0.1, hip_y + 0.115)], [0.03, 0.033], skin)
    else:
        head_y, shoulder_y, hip_y = 0.20, 0.345, 0.60
        for side in (-1, 1):
            c.ellipse(x + side * 0.055, 0.965, 0.048, 0.022, skin)
        c.polygon([(x - 0.105, hip_y - 0.06), (x + 0.105, hip_y - 0.06), (x + 0.15, 0.8), (x + 0.135, 0.955),
                   (x, 0.93), (x - 0.135, 0.955), (x - 0.15, 0.8)], cloth, depth=0.07)
        for fold in (-0.05, 0.0, 0.05):
            c.stroke([(x + fold * 0.5, hip_y + 0.03), (x + fold, 0.78), (x + fold * 1.5, 0.92)], 0.004, darker(cloth, 0.7))
        c.stroke([(x - 0.13, 0.925), (x, 0.905), (x + 0.13, 0.925)], 0.011, p.accent)

    back_arm = 0.155
    if p.arms == 4:
        for side, item in ((-1, "conch"), (1, "discus")):
            hand = (x + side * 0.265, shoulder_y - 0.03)
            c.limb([(x + side * 0.11, shoulder_y + 0.03), (x + side * 0.22, shoulder_y + 0.09), hand], [0.036, 0.03, 0.024], skin)
            c.ellipse(*hand, 0.03, 0.032, skin)
            if item == "discus":
                c.ellipse(hand[0], hand[1] - 0.085, 0.066, 0.066, GOLD, gloss=0.8)
                c.ellipse(hand[0], hand[1] - 0.085, 0.034, 0.034, (255, 236, 170), gloss=0.8, shadow=0)
            else:
                c.ellipse(hand[0], hand[1] - 0.068, 0.036, 0.054, (250, 244, 232), angle=12, gloss=0.5)

    c.limb([(x, head_y + r * 0.7), (x, shoulder_y + 0.02)], [0.036, 0.046], darker(skin, 0.85))
    c.polygon([(x - 0.15, shoulder_y), (x - 0.05, shoulder_y - 0.028), (x + 0.05, shoulder_y - 0.028), (x + 0.15, shoulder_y),
               (x + 0.115, hip_y - 0.09), (x + 0.12, hip_y + 0.03), (x - 0.12, hip_y + 0.03), (x - 0.115, hip_y - 0.09)],
              chest, depth=0.1)
    if p.shawl:
        c.polygon([(x - 0.155, shoulder_y - 0.01), (x - 0.07, shoulder_y - 0.03), (x + 0.12, hip_y - 0.05),
                   (x + 0.1, hip_y + 0.03), (x - 0.02, hip_y - 0.05)], p.shawl, depth=0.03)
    if p.bare_chest:
        c.polygon([(x - 0.13, hip_y - 0.045), (x + 0.13, hip_y - 0.045), (x + 0.14, hip_y + 0.035), (x - 0.14, hip_y + 0.035)],
                  cloth, depth=0.04)
        neck = [(x + 0.085 * np.cos(a), shoulder_y - 0.02 + 0.115 * np.sin(a)) for a in np.linspace(0.12, np.pi - 0.12, 15)]
        c.beads(neck, 0.0085, (110, 58, 34))
    if p.hair_style in ("crown", "feather"):
        for scale in (0.8, 1.25):
            c.arc(x, shoulder_y - 0.015, 0.075 * scale, 0.085 * scale, 15, 165, 0.009, GOLD, gloss=0.7)

    sleeve = chest
    if p.pose == "pray":
        for side in (-1, 1):
            c.limb([(x + side * 0.135, shoulder_y + 0.025), (x + side * back_arm, shoulder_y + 0.145), (x + side * 0.02, shoulder_y + 0.1)],
                   [0.04, 0.032, 0.024], sleeve if not p.bare_chest else skin)
        c.polygon([(x - 0.026, shoulder_y + 0.125), (x - 0.02, shoulder_y + 0.03), (x, shoulder_y - 0.012), (x + 0.02, shoulder_y + 0.03),
                   (x + 0.026, shoulder_y + 0.125)], skin, depth=0.03)
        c.stroke([(x, shoulder_y + 0.0), (x, shoulder_y + 0.115)], 0.003, darker(skin, 0.6))
    elif p.pose == "lotus":
        for side in (-1, 1):
            c.limb([(x + side * 0.135, shoulder_y + 0.03), (x + side * 0.195, shoulder_y + 0.17), (x + side * 0.215, hip_y + 0.01)],
                   [0.042, 0.034, 0.024], skin if p.bare_chest else sleeve)
            c.ellipse(x + side * 0.22, hip_y + 0.028, 0.032, 0.022, skin)
            if p.bare_chest:
                c.stroke([(x + side * 0.135, shoulder_y + 0.085), (x + side * 0.205, shoulder_y + 0.075)], 0.014, (110, 58, 34))
    elif p.pose == "give":
        for side in (-1, 1):
            c.limb([(x + side * 0.135, shoulder_y + 0.025), (x + side * 0.17, shoulder_y + 0.15), (x + side * 0.05, shoulder_y + 0.17)],
                   [0.04, 0.032, 0.025], sleeve if not p.bare_chest else skin)
        c.ellipse(x, shoulder_y + 0.18, 0.07, 0.024, skin)
        c.ellipse(x, shoulder_y + 0.155, 0.045, 0.022, p.accent, gloss=0.6)
    elif p.pose == "flute":
        for side, hand in ((-1, (x + 0.085, shoulder_y - 0.02)), (1, (x + 0.175, shoulder_y - 0.035))):
            c.limb([(x + side * 0.135, shoulder_y + 0.025), (x + side * (0.1 if side < 0 else 0.215), shoulder_y + 0.13), hand],
                   [0.04, 0.032, 0.022], skin)
    elif p.pose in ("hold", "bow"):
        c.limb([(x - 0.135, shoulder_y + 0.025), (x - 0.18, shoulder_y + 0.15), (x - 0.15, shoulder_y + 0.25)], [0.04, 0.032, 0.026],
               sleeve if not p.bare_chest else skin)
        c.ellipse(x - 0.15, shoulder_y + 0.265, 0.028, 0.03, skin)
        c.limb([(x + 0.135, shoulder_y + 0.025), (x + 0.2, shoulder_y + 0.125), (x + 0.225, shoulder_y + 0.03)], [0.04, 0.032, 0.026],
               sleeve if not p.bare_chest else skin)
    _head(c, p, x, head_y, r)
    if p.pose == "flute":
        c.limb([(x + 0.015, head_y + r * 0.62), (x + 0.27, head_y + r * 1.25)], [0.0105, 0.0105], (206, 158, 86), gloss=0.4)
        for px, py in ((x + 0.085, head_y + r * 0.86), (x + 0.175, head_y + r * 1.08)):
            c.ellipse(px, py, 0.024, 0.027, skin)


def _hand(c: ClayCanvas, x: float, y: float, skin) -> None:
    c.ellipse(x, y, 0.032, 0.03, skin)


def draw_shiva(c, skin, cloth, hair, light):
    # trident behind the shoulder
    c.limb([(0.79, 0.93), (0.79, 0.2)], [0.0095, 0.0095], (150, 118, 70), gloss=0.5)
    c.limb([(0.725, 0.12), (0.735, 0.205), (0.79, 0.225), (0.845, 0.205), (0.855, 0.12)], [0.004, 0.012, 0.014, 0.012, 0.004],
           GOLD, gloss=0.7)
    c.limb([(0.79, 0.23), (0.79, 0.075)], [0.013, 0.003], GOLD, gloss=0.7)
    c.polygon([(0.755, 0.275), (0.79, 0.3), (0.825, 0.275), (0.825, 0.345), (0.79, 0.318), (0.755, 0.345)], (150, 62, 40), smooth=False)
    _person(c, Person(skin, cloth, hair=hair, hair_style="matted", pose="lotus", bare_chest=True, tilak="lines"))
    for sx, sy in ((-0.2, 0.79), (-0.12, 0.83), (0.2, 0.795), (0.11, 0.825), (0.02, 0.75), (-0.06, 0.755)):  # tiger stripes
        c.stroke([(0.5 + sx - 0.02, sy - 0.01), (0.5 + sx + 0.022, sy + 0.008)], 0.009, (62, 34, 24))
    c.ellipse(0.5, 0.262, 0.0085, 0.017, (232, 120, 44), gloss=0.9, shadow=0)  # third eye
    c.limb([(0.42, 0.425), (0.47, 0.462), (0.54, 0.455), (0.585, 0.41), (0.6, 0.365)], [0.012, 0.016, 0.016, 0.014, 0.012],
           (74, 104, 78), gloss=0.35)
    c.ellipse(0.602, 0.348, 0.026, 0.024, (84, 116, 86), gloss=0.35)


def draw_nandi(c, coat, cloth, gold, dark):
    shade = darker(coat, 0.86)
    c.limb([(0.17, 0.62), (0.1, 0.74), (0.13, 0.87)], [0.016, 0.012, 0.02], shade)
    c.ellipse(0.4, 0.68, 0.27, 0.185, coat, depth=0.16)
    c.ellipse(0.52, 0.52, 0.1, 0.085, coat)
    for x0, x1 in ((0.24, 0.13), (0.52, 0.66)):
        c.limb([(x0, 0.8), (x1, 0.875), (x1 + 0.13, 0.885)], [0.07, 0.046, 0.034], shade)
    c.polygon([(0.24, 0.5), (0.46, 0.49), (0.5, 0.7), (0.42, 0.8), (0.25, 0.79), (0.19, 0.68)], cloth, depth=0.03)
    c.stroke([(0.2, 0.69), (0.26, 0.785), (0.42, 0.795), (0.495, 0.7)], 0.014, gold, gloss=0.5)
    c.limb([(0.58, 0.6), (0.68, 0.46)], [0.12, 0.085], coat)
    for side in (-1, 1):
        c.limb([(0.72 + side * 0.055, 0.315), (0.72 + side * 0.125, 0.25), (0.72 + side * 0.11, 0.165)], [0.021, 0.018, 0.006], gold, gloss=0.5)
        c.ellipse(0.72 + side * 0.125, 0.375, 0.062, 0.025, shade, angle=side * 18)
    c.polygon([(0.64, 0.32), (0.72, 0.285), (0.8, 0.32), (0.79, 0.43), (0.765, 0.53), (0.675, 0.53), (0.65, 0.43)], coat, depth=0.09)
    c.ellipse(0.72, 0.52, 0.058, 0.04, (206, 164, 150))
    for side in (-1, 1):
        c.ellipse(0.72 + side * 0.022, 0.515, 0.0085, 0.007, dark, shadow=0)
        c.ellipse(0.72 + side * 0.047, 0.392, 0.0155, 0.018, dark, gloss=0.8, shadow=0)
        c.arc(0.72 + side * 0.047, 0.388, 0.021, 0.02, 190, 350, 0.004, dark)
    c.ellipse(0.72, 0.335, 0.012, 0.018, (196, 52, 40), shadow=0)
    c.limb([(0.6, 0.56), (0.68, 0.635), (0.77, 0.585)], [0.013, 0.013, 0.013], cloth)
    c.ellipse(0.685, 0.668, 0.034, 0.036, gold, gloss=0.7)


def draw_elephant(c, skin, gold, ivory, dark):
    shade = darker(skin, 0.82)
    c.ellipse(0.5, 0.63, 0.29, 0.24, shade, depth=0.2)
    for x in (0.31, 0.69):
        c.limb([(x, 0.7), (x, 0.92)], [0.085, 0.075], skin)
    for side in (-1, 1):
        c.polygon([(0.5 + side * 0.1, 0.24), (0.5 + side * 0.3, 0.2), (0.5 + side * 0.38, 0.36), (0.5 + side * 0.28, 0.54),
                   (0.5 + side * 0.12, 0.47)], shade, depth=0.04)
    c.polygon([(0.36, 0.25), (0.44, 0.15), (0.56, 0.15), (0.64, 0.25), (0.63, 0.44), (0.56, 0.54), (0.44, 0.54), (0.37, 0.44)],
              skin, depth=0.13)
    for side in (-1, 1):
        c.limb([(0.5 + side * 0.075, 0.48), (0.5 + side * 0.13, 0.59), (0.5 + side * 0.215, 0.6)], [0.021, 0.018, 0.005], ivory, gloss=0.5)
    c.limb([(0.5, 0.42), (0.5, 0.6), (0.56, 0.71), (0.665, 0.68), (0.7, 0.57), (0.67, 0.49)], [0.068, 0.056, 0.047, 0.039, 0.032, 0.026], skin)
    for ring in range(4):
        c.arc(0.5, 0.47 + ring * 0.035, 0.05, 0.012, 15, 165, 0.004, shade)
    for side in (-1, 1):
        c.ellipse(0.5 + side * 0.085, 0.345, 0.0175, 0.019, dark, gloss=0.8, shadow=0)
        c.arc(0.5 + side * 0.085, 0.34, 0.025, 0.022, 190, 350, 0.005, dark)
    c.polygon([(0.43, 0.2), (0.5, 0.165), (0.57, 0.2), (0.5, 0.315)], gold, gloss=0.5, depth=0.02)
    c.ellipse(0.5, 0.215, 0.017, 0.022, (178, 40, 48), gloss=0.7)


def draw_squirrel(c, fur, cream, stripe, _white):
    c.limb([(0.4, 0.86), (0.21, 0.78), (0.2, 0.52), (0.34, 0.37), (0.25, 0.25)], [0.05, 0.095, 0.115, 0.085, 0.045], fur)
    c.limb([(0.36, 0.84), (0.255, 0.74), (0.25, 0.54), (0.33, 0.43)], [0.014, 0.03, 0.036, 0.018], cream, shadow=0)
    c.ellipse(0.53, 0.72, 0.145, 0.19, fur, depth=0.13)
    c.ellipse(0.56, 0.75, 0.085, 0.135, cream, shadow=0.1)
    for side in (-1, 1):
        c.ellipse(0.55 + side * 0.09, 0.9, 0.075, 0.034, fur)
        c.ellipse(0.565 + side * 0.09, 0.285, 0.038, 0.052, fur, angle=side * 15)
        c.ellipse(0.565 + side * 0.09, 0.29, 0.02, 0.031, (214, 158, 132), angle=side * 15, shadow=0)
    c.ellipse(0.565, 0.42, 0.145, 0.135, fur, depth=0.12)
    c.ellipse(0.575, 0.475, 0.082, 0.062, cream, shadow=0.1)
    for side in (-1, 1):
        c.ellipse(0.565 + side * 0.068, 0.405, 0.032, 0.036, INK, gloss=0.9, shadow=0)
        c.ellipse(0.557 + side * 0.068, 0.393, 0.009, 0.009, (255, 255, 255), shadow=0)
        c.limb([(0.545 + side * 0.09, 0.62), (0.565 + side * 0.035, 0.65)], [0.031, 0.023], fur)
        for k in (-1, 1):
            c.stroke([(0.575 + side * 0.03, 0.472), (0.575 + side * 0.125, 0.467 + k * 0.014)], 0.0025, stripe)
        c.stroke([(0.5 + side * 0.028, 0.3), (0.51 + side * 0.028, 0.345)], 0.012, stripe)
    c.ellipse(0.578, 0.452, 0.0155, 0.012, INK, gloss=0.6, shadow=0)
    c.arc(0.578, 0.468, 0.02, 0.016, 20, 160, 0.004, INK)


def _bow(c, x):
    c.arc(x - 0.1, 0.42, 0.17, 0.33, -78, 78, 0.02, (128, 76, 40), gloss=0.4)
    c.stroke([(x - 0.065, 0.097), (x - 0.065, 0.743)], 0.0028, (240, 232, 214))


def draw_figure(profile: CharacterProfile, size: int) -> np.ndarray:
    """RGBA float image (0..1), size x size, of the profile's placeholder figure in the profile's colours."""
    c = ClayCanvas(size)
    colours = [hex_rgb(h) for h in profile.colour_palette]
    colours += [WHITE] * (4 - len(colours))
    a, b, d, e = colours[:4]
    kind = profile.placeholder_figure
    grey = (226, 222, 214)
    if kind == "shiva":
        draw_shiva(c, a, b, d, e)
    elif kind == "nandi":
        draw_nandi(c, a, b, d, e)
    elif kind == "elephant":
        draw_elephant(c, a, b, d, e)
    elif kind == "squirrel":
        draw_squirrel(c, a, b, d, e)
    elif kind == "priest":
        _person(c, Person(a, b, shawl=e, hair=INK, hair_style="bald", pose="give", accent=GOLD, tilak="vertical"))
    elif kind == "sage":
        c.limb([(0.725, 0.95), (0.725, 0.28)], [0.011, 0.014], (112, 74, 44))
        _person(c, Person(a, b, hair=d, hair_style="bun", beard="long", pose="hold", accent=(150, 80, 40), tilak="lines"))
        _hand(c, 0.725, 0.375, a)
    elif kind == "krishna":
        _person(c, Person(a, b, shawl=d, hair=(28, 24, 34), hair_style="feather", pose="flute", bare_chest=True,
                          accent=GOLD, eyes="open", tilak="vertical", head_scale=1.16))
    elif kind == "vishnu":
        _person(c, Person(a, b, hair=(30, 26, 36), hair_style="crown", pose="pray", bare_chest=True, tilak="vertical", arms=4))
    elif kind in ("archer", "archer_blue"):
        _bow(c, 0.725)
        forest = kind == "archer_blue"
        _person(c, Person(a, b, shawl=None if forest else d, hair=(36, 26, 26), hair_style="bun" if forest else "band",
                          pose="bow", bare_chest=forest, tilak="vertical" if forest else "dot", accent=GOLD))
        _hand(c, 0.725, 0.375, a)
    elif kind == "woman":
        _person(c, Person(a, b, hair=grey, hair_style="veil", pose="give", accent=d, tilak="dot"))
    elif kind == "child":
        _person(c, Person(a, b, hair=d, hair_style="short", pose="give", accent=(214, 170, 104), eyes="open", head_scale=1.38))
    elif kind == "king":
        _person(c, Person(a, b, shawl=d, hair=(120, 116, 116), hair_style="crown", beard="moustache", pose="give",
                          accent=(120, 200, 230), tilak="dot"))
    elif kind == "villager":
        _person(c, Person(a, b, hair=(44, 34, 32), hair_style="turban", beard="moustache", pose="pray", accent=d))
    elif kind == "vanara":
        c.limb([(0.6, 0.72), (0.8, 0.74), (0.84, 0.52), (0.77, 0.4)], [0.03, 0.027, 0.024, 0.018], a)
        _person(c, Person(a, b, hair=darker(a, 0.75), hair_style="band", pose="pray", bare_chest=True, accent=d, eyes="open"))
    else:  # devotee, and any custom character
        _person(c, Person(a, b, shawl=d, hair=e if len(profile.colour_palette) > 3 else grey, hair_style="short",
                          beard="short", pose="pray", tilak="lines", accent=d))
    return c.rgba()


PLACEHOLDER_FIGURES = ("devotee", "shiva", "nandi", "priest", "sage", "krishna", "vishnu", "archer", "archer_blue",
                       "elephant", "squirrel", "vanara", "woman", "child", "king", "villager")
