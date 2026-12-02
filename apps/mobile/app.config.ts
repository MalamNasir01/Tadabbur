import type { ExpoConfig } from 'expo/config';

// Placeholder until a real domain is chosen (DECISIONS #6). Cannot change after first store upload.
const BUNDLE_ID = process.env.APP_BUNDLE_ID ?? 'com.example.tadabbur';

const config: ExpoConfig = {
  name: 'Tadabbur',
  slug: 'tadabbur',
  owner: 'kwargana',
  scheme: 'tadabbur',
  // Web is a local preview only (DECISIONS #17); the shipped app is iOS + Android.
  platforms: ['ios', 'android', 'web'],
  version: '0.0.1',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'automatic',
  ios: {
    bundleIdentifier: BUNDLE_ID,
    supportsTablet: true,
    // Apple privacy manifest (§13). We use these "required reason" APIs only through Expo modules.
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      NSPrivacyCollectedDataTypes: [
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeAudioData',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeEmailAddress',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherUserContent',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeProductInteraction',
          NSPrivacyCollectedDataTypeLinked: false,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAnalytics'],
        },
      ],
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1'],
        },
      ],
    },
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false, // only standard HTTPS: export compliance answer is "no"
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
    // Edge-to-edge is always on from Expo SDK 54+ (required by recent Android, §12.2).
    permissions: ['RECORD_AUDIO', 'POST_NOTIFICATIONS'],
    blockedPermissions: [
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.READ_CONTACTS',
    ],
  },
  plugins: [
    'expo-router',
    'expo-localization',
    'expo-sqlite',
    'expo-font',
    [
      'expo-splash-screen',
      {
        // Logo A, the ayah marker (DECISIONS #58): Zaitun green by day, night background in dark mode.
        image: './assets/splash-icon.png',
        imageWidth: 160,
        resizeMode: 'contain',
        backgroundColor: '#1E5631',
        dark: { image: './assets/splash-icon.png', backgroundColor: '#0F1A14' },
      },
    ],
    [
      // Live 16 kHz PCM for Hifz recitation checking (DECISIONS #64). Microphone only: no phone
      // state, Bluetooth, background recording or notification permissions.
      '@siteed/audio-studio',
      {
        enablePhoneStateHandling: false,
        enableNotifications: false,
        enableBackgroundAudio: false,
        enableDeviceDetection: false,
      },
    ],
  ],
  web: { output: 'single', bundler: 'metro' },
  experiments: { typedRoutes: true },
  // EAS project on the product owner's Expo account (public identifier, not a secret).
  extra: { eas: { projectId: '4397fb27-539f-4ff3-84b0-97c70c1abfd3' } },
  updates: { url: 'https://u.expo.dev/4397fb27-539f-4ff3-84b0-97c70c1abfd3' },
  runtimeVersion: { policy: 'appVersion' },
};

export default config;
