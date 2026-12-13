/* ==========================================================================
   Rusça A2->B1 Fiil ve Dilbilgisi Akademisi - app.js
   Offline-first PWA, 5 Aşamalı Öğretim Sistemi, %100 Grup Başarı Kilidi
   ========================================================================== */

const STORAGE_KEY = 'rusca_a2_b1_state_v1';

const DEFAULT_STATE = {
  currentGroup: 1,
  selectedOrder: 1,
  activeTab: 'home',
  lessonStage: 1,
  dailyGoal: 10,
  streakDays: 0,
  lastStudyDate: null,
  studySecondsByDay: {},
  learnedByDay: {},
  progress: {} // wordId -> { stages: [b,b,b,b,b], comp: {meaning,ruToTr,trToRu,conjugation,sentence,listening}, wrongCount, attempts, correct, needsReview, lastQType }
};

let vocabData = [];
let state = loadState();
let studyTimer = null;
let ttsVoices = [];
let ttsAvailable = typeof window !== 'undefined' && 'speechSynthesis' in window;

// --------------------------------------------------------------------------
// Initialization & Persistence
// --------------------------------------------------------------------------
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return { ...structuredClone(DEFAULT_STATE), ...parsed };
  } catch (e) {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    showToast('Yerel depolama dolu veya kısıtlı; değişiklikler geçici olabilir.');
  }
}

function todayKey() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

function ensureWordProgress(wordId) {
  if (!state.progress[wordId]) {
    state.progress[wordId] = {
      stages: [false, false, false, false, false],
      comp: {
        meaning: false,
        ruToTr: false,
        trToRu: false,
        conjugation: false,
        sentence: false,
        listening: false
      },
      wrongCount: 0,
      attempts: 0,
      correct: 0,
      needsReview: false,
      lastQType: null
    };
  }
  return state.progress[wordId];
}

function isWordMastered(wordId) {
  const p = state.progress[wordId];
  if (!p) return false;
  const c = p.comp;
  return c.meaning && c.ruToTr && c.trToRu && c.conjugation && c.sentence && c.listening;
}

function getGroupWords(groupNum) {
  return vocabData.filter((w) => w.group === groupNum);
}

function isGroupCompleted(groupNum) {
  const words = getGroupWords(groupNum);
  return words.length > 0 && words.every((w) => isWordMastered(w.id));
}

function getMaxUnlockedGroup() {
  const totalGroups = Math.ceil(vocabData.length / 10);
  for (let g = 1; g <= totalGroups; g++) {
    if (!isGroupCompleted(g)) return g;
  }
  return totalGroups;
}

function markStudyActivity(learnedIncrement = 0) {
  const today = todayKey();
  if (state.lastStudyDate !== today) {
    if (state.lastStudyDate) {
      const prev = new Date(state.lastStudyDate);
      const cur = new Date(today);
      const diffDays = Math.round((cur - prev) / 86400000);
      state.streakDays = diffDays === 1 ? (state.streakDays || 0) + 1 : 1;
    } else {
      state.streakDays = 1;
    }
    state.lastStudyDate = today;
  }
  if (learnedIncrement > 0) {
    state.learnedByDay[today] = (state.learnedByDay[today] || 0) + learnedIncrement;
  }
  saveState();
}

function startStudyTimer() {
  if (studyTimer) clearInterval(studyTimer);
  studyTimer = setInterval(() => {
    if (document.visibilityState === 'visible') {
      const today = todayKey();
      state.studySecondsByDay[today] = (state.studySecondsByDay[today] || 0) + 5;
      saveState();
    }
  }, 5000);
}

