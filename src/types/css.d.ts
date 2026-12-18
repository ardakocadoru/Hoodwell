// Web sürümünde kütüphane stil dosyaları (ör. mapbox-gl.css) doğrudan içe aktarılır.
// Expo bu bildirimi expo-env.d.ts ile de sağlar, ama o dosya git'e girmez; CI'da tür denetimi bu dosyaya dayanır.
declare module '*.css';
