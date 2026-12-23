import 'react-native-gesture-handler/jestSetup';

jest.mock('react-native-reanimated', () => {
  const mock = jest.requireActual('react-native-reanimated/mock');
  return { ...mock, useReducedMotion: () => true, useFrameCallback: () => ({ setActive: () => undefined, isActive: false }) };
});
jest.mock('@expo/vector-icons/Feather', () => ({ __esModule: true, default: () => null }));