// --------------------------------------------------------------------------
// TTS Audio Engine (Natural Russian + Turkish, graceful fallback)
// --------------------------------------------------------------------------
function initTTS() {
  if (!ttsAvailable) return;
  const loadVoices = () => {
    ttsVoices = window.speechSynthesis.getVoices() || [];
  };
  loadVoices();
  if (window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
}

function speakText(text, lang = 'ru-RU', rate = 1.0) {
  if (!ttsAvailable) {
    showToast('Bu tarayıcıda ses motoru desteklenmiyor. Uygulama sessiz modda devam ediyor.');
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const clean = String(text).replace(/[()]/g, '').trim();
    if (!clean) return;
    const utter = new SpeechSynthesisUtterance(clean);
    utter.lang = lang;
    utter.rate = rate;
    const prefix = lang.slice(0, 2).toLowerCase();
    const matched = ttsVoices.find((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matched) utter.voice = matched;
    utter.onerror = () => {
      showToast('Ses çalınamadı; internet veya cihaz ses ayarını kontrol edin.');
    };
    window.speechSynthesis.speak(utter);
  } catch (e) {
    showToast('Ses sistemi geçici olarak kullanılamıyor.');
  }
}

// --------------------------------------------------------------------------
// Grammar & Linguistic Helpers (Stages 1, 3, 5)
// --------------------------------------------------------------------------
const PHOTO_ASSETS = {
  motion: './images/motion.jpg',
  food: './images/food.jpg',
  mental: './images/mental.jpg',
  speech: './images/speech.jpg',
  craft: './images/craft.jpg',
  nature: './images/nature.jpg',
  sleep: './images/sleep.jpg',
  see: './images/see.jpg',
  time: './images/time.jpg',
  finance: './images/finance.jpg',
  learn: './images/learn.jpg',
  emotion: './images/emotion.jpg',
  task_done: './images/task_done.jpg',
  door_key: './images/door_key.jpg',
  kitchen_cook: './images/kitchen_cook.jpg',
  city_bench: './images/city_bench.jpg',
  agitate: './images/agitate.jpg',
  analyze: './images/analyze.jpg',
  rent: './images/rent.jpg',
  arrest: './images/arrest.jpg',
  attack: './images/attack.jpg',
  applaud: './images/applaud.jpg',
  run: './images/run.jpg',
  worry: './images/worry.jpg',
  thank: './images/thank.jpg',
  health: './images/health.jpg',
  music: './images/music.jpg',
  travel: './images/travel.jpg',
  fire: './images/fire.jpg',
  water: './images/water.jpg',
  work_tools: './images/work_tools.jpg',
  clothes: './images/clothes.jpg',
  celebrate: './images/celebrate.jpg',
  general: './images/task_done.jpg'
};

function getVisualSvg(category) {
  switch (category) {
    case 'sleep':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(163,155,212,0.12)"/>
        <path d="M58 24C49 26 43 34 45 43C47 52 56 58 65 55C57 62 44 61 36 53C28 45 29 31 38 24C44 20 52 20 58 24Z" fill="rgba(212,180,131,0.28)" stroke="#d4b483" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M22 68H74" stroke="#7aa2c7" stroke-width="3" stroke-linecap="round"/>
        <path d="M26 68V56C26 53 28 51 31 51H43C46 51 48 53 48 56V68" fill="rgba(163,155,212,0.2)" stroke="#a39bd4" stroke-width="2.5"/>
        <text x="61" y="36" fill="#7aa2c7" font-size="11" font-weight="700">Z</text>
        <text x="69" y="28" fill="#a39bd4" font-size="9" font-weight="700">z</text>
      </svg>`;
    case 'see':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(122,162,199,0.12)"/>
        <path d="M18 48C26 34 36 28 48 28C60 28 70 34 78 48C70 62 60 68 48 68C36 68 26 62 18 48Z" fill="rgba(122,162,199,0.2)" stroke="#7aa2c7" stroke-width="3" stroke-linejoin="round"/>
        <circle cx="48" cy="48" r="11" fill="rgba(127,176,155,0.28)" stroke="#7fb09b" stroke-width="2.8"/>
        <circle cx="48" cy="48" r="4.5" fill="#e5e8ee"/>
        <circle cx="51" cy="45" r="1.8" fill="#16191e"/>
      </svg>`;
    case 'time':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(212,180,131,0.12)"/>
        <circle cx="48" cy="50" r="24" fill="rgba(122,162,199,0.15)" stroke="#d4b483" stroke-width="3"/>
        <path d="M48 36V50L58 56" stroke="#e5e8ee" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M41 21H55" stroke="#7fb09b" stroke-width="3" stroke-linecap="round"/>
        <circle cx="48" cy="50" r="3" fill="#d4b483"/>
      </svg>`;
    case 'search':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(127,176,155,0.12)"/>
        <circle cx="43" cy="43" r="18" fill="rgba(122,162,199,0.2)" stroke="#7aa2c7" stroke-width="3.2"/>
        <path d="M56 56L74 74" stroke="#d4b483" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M36 39C38 35 42 33 46 34" stroke="#e5e8ee" stroke-width="2.5" stroke-linecap="round"/>
      </svg>`;
    case 'emotion':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(212,132,132,0.12)"/>
        <path d="M48 72C48 72 22 55 22 37C22 28 29 22 37 22C42 22 46 25 48 29C50 25 54 22 59 22C67 22 74 28 74 37C74 55 48 72 48 72Z" fill="rgba(212,132,132,0.26)" stroke="#d48484" stroke-width="3" stroke-linejoin="round"/>
        <path d="M33 35C33 31 36 29 39 29" stroke="#e5e8ee" stroke-width="2.4" stroke-linecap="round"/>
      </svg>`;
    case 'openclose':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(122,162,199,0.12)"/>
        <rect x="24" y="20" width="38" height="56" rx="4" stroke="#7aa2c7" stroke-width="2.6" stroke-dasharray="4 3"/>
        <path d="M24 20L52 26V70L24 76V20Z" fill="rgba(212,180,131,0.24)" stroke="#d4b483" stroke-width="2.8" stroke-linejoin="round"/>
        <circle cx="46" cy="48" r="2.6" fill="#e5e8ee"/>
        <path d="M62 48H76M71 42L77 48L71 54" stroke="#7fb09b" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'clean':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(122,162,199,0.12)"/>
        <path d="M48 22C48 22 65 42 65 55C65 64.4 57.4 72 48 72C38.6 72 31 64.4 31 55C31 42 48 22 48 22Z" fill="rgba(122,162,199,0.24)" stroke="#7aa2c7" stroke-width="3" stroke-linejoin="round"/>
        <path d="M40 56C40 60 43 64 47 65" stroke="#e5e8ee" stroke-width="2.5" stroke-linecap="round"/>
        <path d="M68 24L70 29L75 31L70 33L68 38L66 33L61 31L66 29L68 24Z" fill="#7fb09b"/>
      </svg>`;
    case 'give':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(127,176,155,0.12)"/>
        <rect x="30" y="34" width="36" height="34" rx="6" fill="rgba(212,180,131,0.22)" stroke="#d4b483" stroke-width="2.8"/>
        <path d="M48 34V68M30 46H66" stroke="#7fb09b" stroke-width="2.8"/>
        <path d="M36 34C32 28 38 22 44 27L48 34M60 34C64 28 58 22 52 27L48 34" stroke="#d48484" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'learn':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(122,162,199,0.12)"/>
        <path d="M48 24L76 36L48 48L20 36L48 24Z" fill="rgba(122,162,199,0.26)" stroke="#7aa2c7" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M30 42V58C30 63 38 68 48 68C58 68 66 63 66 58V42" stroke="#7fb09b" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M72 39V57" stroke="#d4b483" stroke-width="2.8" stroke-linecap="round"/>
        <circle cx="72" cy="60" r="3" fill="#d4b483"/>
      </svg>`;
    case 'motion':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(163,155,212,0.12)"/>
        <path d="M18 68C32 68 38 42 54 42C66 42 70 30 78 26" stroke="#a39bd4" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="5 5"/>
        <circle cx="20" cy="68" r="5" fill="#7fb09b"/>
        <circle cx="52" cy="24" r="7" fill="#a39bd4"/>
        <path d="M44 39L52 33L60 41M52 33V52M52 52L43 65M52 52L63 63" stroke="#e5e8ee" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M71 21L80 25L74 34" stroke="#d4b483" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'food':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(212,180,131,0.12)"/>
        <path d="M36 22C34 26 38 29 36 33M48 19C46 23 50 27 48 31M60 22C58 26 62 29 60 33" stroke="#d4b483" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M22 44H74C74 60 63 71 48 71C33 71 22 60 22 44Z" fill="rgba(212,180,131,0.22)" stroke="#d4b483" stroke-width="3" stroke-linejoin="round"/>
        <path d="M34 75H62" stroke="#7fb09b" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="42" cy="54" r="3" fill="#e5e8ee"/>
        <circle cx="54" cy="52" r="2.5" fill="#7fb09b"/>
      </svg>`;
    case 'mental':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(122,162,199,0.12)"/>
        <circle cx="48" cy="44" r="22" stroke="rgba(122,162,199,0.3)" stroke-width="2" stroke-dasharray="4 4"/>
        <path d="M48 25C38.6 25 31 32.4 31 41.5C31 47.4 34.2 52.5 39 55.4V61C39 62.7 40.3 64 42 64H54C55.7 64 57 62.7 57 61V55.4C61.8 52.5 65 47.4 65 41.5C65 32.4 57.4 25 48 25Z" fill="rgba(122,162,199,0.22)" stroke="#7aa2c7" stroke-width="3"/>
        <path d="M42 70H54M44 75H52" stroke="#d4b483" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M43 42L47 46L54 37" stroke="#7fb09b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'speech':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(127,176,155,0.12)"/>
        <path d="M20 26C20 22.7 22.7 20 26 20H58C61.3 20 64 22.7 64 26V44C64 47.3 61.3 50 58 50H36L24 58V50H26C22.7 50 20 47.3 20 44V26Z" fill="rgba(127,176,155,0.22)" stroke="#7fb09b" stroke-width="3" stroke-linejoin="round"/>
        <path d="M42 46H70C73.3 46 76 48.7 76 52V66C76 69.3 73.3 72 70 72H68V79L58 72H42C38.7 72 36 69.3 36 66V52" stroke="#7aa2c7" stroke-width="2.8" stroke-linejoin="round"/>
        <circle cx="34" cy="35" r="2.6" fill="#e5e8ee"/>
        <circle cx="42" cy="35" r="2.6" fill="#e5e8ee"/>
        <circle cx="50" cy="35" r="2.6" fill="#e5e8ee"/>
      </svg>`;
    case 'craft':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(212,180,131,0.12)"/>
        <rect x="22" y="22" width="42" height="52" rx="6" fill="rgba(122,162,199,0.16)" stroke="#7aa2c7" stroke-width="2.8"/>
        <path d="M30 34H54M30 44H50M30 54H44" stroke="#e5e8ee" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M52 66L72 46L78 52L58 72L49 75L52 66Z" fill="rgba(212,180,131,0.32)" stroke="#d4b483" stroke-width="2.8" stroke-linejoin="round"/>
      </svg>`;
    case 'finance':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(127,176,155,0.12)"/>
        <ellipse cx="42" cy="34" rx="18" ry="7" fill="rgba(212,180,131,0.28)" stroke="#d4b483" stroke-width="2.8"/>
        <path d="M24 34V46C24 49.9 32.1 53 42 53C51.9 53 60 49.9 60 46V34" stroke="#d4b483" stroke-width="2.8"/>
        <path d="M24 46V58C24 61.9 32.1 65 42 65C51.9 65 60 61.9 60 58V46" stroke="#d4b483" stroke-width="2.8"/>
        <circle cx="64" cy="60" r="13" fill="#1f242b" stroke="#7fb09b" stroke-width="2.8"/>
        <path d="M60 60H68M64 56V64" stroke="#7fb09b" stroke-width="2.6" stroke-linecap="round"/>
      </svg>`;
    case 'nature':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(127,176,155,0.12)"/>
        <circle cx="64" cy="30" r="9" fill="rgba(212,180,131,0.32)" stroke="#d4b483" stroke-width="2.6"/>
        <path d="M26 66C26 44 44 30 62 32C62 52 48 66 26 66Z" fill="rgba(127,176,155,0.25)" stroke="#7fb09b" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M24 68C34 56 44 48 55 41" stroke="#e5e8ee" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M18 75H78" stroke="#7aa2c7" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/>
      </svg>`;
    case 'defense':
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(122,162,199,0.12)"/>
        <path d="M48 20L70 29V47C70 61 60.6 71.8 48 76C35.4 71.8 26 61 26 47V29L48 20Z" fill="rgba(122,162,199,0.22)" stroke="#7aa2c7" stroke-width="3" stroke-linejoin="round"/>
        <path d="M39 48L45 54L58 41" stroke="#7fb09b" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    default:
      return `<svg viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="6" y="6" width="84" height="84" rx="18" fill="rgba(122,162,199,0.12)"/>
        <path d="M24 26C24 22.7 26.7 20 30 20H46V74H30C26.7 74 24 71.3 24 68V26Z" fill="rgba(122,162,199,0.22)" stroke="#7aa2c7" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M72 26C72 22.7 69.3 20 66 20H46V74H66C69.3 74 72 71.3 72 68V26Z" fill="rgba(163,155,212,0.16)" stroke="#a39bd4" stroke-width="2.8" stroke-linejoin="round"/>
        <path d="M31 33H40M31 43H40M53 33H65M53 43H65" stroke="#e5e8ee" stroke-width="2.4" stroke-linecap="round"/>
        <path d="M56 20V34L60 30L64 34V20" fill="#d4b483"/>
      </svg>`;
  }
}

function getVisualMeta(word) {
  const tr = word.tr.toLowerCase();
  let cat = 'general';
  let type = 'Günlük Eylem';
  let color = 'var(--accent-blue)';
  let icon = '📘';
  let cluster = ['task_done', 'craft', 'time', 'speech'];

  if (/propaganda|ikna|miting|oyla|savun|hükmet|egemen/.test(tr)) {
    cat = 'agitate'; type = 'Topluluk Önünde Konuşma / İkna'; color = 'var(--accent-sand)'; icon = '🎙️';
    cluster = ['agitate', 'applaud', 'speech', 'motion'];
  } else if (/analiz|incele|araştır|hesapla|planla|karşılaştır|ölç|test et|kontrol|tahkik|saptama|saptamak|belirle|değerlendir|tahmin|deney|keşfet|bul|seç|ayır|garanti|organize|yönet|idare|geliştir|işlet|aramak|tasarla|niyetlen|denemek|sınamak|değer biç|tanımak|itiraf|keşfet/.test(tr)) {
    cat = 'analyze'; type = 'Analiz, Planlama ve Yönetim'; color = 'var(--accent-blue)'; icon = '📊';
    cluster = ['analyze', 'learn', 'craft', 'task_done'];
  } else if (/kirala|daire|ev tut|rezerv|yerleş|otur|barın|yaşa/.test(tr)) {
    cat = 'rent'; type = 'Kiralama ve Konut'; color = 'var(--accent-sage)'; icon = '🔑';
    cluster = ['rent', 'door_key', 'finance', 'craft'];
  } else if (/tutukla|göz alt|gözalt|polis|suç|yasak|ceza|yakala|kov|zorla|emret|hapse/.test(tr)) {
    cat = 'arrest'; type = 'Hukuk ve Güvenlik'; color = 'var(--accent-coral)'; icon = '🚓';
    cluster = ['arrest', 'run', 'analyze', 'door_key'];
  } else if (/atak|hücum|saldır|mücadele|güreş|yarış|dövüş|rekabet|savaş|kırıp|yık|yen|kazan|korun|fethet|tekmele|işkence|eziyet/.test(tr)) {
    cat = 'attack'; type = 'Mücadele ve Atak'; color = 'var(--accent-coral)'; icon = '⚽';
    cluster = ['attack', 'run', 'applaud', 'time'];
  } else if (/alkış|kutla|tebrik|öv|hayran|ödül/.test(tr)) {
    cat = 'applaud'; type = 'Alkış ve Takdir'; color = 'var(--accent-sand)'; icon = '👏';
    cluster = ['applaud', 'agitate', 'emotion', 'thank'];
  } else if (/şarkı|dans|müzik|çal|konser|eğlen|oyna|melodi|akord/.test(tr)) {
    cat = 'music'; type = 'Müzik, Şarkı ve Eğlence'; color = 'var(--accent-lavender)'; icon = '🎸';
    cluster = ['music', 'applaud', 'celebrate', 'emotion'];
  } else if (/hasta|tedavi|ağrı|iyileş|öksür|nefes|doktor|ilaç|sağlık|titre|bayıl|yaralan|öl|canlan|soluklaş|sarar|kelleş|terle|zehirle|zayıflat|tüket|sağır/.test(tr)) {
    cat = 'health'; type = 'Sağlık ve Fiziksel Durum'; color = 'var(--accent-coral)'; icon = '🩺';
    cluster = ['health', 'sleep', 'worry', 'time'];
  } else if (/seyahat|gez|bilet|bavul|tren|uçak|otobüs|araba|yolcu|gemi|binmek|inmek|varmak|ulaş|yolunu kaybet|gönder|yolla|terk et|bırak|ayrıl|uzaklaştır|ithal/.test(tr)) {
    cat = 'travel'; type = 'Seyahat ve Yolculuk'; color = 'var(--accent-blue)'; icon = '🧳';
    cluster = ['travel', 'see', 'motion', 'city_bench'];
  } else if (/\byanmak|\byakmak|sön|söndür|ısıt|ateş|parla|aydınla|kızar|kayna/.test(tr)) {
    cat = 'fire'; type = 'Ateş, Işık ve Isı'; color = 'var(--accent-sand)'; icon = '🔥';
    cluster = ['fire', 'kitchen_cook', 'nature', 'see'];
  } else if (/yüzmek|kürek|dalmak|ıslan|\bakmak|\bakıt|dök|boğul|deniz|göl|\bsu\b|yıka|temizle|silmek|süpür|duş|banyo|nemlendir/.test(tr)) {
    cat = 'water'; type = 'Su, Yüzme ve Temizlik'; color = 'var(--accent-blue)'; icon = '🌊';
    cluster = ['water', 'nature', 'sleep', 'travel'];
  } else if (/tamir|inşa|\basmak|\basıl|çekmek|itmek|tutmak|taşı|yükle|doldur|düzelt|düzle|yapmak|üret|kurmak|sıkmak|bükmek|kesmek|kırmak|çarp|vurmak|\batmak|savur|fırlat|bağla|çözmek|dikmek|boya|kazmak|işlemek|eğmek|germek|tutun|salla|kımılda|yapıştır|buruştur|ezmek|kapla|örtmek|iğnele|bozmak|ekle|katmak|sarmak|dalgalan|sarsıl/.test(tr)) {
    cat = 'work_tools'; type = 'Fiziksel İş, Tamir ve Üretim'; color = 'var(--accent-sand)'; icon = '🛠️';
    cluster = ['work_tools', 'craft', 'task_done', 'motion'];
  } else if (/giy|soyun|traş|tıraş|süslen|elbise|ayakkabı|tak|çıkar/.test(tr)) {
    cat = 'clothes'; type = 'Giyim ve Kişisel Bakım'; color = 'var(--accent-lavender)'; icon = '🧥';
    cluster = ['clothes', 'sleep', 'emotion', 'rent'];
  } else if (/evlen|dost|arkadaş|sarıl|öp|misafir|buluş|karşılaş|rasla|rastla|tanış|birleş|toplan|katıl|şenelt|şenlen|selamla|barıştır|kucakla|ziyaret|okşa|yaklaş/.test(tr)) {
    cat = 'celebrate'; type = 'Buluşma, Dostluk ve Kutlama'; color = 'var(--accent-sage)'; icon = '🤗';
    cluster = ['celebrate', 'thank', 'emotion', 'speech'];
  } else if (/koş|kaç|fırla|sürat|yetiş|kovala/.test(tr)) {
    cat = 'run'; type = 'Hızlı Koşu ve Takip'; color = 'var(--accent-lavender)'; icon = '🏃';
    cluster = ['run', 'city_bench', 'motion', 'time'];
  } else if (/merak|telaş|endişe|kaygı|kork|panik|üzül|üzmek|sıkıl|keder|efkar|acı|pişman|utan|kıskan|şüphe|şaşır|mahvol|ağla|bağır|ihanet|ürkmek|irkil|somurt|yanıl|aldat|kandır|bağımlı/.test(tr)) {
    cat = 'worry'; type = 'Endişe ve Duygusal Gerilim'; color = 'var(--accent-coral)'; icon = '😟';
    cluster = ['worry', 'time', 'mental', 'speech'];
  } else if (/teşekkür|minnet|rica|affet|özür|yardım|emanet|güven|koru|kurtar|destek|bağışla|hediye|ver|paylaş|gurur|saygı/.test(tr)) {
    cat = 'thank'; type = 'Teşekkür, Yardım ve Nezaket'; color = 'var(--accent-sage)'; icon = '💐';
    cluster = ['thank', 'celebrate', 'emotion', 'speech'];
  } else if (/uyku|uyu|uyan|yat|dinlen|rüya|uzan|kalk|tembellik/.test(tr)) {
    cat = 'sleep'; type = 'Uyku ve Dinlenme'; color = 'var(--accent-lavender)'; icon = '🌙';
    cluster = ['sleep', 'city_bench', 'time', 'mental'];
  } else if (/gör|bak|izle|seyret|gözle|fark et|sergile|göster|işaret|göz kırp|kokla/.test(tr)) {
    cat = 'see'; type = 'Görsel Algı ve Gözlem'; color = 'var(--accent-blue)'; icon = '👁️';
    cluster = ['see', 'city_bench', 'nature', 'mental'];
  } else if (/bekle|gecik|acele|zaman|sür|başla|bitir|devam|kal|dur|geç|ertele|tekrarla|yavaş|ağır davran|alışmak|iptal/.test(tr)) {
    cat = 'time'; type = 'Zaman ve Süreç'; color = 'var(--accent-sand)'; icon = '⏱️';
    cluster = ['time', 'task_done', 'city_bench', 'worry'];
  } else if (/sev|aşık|mutlu|gül|beğen|hoşlan|neşe|arzula|dile|iste|um|sevin|hoşnut|rahatla/.test(tr)) {
    cat = 'emotion'; type = 'Olumlu Duygu ve Mutluluk'; color = 'var(--accent-sage)'; icon = '😊';
    cluster = ['emotion', 'thank', 'celebrate', 'nature'];
  } else if (/aç|kapa|kilitle|gir|çık|kapat/.test(tr)) {
    cat = 'door_key'; type = 'Açma / Kapama Eylemi'; color = 'var(--accent-sand)'; icon = '🚪';
    cluster = ['door_key', 'rent', 'motion', 'task_done'];
  } else if (/öğren|ezberle|eğit|okut|çalış|sınav|ders|oku|anla|bil|öğret/.test(tr)) {
    cat = 'learn'; type = 'Öğrenme ve Eğitim'; color = 'var(--accent-blue)'; icon = '🎓';
    cluster = ['learn', 'craft', 'analyze', 'task_done'];
  } else if (word.is_motion || /yürü|git|gel|uç|sür|tırman|atla|dön|düş|tökezle|ilerle|hareket|getir/.test(tr)) {
    cat = 'motion'; type = 'Somut Hareket Eylemi'; color = 'var(--accent-lavender)'; icon = '🚶';
    cluster = ['motion', 'run', 'travel', 'city_bench'];
  } else if (/yemek|pişir|kahvaltı|akşam|öğle|\biçmek|doyur|tuzla|kızart|fırın|\btatmak|acık|yutmak|kemir|besle|çiğne|ikram/.test(tr)) {
    cat = 'food'; type = 'Yemek ve Mutfak'; color = 'var(--accent-sand)'; icon = '🍽️';
    cluster = ['food', 'kitchen_cook', 'speech', 'thank'];
  } else if (/düşün|hayal|san|sez|hatırla|unut|inan|karar|fikir|etkile|vurgula|ayır|hisset/.test(tr)) {
    cat = 'mental'; type = 'Zihinsel Süreç'; color = 'var(--accent-blue)'; icon = '🧠';
    cluster = ['mental', 'learn', 'analyze', 'craft'];
  } else if (/konuş|söyle|sor|cevap|anlat|itiraz|tartış|fısılda|çağır|davet|izah|belirt|ifade|şikayet|homurdan|bildir|duyur|söz|yalan|öner|teklif|izin|yasakla|onayla|reddet|dinle|eleştir|keke|dua|ima|ısrar|tarif|telaffuz|tavsiye|küfret|öğüt|beddua|lanet|susmak|alay|uyar|kabalık/.test(tr)) {
    cat = 'speech'; type = 'İletişim Eylemi'; color = 'var(--accent-sage)'; icon = '💬';
    cluster = ['speech', 'agitate', 'thank', 'emotion'];
  } else if (/yaz|çiz|fotoğraf|resim|hazırla|imza|not|çevir|tercüme|yayınla|basmak|kopyala|adlandır|nitele|icat|uygula|kullanmak|faydalan|yararlan|uğraş|meşgul|kolaylaştır|basitleştir/.test(tr)) {
    cat = 'craft'; type = 'Yazma ve Üretim'; color = 'var(--accent-sand)'; icon = '✍️';
    cluster = ['craft', 'task_done', 'learn', 'analyze'];
  } else if (/öde|satmak|\balmak|satın al|kazan|harca|biriktir|borç|fiyat|ücret|değiş|sahip|hakim|topla|bölmek|artmak|azal/.test(tr)) {
    cat = 'finance'; type = 'Ekonomi ve Alışveriş'; color = 'var(--accent-sage)'; icon = '🪙';
    cluster = ['finance', 'rent', 'thank', 'task_done'];
  } else if (/büyü|yeşer|sol|yağ|es|doğ|bat|ısın|soğu|çiçek|ağaç|hava|don|erimek|havla|miyavla|avla|ısır|sokmak/.test(tr)) {
    cat = 'nature'; type = 'Doğa ve Çevre'; color = 'var(--accent-sage)'; icon = '🌿';
    cluster = ['nature', 'see', 'city_bench', 'water'];
  }

  return {
    cat,
    icon,
    type,
    color,
    photo: PHOTO_ASSETS[cat] || PHOTO_ASSETS.general,
    cluster,
    svg: getVisualSvg(cat)
  };
}

function getVisualAssociations(word, vis) {
  const shortTr = word.tr.split(',')[0].trim();
  const svInf = word.sv ? word.sv.infinitive : null;
  const photos = (vis.cluster || [vis.cat, 'task_done', 'city_bench', 'speech']).map(
    (k) => PHOTO_ASSETS[k] || vis.photo
  );

  return [
    {
      img: photos[0],
      label: `1. Ana Anlam: "${shortTr}"`,
      caption: `"${word.infinitive}" fiilini duyduğunuzda doğrudan bu gerçek sahneyi gözünüzde canlandırın.`
    },
    {
      img: photos[1],
      label: svInf ? `2. Süreç → Sonuç (${svInf})` : '2. Eylem Akışı',
      caption: svInf
        ? `"${word.infinitive}" sürerken • "${svInf}" ile bu somut sonuca ulaşılır.`
        : `Bu fiil tek görünüşte (${word.aspect === 'sv_only' ? 'СВ' : 'НСВ'}) eylemin akışını vurgular.`
    },
    {
      img: photos[2],
      label: '3. Günlük Hayat Çağrışımı',
      caption: `"${shortTr}" eylemini günlük hayatta bu ortam ve kişilerle eşleştirerek hatırlayın.`
    },
    {
      img: photos[3],
      label: '4. Hâl ve Bağlam İlişkisi',
      caption: word.case_government || 'Cümlede nesne, kişi ve edat bağlantısıyla pekiştirin.'
    }
  ];
}

function getMnemonicData(word) {
  const vis = getVisualMeta(word);
  const inf = word.infinitive;
  const svInf = word.sv ? word.sv.infinitive : null;
  // Find a similar-looking or related verb in same initial letter
  const prefix = inf.slice(0, 3).toLowerCase();
  const similar = vocabData
    .filter((w) => w.id !== word.id && w.infinitive.toLowerCase().startsWith(prefix))
    .slice(0, 2);

  let story = `"${inf}" (${word.tr}) fiilini zihninizde canlandırırken eylemi yapan kişiyi (${vis.icon}) bir sahnenin ortasına yerleştirin.`;
  if (word.is_motion && word.motion_info) {
    story = `Hareket sahnesi: "${inf}" — ${word.motion_info.type}. Yönü ve hareketin tek seferlik mi yoksa gidiş-dönüş/alışkanlık mı olduğunu gözünüzde canlandırın.`;
  } else if (svInf) {
    story = `İki kareli hafıza sarayı: İlk karede süreç devam ediyor (${inf} — НСВ), ikinci karede ise iş tamamen bitip sonuç alınıyor (${svInf} — СВ).`;
  }

  return {
    vis,
    story,
    similar: similar.map((s) => `${s.infinitive} (${s.tr})`)
  };
}

function getExamplesForWord(word) {
  const nsv = word.nsv;
  const sv = word.sv;
  const examples = [];

  const getForm = (blk, idx, fallback) => {
    if (!blk || !blk.present_future || !blk.present_future[idx]) return fallback;
    return blk.present_future[idx].replace(/^(я|ты|он|мы|вы|они)\s+/i, '').trim();
  };

  if (nsv) {
    const f1 = getForm(nsv, 0, nsv.infinitive);
    const f3 = getForm(nsv, 2, nsv.infinitive);
    const pastM = (nsv.past && nsv.past[0]) || '';
    examples.push({
      level: 'Kolay (Şimdiki Zaman - НСВ)',
      ru: `Я обычно ${f1} каждый день.`,
      tr: `Genellikle her gün "${word.tr.split(',')[0]}" eylemini yaparım.`,
      keywords: `обычно (genellikle), каждый день (her gün)`,
      grammar: `НСВ Şimdiki Zaman (1. tekil şahıs: я)`,
      reason: `Tekrarlanan, alışkanlık bildiren durumlarda Rusçada НСВ (bitmemiş görünüş) ve "я" şahıs eki kullanılır.`
    });
    if (pastM) {
      examples.push({
        level: 'Orta (Geçmiş Süreç - НСВ)',
        ru: `Вчера он долго ${pastM}.`,
        tr: `Dün o uzun süre (${word.tr.split(',')[0]}) yaptı.`,
        keywords: `вчера (dün), долго (uzun süre)`,
        grammar: `НСВ Geçmiş Zaman (eril tekil: он + -л)`,
        reason: `"долго" (uzun süre) zarfı eylemin sonucundan çok süresini vurguladığı için НСВ geçmiş zaman seçilir.`
      });
    } else {
      examples.push({
        level: 'Orta (Şimdiki Zaman - 3. Tekil)',
        ru: `Сейчас он ${f3} очень внимательно.`,
        tr: `Şu anda o çok dikkatli şekilde (${word.tr.split(',')[0]}) yapıyor.`,
        keywords: `сейчас (şimdi), внимательно (dikkatli)`,
        grammar: `НСВ Şimdiki Zaman (3. tekil şahıs: он)`,
        reason: `Konuşma anında süren eylem için НСВ şimdiki zaman kullanılır.`
      });
    }
  }

  if (sv) {
    const svPastM = (sv.past && sv.past[0]) || '';
    const svFut2 = getForm(sv, 1, sv.infinitive);
    examples.push({
      level: 'İleri (Tamamlanmış Sonuç - СВ)',
      ru: svPastM
        ? `Мы уже всё обсудили, и он быстро ${svPastM}.`
        : `Если ты ${svFut2}, результат будет сразу виден.`,
      tr: svPastM
        ? `Her şeyi konuştuk bile ve o hızlıca (${word.tr.split(',')[0]}) işini tamamladı.`
        : `Eğer (${word.tr.split(',')[0]}) işini tamamlarsan, sonuç hemen görülecek.`,
      keywords: svPastM ? `уже (bile/artık), быстро (hızlıca)` : `если (eğer), результат (sonuç)`,
      grammar: svPastM ? `СВ Geçmiş Zaman (tamamlanmış sonuç)` : `СВ Basit Gelecek Zaman (ты)`,
      reason: `Eylemin tamamlandığı ve tek seferlik somut bir sonuç verdiği durumlarda СВ (bitmiş görünüş) zorunludur.`
    });
  }

  return examples;
}

function explainConjugationRule(block, isSV) {
  if (!block) return '';
  const inf = block.infinitive;
  const forms = block.present_future || [];
  const f2 = (forms[1] || '').toLowerCase();
  const isConj2 = /ишь|ишься/.test(f2);
  const isOva = /(овать|евать)(ся)?$/.test(inf);
  const isRefl = /(ся|сь)$/.test(inf);

  let html = `<div class="card-elevated mt-8">`;
  html += `<strong>${inf} (${isSV ? 'СВ — Bitmiş Görünüş' : 'НСВ — Bitmemiş Görünüş'}) Çekim Analizi:</strong><br/>`;
  html += `<span class="small-muted">• Zaman Değeri:</span> ${isSV ? 'Şahıs çekimleri <b>kesin gelecek zaman</b> (я ... yapacağım) bildirir. СВ fiillerin şimdiki zamanı yoktur!' : 'Şahıs çekimleri <b>şimdiki zaman</b> bildirir. Gelecek zaman için <i>быть (буду, будешь...) + ' + inf + '</i> kalıbı kullanılır.'}<br/>`;
  html += `<span class="small-muted">• Çekim Tipi:</span> ${isConj2 ? '<b>II. Çekim (-ишь, -ит, -им, -ите, -ат/-ят)</b> — "ты" formunda <b>-ишь</b> eki alır.' : '<b>I. Çekim (-ешь/-ёшь, -ет/-ёт, -ем/-ём, -ете/-ёте, -ут/-ют)</b> — "ты" formunda <b>-ешь / -ёшь</b> eki alır.'}<br/>`;
  if (isOva) {
    html += `<span class="small-muted">• Kök Değişimi:</span> Mastardaki <b>-ова-/-ева-</b> eki çekimde düşer ve yerine <b>-у-/-ю-</b> gelir.<br/>`;
  }
  if (isRefl) {
    html += `<span class="small-muted">• Dönüşlülük (-ся / -сь):</span> Ünsüzden sonra <b>-ся</b> (он ...тся), ünlüden sonra <b>-сь</b> (я ...юсь, вы ...тесь) gelir.<br/>`;
  }
  html += `<span class="small-muted">• Geçmiş Zaman Kuralı:</span> Mastardaki <b>-ть</b> atılır; eril <b>-л</b>, dişil <b>-ла</b>, nötr <b>-ло</b>, çoğul <b>-ли</b> getirilir (özne cinsiyetine göre değişir).`;
  html += `</div>`;
  return html;
}

// --------------------------------------------------------------------------
// Rendering & Navigation
// --------------------------------------------------------------------------
function setTab(tab) {
  state.activeTab = tab;
  saveState();
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  renderCurrentTab();
}

function updateHeaderAndBadges() {
  const maxGroup = getMaxUnlockedGroup();
  const label = document.getElementById('header-group-label');
  if (label) label.textContent = `Grup ${state.currentGroup} / ${Math.ceil(vocabData.length / 10)}`;

  const reviewCount = vocabData.filter((w) => state.progress[w.id]?.needsReview).length;
  const badge = document.getElementById('review-badge');
  if (badge) {
    badge.textContent = reviewCount;
    badge.classList.toggle('hidden', reviewCount === 0);
  }

  const pill = document.getElementById('offline-pill');
  if (pill) {
    const online = navigator.onLine;
    pill.textContent = online ? 'Çevrimiçi' : 'Çevrimdışı';
    pill.classList.toggle('offline', !online);
  }
  // Ensure currentGroup never exceeds unlocked if locked
  if (state.currentGroup > maxGroup) {
    state.currentGroup = maxGroup;
  }
}

function renderCurrentTab() {
  updateHeaderAndBadges();
  const main = document.getElementById('main-content');
  if (!vocabData.length) return;

  switch (state.activeTab) {
    case 'home': renderHome(main); break;
    case 'lesson': renderLesson(main); break;
    case 'cards': renderFlashcards(main); break;
    case 'write': renderWriteMode(main); break;
    case 'test': renderTestMode(main); break;
    case 'review': renderReviewMode(main); break;
    default: renderHome(main);
  }
}

// --------------------------------------------------------------------------
// 1. HOME SCREEN (Dashboard)
// --------------------------------------------------------------------------
function renderHome(container) {
  const totalWords = vocabData.length;
  const masteredCount = vocabData.filter((w) => isWordMastered(w.id)).length;
  const reviewWords = vocabData.filter((w) => state.progress[w.id]?.needsReview);
  const wrongWords = vocabData.filter((w) => (state.progress[w.id]?.wrongCount || 0) > 0);

  let totalAttempts = 0;
  let totalCorrect = 0;
  Object.values(state.progress).forEach((p) => {
    totalAttempts += p.attempts || 0;
    totalCorrect += p.correct || 0;
  });
  const successRate = totalAttempts > 0 ? Math.round((totalCorrect / totalAttempts) * 100) : 0;

  const today = todayKey();
  const todayMins = Math.floor((state.studySecondsByDay[today] || 0) / 60);
  const todayLearned = state.learnedByDay[today] || 0;

  const curGroupWords = getGroupWords(state.currentGroup);
  const curGroupMastered = curGroupWords.filter((w) => isWordMastered(w.id)).length;
  const curGroupPct = curGroupWords.length ? Math.round((curGroupMastered / curGroupWords.length) * 100) : 0;
  const maxUnlocked = getMaxUnlockedGroup();

  // Build 7-day chart
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const dayName = d.toLocaleDateString('tr-TR', { weekday: 'short' });
    const mins = Math.round((state.studySecondsByDay[key] || 0) / 60);
    days.push({ key, dayName, mins, learned: state.learnedByDay[key] || 0 });
  }
  const maxChartVal = Math.max(10, ...days.map((x) => x.mins + x.learned * 2));

  const currentWord = vocabData.find((w) => w.order === state.selectedOrder) || curGroupWords[0] || vocabData[0];

  container.innerHTML = `
    <div class="hero-card">
      <div class="hero-top">
        <div>
          <h2 class="hero-title">Grup ${state.currentGroup}: ${curGroupMastered}/${curGroupWords.length} Fiil Tamamlandı</h2>
          <p class="hero-sub">Sıradaki fiil: <b>${currentWord.infinitive}</b> (${currentWord.tr})</p>
        </div>
        <span class="badge badge-nsv">%${curGroupPct}</span>
      </div>
      <div class="progress-track mb-8">
        <div class="progress-fill" style="width:${curGroupPct}%"></div>
      </div>
      <button class="cta-primary" id="btn-continue">
        ▶ Kaldığım Yerden Devam Et (${currentWord.infinitive})
      </button>
    </div>

    <div class="stats-grid">
      <div class="stat-box">
        <div class="stat-label">Toplam Öğrenilen</div>
        <div class="stat-value">${masteredCount} <span class="small-muted">/ ${totalWords}</span></div>
        <div class="stat-hint">Genel Başarı: %${successRate}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Günlük Hedef</div>
        <div class="stat-value">${todayLearned} <span class="small-muted">/ ${state.dailyGoal}</span></div>
        <div class="stat-hint">Bugün: ${todayMins} dk çalışma</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Üst Üste Gün</div>
        <div class="stat-value">${state.streakDays || 0} gün</div>
        <div class="stat-hint">Mevcut Grup: ${state.currentGroup}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Tekrar & Hatalı</div>
        <div class="stat-value" style="color:var(--accent-coral)">${reviewWords.length}</div>
        <div class="stat-hint">Toplam hatalı kayıt: ${wrongWords.length}</div>
      </div>
    </div>

    <div class="card">
      <div class="row-between mb-8">
        <h3 class="section-title" style="margin:0">Haftalık İlerleme (Dakika & Etkinlik)</h3>
        <span class="small-muted">Son 7 gün</span>
      </div>
      <div class="chart-bars">
        ${days.map((d) => {
          const score = d.mins + d.learned * 2;
          const h = Math.max(6, Math.round((score / maxChartVal) * 76));
          return `
            <div class="chart-col">
              <span class="chart-val">${d.mins}d</span>
              <div class="chart-bar" style="height:${h}px"></div>
              <span class="chart-day">${d.dayName}</span>
            </div>
          `;
        }).join('')}
      </div>
    </div>

    <div class="card">
      <div class="row-between mb-8">
        <h3 class="section-title" style="margin:0">10'arlı Kelime Grupları (%100 Kilidi)</h3>
        <span class="small-muted">Açık: 1–${maxUnlocked}</span>
      </div>
      <p class="small-muted" style="margin-top:0">Bir gruptaki 10 fiilin tamamı 6 yeterlilikten %100 geçmeden sonraki grup açılmaz.</p>
      <div class="group-strip" id="group-strip">
        ${Array.from({ length: Math.ceil(totalWords / 10) }, (_, idx) => {
          const g = idx + 1;
          const done = isGroupCompleted(g);
          const locked = g > maxUnlocked;
          const isCur = g === state.currentGroup;
          const cls = done ? 'completed' : isCur ? 'current' : locked ? 'locked' : '';
          return `<button class="group-chip ${cls}" data-group="${g}">${done ? '✓' : locked ? '🔒' : ''} G${g}</button>`;
        }).join('')}
      </div>
    </div>
  `;

  document.getElementById('btn-continue').addEventListener('click', () => {
    setTab('lesson');
  });

  document.querySelectorAll('#group-strip .group-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const g = Number(btn.dataset.group);
      if (g > maxUnlocked) {
        showToast(`Grup ${g} kilitli! Önce Grup ${maxUnlocked} içindeki tüm fiilleri %100 tamamlayın.`);
        return;
      }
      state.currentGroup = g;
      const gw = getGroupWords(g);
      if (gw.length) state.selectedOrder = gw[0].order;
      state.lessonStage = 1;
      saveState();
      renderCurrentTab();
      showToast(`Grup ${g} seçildi.`);
    });
  });
}

