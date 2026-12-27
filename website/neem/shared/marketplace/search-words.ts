// Copied from src/shared/marketplace/search-words.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// Reads a shopper's search by its words alone ("crème pour peau sèche moins de 200 dh", "سيروم"): the
// price, the kind of product, the skin concern, the ingredient and the brand it names, in English,
// French and Arabic. It answers at once and costs nothing, so the AI is only asked about the
// sentences this can't finish, and everyday searches work without it. Only what the words say: a
// word it doesn't know stays a word to match as text. Pure, so it is tested.

export type WordReading = {
  category: string | null;
  concerns: string[];
  ingredients: string[];
  brand: string | null;
  /** MAD. */
  minPrice: number | null;
  maxPrice: number | null;
  /** The words it didn't know. */
  keywords: string;
};

/** Lower case, no accents or Arabic marks (one alef), Latin digits, punctuation as spaces. */
const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\p{M}\u0640]/gu, "")
    .toLowerCase()
    .replace(/[٠-٩]/g, (digit) => String("٠١٢٣٤٥٦٧٨٩".indexOf(digit)))
    .replace(/(\d)[.,](\d)/g, "$1_$2")
    .replace(/[^\p{L}\p{N}%_+]+/gu, " ")
    .replace(/_/g, ".")
    .trim();

const CATEGORIES: Record<string, string[]> = {
  cleansers: ["cleanser", "cleansers", "face wash", "facial wash", "cleansing gel", "cleansing oil", "makeup remover", "micellar water", "nettoyant", "nettoyants", "gel nettoyant", "mousse nettoyante", "démaquillant", "eau micellaire", "غسول", "غسول الوجه", "منظف", "منظفات", "مزيل المكياج", "ماء ميسيلار"],
  serums: ["serum", "serums", "سيروم", "سيرم", "مصل", "أمصال"],
  moisturisers: ["moisturiser", "moisturisers", "moisturizer", "moisturizers", "moisturising cream", "moisturizing cream", "hydrating cream", "face cream", "day cream", "night cream", "cream", "creams", "crème", "crèmes", "crème hydratante", "crème visage", "crème de jour", "crème de nuit", "hydratant", "hydratante", "hydratants", "كريم", "كريمة", "كريم مرطب", "مرطب", "مرطبات"],
  sunscreen: ["sunscreen", "sunscreens", "sun screen", "sun cream", "sunblock", "sun protection", "crème solaire", "crèmes solaires", "écran solaire", "protection solaire", "solaire", "واقي الشمس", "واقي شمسي", "كريم الشمس", "صن سكرين"],
  toners: ["toner", "toners", "tonique", "toniques", "lotion tonique", "lotions toniques", "تونر"],
  exfoliants: ["exfoliant", "exfoliants", "exfoliator", "scrub", "scrubs", "gommage", "gommages", "peeling", "مقشر", "مقشرات", "تقشير"],
  masks: ["mask", "masks", "face mask", "masque", "masques", "ماسك", "قناع", "أقنعة"],
  "eye-care": ["eye cream", "eye creams", "eye care", "contour des yeux", "contour yeux", "crème contour des yeux", "crème yeux", "كريم العين", "كريم العينين", "كريم العيون", "العناية بالعينين"],
  treatments: ["spot treatment", "spot treatments", "soin ciblé", "soins ciblés"],
  "lip-care": ["lip balm", "lip balms", "lip care", "baume à lèvres", "baume lèvres", "soin des lèvres", "مرطب الشفاه", "بلسم الشفاه", "العناية بالشفاه"],
  "body-care": ["body lotion", "body cream", "body care", "hand cream", "lait corps", "lait pour le corps", "crème corps", "crème pour le corps", "crème mains", "crème pour les mains", "soin du corps", "لوشن الجسم", "كريم الجسم", "كريم اليدين", "العناية بالجسم"],
};

