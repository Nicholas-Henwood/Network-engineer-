/**
 * Capacitor wraps the built game (dist/) in an Android app, for installing an APK by hand.
 * The app id is a placeholder: choose the final one before anything goes to the Play Store.
 */
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.coldaisle.game',
  appName: 'Cold Aisle',
  webDir: 'dist',
  android: {
    // Everything is bundled in the app; nothing is loaded over plain http.
    allowMixedContent: false,
  },
};

export default config;
