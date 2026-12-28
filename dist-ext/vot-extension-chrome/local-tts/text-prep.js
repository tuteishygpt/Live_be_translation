// Падрыхтоўка перакладзеных субтытраў да фанемізатара: лацінка і імёны-амографы.

/** Націскі, якія маюць перавагу над слоўнікам фанемізатара. */
export const STRESSED_WORDS = [
  // У слоўніку «Яна» — імя (Я́на), а ў пачатку рэплікі гэта амаль заўсёды займеннік.
  "яна́",
  "хадзе́м",
  "віта́ю",
];

const KNOWN_NAMES = {
  youtube: "ю́туб",
  google: "гугл",
  chrome: "хром",
  github: "гітха́б",
  nvidia: "энві́дыя",
  microsoft: "ма́йкрасофт",
  windows: "ві́ндаўс",
  apple: "эпл",
  iphone: "айфо́н",
  android: "андро́ід",
  facebook: "фэ́йсбук",
  instagram: "інстагра́м",
  twitter: "тві́тар",
  telegram: "тэлегра́м",
  tiktok: "цікто́к",
  netflix: "нэ́тфлікс",
  amazon: "а́мазан",
  tesla: "тэ́сла",
  openai: "оўпэн эй ай",
  chatgpt: "чат джы пі ці",
  claude: "клод",
  gemini: "джэ́міні",
  linux: "лі́нукс",
  python: "па́йтан",
  javascript: "джа́васкрыпт",
  intel: "і́нтэл",
  discord: "ды́скорд",
  reddit: "рэ́дыт",
  wikipedia: "вікіпе́дыя",
  bluetooth: "блюту́з",
  wifi: "вай-фай",
  online: "анла́йн",
  email: "іме́йл",
};

const DIGRAPHS = [
  [/sch|sh/g, "ш"],
  [/tch|ch/g, "ч"],
  [/ph/g, "ф"],
  [/th/g, "т"],
  [/ck/g, "к"],
  [/qu/g, "кв"],
  [/oo|ou/g, "у"],
  [/ee|ea/g, "і"],
  [/ay|ai|ey/g, "эй"],
  [/c(?=[eiy])/g, "с"],
  [/x/g, "кс"],
  [/j/g, "дж"],
  [/([bcdfghklmnpqrstvwz])e$/g, "$1"],
];
const LETTERS = Object.fromEntries(
  [..."abcdefghiklmnopqrstuvwyz"].map((letter, i) => [
    letter,
    [..."абкдэфггіклмнопкрстуввіз"][i],
  ]),
);

function transliterate(word) {
  let out = word.toLowerCase();
  for (const [pattern, replacement] of DIGRAPHS) {
    out = out.replace(pattern, replacement);
  }
  return [...out]
    .map((c) => LETTERS[c] ?? c)
    .join("")
    .replace(/([дтржшч])і/gu, "$1ы");
}

/** Абрэвіятуры (AI, USB) застаюцца для чытання па літарах. */
export function replaceLatinWords(text) {
  return text
    .replace(/wi-fi/gi, "wifi")
    .replace(/[A-Za-z]+/g, (word) => {
      const known = KNOWN_NAMES[word.toLowerCase()];
      if (known) return known;
      return word.length === 1 || /^[A-Z]{2,5}$/.test(word)
        ? word
        : transliterate(word);
    });
}

const LETTER_NAMES = {
  A: "эй",
  B: "бі",
  C: "сі",
  D: "дзі",
  E: "і",
  F: "эф",
  G: "джы",
  H: "эйч",
  I: "ай",
  J: "джэй",
  K: "кей",
  L: "эл",
  M: "эм",
  N: "эн",
  O: "оў",
  P: "пі",
  Q: "кʼю",
  R: "ар",
  S: "эс",
  T: "ці",
  U: "ю",
  V: "ві",
  W: "даблʼю",
  X: "экс",
  Y: "уай",
  Z: "зэд",
};

/**
 * Фанемізатар ведае вымаўленне часткі абрэвіятур і ставіць у іх націск (USB, GPS).
 * Астатнія ён чытае як слова («гпт»), таму тут яны пішуцца па літарах.
 */
export function spellAbbreviations(text, normalize) {
  return text.replace(/(?<!\p{L})[A-Z]{2,5}(?!\p{L})/gu, (word) =>
    /^[IVX]+$/.test(word) || normalize(word).includes("\u0301")
      ? word
      : [...word].map((letter) => LETTER_NAMES[letter]).join(" "),
  );
}
