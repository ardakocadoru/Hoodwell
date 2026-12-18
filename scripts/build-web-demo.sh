#!/usr/bin/env bash
# Uygulamanın web derlemesini site/app/ içine üretir (hoodwell.netlify.app/app/).
#
# Netlify'ın sürükle-bırak yüklemesi "node_modules" adlı klasörleri atlar. Expo yazı tiplerini
# assets/node_modules/ altına koyduğu için bu klasör assets/vendor/ olarak taşınır; eski yol
# site/_redirects içindeki kuralla yeni klasöre yönlendirilir. Derlenmiş JS'e dokunulmaz, böylece
# dosya adlarındaki içerik özeti doğru kalır ve tarayıcı önbelleği eski dosyayı kullanmaz.
set -euo pipefail
cd "$(dirname "$0")/.."

rm -rf site/app
HOODWELL_WEB_BASE=/app npx expo export --platform web --output-dir site/app
rm -f site/app/metadata.json

if [ -d site/app/assets/node_modules ]; then
  mv site/app/assets/node_modules site/app/assets/vendor
fi

if find site/app -type d -name node_modules | grep -q .; then
  echo "Uyarı: site/app içinde hâlâ node_modules klasörü var; Netlify bunu yüklemez." >&2
  exit 1
fi
echo "Web derlemesi hazır: site/app ($(du -sh site/app | cut -f1))"
