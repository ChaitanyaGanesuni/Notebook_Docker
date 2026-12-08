#!/usr/bin/env python3
"""Polar map for this film: make_map.py only knows albers/equirect/mercator, so this builds the
same map_<name>.json with a south-polar azimuthal equidistant projection, rotated so Scott's
base (Cape Evans) sits left of the Pole and the outward journey reads left to right.

  python3 make_polar.py            (from the project folder; writes assets/prep/map_antarctica.json)

Data: Natural Earth 1:50m land and Antarctic ice shelves (public domain), cached in assets/data/.
Units are radians of arc from the Pole, like make_map.py's "earth radii".
"""
import json
import math
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / ".claude" / "skills" / "cinematic-film" / "scripts"))
import make_map  # noqa: E402  (load, features)

NE = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
ROT = 270.0 - 166.42          # Cape Evans' meridian points left (screen -x)
MAX_COLAT = 36.0              # keep rings within 36 degrees of the Pole (lat < -54)

# [lat, lon]; positions from the expedition record (Scott's Last Expedition; Wikipedia summaries)
PLACES = {
    "Cape Evans": [-77.636, 166.418],
    "One Ton Depot": [-79.48, 169.0],
    "Final camp": [-79.667, 169.383],          # 79 40 S: about 11 statute miles south of One Ton Depot
    "Beardmore foot": [-83.55, 171.5],          # the Gateway, where the glacier meets the ice shelf
    "Beardmore head": [-85.25, 164.0],          # upper glacier depot, the edge of the plateau
    "Last support": [-87.53, 160.0],            # 87 32 S, where Lt Evans's party turned back, 4 Jan 1912
    "South Pole": [-90.0, 0.0],
    "Framheim": [-78.5, -163.6],                # Amundsen's base on the Bay of Whales
    "Axel Heiberg": [-85.4, -163.0],            # Amundsen's way up to the plateau
}


def proj(lon, lat):
    rho = math.radians(90.0 + lat)
    th = math.radians(lon + ROT)
    return rho * math.sin(th), -rho * math.cos(th)          # y down: 0 deg would be up before rotation


def clean(r):
    """Drop Natural Earth's artificial edges: the run along the Pole and the runs down the 180th
    meridian that close Antarctica's ring. A meridian run keeps only the points where it meets the
    real coast, so the ring jumps straight across (both ends project to the same point)."""
    n = len(r)
    on = [abs(p[0]) >= 179.9999 for p in r]
    keep = []
    for i, p in enumerate(r):
        if p[1] <= -89.99:
            continue
        if on[i] and on[i - 1] and on[(i + 1) % n]:
            continue
        keep.append((p[0], p[1]))
    return keep


def rings_of(data):
    out = []
    for _, rings in make_map.features(data):
        for r in rings:
            pts = clean(r)
            if len(pts) < 3 or min(p[1] for p in pts) > -90 + MAX_COLAT:
                continue
            out.append([[round(x, 6), round(y, 6)] for x, y in (proj(lon, lat) for lon, lat in pts)])
    return out


def main():
    cache = HERE / "assets" / "data"
    land = rings_of(make_map.load(NE + "ne_50m_land.geojson", cache))
    shelves = rings_of(make_map.load(NE + "ne_50m_antarctic_ice_shelves_polys.geojson", cache))
    out = {
        "regions": {"Antarctica": land},
        "neighbors": {"Ice shelves": shelves},      # drawn under the land in their own colour
        "dark": [],
        "places": {k: [round(v, 6) for v in proj(lon, lat)] for k, (lat, lon) in PLACES.items()},
        "projection": {"type": "south-polar azimuthal equidistant", "rotate": ROT},
        # sheet bounds in projected units: the Ross Sea, the ice shelf, the route and the Pole
        "frame": [-0.292, -0.152, 0.062, 0.064],
    }
    prep = HERE / "assets" / "prep"; prep.mkdir(parents=True, exist_ok=True)
    (prep / "map_antarctica.json").write_text(json.dumps(out))
    print(f"map_antarctica.json: {len(land)} land rings, {len(shelves)} shelf rings")
    for k, v in out["places"].items():
        print(f"  {k:15s} {v}")


if __name__ == "__main__":
    main()
