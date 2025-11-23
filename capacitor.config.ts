import { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.orbitte.erp',
  appName: 'Orbitte ERP',
  webDir: 'build',
  bundledWebRuntime: false,
  server: {
    url: 'https://orbitte.vercel.app/',
    cleartext: true
  }
};

export default config;