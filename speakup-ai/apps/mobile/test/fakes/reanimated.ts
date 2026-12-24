import { useState, type ComponentType } from 'react';
import { ScrollView, Text, View } from 'react-native';

/** Values change at once and nothing moves. Covers only what this app uses. */
class SharedValue<T> {
  constructor(public value: T) {}
  get = () => this.value;
  set = (v: T | ((old: T) => T)) => void (this.value = typeof v === 'function' ? (v as (old: T) => T)(this.value) : v);
}
export default { View, Text, ScrollView, createAnimatedComponent: <P>(c: ComponentType<P>) => c };
export const useSharedValue = <T>(v: T) => useState(() => new SharedValue(v))[0];
export const useAnimatedStyle = <T>(style: () => T): T => style();
export const useAnimatedProps = <T>(props: () => T): T => props();
export const useReducedMotion = () => true;
export const withTiming = <T>(v: T): T => v;
export const withSpring = <T>(v: T): T => v;
export const withDelay = <T>(_ms: number, v: T): T => v;
export const withRepeat = <T>(v: T): T => v;
export const withSequence = <T>(...v: T[]): T => v.at(-1)!;
export const Easing = { bezier: () => undefined, out: () => undefined, quad: undefined, linear: undefined };
