import type { ExpoConfig } from 'expo/config';

// Placeholder until a real domain is chosen (DECISIONS #6). Cannot change after first store upload.
const BUNDLE_ID = process.env.APP_BUNDLE_ID ?? 'com.example.tadabbur';

const config: ExpoConfig = {
  name: 'Tadabbur',
  slug: 'tadabbur',
  scheme: 'tadabbur',
  platforms: ['ios', 'android'],
  version: '0.0.1',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: true,
    infoPlist: {
      NSMicrophoneUsageDescription:
        'Tadabbur listens to your recitation to show you mistakes in real time. Audio is not stored unless you choose to save it.',
    },
  },
  android: {
    package: BUNDLE_ID,
    adaptiveIcon: {
      backgroundColor: '#1E5631',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: true,
  },
  plugins: ['expo-router', 'expo-localization'],
  experiments: { typedRoutes: true },
};

export default config;
