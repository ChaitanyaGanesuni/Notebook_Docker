import type { ExpoConfig } from 'expo/config';

const MIC = 'SpeakUp records you only while the microphone button is active, so it can transcribe your speech and give feedback.';
const CAPTIONS = 'SpeakUp uses speech recognition to show your words while you speak.';

const config: ExpoConfig = {
  name: 'SpeakUp AI',
  slug: 'speakup-ai',
  scheme: 'speakup',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/images/icon.png',
  android: {
    package: 'com.speakupai.app',
    versionCode: 1,
    allowBackup: false,
    adaptiveIcon: { foregroundImage: './assets/images/android-icon-foreground.png', monochromeImage: './assets/images/android-icon-monochrome.png', backgroundColor: '#FF7A52' },
    permissions: ['android.permission.RECORD_AUDIO'],
    // The Expo template adds these. Nothing here draws over other apps or reads shared files.
    blockedPermissions: ['android.permission.SYSTEM_ALERT_WINDOW', 'android.permission.READ_EXTERNAL_STORAGE', 'android.permission.WRITE_EXTERNAL_STORAGE'],
  },
  ios: { bundleIdentifier: 'com.speakupai.app', supportsTablet: true, infoPlist: { ITSAppUsesNonExemptEncryption: false } },
  web: { bundler: 'metro', output: 'single', favicon: './assets/images/favicon.png', name: 'SpeakUp AI', themeColor: '#F4F6F8' },
  plugins: [
    // One bundle: a screen must open without a connection too.
    ['expo-router', { asyncRoutes: false }],
    ['expo-splash-screen', { image: './assets/images/splash-icon.png', imageWidth: 120, backgroundColor: '#F4F6F8', dark: { image: './assets/images/splash-icon.png', backgroundColor: '#0C151C' } }],
    ['expo-audio', { microphonePermission: MIC, recordAudioAndroid: true, enableBackgroundPlayback: false }],
    ['expo-speech-recognition', { microphonePermission: MIC, speechRecognitionPermission: CAPTIONS }],
    'expo-sqlite',
    'expo-secure-store',
    'expo-font',
    // A server at home is usually plain http. Set SPEAKUP_REQUIRE_HTTPS=true for a build you give to other people.
    ['expo-build-properties', { android: { usesCleartextTraffic: process.env.SPEAKUP_REQUIRE_HTTPS !== 'true' } }],
  ],
};

export default config;
