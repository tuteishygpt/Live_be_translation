// Падрыхтоўка перакладзеных субтытраў да BelG2P: лацінка, імёны-амографы, клітыкі.
import { modelStressOverrides } from "../smallbe/src/model-stress.js";

export const stressOverrides = {
  ...modelStressOverrides,
  // У слоўніку «Яна» — імя (Я́на), а ў пачатку рэплікі гэта амаль заўсёды займеннік.
  яна: "яна́",
  хадзем: "хадзе́м",
};

const CLITICS = new Set(
  "а і й ды бо ці як што каб дык не ні бы б жа ж у ў на за па да з са ад аб для без пры праз над пад між хоць".split(
    " ",
  ),
);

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

const WORD = /[а-яёўі\u02bc\u0301-]+/giu;

export function removeCliticStress(text) {
  return text.replace(WORD, (word) => {
    const bare = word.replaceAll("\u0301", "");
    return CLITICS.has(bare.toLowerCase()) ? bare : word;
  });
}