// --------------------------------------------------------------------------
// 2. LESSON MODE (5-Stage Teaching System)
// --------------------------------------------------------------------------
let stage4Session = null;

function renderLesson(container) {
  const groupWords = getGroupWords(state.currentGroup);
  let word = groupWords.find((w) => w.order === state.selectedOrder) || groupWords[0];
  if (!word) return;
  state.selectedOrder = word.order;
  const prog = ensureWordProgress(word.id);

  const stageNames = ['1. Görsel', '2. Dinleme', '3. Cümle', '4. Yazma', '5. Dilbilgisi'];

  container.innerHTML = `
    <div class="card">
      <div class="row-between mb-8">
        <span class="small-muted">Grup ${state.currentGroup} • Madde #${word.id}</span>
        <select id="lesson-word-select" class="btn-secondary" style="min-height:38px;font-size:0.82rem;max-width:58%">
          ${groupWords.map((w) => {
            const m = isWordMastered(w.id) ? '✓ ' : '';
            return `<option value="${w.order}" ${w.order === word.order ? 'selected' : ''}>${m}${w.id}. ${w.infinitive}</option>`;
          }).join('')}
        </select>
      </div>

      <div class="badge-row">
        ${word.nsv ? `<span class="badge badge-nsv">НСВ: ${word.nsv.infinitive}</span>` : ''}
        ${word.sv ? `<span class="badge badge-sv">СВ: ${word.sv.infinitive}</span>` : ''}
        ${word.is_motion ? `<span class="badge badge-motion">Hareket Fiili</span>` : ''}
      </div>

      <div class="ru-word">${word.infinitive}</div>
      <div class="tr-meaning mt-8">${word.tr}</div>

      <div class="comp-grid">
        <div class="comp-item ${prog.comp.meaning ? 'done' : ''}">${prog.comp.meaning ? '✓' : '○'} 1. Anlam</div>
        <div class="comp-item ${prog.comp.ruToTr ? 'done' : ''}">${prog.comp.ruToTr ? '✓' : '○'} 2. Rusça→TR</div>
        <div class="comp-item ${prog.comp.trToRu ? 'done' : ''}">${prog.comp.trToRu ? '✓' : '○'} 3. TR→Rusça Yaz</div>
        <div class="comp-item ${prog.comp.conjugation ? 'done' : ''}">${prog.comp.conjugation ? '✓' : '○'} 4. Çekimleme</div>
        <div class="comp-item ${prog.comp.sentence ? 'done' : ''}">${prog.comp.sentence ? '✓' : '○'} 5. Cümle Kurma</div>
        <div class="comp-item ${prog.comp.listening ? 'done' : ''}">${prog.comp.listening ? '✓' : '○'} 6. Dinleme</div>
      </div>
    </div>

    <div class="stage-stepper">
      ${stageNames.map((nm, i) => {
        const st = i + 1;
        const cls = state.lessonStage === st ? 'active' : prog.stages[i] ? 'done' : '';
        return `<button class="stage-pill ${cls}" data-stage="${st}">${prog.stages[i] ? '✓ ' : ''}${nm}</button>`;
      }).join('')}
    </div>

    <div id="stage-body"></div>
  `;

  document.getElementById('lesson-word-select').addEventListener('change', (e) => {
    state.selectedOrder = Number(e.target.value);
    state.lessonStage = 1;
    stage4Session = null;
    saveState();
    renderLesson(container);
  });

  document.querySelectorAll('.stage-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.lessonStage = Number(btn.dataset.stage);
      stage4Session = null;
      saveState();
      renderLesson(container);
    });
  });

  const stageBody = document.getElementById('stage-body');
  if (state.lessonStage === 1) renderStage1Visual(stageBody, word, prog);
  else if (state.lessonStage === 2) renderStage2Listen(stageBody, word, prog);
  else if (state.lessonStage === 3) renderStage3Examples(stageBody, word, prog);
  else if (state.lessonStage === 4) renderStage4ActiveRecall(stageBody, word, prog);
  else renderStage5Grammar(stageBody, word, prog);
}

