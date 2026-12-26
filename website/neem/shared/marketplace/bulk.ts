// Copied from src/shared/marketplace/bulk.ts by `npm run web:sync` in the app. Do not edit: change the app's file.
// A shop's price list brought in at once (PLAN.md 7.6, bulk upload): reading rows pasted from a
// spreadsheet or from a file, which column is which, and which catalog product each row is. A row
// is matched by itself only when it can't be another product; else the seller chooses. Pure.

import { madText, parseMadText, parseStockText, priceProblem, tidyVariantLabel } from "./listing.ts";

export const MAX_BULK_ROWS = 300;
/** Rows per request, for the catalog lookup and for saving. */
export const BULK_MATCH_BATCH = 50;
export const BULK_SAVE_BATCH = 50;

export const BULK_COLUMNS = ["brand", "name", "size", "price", "compareAtPrice", "stock"] as const;
export type BulkColumn = (typeof BULK_COLUMNS)[number];
/** Without these a list can't be read. */
export const BULK_REQUIRED: readonly BulkColumn[] = ["name", "price", "stock"];

/** What the columns are called, in the three languages. */
const HEADERS: Record<BulkColumn, string[]> = {
  brand: ["brand", "marque", "العلامة", "العلامة التجارية", "الماركة"],
  name: ["name", "product", "product name", "produit", "nom", "nom du produit", "designation", "article", "libelle", "المنتج", "اسم المنتج", "الاسم"],
  size: ["size", "taille", "contenance", "format", "volume", "الحجم", "السعة"],
  price: ["price", "prix", "prix de vente", "prix ttc", "pv", "tarif", "السعر", "الثمن", "سعر البيع"],
  compareAtPrice: ["was", "old price", "former price", "ancien prix", "prix barre", "السعر السابق", "السعر القديم", "الثمن القديم"],
  stock: ["stock", "in stock", "en stock", "quantity", "qty", "quantite", "qte", "المخزون", "الكمية"],
};

/** The example file's header, in the order of BULK_COLUMNS. */
export const EXAMPLE_COLUMNS = {
  en: ["Brand", "Product", "Size", "Price (MAD)", "Old price (MAD)", "Stock"],
  fr: ["Marque", "Produit", "Contenance", "Prix (MAD)", "Ancien prix (MAD)", "Stock"],
  ar: ["العلامة", "المنتج", "الحجم", "السعر (درهم)", "السعر السابق (درهم)", "المخزون"],
};

const plain = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f\u064B-\u0652\u0640]/g, "")
    .toLowerCase();
const headerWord = (cell: string) =>
  plain(cell)
    .replace(/\(.*?\)/g, " ")
    .replace(/\b(mad|dhs?)\b|درهم/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
const HEADER_OF = new Map(BULK_COLUMNS.flatMap((column) => HEADERS[column].map((word) => [headerWord(word), column] as const)));

/** Rows and cells of text copied from a spreadsheet (tabs) or a CSV file (";" or ","; quotes as Excel writes them). */
export function parseTable(text: string): string[][] {
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const first = source.split("\n").find((line) => line.trim() !== "") ?? "";
  const count = (mark: string) => first.split(mark).length - 1;
  const mark = count("\t") > 0 ? "\t" : count(";") >= count(",") ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell.trim());
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (row.some((value) => value !== "")) rows.push(row);
    row = [];
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (quoted) {
      if (char !== '"') cell += char;
      else if (source[i + 1] === '"') cell += source[++i];
      else quoted = false;
    } else if (char === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (char === mark) endCell();
    else if (char === "\n") endRow();
    else cell += char;
  }
  endRow();
  return rows;
}

/** Which place each column has. */
export type BulkMapping = Partial<Record<BulkColumn, number>>;

/** The header among the first rows, when there is one, and the columns it names. */
export function findColumns(table: readonly string[][]): { header: number | null; mapping: BulkMapping } {
  for (let index = 0; index < Math.min(5, table.length); index++) {
    const mapping: BulkMapping = {};
    table[index]!.forEach((cell, place) => {
      const column = HEADER_OF.get(headerWord(cell));
      if (column && mapping[column] === undefined) mapping[column] = place;
    });
    if (Object.keys(mapping).length >= 2) return { header: index, mapping };
  }
  return { header: null, mapping: {} };
}

