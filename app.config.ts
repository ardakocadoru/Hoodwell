import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext) => {
  let result = config as ExpoConfig;
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  if (googleServicesFile) result = { ...result, android: { ...result.android, googleServicesFile } };
  // Tarayıcı demosu derlenirken (HOODWELL_WEB_BASE=/app) web dosyaları sitenin /app/ yoluna göre üretilir.
  // Telefon derlemeleri ve geliştirme sunucusu bu değişkeni görmez, etkilenmez.
  const webBase = process.env.HOODWELL_WEB_BASE;
  if (webBase) result = { ...result, experiments: { ...result.experiments, baseUrl: webBase } };
  return result;
};