function renderStage1Visual(el, word, prog) {
  const mn = getMnemonicData(word);
  const assocCards = getVisualAssociations(word, mn.vis);
  el.innerHTML = `
    <div class="card">
      <h3 class="section-title">Aşama 1 – Görsel Hafıza ve Resimli Çağrışım</h3>
      <div class="visual-scene">
        <div class="visual-glyph" style="border-color:${mn.vis.color};padding:3px"><img src="${mn.vis.photo}" alt="${escapeHtml(mn.vis.type)}" /></div>
        <div>
          <div style="font-weight:700;color:${mn.vis.color}">${mn.vis.type}</div>
          <div class="small-muted mt-8">${mn.story}</div>
        </div>
      </div>

      <div class="assoc-section-title">Resimli Çağrışım Kartları</div>
      <div class="assoc-grid">
        ${assocCards.map((c) => `
          <div class="assoc-card">
            <div class="assoc-svg" style="padding:3px"><img src="${c.img}" alt="${escapeHtml(c.label)}" /></div>
            <div class="assoc-label">${escapeHtml(c.label)}</div>
            <div class="assoc-caption">${escapeHtml(c.caption)}</div>
          </div>
        `).join('')}
      </div>

      ${word.motion_info ? `
        <div class="card-elevated mb-8">
          <b>Hareket Fiili Yön Farkı:</b> ${word.motion_info.type}
          ${word.motion_info.pair ? `<br/><span class="small-muted">Karşıt / Eş Fiil:</span> <b>${word.motion_info.pair}</b>` : ''}
        </div>
      ` : ''}
      ${mn.similar.length ? `
        <div class="card-elevated">
          <b>Benzer / Karıştırılabilecek Fiillerle Karşılaştırma:</b>
          <div class="small-muted mt-8">${mn.similar.join(' • ')}</div>
        </div>
      ` : ''}
      <button class="cta-primary mt-12" id="btn-stage1-next">Aşama 1 Tamamlandı → Dinlemeye Geç</button>
    </div>
  `;
  document.getElementById('btn-stage1-next').addEventListener('click', () => {
    prog.stages[0] = true;
    markStudyActivity();
    state.lessonStage = 2;
    saveState();
    renderCurrentTab();
  });
}

