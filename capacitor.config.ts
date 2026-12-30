/**
 * Capacitor Native Android Wrapper Configuration for EVEREST Certified Translation
 *
 * Points the compiled Android APK directly to the live EVEREST website URL so that
 * every order, client record, CMS edit, and attendance entry syncs in real time
 * between the installed Android app and the live web platform.
 *
 * Build a real installable APK automatically via GitHub Actions:
 *   .github/workflows/build-android-apk.yml
 */
const liveUrl = (process.env.EVEREST_LIVE_URL || '').trim();

const config = {
  appId: 'com.everest.translation',
  appName: 'EVEREST Translation',
  webDir: 'dist',
  bundledWebRuntime: false,
  android: {
    backgroundColor: '#071E35',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ...(liveUrl
    ? {
        server: {
          url: liveUrl,
          cleartext: false,
          androidScheme: 'https',
        },
      }
    : {}),
};

export default config;