const CONCERNS: Record<string, string[]> = {
  acne: ["acne", "pimple", "pimples", "breakouts", "acné", "bouton", "boutons", "imperfections", "حب الشباب", "حبوب", "حبوب الوجه"],
  blackheads: ["blackhead", "blackheads", "point noir", "points noirs", "رؤوس سوداء"],
  excess_oil: ["oily", "oily skin", "excess oil", "shine", "peau grasse", "peaux grasses", "sébum", "excès de sébum", "بشرة دهنية", "دهنية"],
  dark_spots: ["dark spot", "dark spots", "hyperpigmentation", "tache", "taches", "taches brunes", "taches pigmentaires", "بقع", "بقع داكنة", "تصبغات"],
  uneven_tone: ["uneven tone", "uneven skin tone", "teint irrégulier", "توحيد اللون", "توحيد لون بشرة"],
  redness: ["redness", "red skin", "rougeur", "rougeurs", "احمرار"],
  dryness: ["dry", "dry skin", "dryness", "peau sèche", "peaux sèches", "sécheresse", "بشرة جافة", "جافة", "جفاف"],
  uneven_texture: ["uneven texture", "rough skin", "texture irrégulière"],
  large_pores: ["pores", "large pores", "pores dilatés", "مسام", "مسام واسعة"],
  dark_circles: ["dark circle", "dark circles", "under eye circles", "cerne", "cernes", "anti cernes", "هالات", "هالات سوداء", "الهالات السوداء"],
  puffiness: ["puffiness", "puffy eyes", "eye bags", "under eye bags", "poches", "poches sous les yeux", "yeux gonflés", "انتفاخ العينين", "انتفاخ تحت العينين", "انتفاخ"],
  fine_lines: ["fine line", "fine lines", "wrinkle", "wrinkles", "anti wrinkle", "anti aging", "anti ageing", "ride", "rides", "ridules", "anti rides", "anti âge", "خطوط دقيقة", "تجاعيد", "التجاعيد"],
  flaking: ["flaking", "flaky skin", "desquamation"],
  dullness: ["dull", "dull skin", "dullness", "teint terne", "بشرة باهتة"],
};

const INGREDIENTS: Record<string, string[]> = {
  niacinamide: ["niacinamide", "نياسيناميد"],
  "hyaluronic acid": ["hyaluronic acid", "hyaluronic", "acide hyaluronique", "حمض الهيالورونيك", "هيالورونيك"],
  retinol: ["retinol", "rétinol", "ريتينول"],
  "vitamin c": ["vitamin c", "vitamine c", "فيتامين c", "فيتامين سي"],
  "salicylic acid": ["salicylic acid", "acide salicylique", "حمض الساليسيليك"],
  "glycolic acid": ["glycolic acid", "acide glycolique", "حمض الجليكوليك"],
  "azelaic acid": ["azelaic acid", "acide azélaïque", "حمض الأزيليك"],
  "lactic acid": ["lactic acid", "acide lactique", "حمض اللاكتيك"],
  ceramide: ["ceramide", "ceramides", "céramide", "céramides", "سيراميد"],
  argan: ["argan", "argan oil", "huile d'argan", "أرغان", "زيت الأرغان"],
  "aloe vera": ["aloe vera", "ألوفيرا", "صبار"],
  panthenol: ["panthenol", "panthénol", "بانثينول"],
  centella: ["centella", "cica"],
};

/** How an ingredient list writes some of them: "vitamin c" is an ascorbic form, hyaluronic acid often its sodium salt. */
export const INCI_ROOTS: Readonly<Record<string, string>> = { "vitamin c": "ascorb", "hyaluronic acid": "hyaluron", "aloe vera": "aloe barbadensis" };

// Words that say nothing to filter by.
const FILLER = [
  ..."a an the for with and my me i want need looking good best cheap against skin face facial care product products under price mad dh".split(" "),
  ..."un une le la les l d de du des pour avec et mon ma mes je cherche veux bon bonne meilleur meilleure meilleurs pas cher contre anti peau peaux visage soin soins produit produits prix".split(" "),
  ..."ل في من على مع و ديال باش شي بغيت اريد ابحث عن ضد احسن افضل رخيص رخيصة وجه بشرة منتج منتجات عناية ثمن سعر".split(" "),
];

// "Without retinol", "sans parfum": the opposite of a filter, which only a real reading can tell.
const NEGATIONS = new Set(["without", "no", "not", "free", "sans", "بدون", "بلا", "دون"]);

