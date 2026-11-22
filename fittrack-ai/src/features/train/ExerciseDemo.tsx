import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { DEMO_CLIPS } from '../../assets/demos';
import { pickDemo } from '../../domain/training/demoMedia';
import { demoKey, type Exercise } from '../../domain/training/exercises';
import { radius } from '../../ui/theme';
import { ExerciseFigure, type Build } from './ExerciseFigure';

function Clip({ source, height, playing, label }: { source: number; height: number; playing: boolean; label: string }) {
  const reduced = useReducedMotion();
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = true;
  });
  useEffect(() => {
    if (playing && !reduced) player.play();
    else player.pause();
  }, [player, playing, reduced]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label}
      style={{ height, borderRadius: radius.md, overflow: 'hidden', backgroundColor: '#E9E5DA' }}>
      <VideoView player={player} style={{ width: '100%', height: '100%' }} contentFit="cover"
        nativeControls={false} allowsPictureInPicture={false} />
    </View>
  );
}

/**
 * The demo for a move. Plays a licensed clip when one is registered for the
 * presenter (or, failing that, the other presenter); otherwise the illustrated
 * figure with its tempo cue. Small thumbnails always use the figure.
 */
export function ExerciseDemo({ exercise, level, build, height = 210, playing = true, showTempo = false, label }: {
  exercise: Exercise; level: number; build: Build; height?: number; playing?: boolean; showTempo?: boolean; label?: string;
}) {
  const choice = height >= 120 ? pickDemo(DEMO_CLIPS[exercise.slug], exercise.pair, build) : { kind: 'figure' as const };
  const name = label ?? `${exercise.name} demonstration`;
  if (choice.kind === 'clip') {
    return <Clip key={choice.source} source={choice.source} height={height} playing={playing}
      label={`${name}, video${choice.substituted ? `, ${choice.presenter} presenter` : ''}`} />;
  }
  return <ExerciseFigure demoKey={demoKey(exercise, level)} build={build} height={height} playing={playing} showTempo={showTempo} label={name} />;
}
