// Hoodwell canlı demo sayfası. Derleme adımı yok; Netlify bu klasörü olduğu gibi yayınlar.

// Uygulamanın web derlemesi aynı sitede /app/ altında durur (npx expo export ile üretilir).
const APP_URL = 'app/';
// Uygulamanın dil seçimini tuttuğu anahtar (src/lib/i18n). Sayfanın dili uygulamaya da geçer.
const APP_LANG_KEY = 'hoodwell.lang.v1';
// Uygulama 390 pt genişliğinde bir iPhone gibi çizilir, telefon çerçevesine ölçeklenir.
const APP_WIDTH = 390;
const STATUS_BAR = 44;
// Geniş ekranda uygulama sayfadaki telefonun içinde açılır; telefondan girende tam ekran açılır.
const embedQuery = matchMedia('(min-width: 921px) and (min-height: 620px)');

const EN = {
  title: 'Hoodwell · Live demo',
  skip: 'Skip to the demo',
  navLabel: 'Page',
  navTry: 'How to try it',
  navJourney: 'Report flow',
  navMuhtar: 'Muhtar',
  navOutages: 'Outages',
  langGroup: 'Language',
  launchShort: 'Try it',
  headline: 'Make your street visible.',
  lede: 'Pin what’s broken on the map, see who picked it up and when it got fixed.',
  launch: 'Start the app',
  howTo: 'How to try it',
  heroNote: 'No install, no account. The app opens right on this page and talks to the live server.',
  posterAlt: 'The İstinye map in the Hoodwell app',
  captionIdle: 'No time limit, no account needed.',
  captionLive: 'The live app is running. Signed in, it talks to the real server.',
  fullScreen: 'Open full screen',
  legendLabel: 'Reports on the map',
  stOpen: 'Open',
  stReview: 'In review',
  stResolved: 'Resolved',
  legendNote: 'The pins are the app’s demo reports, at their real locations.',
  tryTitle: 'Five accounts, five points of view.',
  tryLede: 'These accounts are waiting on the sign-in screen. Tap one, the app fills in the password, then tap Sign in. Sign out and back in as someone else to see the same neighbourhood with their permissions.',
  step1: 'Tap Start the app. It opens inside the phone on this page; on a phone it opens full screen.',
  step2: 'On the sign-in screen, pick one of the accounts below and tap Sign in.',
  step3: 'To switch accounts, sign out from the Profile tab.',
  colWho: 'Account',
  colTry: 'Try this',
  roleElif: 'Resident, İstinye',
  tryElif: 'Tap Report an issue on the map, place the pin, write what you saw and send it. Ask Muhtar Nermin Hanım a question.',
  roleSelin: 'Problem management',
  trySelin: 'In the Manage tab, put open reports in review, write the repair note and send the fix for approval.',
  roleDeniz: 'Resolution review',
  tryDeniz: 'Approve the fix Selin sent, or send it back with a reason.',
  roleMurat: 'Outage management',
  tryMurat: 'Announce a water or power outage and draw the affected area on the map.',
  roleCan: 'Resident, Emirgan',
  tryCan: 'See the water outage in Emirgan. Elif, who lives in İstinye, doesn’t see it.',
  journeyTitle: 'How one report gets fixed',
  journeyLede: 'The lights at a playground in İstinye are out. The same report passes through three people’s hands on its way from open to resolved.',
  catLight: 'Street lighting',
  placePark: 'İstinye, playground entrance',
  report: 'Both street lights at the playground entrance have been out for a week; the park is completely dark in the evening.',
  tlOpen: 'reported it',
  tlReview: 'put it in review',
  tlResolved: 'approved the fix',
  noteFromSelin: 'Fault ticket opened and passed to the lighting crew.',
  resolution: 'Two fittings replaced; the lights come on again in the evening.',
  j1Title: 'A resident reports it',
  j1Text: 'She drops the pin at the park entrance and adds a photo. Faces and number plates are masked on the phone before upload. The report shows up red on the map.',
  j2Title: 'A manager picks it up',
  j2Text: 'She puts it in review and writes a note, and Elif gets a notification. After the repair she writes up the fix and sends it for approval.',
  j3Title: 'A second official approves',
  j3Text: 'Whoever wrote the fix can’t approve their own work. Once Deniz approves, the report turns green and Elif sees how it was fixed.',
  muhtarTitle: 'Ask the muhtar, and see where the answer comes from.',
  muhtarLede: 'Nermin Hanım or Rıza Bey answer questions about residence certificates, changing your address and using the app. Answers rely only on approved sources and name the institution they come from. Without a source, the muhtar doesn’t guess.',
  muhtarFine: 'The assistant is not an official authority. Personal details are masked before a question is sent. Answers are written by Claude Haiku.',
  chatLabel: 'Example conversation with the muhtar',
  nermin: 'Nermin Hanım',
  assistant: 'Muhtar assistant',
  chatQ: 'How do I get a residence certificate?',
  chatA: 'You can get a barcoded residence certificate on e-Devlet through the “Residence and Other Address Certificate Query” service. You sign in with your e-Devlet password, an e-signature, mobile signature, Turkish ID card or internet banking. District population offices and muhtar offices connected to the Identity Sharing System also issue it. A certificate from e-Devlet has the same legal standing as one from the population office.',
  sources: 'Source',
  chatSource: 'How to get a residence certificate, General Directorate of Population and Citizenship Affairs',
  noticeTitle: 'Water outage, Emirgan',
  noticeText: 'Mains maintenance. No water along the waterfront for 6 hours.',
  outagesTitle: 'Outage notices go only to the neighbourhood affected.',
  outagesLede: 'When Murat Kaya announces an outage, he can draw the affected area on the map. The notice goes to residents registered in that neighbourhood; the next one over isn’t disturbed.',
  seesCan: 'Lives in Emirgan. Sees the notice and gets a notification.',
  seesElif: 'Lives in İstinye. This notice doesn’t reach her.',
  detailsTitle: 'Details',
  d1t: 'No one is recognisable in photos',
  d1d: 'Faces, number plates and long numbers are masked on the phone before a photo is uploaded. Location data is stripped from the file, and the reporter’s name isn’t shown.',
  d2t: 'The same problem counts once',
  d2d: 'If a similar report exists nearby, the app shows it first. Reports from the same spot are merged into one, showing how many people reported it.',
  d3t: 'Everyone sees only their own work',
  d3d: 'Permissions are granted neighbourhood by neighbourhood. Selin manages reports in four neighbourhoods, Murat only the outages in İstinye and Emirgan.',
  d4t: 'Offline reports wait their turn',
  d4d: 'A report made without a connection is kept on the phone and sent automatically once the connection is back.',
  closingTitle: 'Try the app yourself.',
  closingText: 'No install, no account, no download. Sign in with a demo account and look around İstinye.',
  stack: 'One codebase with Expo and React Native. Supabase, Mapbox and Claude Haiku. The app on this page is the web build of the same code as the phone app; photo masking runs only on the phone.',
  osm: 'Map data © OpenStreetMap contributors.',
  repo: 'Source code on GitHub',
};

