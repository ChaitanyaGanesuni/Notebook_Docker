import React from "react";

type P = { size?: number };
const INK = "#1d1a17";

export const CheckIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <circle cx={22} cy={22} r={20} fill="#2bb24c" stroke={INK} strokeWidth={3} />
    <path d="M 12 23 L 19 30 L 32 15" stroke="#fff" strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
export const CrossIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <circle cx={22} cy={22} r={20} fill="#e8262a" stroke={INK} strokeWidth={3} />
    <path d="M 14 14 L 30 30 M 30 14 L 14 30" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
  </svg>
);
export const ClockIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <circle cx={22} cy={22} r={19} fill="#fff" stroke={INK} strokeWidth={4} />
    <path d="M 22 10 L 22 22 L 31 27" stroke={INK} strokeWidth={4} fill="none" strokeLinecap="round" />
  </svg>
);
export const DropIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <path d="M 22 4 C 30 16 36 22 36 29 A 14 14 0 0 1 8 29 C 8 22 14 16 22 4 Z" fill="#3aa0ff" stroke={INK} strokeWidth={3} />
  </svg>
);
export const DungIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <path d="M 4 38 Q 4 28 12 26 Q 12 16 22 16 Q 24 6 32 12 Q 40 18 36 26 Q 42 30 40 38 Z" fill="#6b4520" stroke={INK} strokeWidth={3} />
  </svg>
);
export const FlameIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <path d="M 22 3 C 30 14 36 20 34 30 A 12 12 0 0 1 10 30 C 8 22 16 18 18 10 C 22 16 22 18 22 3 Z" fill="#ff8a1f" stroke={INK} strokeWidth={3} />
    <path d="M 22 20 C 26 26 28 28 27 32 A 5 5 0 0 1 17 32 C 17 28 20 26 22 20 Z" fill="#3d8bff" />
  </svg>
);
export const LockIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <path d="M 13 20 V 14 A 9 9 0 0 1 31 14 V 20" stroke={INK} strokeWidth={5} fill="none" />
    <rect x={8} y={19} width={28} height={21} rx={5} fill="#ffd23f" stroke={INK} strokeWidth={3} />
    <circle cx={22} cy={29} r={3.5} fill={INK} />
  </svg>
);
export const MilkIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <path d="M 12 40 L 32 40 L 33 18 L 27 11 L 27 5 L 17 5 L 17 11 L 11 18 Z" fill="#e9eef2" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
    <rect x={11} y={22} width={22} height={5} fill="#3aa0ff" />
  </svg>
);
export const LeafIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <path d="M 6 38 C 6 14 22 6 40 6 C 40 26 30 38 6 38 Z" fill="#3fb23a" stroke={INK} strokeWidth={3} />
    <path d="M 8 36 Q 22 24 32 14" stroke="#e8ffe0" strokeWidth={3} fill="none" />
  </svg>
);
export const HeartIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <path d="M 22 39 C 6 28 2 20 4 13 A 9 9 0 0 1 22 10 A 9 9 0 0 1 40 13 C 42 20 38 28 22 39 Z" fill="#ff4d6d" stroke={INK} strokeWidth={3} />
  </svg>
);
export const SendIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <path d="M 4 20 L 40 4 L 28 40 L 21 25 Z" fill="#ffffff" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
    <path d="M 21 25 L 40 4" stroke={INK} strokeWidth={3} />
  </svg>
);
export const PlusIcon: React.FC<P> = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <circle cx={22} cy={22} r={20} fill="#ff2d55" />
    <path d="M 22 12 V 32 M 12 22 H 32" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
  </svg>
);
export const BacteriaIcon: React.FC<P & { happy?: boolean }> = ({ size = 44, happy = true }) => (
  <svg width={size} height={size} viewBox="0 0 44 44">
    <ellipse cx={22} cy={22} rx={17} ry={15} fill={happy ? "#59cf4e" : "#9aa3ad"} stroke={INK} strokeWidth={3} />
    <circle cx={16} cy={19} r={2.5} fill={INK} />
    <circle cx={28} cy={19} r={2.5} fill={INK} />
    <path d={happy ? "M 15 26 Q 22 32 29 26" : "M 15 29 Q 22 23 29 29"} stroke={INK} strokeWidth={3} fill="none" strokeLinecap="round" />
  </svg>
);
