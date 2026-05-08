import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.tripshare.app',
  appName: 'Tripshare',
  webDir: 'dist/travel-client/browser',
  server: {
    androidScheme: 'http'
  }
};

export default config;
