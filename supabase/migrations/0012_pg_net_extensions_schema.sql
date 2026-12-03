-- pg_net, Supabase'in önerdiği gibi extensions şemasında dursun (güvenlik denetimi uyarısı).
-- Fonksiyonları (net.http_post) net şemasında kalır; 0009'daki gönderim değişmeden çalışır.
drop extension if exists pg_net;
create extension pg_net with schema extensions;