const root = document.documentElement;
root.classList.add('js');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
if (reduced.matches) root.classList.add('reduced');

const TR = {};
let lang = 'tr';

function captureTurkish() {
  document.querySelectorAll('[data-i18n]').forEach((el) => { TR[el.dataset.i18n] = el.textContent; });
  document.querySelectorAll('[data-i18n-alt]').forEach((el) => { TR[el.dataset.i18nAlt] = el.alt; });
  document.querySelectorAll('[data-i18n-label]').forEach((el) => { TR[el.dataset.i18nLabel] = el.getAttribute('aria-label'); });
  TR.captionLive = 'Uygulama çalışıyor. Giriş yaptığında gerçek sunucuya bağlanır.';
}

function t(key) { return (lang === 'en' ? EN : TR)[key] ?? TR[key]; }

function setLang(next) {
  lang = next === 'en' ? 'en' : 'tr';
  root.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-alt]').forEach((el) => { el.alt = t(el.dataset.i18nAlt); });
  document.querySelectorAll('[data-i18n-label]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nLabel)); });
  document.querySelectorAll('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  const live = document.querySelector('.screen iframe');
  document.getElementById('device-caption').textContent = t(live ? 'captionLive' : 'captionIdle');
  let changed = false;
  try {
    localStorage.setItem('hoodwell-demo-lang', lang);
    changed = localStorage.getItem(APP_LANG_KEY) !== lang;
    localStorage.setItem(APP_LANG_KEY, lang);
  } catch { /* gizli pencere */ }
  // Açık uygulama yeni dili okusun diye yeniden yüklenir; oturum sekmede kaldığı için giriş korunur.
  if (live && changed) live.src = APP_URL;
}

// Uygulamayı telefonun ekranına 390 pt genişliğinde çizip çerçeveye ölçekler.
function fitApp(screen) {
  const scale = screen.clientWidth / APP_WIDTH;
  screen.style.setProperty('--app-scale', String(scale));
  screen.style.setProperty('--app-h', `${(screen.clientHeight - STATUS_BAR * scale) / scale}px`);
}

function startEmbedded(event) {
  if (!embedQuery.matches) return;
  event.preventDefault();
  const screen = document.getElementById('screen');
  if (!screen.querySelector('iframe')) {
    const frame = document.createElement('iframe');
    frame.src = APP_URL;
    frame.title = lang === 'en' ? 'Hoodwell app' : 'Hoodwell uygulaması';
    frame.allow = 'geolocation';
    frame.addEventListener('load', () => screen.classList.add('is-ready'), { once: true });
    screen.querySelector('.screen-launch').remove();
    screen.classList.add('is-live');
    screen.append(frame);
    fitApp(screen);
    new ResizeObserver(() => fitApp(screen)).observe(screen);
    document.getElementById('device-caption').textContent = t('captionLive');
  }
  document.querySelector('.device').scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'center' });
}

