import { useFocusEffect } from 'expo-router';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { css, inkOnSky, skyAt } from './light';
import { FRAGMENT, VERTEX } from './shader';
import { voiceLevel } from '@/voice/level';

export type Voice = 'none' | 'me' | 'partner' | 'waiting';
const UNIFORMS = ['uSize', 'uScale', 'uTravel', 'uLevel', 'uMe', 'uPartner', 'uThink', 'uSun', 'uSunSize', 'uTop', 'uMid', 'uLow', 'uGround', 'uGlow', 'uLineAlpha'] as const;
type Painter = { gl: ExpoWebGLRenderingContext; at: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null> };

function prepare(gl: ExpoWebGLRenderingContext): Painter | null {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type);
    if (!shader || !program) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return null;
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, 'p');
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  return { gl, at: Object.fromEntries(UNIFORMS.map((n) => [n, gl.getUniformLocation(program, n)])) as Painter['at'] };
}

/** Some browsers and virtual machines have no 3D graphics. They keep the plain gradient. */
const canPaint = Platform.OS !== 'web' || (typeof document !== 'undefined' && !!document.createElement('canvas').getContext?.('webgl'));

/**
 * The sky behind speaking. `light` is 0 at night and 1 in full day, `horizon` the distance of the sun from the top.
 * The lines on the horizon follow the learner's real loudness; the partner's lines move at a steady pace, because that sound is not measured.
 */
export function Sky({ light, voice = 'none', horizon, sunSize = 60, onInk, style }: { light: number; voice?: Voice; horizon: number; sunSize?: number; /** Which text colour reads well on the sky as it is right now, while it changes. */ onInk?: (ink: 'white' | 'ink') => void; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const painter = useRef<Painter | null>(null);
  const want = useRef({ light, voice, horizon, sunSize, size });
  const now = useRef({ light, me: 0, partner: 0, think: 0, level: 0, travel: 4, horizon });
  const frame = useRef(0);
  const focused = useRef(false);
  const ink = useRef({ told: inkOnSky(light), tell: onInk });
  useEffect(() => void (ink.current.tell = onInk), [onInk]);
  const checkInk = useCallback(() => {
    const fits = inkOnSky(now.current.light);
    if (fits === ink.current.told) return;
    ink.current.told = fits;
    ink.current.tell?.(fits);
  }, []);

  const draw = useCallback(() => {
    const p = painter.current;
    const { size: s, sunSize: sun } = want.current;
    if (!p || !s) return;
    const { gl, at } = p;
    const n = now.current;
    const c = skyAt(n.light);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(at.uSize, s.width, s.height);
    gl.uniform1f(at.uScale, gl.drawingBufferHeight / s.height);
    gl.uniform1f(at.uTravel, n.travel);
    gl.uniform1f(at.uLevel, n.level);
    gl.uniform1f(at.uMe, n.me);
    gl.uniform1f(at.uPartner, n.partner);
    gl.uniform1f(at.uThink, n.think);
    gl.uniform2f(at.uSun, s.width / 2, n.horizon);
    gl.uniform1f(at.uSunSize, sun);
    for (const [k, v] of [[at.uTop, c.top], [at.uMid, c.mid], [at.uLow, c.low], [at.uGround, c.ground], [at.uGlow, c.glow]] as const) gl.uniform3f(k, v[0], v[1], v[2]);
    gl.uniform1f(at.uLineAlpha, 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.flush();
    gl.endFrameEXP();
  }, []);

  const settle = useCallback(() => {
    const w = want.current;
    Object.assign(now.current, { light: w.light, horizon: w.horizon, me: w.voice === 'me' ? 1 : 0, partner: w.voice === 'partner' ? 1 : 0, think: w.voice === 'waiting' ? 1 : 0, level: w.voice === 'me' ? 0.3 : 0 });
    checkInk();
    draw();
  }, [checkInk, draw]);

  const run = useCallback(() => {
    cancelAnimationFrame(frame.current);
    if (still || !canPaint) return settle();
    let last = 0;
    let slow = 0;
    let skip = false;
    const step = (t: number) => {
      frame.current = requestAnimationFrame(step);
      const ms = last ? t - last : 16;
      // On a slow device draw every second frame, so touches and speech keep their time.
      slow = slow * 0.95 + (ms > 26 ? 0.05 : 0);
      skip = slow > 0.5 && !skip;
      if (skip) return;
      last = t;
      const dt = Math.min(0.06, ms / 1000);
      const w = want.current;
      const n = now.current;
      const ease = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-dt * speed));
      n.light = ease(n.light, w.light, 1.1);
      checkInk();
      n.horizon = ease(n.horizon, w.horizon, 7);
      n.me = ease(n.me, w.voice === 'me' ? 1 : 0, 5);
      n.partner = ease(n.partner, w.voice === 'partner' ? 1 : 0, 4);
      n.think = ease(n.think, w.voice === 'waiting' ? 1 : 0, 4);
      // Rises with the voice and falls more slowly, like a level meter.
      n.level = ease(n.level, w.voice === 'me' ? voiceLevel.now : 0, voiceLevel.now > n.level ? 22 : 6);
      n.travel += dt * (0.55 + n.me * (1.1 + 4.2 * n.level) + n.partner * 2.6 + n.think * 2.2);
      draw();
    };
    frame.current = requestAnimationFrame(step);
  }, [checkInk, draw, settle, still]);

  useEffect(() => {
    want.current = { light, voice, horizon, sunSize, size };
    if (still || !canPaint || !focused.current) settle();
  }, [light, voice, horizon, sunSize, size, still, settle]);

  // Only the visible screen is animated.
  useFocusEffect(
    useCallback(() => {
      focused.current = true;
      run();
      const sub = AppState.addEventListener('change', (s) => (s === 'active' ? run() : cancelAnimationFrame(frame.current)));
      return () => {
        focused.current = false;
        cancelAnimationFrame(frame.current);
        sub.remove();
      };
    }, [run]),
  );
  useEffect(() => () => void (painter.current = null), []);

  // The drawing takes a moment to start; it fades in over the plain gradient instead of jumping.
  const seen = useSharedValue(0);
  const fade = useAnimatedStyle(() => ({ opacity: seen.get() }));
  const c = skyAt(light);
  const at = size ? Math.min(0.98, horizon / size.height) : 0.7;
  return (
    <View aria-hidden pointerEvents="none" importantForAccessibility="no-hide-descendants" onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })} style={[{ position: 'absolute', inset: 0, overflow: 'hidden' }, style]}>
      <LinearGradient colors={[css(c.top), css(c.mid), css(c.low), css(c.ground), css(c.ground)]} locations={[0, at * 0.6, at, Math.min(0.99, at + 0.01), 1]} style={{ position: 'absolute', inset: 0 }} />
      {canPaint && size ? (
        <Animated.View style={[{ position: 'absolute', inset: 0 }, fade]}>
        <GLView
          key={Platform.OS === 'web' ? `${Math.round(size.width)}x${Math.round(size.height)}` : 'sky'}
          style={{ flex: 1 }}
          onContextCreate={(gl) => {
            painter.current = prepare(gl);
            if (focused.current) run();
            else settle();
            if (painter.current) seen.set(still ? 1 : withTiming(1, { duration: 420 }));
          }}
        />
        </Animated.View>
      ) : null}
    </View>
  );
}