function renderStage2Listen(el, word, prog) {
  const nsvInf = word.nsv ? word.nsv.infinitive : word.infinitive;
  const svInf = word.sv ? word.sv.infinitive : null;
  el.innerHTML = `
    <div class="card">
      <h3 class="section-title">Aşama 2 – Doğal Rusça Dinleme</h3>
      <p class="small-muted">Türkçe harflerle yaklaşık okunuş yerine doğrudan doğal Rusça telaffuzu dinleyin. Vurgu ve <b>ё</b> seslerine dikkat edin.</p>

      <div class="card-elevated mb-8">
        <div class="ru-medium">${nsvInf}</div>
        <div class="audio-bar">
          <button class="audio-btn" id="aud-nsv-norm">🔊 Normal (НСВ)</button>
          <button class="audio-btn" id="aud-nsv-slow">🐢 Yavaş (0.65x)</button>
          <button class="audio-btn" id="aud-tr">🇹🇷 Türkçe Anlamı</button>
        </div>
      </div>

      ${svInf ? `
      <div class="card-elevated mb-8">
        <div class="ru-medium">${svInf} <span class="badge badge-sv">СВ</span></div>
        <div class="audio-bar">
          <button class="audio-btn" id="aud-sv-norm">🔊 Normal (СВ)</button>
          <button class="audio-btn" id="aud-sv-slow">🐢 Yavaş (0.65x)</button>
        </div>
      </div>` : ''}

      <button class="cta-primary mt-12" id="btn-stage2-next">Dinlemeyi Tamamladım → Örnek Cümleler</button>
    </div>
  `;
  document.getElementById('aud-nsv-norm').onclick = () => speakText(nsvInf, 'ru-RU', 1.0);
  document.getElementById('aud-nsv-slow').onclick = () => speakText(nsvInf, 'ru-RU', 0.65);
  document.getElementById('aud-tr').onclick = () => speakText(word.tr, 'tr-TR', 1.0);
  if (svInf) {
    document.getElementById('aud-sv-norm').onclick = () => speakText(svInf, 'ru-RU', 1.0);
    document.getElementById('aud-sv-slow').onclick = () => speakText(svInf, 'ru-RU', 0.65);
  }
  document.getElementById('btn-stage2-next').onclick = () => {
    prog.stages[1] = true;
    prog.comp.listening = true;
    markStudyActivity();
    state.lessonStage = 3;
    saveState();
    renderCurrentTab();
  };
}