export const mappingReady = (mapping: BulkMapping) => BULK_REQUIRED.every((column) => mapping[column] !== undefined);

/** A row as the seller wrote it; amounts stay text until they are checked. */
export type BulkRow = { row: number; brand: string; name: string; size: string; price: string; compareAtPrice: string; stock: string };

const latinDigits = (text: string) => text.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x660)).replace(/٫/g, ",").replace(/٬/g, "");

/**
 * "1.250,50 DH", "1,250.50" → "1250,50". With both signs, the last one is the decimal's. One sign
 * before three digits ("1,250") could be either: it stays as written, and the check refuses it.
 */
export function tidyAmount(text: string): string {
  let value = latinDigits(text).replace(/(mad|dhs?|درهم)\.?/gi, "").replace(/[\s\u00A0\u202F]/g, "");
  const [dot, comma] = [value.lastIndexOf("."), value.lastIndexOf(",")];
  if (dot >= 0 && comma >= 0) value = value.replaceAll(dot > comma ? "," : ".", "");
  return value.replace(".", ",").replace(/,0+$/, (zeros) => (zeros.length <= 3 ? "" : zeros));
}

export const tidyCount = (text: string) => latinDigits(text).replace(/[\s\u00A0\u202F]/g, "").replace(/[.,]0{1,2}$/, "");

/** The rows under the header that name a product; `row` is the line in the seller's own list. */
export function readRows(table: readonly string[][], header: number | null, mapping: BulkMapping): BulkRow[] {
  const cell = (row: readonly string[], column: BulkColumn) => (mapping[column] === undefined ? "" : (row[mapping[column]!] ?? "")).replace(/\s+/g, " ").trim();
  return table
    .map((row, index) => ({
      row: index + 1,
      brand: cell(row, "brand").slice(0, 80),
      name: cell(row, "name").slice(0, 160),
      size: tidyVariantLabel(latinDigits(cell(row, "size"))).slice(0, 40),
      price: tidyAmount(cell(row, "price")).slice(0, 12),
      compareAtPrice: tidyAmount(cell(row, "compareAtPrice")).slice(0, 12),
      stock: tidyCount(cell(row, "stock")).slice(0, 8),
    }))
    .slice(header === null ? 0 : header + 1)
    // Without a header Neem knows, a first line with no figure for its price is one it doesn't know.
    .filter((row) => row.name !== "" && !(header === null && row.row === 1 && !/\d/.test(row.price)));
}

/** Price, former price and stock as numbers; a blank stock is a mistake here, not zero. */
export const readAmounts = (row: Pick<BulkRow, "price" | "compareAtPrice" | "stock">) => ({
  price: parseMadText(row.price) ?? Number.NaN,
  compareAtPrice: parseMadText(row.compareAtPrice),
  stock: row.stock.trim() === "" ? Number.NaN : parseStockText(row.stock),
});

// ─── Which product a row is ─────────────────────────────────────────────────────────────────────

const SIZE = /(\d+(?:[.,]\d+)?)\s*(ml|g|kg|l|oz|pcs)\b/gi;
const words = (text: string) =>
  new Set(
    plain(text)
      .replace(SIZE, " ")
      .replace(/(\d)[.,](\d)/g, "$1_$2")
      .split(/[^\p{L}\p{N}_%+]+/u)
      .filter((word) => word !== ""),
  );
const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) => a.size === b.size && [...a].every((word) => b.has(word));

/**
 * True when the row can only be this product: the same words, brand included, in any order and
 * whatever the accents and the size. A missing brand or one different word leaves it to the seller.
 */
export function isSameProduct(row: Pick<BulkRow, "brand" | "name">, product: { brand: string; name: string }): boolean {
  return same(words(`${row.brand} ${row.name}`), words(`${product.brand} ${product.name}`));
}

/** The one candidate the row surely is, or null (none, or several). */
export function sureMatch<P extends { brand: string; name: string }>(row: Pick<BulkRow, "brand" | "name">, candidates: readonly P[]): P | null {
  const found = candidates.filter((candidate) => isSameProduct(row, candidate));
  return found.length === 1 ? found[0]! : null;
}

/**
 * The product's size a row is about: the one it names (in its own column, or in the name), or the
 * only one there is when it names none. Null leaves it to the seller.
 */
