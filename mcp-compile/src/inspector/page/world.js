import * as T from "./vendor/three.module.min.js";
import { calm, h } from "./dom.js";
import { cloudGlow, mix } from "./parts.js";

const dark = matchMedia("(prefers-color-scheme: dark)");
const LEVELS = [{ ratio: 2, shadow: 2048 }, { ratio: 1.25, shadow: 1024 }, { ratio: 1, shadow: 0 }];
const IDLE = 60; // seconds without anyone touching the page before the picture rests

/**
 * One 3D view shared by the whole page, because browsers allow only a few. It shows one set at a time (factory, town
 * or lane) and moves to wherever that set's page wants it. Without WebGL everything still runs, minus the picture.
 */
export function createWorld() {
  const canvas = h("canvas", { "aria-hidden": "true" });
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
  } catch {
    canvas.remove();
  }
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, -80, 180);
  const fill = new T.HemisphereLight();
  const sun = new T.DirectionalLight();
  sun.castShadow = true;
  Object.assign(sun.shadow, { radius: 5, bias: -0.0006, normalBias: 0.03 });
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 70;
  scene.add(fill, sun, sun.target);
  const light = () => {
    const night = dark.matches;
    fill.color.set(night ? 0x93a5ff : 0xffffff);
    fill.groundColor.set(night ? 0x4a3f78 : 0xffd2b0);
    fill.intensity = night ? 1.15 : 1.75;
    sun.color.set(night ? 0xc3ceff : 0xfff1d6);
    sun.intensity = night ? 1.35 : 2.15;
    cloudGlow(night);
  };
  light();

  let set, host, level = 0, width = 1, height = 1, t = 0, last = 0, touched = 0, running = false, still;
  const view = { x: 0, y: 0, zoom: 14, sx: 0, sy: 0, turn: 0 };
  const pointer = { x: 0, y: 0 };
  const spot = new T.Vector3();
  const caster = new T.Raycaster();

  function quality() {
    if (!renderer) return;
    const { ratio, shadow } = LEVELS[level];
    renderer.setPixelRatio(Math.min(ratio, devicePixelRatio));
    sun.castShadow = shadow > 0;
    if (shadow && sun.shadow.mapSize.x !== shadow) {
      sun.shadow.mapSize.set(shadow, shadow);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
  }
  function resize() {
    if (!host) return;
    width = Math.max(1, host.clientWidth);
    height = Math.max(1, host.clientHeight);
    renderer?.setSize(width, height);
    world.refresh(true);
  }
  const sizes = new ResizeObserver(resize);

  /** Slow machines get fewer pixels and simpler shadows, decided by what they manage, not by what they are. */
  const gaps = [];
  function judge(gap) {
    if (level === LEVELS.length - 1 || gap > 400) return;
    gaps.push(gap);
    if (gaps.length < 70) return;
    const typical = gaps.splice(0).slice(20).sort((a, b) => a - b)[25];
    if (typical > 27) {
      level++;
      quality();
      renderer?.setSize(width, height);
    }
  }

  function aim(dt) {
    const wanted = { sx: 0, sy: 0, ...set.view(width, height) };
    const ease = dt === Infinity ? 1 : 1 - Math.exp(-dt * (set.pace ?? 3));
    for (const key of ["x", "y", "zoom", "sx", "sy"]) view[key] = mix(view[key], wanted[key], ease);
    // The picture leans a little towards the pointer, which is what makes it read as solid.
    view.turn = mix(view.turn, pointer.x * 0.05, ease);
    const angle = (set.angle ?? -0.46) + view.turn + (calm.matches ? 0 : Math.sin(t * 0.22) * 0.018);
    const wide = (view.zoom * width) / height;
    Object.assign(camera, { left: -wide / 2, right: wide / 2, top: view.zoom / 2, bottom: -view.zoom / 2 });
    camera.position.set(view.x + Math.sin(angle) * 30, view.y + 21 + pointer.y * 0.8, Math.cos(angle) * 30);
    camera.lookAt(view.x, view.y, 0);
    camera.setViewOffset(width, height, -view.sx * width, -view.sy * height, width, height);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const reach = Math.min(28, Math.max(8, Math.min(wide, view.zoom * 1.7) * 0.62));
    sun.position.set(view.x - 9, 24, 14);
    sun.target.position.set(view.x, 0, 0);
    if (Math.abs(sun.shadow.camera.right - reach) > 0.05) {
      Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach * 0.8, bottom: -reach * 0.8 });
      sun.shadow.camera.updateProjectionMatrix();
    }
  }
  function draw(dt) {
    aim(dt);
    set.draw(t);
    renderer?.render(scene, camera);
    set.after?.(t);
  }
  function frame(at) {
    if (!running) return;
    const gap = at - last;
    last = at;
    if (set.busy()) touched = at;
    if (at - touched > IDLE * 1000 || document.hidden) return void (running = false);
    requestAnimationFrame(frame);
    judge(gap);
    const dt = Math.min(0.05, gap / 1000);
    t += dt;
    set.step(dt);
    draw(dt);
  }

  const world = {
    /** Show a set inside `node`. */
    show(next, node) {
      if (set) scene.remove(set.group);
      set = next;
      scene.add(set.group);
      if (host) sizes.unobserve(host);
      host = node;
      if (renderer) host.prepend(canvas);
      host.classList.toggle("flat", !renderer);
      sizes.observe(host);
      width = Math.max(1, host.clientWidth);
      height = Math.max(1, host.clientHeight);
      renderer?.setSize(width, height);
      world.refresh(true);
    },
    /** Something changed: carry on drawing. With reduced motion, jump to how things end up instead. */
    refresh(jump) {
      if (!set) return;
      touched = performance.now();
      if (calm.matches && !jump) return void (still ??= setTimeout(() => world.refresh(true), 160)); // a few pictures a second is plenty
      clearTimeout(still);
      still = undefined;
      if (calm.matches) set.settle();
      if (jump) draw(Infinity);
      if (calm.matches || running || document.hidden) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    },
    /** Hold an HTML element over a point in the scene. `ax` and `ay` say which part of it sits there. */
    pin(node, x, y, z, shown = 1, ax = 0.5, ay = 1) {
      node.style.visibility = shown > 0.01 ? "visible" : "hidden";
      if (shown <= 0.01) return;
      spot.set(x, y, z).project(camera);
      const [w, tall] = [node.offsetWidth, node.offsetHeight];
      const left = Math.min(width - w - 12, Math.max(12, ((spot.x + 1) / 2) * width - ax * w));
      // The scene reaches up behind the top bar; labels stay below it.
      const top = Math.min(height - tall - 12, Math.max(8 - Math.min(0, host.offsetTop), ((1 - spot.y) / 2) * height - ay * tall));
      node.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) scale(${shown.toFixed(3)})`;
    },
    /** Which copy in an instanced mesh is under the pointer? */
    hit(event, mesh) {
      const box = host.getBoundingClientRect();
      caster.setFromCamera(new T.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2), camera);
      mesh.computeBoundingSphere();
      return caster.intersectObject(mesh, false)[0]?.instanceId;
    },
    get narrow() {
      return width <= 820;
    },
  };
  quality();
  dark.addEventListener("change", () => (light(), world.refresh(true)));
  calm.addEventListener("change", () => ((running = false), world.refresh(true)));
  addEventListener("pointermove", (event) => {
    if (event.pointerType === "mouse") (pointer.x = event.clientX / innerWidth - 0.5), (pointer.y = 0.5 - event.clientY / innerHeight);
    if (!running && !calm.matches) world.refresh();
    touched = performance.now();
  }, { passive: true });
  addEventListener("keydown", () => !calm.matches && world.refresh());
  // Work goes on while the tab is hidden, so catch up on it instead of playing it all back.
  document.addEventListener("visibilitychange", () => !document.hidden && set && (set.settle(), world.refresh(true)));
  return world;
}