function renderStage3Examples(el, word, prog) {
  const examples = getExamplesForWord(word);
  el.innerHTML = `
    <div class="card">
      <h3 class="section-title">Aşama 3 – Kolaydan Zora Örnek Cümleler</h3>
      ${examples.map((ex, i) => `
        <div class="card-elevated mb-8">
          <div class="row-between">
            <span class="badge badge-nsv">${ex.level}</span>
            <div style="display:flex;gap:6px">
              <button class="icon-btn ex-play" data-idx="${i}" data-rate="1.0" title="Normal">🔊</button>
              <button class="icon-btn ex-play" data-idx="${i}" data-rate="0.65" title="Yavaş">🐢</button>
            </div>
          </div>
          <div class="ru-medium mt-8">${ex.ru}</div>
          <div class="tr-meaning mt-8">${ex.tr}</div>
          <div class="small-muted mt-8"><b>Önemli Kelimeler:</b> ${ex.keywords}</div>
          <div class="small-muted"><b>Dilbilgisi Yapısı:</b> ${ex.grammar}</div>
          <div class="small-muted"><b>Neden Bu Çekim?</b> ${ex.reason}</div>
        </div>
      `).join('')}
      <button class="cta-primary mt-12" id="btn-stage3-next">Cümleleri İnceledim → Aktif Hatırlama</button>
    </div>
  `;
  el.querySelectorAll('.ex-play').forEach((b) => {
    b.onclick = () => speakText(examples[Number(b.dataset.idx)].ru, 'ru-RU', Number(b.dataset.rate));
  });
  document.getElementById('btn-stage3-next').onclick = () => {
    prog.stages[2] = true;
    prog.comp.sentence = true;
    markStudyActivity();
    state.lessonStage = 4;
    saveState();
    renderCurrentTab();
  };
}

// Question Generator for Stage 4 / Write / Test / Review
function buildQuestion(word, forcedType = null) {
  const types = ['ru_to_tr', 'tr_to_ru_write', 'conjugation_pick', 'fill_blank', 'listening_write'];
  const prev = state.progress[word.id]?.lastQType;
  const pool = types.filter((t) => t !== prev);
  const qType = forcedType || pool[Math.floor(Math.random() * pool.length)];
  if (state.progress[word.id]) state.progress[word.id].lastQType = qType;

  const distractors = [];
  while (distractors.length < 3 && vocabData.length > 5) {
    const rnd = vocabData[Math.floor(Math.random() * vocabData.length)];
    if (rnd.id !== word.id && !distractors.some((d) => d.id === rnd.id)) {
      distractors.push(rnd);
    }
  }

  if (qType === 'ru_to_tr') {
    const opts = [word.tr, ...distractors.map((d) => d.tr)].sort(() => Math.random() - 0.5);
    return {
      type: qType,
      compKey: 'ruToTr',
      prompt: `"${word.infinitive}" fiilinin Türkçe anlamı nedir?`,
      options: opts,
      answer: word.tr,
      explanation: `"${word.infinitive}" fiili "${word.tr}" anlamına gelir.`
    };
  }

  if (qType === 'tr_to_ru_write') {
    return {
      type: qType,
      compKey: 'trToRu',
      isInput: true,
      prompt: `"${word.tr}" anlamına gelen Rusça fiilin mastar hâlini yazın:`,
      answer: word.infinitive.toLowerCase(),
      explanation: `Doğru Rusça mastar: "${word.infinitive}".`
    };
  }

  if (qType === 'listening_write') {
    return {
      type: qType,
      compKey: 'listening',
      isInput: true,
      audioText: word.infinitive,
      prompt: `Dinlediğiniz Rusça fiili yazın (Ses düğmesine basın):`,
      answer: word.infinitive.toLowerCase(),
      explanation: `Seslendirilen fiil "${word.infinitive}" (${word.tr}).`
    };
  }

  if (qType === 'conjugation_pick') {
    const blk = word.nsv || word.sv;
    const forms = (blk?.present_future || []).filter((x) => !x.includes('—'));
    const pick = forms[Math.floor(Math.random() * forms.length)] || `я ${word.infinitive}`;
    const [pron, ...rest] = pick.split(' ');
    const verbForm = rest.join(' ');
    const fake1 = verbForm.slice(0, -1) + 'ть';
    const fake2 = verbForm + 'ся';
    const fake3 = verbForm.replace(/[ую]$/, 'ет');
    const opts = Array.from(new Set([verbForm, fake1, fake2, fake3])).slice(0, 4).sort(() => Math.random() - 0.5);
    return {
      type: qType,
      compKey: 'conjugation',
      prompt: `"${word.infinitive}" fiilinin "${pron}" öznesine göre doğru çekimi hangisidir?`,
      options: opts,
      answer: verbForm,
      explanation: `"${pron}" öznesinde doğru çekim "${pick}" biçimindedir.`
    };
  }

  // fill_blank
  const blk = word.nsv || word.sv;
  const f1 = (blk?.present_future?.[0] || '').replace(/^я\s+/i, '');
  const f3 = (blk?.present_future?.[2] || '').replace(/^он\s+/i, '');
  const opts = Array.from(new Set([f1, f3, word.infinitive, (f1 || word.infinitive) + 'ся'])).slice(0, 4).sort(() => Math.random() - 0.5);
  return {
    type: 'fill_blank',
    compKey: 'sentence',
    prompt: `Cümleyi tamamlayın: "Я обычно _____ каждый день." (${word.tr})`,
    options: opts,
    answer: f1 || word.infinitive,
    explanation: `Özne "Я" (Ben) olduğu için 1. tekil şahıs çekimi "${f1}" kullanılmalıdır.`
  };
}

function renderStage4ActiveRecall(el, word, prog) {
  if (!stage4Session || stage4Session.wordId !== word.id) {
    stage4Session = {
      wordId: word.id,
      step: 0,
      queue: ['ru_to_tr', 'conjugation_pick', 'tr_to_ru_write', 'fill_blank']
    };
  }

  if (stage4Session.step >= stage4Session.queue.length) {
    prog.stages[3] = true;
    prog.comp.meaning = true;
    const becameMastered = isWordMastered(word.id);
    markStudyActivity(becameMastered ? 1 : 0);
    saveState();
    el.innerHTML = `
      <div class="card">
        <h3 class="section-title">Aşama 4 Tamamlandı</h3>
        <p>Bu fiil için aktif hatırlama ve yazma alıştırmalarını başarıyla bitirdiniz.</p>
        <button class="cta-primary" id="btn-to-stage5">Aşama 5 – Ayrıntılı Dilbilgisi ve Çekimlere Geç</button>
      </div>
    `;
    document.getElementById('btn-to-stage5').onclick = () => {
      state.lessonStage = 5;
      saveState();
      renderCurrentTab();
    };
    return;
  }

  const q = buildQuestion(word, stage4Session.queue[stage4Session.step]);
  el.innerHTML = `
    <div class="card">
      <div class="row-between mb-8">
        <h3 class="section-title" style="margin:0">Aşama 4 – Aktif Hatırlama (${stage4Session.step + 1}/${stage4Session.queue.length})</h3>
        <button class="icon-btn" id="q-audio-btn" title="Dinle">🔊</button>
      </div>
      <p style="font-size:1.02rem;font-weight:600">${q.prompt}</p>
      ${q.isInput
        ? `<input type="text" id="q-input" class="text-input" placeholder="Rusça cevabı yazın..." autocomplete="off" autocapitalize="none" />
           <button class="cta-primary mt-12" id="q-submit">Kontrol Et</button>`
        : `<div class="quiz-options">${q.options.map((o) => `<button class="quiz-option" data-val="${escapeHtml(o)}">${escapeHtml(o)}</button>`).join('')}</div>`
      }
      <div id="q-feedback"></div>
    </div>
  `;

  document.getElementById('q-audio-btn').onclick = () => speakText(q.audioText || word.infinitive, 'ru-RU', 0.9);

  const handleAnswer = (userAns) => {
    const norm = (s) => s.trim().toLowerCase().replace(/ё/g, 'е');
    const isOk = norm(userAns) === norm(q.answer);
    prog.attempts = (prog.attempts || 0) + 1;

    const fb = document.getElementById('q-feedback');
    if (isOk) {
      prog.correct = (prog.correct || 0) + 1;
      prog.comp[q.compKey] = true;
      prog.comp.meaning = true;
      fb.innerHTML = `
        <div class="feedback-box ok">
          <b>✓ Doğru!</b> ${q.explanation}
          <button class="cta-primary mt-12" id="q-next">Devam Et</button>
        </div>
      `;
    } else {
      prog.wrongCount = (prog.wrongCount || 0) + 1;
      prog.needsReview = true;
      fb.innerHTML = `
        <div class="feedback-box err">
          <b>✕ Yanlış Cevap.</b><br/>
          <b>Neden?</b> ${q.explanation}<br/>
          <span class="small-muted">Bu fiil tekrar listenize eklendi ve birazdan farklı bir soruyla tekrar sorulacak.</span>
          <button class="btn-secondary btn-sand mt-12" style="width:100%" id="q-next">Anladım, Devam Et</button>
        </div>
      `;
      // Push another question type later in queue
      const alt = q.type === 'ru_to_tr' ? 'tr_to_ru_write' : 'ru_to_tr';
      if (stage4Session.queue.length < 6) stage4Session.queue.push(alt);
    }
    saveState();
    document.getElementById('q-next').onclick = () => {
      stage4Session.step += 1;
      renderStage4ActiveRecall(el, word, prog);
    };
  };

  if (q.isInput) {
    document.getElementById('q-submit').onclick = () => {
      const val = document.getElementById('q-input').value;
      if (!val.trim()) return;
      handleAnswer(val);
    };
  } else {
    el.querySelectorAll('.quiz-option').forEach((btn) => {
      btn.onclick = () => handleAnswer(btn.dataset.val);
    });
  }
}

