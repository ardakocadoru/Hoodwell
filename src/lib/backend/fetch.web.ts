// Tarayıcı demosu: Edge Function çağrıları (muhtar) sitenin kendi adresindeki /fn/ yolundan geçer;
// Netlify bu yolu Supabase'e aktarır. Böylece tarayıcı farklı kökene istek atmaz, CORS gerekmez.
import { config } from '../config';

const functionsBase = `${config.supabaseUrl}/functions/v1/`;

export const backendFetch: typeof fetch = (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith(functionsBase)) {
    return fetch(`${window.location.origin}/fn/${url.slice(functionsBase.length)}`, init);
  }
  return fetch(input, init);
};
