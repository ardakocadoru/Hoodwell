const env = (v: string | undefined) => (v && v.trim().length > 0 ? v.trim() : undefined);

export const config = {
  supabaseUrl: env(process.env.EXPO_PUBLIC_SUPABASE_URL),
  supabaseKey: env(process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY),
  mapboxToken: env(process.env.EXPO_PUBLIC_MAPBOX_TOKEN),
  /** Giriş ekranında demo hesap kısayollarını gösterir. Canlı sürümde kapalı olmalı. */
  showDemoAccounts: process.env.EXPO_PUBLIC_SHOW_DEMO_ACCOUNTS !== '0',
};

export const backendKind: 'supabase' | 'local' = config.supabaseUrl && config.supabaseKey ? 'supabase' : 'local';