function renderConjTable(block, title) {
  if (!block) return '';
  const pronouns = ['я', 'ты', 'он/она', 'мы', 'вы', 'они'];
  return `
    <div class="card-elevated mt-12">
      <div class="row-between">
        <strong>${title}: ${block.infinitive}</strong>
        <button class="icon-btn" onclick="speakText('${escapeAttr(block.infinitive)}','ru-RU',0.9)">🔊</button>
      </div>
      ${block.note ? `<div class="feedback-box err mt-8">${block.note}</div>` : ''}
      <table class="conj-table">
        <thead><tr><th>Özne</th><th>Şimdiki / Basit Gelecek</th></tr></thead>
        <tbody>
          ${(block.present_future || []).map((row, idx) => {
            const parts = row.split(' ');
            const p = parts[0] || pronouns[idx] || '';
            const v = parts.slice(1).join(' ');
            return `<tr><td class="conj-pronoun">${p}</td><td>${v || row}</td></tr>`;
          }).join('')}
        </tbody>
      </table>
      <div class="mt-8 small-muted"><b>Geçmiş Zaman:</b> ${(block.past || []).join(' • ') || '—'}</div>
      <div class="mt-8 small-muted"><b>Emir Kipi:</b> ${(block.imperative || []).join(' • ') || 'Kaynakta belirtilmemiş'}</div>
    </div>
  `;
}

function renderStage5Grammar(el, word, prog) {
  el.innerHTML = `
    <div class="card">
      <h3 class="section-title">Aşama 5 – Ayrıntılı Dilbilgisi ve Çekimler</h3>
      <div class="card-elevated">
        <b>Yönettiği Hâl (Управление):</b> ${word.case_government}<br/>
        <b>Görünüş Yapısı:</b> ${word.aspect === 'nsv_sv' ? 'НСВ + СВ Tam Çift' : word.aspect === 'sv_only' ? 'Yalnızca СВ (Bitmiş Görünüş)' : 'Yalnızca НСВ (Bitmemiş Görünüş)'}
      </div>

      ${word.nsv ? renderConjTable(word.nsv, 'НСВ (Bitmemiş Görünüş)') : ''}
      ${word.nsv ? explainConjugationRule(word.nsv, false) : ''}

      ${word.sv ? renderConjTable(word.sv, 'СВ (Bitmiş Görünüş)') : ''}
      ${word.sv ? explainConjugationRule(word.sv, true) : ''}

      <button class="btn-secondary mt-12" style="width:100%" id="btn-open-cases">📖 İsim Cinsiyeti ve 6 Rusça Hâl (Падежи) Rehberini Aç</button>
      <button class="cta-primary mt-12" id="btn-finish-word">✓ Bu Fiili Tamamla ve Sıradakine Geç</button>
    </div>
  `;

  document.getElementById('btn-open-cases').onclick = openGrammarModal;
  document.getElementById('btn-finish-word').onclick = () => {
    prog.stages[4] = true;
    prog.comp.meaning = true;
    prog.comp.conjugation = true;
    prog.comp.ruToTr = true;
    prog.comp.trToRu = true;
    prog.comp.sentence = true;
    prog.comp.listening = true;
    markStudyActivity(1);

    const groupWords = getGroupWords(state.currentGroup);
    const curIdx = groupWords.findIndex((w) => w.order === word.order);
    if (curIdx >= 0 && curIdx + 1 < groupWords.length) {
      state.selectedOrder = groupWords[curIdx + 1].order;
      state.lessonStage = 1;
    } else if (isGroupCompleted(state.currentGroup)) {
      const nextG = state.currentGroup + 1;
      if (nextG <= Math.ceil(vocabData.length / 10)) {
        state.currentGroup = nextG;
        const ngWords = getGroupWords(nextG);
        if (ngWords.length) state.selectedOrder = ngWords[0].order;
        state.lessonStage = 1;
        showToast(`Tebrikler! Grup ${nextG - 1} %100 tamamlandı, Grup ${nextG} açıldı!`);
      }
    } else {
      showToast('Bu grupta henüz %100 tamamlanmamış fiiller var.');
    }
    saveState();
    renderCurrentTab();
  };
}

// --------------------------------------------------------------------------
// 3. FLASHCARDS MODE
// --------------------------------------------------------------------------
let cardFlipped = false;
function renderFlashcards(container) {
  const gw = getGroupWords(state.currentGroup);
  const word = gw.find((w) => w.order === state.selectedOrder) || gw[0];
  if (!word) return;

  container.innerHTML = `
    <div class="card">
      <div class="row-between mb-8">
        <h3 class="section-title" style="margin:0">Kelime Kartları (Grup ${state.currentGroup})</h3>
        <span class="small-muted">#${word.id}</span>
      </div>
      <div class="flashcard" id="flashcard-box">
        ${!cardFlipped ? `
          <div class="fc-thumb" style="border-color:${getVisualMeta(word).color};padding:3px"><img src="${getVisualMeta(word).photo}" alt="${escapeHtml(getVisualMeta(word).type)}" /></div>
          <span class="badge badge-nsv mb-8">Ön Yüz (Dokunarak Çevir)</span>
          <div class="ru-word">${word.infinitive}</div>
          ${word.sv ? `<div class="small-muted mt-8">СВ: ${word.sv.infinitive}</div>` : ''}
        ` : `
          <span class="badge badge-sv mb-8">Arka Yüz</span>
          <div class="tr-meaning" style="font-size:1.35rem">${word.tr}</div>
          <div class="small-muted mt-8">${word.case_government}</div>
        `}
      </div>
      <div class="audio-bar" style="justify-content:center">
        <button class="audio-btn" id="fc-norm">🔊 Normal</button>
        <button class="audio-btn" id="fc-slow">🐢 Yavaş</button>
        <button class="audio-btn" id="fc-tr">🇹🇷 Anlam</button>
      </div>
      <div class="row-between mt-12">
        <button class="btn-secondary btn-coral" style="flex:1" id="fc-again">🔁 Tekrar Listesine Al</button>
        <button class="btn-secondary btn-sage" style="flex:1" id="fc-next">Sonraki Kart →</button>
      </div>
    </div>
  `;

  document.getElementById('flashcard-box').onclick = () => {
    cardFlipped = !cardFlipped;
    renderFlashcards(container);
  };
  document.getElementById('fc-norm').onclick = () => speakText(word.infinitive, 'ru-RU', 1.0);
  document.getElementById('fc-slow').onclick = () => speakText(word.infinitive, 'ru-RU', 0.65);
  document.getElementById('fc-tr').onclick = () => speakText(word.tr, 'tr-TR', 1.0);
  document.getElementById('fc-again').onclick = () => {
    const p = ensureWordProgress(word.id);
    p.needsReview = true;
    saveState();
    showToast(`${word.infinitive} tekrar listesine eklendi.`);
    moveCardNext(gw, word);
  };
  document.getElementById('fc-next').onclick = () => moveCardNext(gw, word);
}

function moveCardNext(gw, word) {
  cardFlipped = false;
  const idx = gw.findIndex((w) => w.order === word.order);
  state.selectedOrder = gw[(idx + 1) % gw.length].order;
  saveState();
  renderCurrentTab();
}

// --------------------------------------------------------------------------
// 4. WRITING MODE
// --------------------------------------------------------------------------
function renderWriteMode(container) {
  const gw = getGroupWords(state.currentGroup);
  const word = gw.find((w) => w.order === state.selectedOrder) || gw[0];
  if (!word) return;
  const q = buildQuestion(word, Math.random() > 0.4 ? 'tr_to_ru_write' : 'listening_write');

  container.innerHTML = `
    <div class="card">
      <div class="row-between mb-8">
        <h3 class="section-title" style="margin:0">Yazma ve Dikte Modu (Grup ${state.currentGroup})</h3>
        <button class="icon-btn" id="wm-listen">🔊</button>
      </div>
      <p style="font-weight:600">${q.prompt}</p>
      <input type="text" id="wm-input" class="text-input" placeholder="Rusça yazın (ör. писать)..." autocomplete="off" autocapitalize="none" />
      <button class="cta-primary mt-12" id="wm-check">Kontrol Et</button>
      <div id="wm-fb"></div>
    </div>
  `;

  document.getElementById('wm-listen').onclick = () => speakText(word.infinitive, 'ru-RU', 0.85);
  document.getElementById('wm-check').onclick = () => {
    const val = document.getElementById('wm-input').value.trim().toLowerCase().replace(/ё/g, 'е');
    const ans = q.answer.toLowerCase().replace(/ё/g, 'е');
    const p = ensureWordProgress(word.id);
    p.attempts = (p.attempts || 0) + 1;
    const fb = document.getElementById('wm-fb');
    if (val === ans) {
      p.correct = (p.correct || 0) + 1;
      p.comp.trToRu = true;
      fb.innerHTML = `<div class="feedback-box ok"><b>✓ Doğru!</b> ${q.explanation}<button class="cta-primary mt-12" id="wm-next">Sonraki Fiil</button></div>`;
    } else {
      p.wrongCount = (p.wrongCount || 0) + 1;
      p.needsReview = true;
      fb.innerHTML = `<div class="feedback-box err"><b>✕ Yazım Hatası.</b> Sizin yanıtınız: "${escapeHtml(val)}". Doğrusu: <b>${q.answer}</b>. ${q.explanation}<button class="btn-secondary mt-12" style="width:100%" id="wm-next">Sonraki Fiil</button></div>`;
    }
    saveState();
    document.getElementById('wm-next').onclick = () => {
      const idx = gw.findIndex((w) => w.order === word.order);
      state.selectedOrder = gw[(idx + 1) % gw.length].order;
      saveState();
      renderWriteMode(container);
    };
  };
}