const isArabic = (word: string) => /\p{Script=Arabic}/u.test(word);
// Arabic joins "the", "for", "with" and "and" to the word: الجافة, للوجه, بالريتينول.
const wordPattern = (word: string) => (isArabic(word) ? `(?:[وبلفك]?ال|لل|[وبل])?${word.replace(/^ال/, "")}` : word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const pattern = (phrase: string) => new RegExp(`(?<= )${fold(phrase).split(" ").map(wordPattern).join(" ")}(?= )`, "u");

type Entry = { kind: "category" | "concern" | "ingredient"; id: string; pattern: RegExp; length: number };
const entriesOf = (kind: Entry["kind"], table: Record<string, string[]>): Entry[] =>
  Object.entries(table).flatMap(([id, phrases]) => phrases.map((phrase) => ({ kind, id, pattern: pattern(phrase), length: fold(phrase).split(" ").length * 100 + phrase.length })));
// The longest first: "eye cream" before "cream", "crème solaire" before "crème".
const ENTRIES = [...entriesOf("category", CATEGORIES), ...entriesOf("concern", CONCERNS), ...entriesOf("ingredient", INGREDIENTS)].sort((a, b) => b.length - a.length);
const FILLERS = FILLER.map(pattern);

const N = "(\\d{1,5}(?:\\.\\d{1,2})?)";
const CURRENCY = "(?:mad|dhs?|dirhams?|درهم|دراهم|دهم)";
const UNIT = `(?: ?${CURRENCY})?`;
const price = (source: string) => new RegExp(`(?<= )${source}(?= )`, "u");
const RANGES = [
  price(`(?:between|entre|بين) ${N}${UNIT} (?:and|et|و) ?${N}${UNIT}`),
  price(`(?:from|de|من) ${N}${UNIT} (?:to|a|الى|ل) ?${N}${UNIT}`),
  price(`${N} (?:(?:to|a|الى) )?${N} ?${CURRENCY}`),
];
const MAXIMUM = price(`(?:under|below|less than|cheaper than|up to|max|maximum|moins de|moins cher que|sous|jusqu a|pas plus de|اقل من|تحت|حتى|لا يتجاوز) ${N}${UNIT}`);
const MINIMUM = price(`(?:over|above|more than|at least|from|plus de|a partir de|au moins|اكثر من|فوق) ${N}${UNIT}`);
const BARE = price(`${N} ?${CURRENCY}`);

/** Whether two words are the same but for one letter added, missing or changed. */
function oneApart(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < Math.min(a.length, b.length) && a[start] === b[start]) start++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  return Math.max(a.length, b.length) - start - end <= 1;
}

const squash = (value: string) => fold(value).replace(/ /g, "");

/** Takes a brand out of the words ("laroche posay", "la roche-posay"): the longest name, letter for letter, or one letter off. */
function takeBrand(text: string, brands: readonly string[], loose: boolean): { brand: string; text: string } | null {
  const words = text.trim().split(" ").filter(Boolean);
  for (let size = Math.min(4, words.length); size > 0; size--) {
    for (let at = 0; at + size <= words.length; at++) {
      const written = words.slice(at, at + size).join("");
      const brand = brands.find((name) => {
        const known = squash(name);
        return written === known || (loose && written.length >= 5 && known.length >= 5 && written[0] === known[0] && oneApart(written, known));
      });
      if (brand) return { brand, text: ` ${[...words.slice(0, at), ...words.slice(at + size)].join(" ")} ` };
    }
  }
  return null;
}

/** What a search says by its words, or null when they name nothing to filter by. */
export function readSearchWords(search: string, brands: readonly string[]): WordReading | null {
  let text = ` ${fold(search)} `;
  if (text.trim().split(" ").some((word) => NEGATIONS.has(word))) return null;
  const reading: WordReading = { category: null, concerns: [], ingredients: [], brand: null, minPrice: null, maxPrice: null, keywords: "" };
  const take = (expression: RegExp) => {
    const match = expression.exec(text);
    if (match) text = `${text.slice(0, match.index)}${text.slice(match.index + match[0].length)}`.replace(/ {2,}/g, " ");
    return match;
  };

  for (const range of RANGES) {
    const match = reading.maxPrice === null ? take(range) : null;
    if (match) [reading.minPrice, reading.maxPrice] = [Number(match[1]), Number(match[2])].sort((a, b) => a - b);
  }
  if (reading.maxPrice === null) {
    const max = take(MAXIMUM);
    const min = take(MINIMUM);
    if (min) reading.minPrice = Number(min[1]);
    // "Serum 200 dh": what they mean to spend.
    const spend = max ?? (min ? null : take(BARE));
    if (spend) reading.maxPrice = Number(spend[1]);
  }

  const named = takeBrand(text, brands, false);
  if (named) [reading.brand, text] = [named.brand, named.text];

  for (const entry of ENTRIES) {
    // One kind of product: a second one named stays a word.
    if (entry.kind === "category" && reading.category !== null && reading.category !== entry.id) continue;
    if (!take(entry.pattern)) continue;
    if (entry.kind === "category") reading.category = entry.id;
    const list = entry.kind === "concern" ? reading.concerns : entry.kind === "ingredient" ? reading.ingredients : null;
    if (list && !list.includes(entry.id)) list.push(entry.id);
  }
  for (const filler of FILLERS) while (take(filler));

  const typo = reading.brand ? null : takeBrand(text, brands, true);
  if (typo) [reading.brand, text] = [typo.brand, typo.text];

  reading.keywords = text.trim();
  const found = reading.category || reading.brand || reading.concerns.length > 0 || reading.ingredients.length > 0 || reading.minPrice !== null || reading.maxPrice !== null;
  return found ? reading : null;
}