function watchBar() {
  const bar = document.getElementById('bar');
  const hero = document.querySelector('.hero');
  new IntersectionObserver(([entry]) => {
    bar.classList.toggle('is-solid', !entry.isIntersecting);
  }, { rootMargin: '-64px 0px 0px 0px' }).observe(hero);
  const onScroll = () => bar.classList.toggle('is-scrolled', window.scrollY > 8);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

// Kaydırdıkça kart Açık, İncelemede ve Çözüldü arasında ilerler.
function watchJourney() {
  const card = document.getElementById('pcard');
  const steps = [...document.querySelectorAll('.jstep')];
  if (reduced.matches) { card.dataset.stage = 'resolved'; return; }
  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      steps.forEach((s) => s.classList.toggle('is-current', s === entry.target));
      card.dataset.stage = entry.target.dataset.stage;
    });
  }, { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach((s) => io.observe(s));
  steps[0].classList.add('is-current');
}

// Sohbet ekrana gelince bir kez oynar: soru, yazıyor noktaları, yanıt.
function watchChat() {
  const chat = document.getElementById('chat');
  if (reduced.matches) return;
  const io = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    chat.classList.add('is-asking');
    setTimeout(() => chat.classList.add('is-typing'), 700);
    setTimeout(() => { chat.classList.remove('is-typing'); chat.classList.add('is-answered'); }, 2300);
  }, { threshold: .45 });
  io.observe(chat);
}

function watchOutage() {
  const map = document.getElementById('outage-map');
  if (reduced.matches) return;
  const io = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    io.disconnect();
    map.classList.add('is-on');
  }, { threshold: .5 });
  io.observe(map);
}

document.addEventListener('DOMContentLoaded', () => {
  captureTurkish();
  let saved = null;
  try { saved = localStorage.getItem('hoodwell-demo-lang'); } catch { /* gizli pencere */ }
  setLang(saved || 'tr');
  document.querySelectorAll('[data-lang]').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
  document.querySelectorAll('.js-launch').forEach((a) => a.addEventListener('click', startEmbedded));
  watchBar();
  watchJourney();
  watchChat();
  watchOutage();
});
