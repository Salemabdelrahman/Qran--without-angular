const surahs = [
  "الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال", "التوبة", "يونس",
  "هود", "يوسف", "الرعد", "إبراهيم", "الحجر", "النحل", "الإسراء", "الكهف", "مريم", "طه",
  "الأنبياء", "الحج", "المؤمنون", "النور", "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم",
  "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر",
  "فصلت", "الشورى", "الزخرف", "الدخان", "الجاثية", "الأحقاف", "محمد", "الفتح", "الحجرات", "ق",
  "الذاريات", "الطور", "النجم", "القمر", "الرحمن", "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة",
  "الصف", "الجمعة", "المنافقون", "التغابن", "الطلاق", "التحريم", "الملك", "القلم", "الحاقة", "المعارج",
  "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات", "عبس",
  "التكوير", "الانفطار", "المطففين", "الانشقاق", "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد",
  "الشمس", "الليل", "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات",
  "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل", "قريش", "الماعون", "الكوثر", "الكافرون", "النصر",
  "المسد", "الإخلاص", "الفلق", "الناس"
];

const $ = (id) => document.getElementById(id);

// Custom Select Elements
const surahSelectBtn = $("surahSelectBtn");
const surahOptionsList = $("surahOptionsList");
const selectedSurahText = $("selectedSurahText");
const dropdownArrow = $("dropdownArrow");
let currentSurahValue = 'all'; // Default value

const searchBox = $("searchBox");
const resultsEl = $("results");
const suggestionsEl = $("suggestions");
const loadingEl = $("loading");
const introCardEl = $("introCard");
const surahMetaEl = $("surahMeta");
const metaSurahNameEl = $("metaSurahName");
const metaAyahCountEl = $("metaAyahCount");

let allData = null; // cached Quran
let tokenSet = null; // normalized vocabulary set

function normalizeArabic(str) {
  if (!str) return "";
  return str
    .replace(/[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED]/g, "") // remove diacritics
    .replace(/\u0640/g, "") // tatweel
    .replace(/[\u0622\u0623\u0625]/g, "ا") // alef forms to bare alef
    .replace(/\u0671/g, "ا") // alef wasla
    .replace(/ى/g, "ي") // alif maqsura to ya (helps matching)
    .trim();
}

function stripAl(word) {
  return word.startsWith("ال") ? word.slice(2) : word;
}

function highlight(text, q) {
  const nQ = normalizeArabic(q);
  const nText = normalizeArabic(text);
  const idx = nText.indexOf(nQ);
  if (idx === -1) return text;
  // approximate highlight by slicing original text using lengths
  let count = 0, start = -1, end = -1;
  for (let i = 0; i < text.length; i++) {
    const c = normalizeArabic(text[i]);
    if (c.length === 0) continue;
    if (count === idx) start = i;
    if (count === idx + nQ.length - 1) { end = i; break; }
    count += c.length;
  }
  if (start === -1) return text;
  if (end === -1) end = text.length - 1;
  return text.slice(0, start) + '<mark class="bg-yellow-200 px-1 rounded">' + text.slice(start, end + 1) + "</mark>" + text.slice(end + 1);
}