export function matchSize<V extends { label: string }>(row: Pick<BulkRow, "name" | "size">, variants: readonly V[]): V | null {
  const key = (label: string) => tidyVariantLabel(label).toLowerCase().replace(/\s/g, "");
  const named = row.size || (row.name.match(SIZE)?.length === 1 ? row.name.match(SIZE)![0]! : "");
  if (named === "") return variants.length === 1 ? variants[0]! : null;
  return variants.find((variant) => key(variant.label) === key(named)) ?? null;
}

// ─── What the API answers and takes ─────────────────────────────────────────────────────────────

export type BulkCandidate = {
  slug: string;
  name: string;
  brand: string;
  imagePath: string | null;
  icon: string | null;
  variants: { id: string; label: string }[];
  /** The shop already sells it: what each size is at now (`active`: on sale). */
  offer: { status: "live" | "paused" | "hidden"; lines: { variantId: string; price: number; compareAtPrice: number | null; stock: number; reserved: number; active: boolean }[] } | null;
};
/** `POST /api/my-shop/bulk/match` `{ rows: [{ brand, name }] }`: the closest products of each row, in the same order. */
export type BulkMatches = { matches: BulkCandidate[][] };

export type BulkLine = { slug: string; variantId: string; price: number; compareAtPrice: number | null; stock: number };
/** `POST /api/my-shop/bulk` `{ lines }`: each line is saved, or refused with why, in the same order. */
export type BulkSaved = { results: ("saved" | "hidden" | "not_found")[] };

// ─── A row while it is checked ─────────────────────────────────────────────────────────────────

export type BulkItem = BulkRow & {
  options: BulkCandidate[];
  slug: string | null;
  variantId: string | null;
  /** The seller said it is none of the options. */
  none: boolean;
  /** Left out by the seller. */
  skip: boolean;
  result: "sending" | "saved" | "failed" | "hidden" | "not_found" | null;
};

/** A row with its product and size when they are sure. Without a former price in the list, the one it has stays while it still makes sense. */
export function startItem(row: BulkRow, options: BulkCandidate[], listHasFormerPrice: boolean): BulkItem {
  const product = sureMatch(row, options);
  const item: BulkItem = { ...row, options, slug: product?.slug ?? null, variantId: product ? (matchSize(row, product.variants)?.id ?? null) : null, none: false, skip: false, result: null };
  return listHasFormerPrice ? item : keepFormerPrice(item);
}

export function keepFormerPrice(item: BulkItem): BulkItem {
  const was = currentLine(item)?.compareAtPrice ?? null;
  return item.compareAtPrice === "" && was !== null && was > readAmounts(item).price ? { ...item, compareAtPrice: madText(was) } : item;
}

export const itemProduct = (item: BulkItem) => item.options.find((option) => option.slug === item.slug) ?? null;
/** What the shop has for the row's size today. */
export const currentLine = (item: BulkItem) => itemProduct(item)?.offer?.lines.find((line) => line.variantId === item.variantId) ?? null;

/** What a row waits for, or what saving it does. */
export type BulkState = "missing" | "choose" | "hidden" | "size" | "price" | "compare" | "stock" | "twice" | "new" | "change" | "same";
export const isReady = (state: BulkState) => state === "new" || state === "change";

/** Each row's state; of two rows for one size, the later one is refused. */
export function itemStates(items: readonly BulkItem[]): BulkState[] {
  const taken = new Set<string>();
  return items.map((item) => {
    const product = itemProduct(item);
    if (!product) return item.none || item.options.length === 0 ? "missing" : "choose";
    if (product.offer?.status === "hidden") return "hidden";
    if (!item.variantId) return "size";
    const amounts = readAmounts(item);
    const problem = priceProblem(amounts);
    if (problem) return problem;
    if (!item.skip) {
      if (taken.has(item.variantId)) return "twice";
      taken.add(item.variantId);
    }
    const now = currentLine(item);
    if (!now?.active) return "new";
    return now.price === amounts.price && now.compareAtPrice === amounts.compareAtPrice && now.stock === Math.max(amounts.stock, now.reserved) ? "same" : "change";
  });
}

/** What is sent for a row that is ready. */
export const itemLine = (item: BulkItem): BulkLine => ({ slug: item.slug!, variantId: item.variantId!, ...readAmounts(item) });