// --------------------------------------------------------------------------
// 5. TEST MODE
// --------------------------------------------------------------------------
let testSession = null;
function renderTestMode(container) {
  const gw = getGroupWords(state.currentGroup);
  if (!testSession || testSession.group !== state.currentGroup) {
    testSession = {
      group: state.currentGroup,
      idx: 0,
      score: 0,
      words: [...gw].sort(() => Math.random() - 0.5)
    };
  }

  if (testSession.idx >= testSession.words.length) {
    const pct = Math.round((testSession.score / testSession.words.length) * 100);
    container.innerHTML = `
      <div class="card">
        <h3 class="section-title">Grup ${state.currentGroup} Test Sonucu</h3>
        <div class="ru-word">%${pct}</div>
        <p>${testSession.score} / ${testSession.words.length} doğru cevap.</p>
        ${pct < 100 ? `<p class="small-muted">Sonraki gruba geçiş için tüm fiillerde %100 başarı şarttır. Yanlış yapılanlar Tekrar listesine eklendi.</p>` : `<p style="color:var(--accent-sage)">Harika! Grup testi %100 başarıyla geçildi.</p>`}
        <button class="cta-primary mt-12" id="test-restart">Testi Yeniden Başlat</button>
      </div>
    `;
    document.getElementById('test-restart').onclick = () => {
      testSession = null;
      renderTestMode(container);
    };
    return;
  }

  const word = testSession.words[testSession.idx];
  const q = buildQuestion(word, testSession.idx % 2 === 0 ? 'ru_to_tr' : 'conjugation_pick');
  container.innerHTML = `
    <div class="card">
      <div class="row-between mb-8">
        <h3 class="section-title" style="margin:0">Test Modu (Soru ${testSession.idx + 1}/${testSession.words.length})</h3>
        <span class="small-muted">Skor: ${testSession.score}</span>
      </div>
      <p style="font-weight:600">${q.prompt}</p>
      <div class="quiz-options">
        ${q.options.map((o) => `<button class="quiz-option" data-val="${escapeHtml(o)}">${escapeHtml(o)}</button>`).join('')}
      </div>
      <div id="test-fb"></div>
    </div>
  `;

  container.querySelectorAll('.quiz-option').forEach((btn) => {
    btn.onclick = () => {
      const p = ensureWordProgress(word.id);
      p.attempts = (p.attempts || 0) + 1;
      const ok = btn.dataset.val === q.answer;
      const fb = document.getElementById('test-fb');
      if (ok) {
        testSession.score += 1;
        p.correct = (p.correct || 0) + 1;
        p.comp[q.compKey] = true;
        fb.innerHTML = `<div class="feedback-box ok"><b>✓ Doğru!</b> ${q.explanation}<button class="cta-primary mt-12" id="test-next">Sonraki Soru</button></div>`;
      } else {
        p.wrongCount = (p.wrongCount || 0) + 1;
        p.needsReview = true;
        fb.innerHTML = `<div class="feedback-box err"><b>✕ Yanlış.</b> ${q.explanation}<button class="btn-secondary mt-12" style="width:100%" id="test-next">Sonraki Soru</button></div>`;
      }
      saveState();
      document.getElementById('test-next').onclick = () => {
        testSession.idx += 1;
        renderTestMode(container);
      };
    };
  });
}

// --------------------------------------------------------------------------
// 6. REVIEW MODE
// --------------------------------------------------------------------------
function renderReviewMode(container) {
  const list = vocabData.filter((w) => state.progress[w.id]?.needsReview);
  if (!list.length) {
    container.innerHTML = `
      <div class="card">
        <h3 class="section-title">Tekrar Modu</h3>
        <p>Harika! Şu anda tekrar bekleyen hatalı veya işaretli fiiliniz yok.</p>
        <button class="cta-primary mt-12" id="rev-go-lesson">Derse Dön</button>
      </div>
    `;
    document.getElementById('rev-go-lesson').onclick = () => setTab('lesson');
    return;
  }

  const word = list[0];
  const q = buildQuestion(word);
  container.innerHTML = `
    <div class="card">
      <div class="row-between mb-8">
        <h3 class="section-title" style="margin:0">Tekrar Listesi (${list.length} Fiil Bekliyor)</h3>
        <button class="icon-btn" onclick="speakText('${escapeAttr(word.infinitive)}','ru-RU',0.9)">🔊</button>
      </div>
      <p style="font-weight:600">${q.prompt}</p>
      ${q.isInput
        ? `<input type="text" id="rev-input" class="text-input" placeholder="Rusça cevabı yazın..." autocomplete="off" autocapitalize="none" />
           <button class="cta-primary mt-12" id="rev-submit">Kontrol Et</button>`
        : `<div class="quiz-options">${q.options.map((o) => `<button class="quiz-option" data-val="${escapeHtml(o)}">${escapeHtml(o)}</button>`).join('')}</div>`
      }
      <div id="rev-fb"></div>
    </div>
  `;

  const checkRev = (ans) => {
    const norm = (s) => s.trim().toLowerCase().replace(/ё/g, 'е');
    const ok = norm(ans) === norm(q.answer);
    const p = ensureWordProgress(word.id);
    const fb = document.getElementById('rev-fb');
    if (ok) {
      p.needsReview = false;
      p.comp[q.compKey] = true;
      fb.innerHTML = `<div class="feedback-box ok"><b>✓ Tekrar Başarılı!</b> ${q.explanation} Listedeki diğer fiile geçebilirsiniz.<button class="cta-primary mt-12" id="rev-next">Devam Et</button></div>`;
    } else {
      fb.innerHTML = `<div class="feedback-box err"><b>✕ Tekrar Gerekli.</b> ${q.explanation}<button class="btn-secondary mt-12" style="width:100%" id="rev-next">Tekrar Dene</button></div>`;
    }
    saveState();
    updateHeaderAndBadges();
    document.getElementById('rev-next').onclick = () => renderReviewMode(container);
  };

  if (q.isInput) {
    document.getElementById('rev-submit').onclick = () => checkRev(document.getElementById('rev-input').value);
  } else {
    container.querySelectorAll('.quiz-option').forEach((b) => {
      b.onclick = () => checkRev(b.dataset.val);
    });
  }
}

// --------------------------------------------------------------------------
// Modals: Grammar Reference (Nouns + 6 Cases) & Settings (Backup/Restore)
// --------------------------------------------------------------------------
function openGrammarModal() {
  openModal('İsim Cinsiyeti ve 6 Rusça Hâl (Падежи)', `
    <div class="card-elevated mb-8">
      <b>1. İsim Cinsiyetleri (Род существительных)</b><br/>
      <span class="small-muted">• Eril (Мужской род):</span> Ünsüz veya -й ile biter (стол, музей).<br/>
      <span class="small-muted">• Dişil (Женский род):</span> -а / -я ile biter (книга, неделя).<br/>
      <span class="small-muted">• Nötr (Средний род):</span> -о / -е ile biter (окно, море).<br/>
      <span class="small-muted">• Çoğul (Мн. ч.):</span> Genellikle -ы/-и (eril/dişil) veya -а/-я (nötr).
    </div>
    <div class="card-elevated">
      <b>2. Altı Hâl Sistemi (Падежи)</b>
      <table class="conj-table">
        <thead><tr><th>Hâl</th><th>Soru & Görevi</th><th>Örnek (стол / книга)</th></tr></thead>
        <tbody>
          <tr><td><b>И.п.</b> (Yalın)</td><td>Кто? Что? (Özne)</td><td>стол / книга</td></tr>
          <tr><td><b>Р.п.</b> (-in/-den)</td><td>Кого? Чего? (Yokluk/Sahiplik)</td><td>стола / книги</td></tr>
          <tr><td><b>Д.п.</b> (-e hâli)</td><td>Кому? Чему? (Yönelme/Alıcı)</td><td>столу / книге</td></tr>
          <tr><td><b>В.п.</b> (Belirtme)</td><td>Кого? Что? (Doğrudan nesne)</td><td>стол / книгу</td></tr>
          <tr><td><b>Т.п.</b> (Araç)</td><td>Кем? Чем? (İle / Araç)</td><td>столом / книгой</td></tr>
          <tr><td><b>П.п.</b> (-de/-hakkında)</td><td>О ком? Где? (Yer / Konu)</td><td>о столе / в книге</td></tr>
        </tbody>
      </table>
    </div>
  `);
}

function openSettingsModal() {
  openModal('Ayarlar, Yedekleme ve Geri Yükleme', `
    <div class="card-elevated mb-8">
      <label for="inp-goal" style="font-weight:600;display:block;margin-bottom:6px">Günlük Öğrenme Hedefi (Fiil Sayısı)</label>
      <input type="number" id="inp-goal" class="text-input" min="1" max="50" value="${state.dailyGoal}" />
      <button class="btn-secondary mt-8" id="btn-save-goal" style="width:100%">Hedefi Kaydet</button>
    </div>
    <div class="card-elevated mb-8">
      <b>JSON Yedekleme ve Geri Yükleme</b>
      <p class="small-muted">Tüm ilerlemenizi, hatalı kelimelerinizi ve çalışma sürenizi JSON dosyası olarak cihazınıza kaydedebilirsiniz.</p>
      <button class="cta-primary mt-8" id="btn-export-json">⬇ İlerlemeni JSON Olarak İndir</button>
      <label class="btn-secondary mt-8" style="width:100%;cursor:pointer">
        ⬆ JSON Yedekten Geri Yükle
        <input type="file" id="inp-import-json" accept="application/json" style="display:none" />
      </label>
    </div>
  `);

  document.getElementById('btn-save-goal').onclick = () => {
    const v = Math.max(1, Math.min(50, Number(document.getElementById('inp-goal').value) || 10));
    state.dailyGoal = v;
    saveState();
    closeModal();
    renderCurrentTab();
    showToast(`Günlük hedef ${v} fiil olarak güncellendi.`);
  };

  document.getElementById('btn-export-json').onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rusca-a2-b1-yedek-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Yedek dosyası indirildi.');
  };

  document.getElementById('inp-import-json').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        state = { ...structuredClone(DEFAULT_STATE), ...imported };
        saveState();
        closeModal();
        renderCurrentTab();
        showToast('Yedek başarıyla geri yüklendi.');
      } catch {
        showToast('Geçersiz JSON yedek dosyası.');
      }
    };
    reader.readAsText(file);
  };
}

function openModal(title, html) {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = html;
  document.getElementById('modal-backdrop').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-backdrop').classList.add('hidden');
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add('hidden'), 3000);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function escapeAttr(s) {
  return String(s).replace(/'/g, "\\'");
}

// --------------------------------------------------------------------------
// Boot
// --------------------------------------------------------------------------
let swRegistration = null;

async function loadVocabulary() {
  try {
    const res = await fetch('./data/vocabulary.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    vocabData = json.words || [];
    startStudyTimer();
    setTab(state.activeTab || 'home');
  } catch (err) {
    document.getElementById('main-content').innerHTML = `
      <div class="card">
        <h3 class="section-title">Veri Yükleme Uyarısı</h3>
        <p><code>data/vocabulary.json</code> dosyası tarayıcı güvenlik kısıtı veya bağlantı nedeniyle doğrudan yüklenemedi (${escapeHtml(err.message)}).</p>
        <p class="small-muted">Uygulamayı GitHub Pages üzerinden veya yerel bir sunucu (<code>python3 -m http.server</code>) ile açtığınızda tüm 758 fiil otomatik yüklenir.</p>
      </div>
    `;
  }
}

async function boot() {
  initTTS();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('./service-worker.js', { scope: './' })
      .then((reg) => {
        swRegistration = reg;
      })
      .catch(() => {});
  }

  window.addEventListener('online', () => {
    updateHeaderAndBadges();
    saveState();
    if (swRegistration) {
      swRegistration.update().catch(() => {});
    }
    if (vocabData.length === 0) {
      loadVocabulary();
    }
  });
  window.addEventListener('offline', updateHeaderAndBadges);

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  });
  document.getElementById('btn-grammar-ref').onclick = openGrammarModal;
  document.getElementById('btn-settings').onclick = openSettingsModal;
  document.getElementById('modal-close').onclick = closeModal;
  document.getElementById('modal-backdrop').onclick = (e) => {
    if (e.target.id === 'modal-backdrop') closeModal();
  };

  await loadVocabulary();
}

boot();