function levenshtein(a, b) {
  const an = a.length, bn = b.length;
  if (an === 0) return bn; if (bn === 0) return an;
  const matrix = Array.from({ length: an + 1 }, () => new Array(bn + 1).fill(0));
  for (let i = 0; i <= an; i++) matrix[i][0] = i;
  for (let j = 0; j <= bn; j++) matrix[0][j] = j;
  for (let i = 1; i <= an; i++) {
    for (let j = 1; j <= bn; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[an][bn];
}

function buildVocabulary() {
  const set = new Map(); // token -> freq
  allData.data.surahs.forEach(s => {
    s.ayahs.forEach(a => {
      const tokens = normalizeArabic(a.text).split(/[^\p{L}]+/u).filter(Boolean);
      tokens.forEach(t => set.set(t, (set.get(t) || 0) + 1));
    });
  });
  tokenSet = set;
}

function toArabicDigits(n) {
  return String(n).replace(/[0-9]/g, d => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

function suggest(query) {
  if (!tokenSet) return [];
  const nq = stripAl(normalizeArabic(query));
  const candidates = [];
  for (const [tok, freq] of tokenSet.entries()) {
    const d = levenshtein(nq, tok);
    if (d <= 2) candidates.push({ tok, freq, d });
  }
  candidates.sort((a, b) => a.d - b.d || b.freq - a.freq);
  return candidates.slice(0, 5).map(x => x.tok);
}

// ------ Custom Dropdown Logic ------

function toggleDropdown() {
  surahOptionsList.classList.toggle('hidden');
  dropdownArrow.style.transform = surahOptionsList.classList.contains('hidden') ? 'rotate(0deg)' : 'rotate(180deg)';
}

function selectOption(value, text) {
  currentSurahValue = value;
  selectedSurahText.textContent = text;
  toggleDropdown(); // Close it

  // Trigger update
  ensureQuranLoaded().then(() => {
    updateSurahMeta();
    if (searchBox.value.trim()) {
      performSearch();
    } else {
      resultsEl.innerHTML = '';
    }
  });
}

function ensureSurahOptions() {
  if (surahOptionsList.children.length > 0) return;

  // Add "All" option
  const allDiv = document.createElement('div');
  allDiv.className = 'p-3 hover:bg-[#1B4332]/5 cursor-pointer border-b border-gray-50 transition-colors flex items-center justify-between group';
  allDiv.innerHTML = '<span class="font-arabic text-sm md:text-base text-gray-700 group-hover:text-[#1B4332]">البحث في جميع السور (١١٤ سورة)</span>';
  allDiv.onclick = () => selectOption('all', 'البحث في جميع السور (١١٤ سورة)');
  surahOptionsList.appendChild(allDiv);

  surahs.forEach((name, i) => {
    const val = String(i + 1);
    const div = document.createElement('div');
    div.className = 'p-3 hover:bg-[#1B4332]/5 cursor-pointer border-b border-gray-50 last:border-0 transition-colors flex items-center justify-between group';
    div.innerHTML = `<span class="font-arabic text-sm md:text-base text-gray-700 group-hover:text-[#1B4332]">سورة ${name}</span>`;
    div.onclick = () => selectOption(val, `سورة ${name}`);
    surahOptionsList.appendChild(div);
  });
}

// Close dropdown when clicking outside
document.addEventListener('click', (e) => {
  if (!surahSelectBtn.contains(e.target) && !surahOptionsList.contains(e.target)) {
    surahOptionsList.classList.add('hidden');
    dropdownArrow.style.transform = 'rotate(0deg)';
  }
});

surahSelectBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleDropdown();
});


// -----------------------------------

async function ensureQuranLoaded() {
  if (allData) return;
  loadingEl.classList.remove('hidden');
  const res = await fetch('https://api.alquran.cloud/v1/quran');
  allData = await res.json();
  loadingEl.classList.add('hidden');
  if (allData && allData.data) buildVocabulary();
}

function updateSurahMeta() {
  if (!allData || currentSurahValue === 'all') {
    surahMetaEl.classList.add('hidden');
    return;
  }
  const sNum = Number(currentSurahValue);
  const s = allData.data.surahs.find(x => x.number === sNum);
  if (!s) { surahMetaEl.classList.add('hidden'); return; }
  metaSurahNameEl.textContent = s.name;
  metaAyahCountEl.textContent = toArabicDigits(s.ayahs.length);
  surahMetaEl.classList.remove('hidden');
}

function searchInAyahs(ayahs, query) {
  const nq = normalizeArabic(query);
  const nqNoAl = stripAl(nq);
  const results = [];
  ayahs.forEach((a, idx) => {
    const nt = normalizeArabic(a.text);
    if (nt.includes(nq) || nt.includes(nqNoAl)) {
      results.push({ ayah: a, indexInSurah: a.numberInSurah });
      return;
    }
    const withAl = nq.startsWith("ال") ? nq : "ال" + nq;
    if (nt.includes(withAl)) results.push({ ayah: a, indexInSurah: a.numberInSurah });
  });
  return results;
}

function renderResults(matches) {
  resultsEl.innerHTML = '';
  if (matches.length === 0) {
    resultsEl.innerHTML = '<div class="text-center bg-white border border-gray-200 rounded-xl p-6 text-gray-600">لا توجد نتائج مطابقة</div>';
    return;
  }
  // Header with count
  const header = document.createElement('div');
  header.className = 'flex items-center justify-between mb-4 md:mb-6';
  header.innerHTML = `
    <h2 class="font-amiri font-bold text-lg md:text-xl text-foreground">نتائج البحث</h2>
    <span class="bg-[#1B4332]/10 text-[#1B4332] px-3 md:px-4 py-1 md:py-1.5 rounded-full text-sm font-arabic">${toArabicDigits(matches.length)} نتيجة</span>
  `;
  resultsEl.appendChild(header);

  matches.slice(0, 150).forEach(m => {
    const sNum = m.surah.number;
    const sName = m.surah.name;
    const ay = m.ayah;
    const surahObj = allData?.data?.surahs?.find(x => x.number === sNum);
    const sCount = surahObj ? surahObj.ayahs.length : undefined;
    const card = document.createElement('div');
    card.className = 'group border border-gray-200 rounded-xl bg-white overflow-hidden hover:border-[#D4AF37]/50 hover:shadow-lg transition-all duration-300';
    card.innerHTML = `
      <div class="flex items-center justify-between px-4 md:px-5 py-2.5 md:py-3 bg-gray-50/50 border-b border-gray-100">
        <div class="flex items-center gap-2 md:gap-3">
          <div class="flex items-center justify-center w-8 h-8 md:w-10 md:h-10 rounded-lg bg-[#1B4332]/10 text-[#1B4332] font-arabic font-bold text-sm md:text-base">${toArabicDigits(ay.numberInSurah)}</div>
          <div class="flex flex-col md:flex-row md:items-center md:gap-2">
            <span class="font-amiri font-semibold text-[#1B4332] text-sm md:text-base">${sName}</span>
            <span class="text-gray-500 text-xs md:text-sm font-arabic"><span class="hidden md:inline mx-1">·</span>الآية ${toArabicDigits(ay.numberInSurah)}${sCount ? ` <span class=\"hidden md:inline mx-1\">·</span>عدد الآيات ${toArabicDigits(sCount)}` : ''}</span>
          </div>
        </div>
        <span class="px-2 py-0.5 rounded text-xs font-arabic hidden md:inline-block bg-blue-50 text-blue-600">تطابق عبارة</span>
      </div>
      <div class="p-4 md:p-5">
        <p class="font-serif text-lg md:text-xl leading-loose text-gray-800">${highlight(ay.text, searchBox.value)}</p>
      </div>
      <div class="flex items-center gap-2 md:gap-3 px-4 md:px-5 py-2.5 md:py-3 bg-gray-50/30 border-t border-gray-100">
        <a class="flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-1.5 md:py-2 rounded-lg bg-[#1B4332] text-white hover:bg-[#1B4332]/90 transition-colors font-arabic text-xs md:text-sm" href="ayahs.html?surah=${sNum}&name=${encodeURIComponent(sName)}">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5 md:h-4 md:w-4"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"></path><path d="M14 2v4a2 2 0 0 0 2 2h4"></path><path d="M10 9H8"></path><path d="M16 13H8"></path><path d="M16 17H8"></path></svg>
          <span>عرض السورة</span>
        </a>
        <a class="flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-1.5 md:py-2 rounded-lg bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors font-arabic text-xs md:text-sm" href="ayah_detail.html?surah=${sNum}&ayah=${ay.numberInSurah}">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-3.5 w-3.5 md:h-4 md:w-4"><path d="M12 7v14"></path><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"></path></svg>
          <span>تفسير الآية</span>
        </a>
      </div>
    `;
    resultsEl.appendChild(card);
  });
}


async function performSearch() {
  const q = searchBox.value.trim();
  ensureSurahOptions();

  if (q) {
    introCardEl?.classList.add('hidden');
  } else {
    introCardEl?.classList.remove('hidden');
  }

  if (!q) {
    resultsEl.innerHTML = '';
    suggestionsEl.classList.add('hidden');
    return;
  }

  await ensureQuranLoaded();

  let matches = [];
  if (currentSurahValue === 'all') {
    allData.data.surahs.forEach(s => {
      const m = searchInAyahs(s.ayahs, q).map(x => ({ ...x, surah: { number: s.number, name: s.name } }));
      matches = matches.concat(m);
    });
  } else {
    const sIdx = Number(currentSurahValue);
    const s = allData.data.surahs.find(x => x.number === sIdx);
    if (s) {
      matches = searchInAyahs(s.ayahs, q).map(x => ({ ...x, surah: { number: s.number, name: s.name } }));
    }
  }

  renderResults(matches);

  // suggestions
  const sug = matches.length === 0 ? suggest(q) : [];
  if (sug.length) {
    suggestionsEl.innerHTML = '<div class="mb-2 text-gray-600">هل تقصد:</div>' +
      sug.map(w => `<button class="m-1 px-2 py-1 rounded-full bg-gray-100 hover:bg-gray-200" data-sug="${w}">${w}</button>`).join('');
    suggestionsEl.classList.remove('hidden');
    suggestionsEl.querySelectorAll('button[data-sug]').forEach(btn => {
      btn.addEventListener('click', () => { searchBox.value = btn.dataset.sug; performSearch(); });
    });
  } else {
    suggestionsEl.classList.add('hidden');
  }
}

// init
ensureSurahOptions();
searchBox.addEventListener('input', () => { performSearch(); });

// initialize meta if a surah is preselected
(async () => { await ensureQuranLoaded(); updateSurahMeta(); })();
