import { useState } from 'react';
import { View } from 'react-native';

/** Values change at once and nothing moves. Covers only what this app uses. */
class SharedValue<T> {
  constructor(public value: T) {}
  get = () => this.value;
  set = (v: T | ((old: T) => T)) => void (this.value = typeof v === 'function' ? (v as (old: T) => T)(this.value) : v);
}
export default { View };
export const useSharedValue = <T>(v: T) => useState(() => new SharedValue(v))[0];
export const useAnimatedStyle = <T>(style: () => T): T => style();
export const useFrameCallback = () => ({ setActive: () => undefined, isActive: false });
export const useReducedMotion = () => true;
export const withTiming = <T>(v: T): T => v;
export const withSpring = <T>(v: T): T => v;
