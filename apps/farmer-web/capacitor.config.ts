import type { CapacitorConfig } from '@capacitor/cli';

// Plain http is the default so the app can reach a local API server over the
// network. Set CAPACITOR_HTTP_SCHEME=https when the API has a real https URL.
const httpScheme = process.env.CAPACITOR_HTTP_SCHEME === 'https' ? 'https' : 'http';

const config: CapacitorConfig = {
  appId: 'in.harvesta.app',
  appName: 'KrishiSetu',
  webDir: 'dist',
  server: {
    androidScheme: httpScheme,
  },
  android: {
    allowMixedContent: httpScheme === 'http',
  },
};

export default config;
