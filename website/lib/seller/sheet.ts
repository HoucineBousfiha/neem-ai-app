// Reading a seller's price list in the browser: an Excel workbook's first sheet, or a CSV as Excel
// saves it, and writing the example workbook. The file never leaves the computer.

import type { Locale } from "@/lib/i18n";
import { EXAMPLE_COLUMNS, parseTable } from "@/neem/shared/marketplace/bulk";
import { zip } from "@/neem/shared/zip";

const MAX_FILE = 5 * 1024 * 1024;
/** Unpacked: a price list is far smaller. */
const MAX_PART = 40 * 1024 * 1024;
const MAX_COLUMNS = 60;

/** The file's rows. Throws when it isn't a list this can read. */
export async function readSheet(file: File, locale: Locale): Promise<string[][]> {
  if (file.size === 0 || file.size > MAX_FILE) throw new Error("size");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return readWorkbook(bytes);
  // The old .xls, a PDF, a photo.
  const text = decode(bytes, locale);
  if (text.includes("\u0000") || text.startsWith("%PDF") || bytes[0] === 0xd0) throw new Error("format");
  return parseTable(text);
}

function decode(bytes: Uint8Array, locale: Locale) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // Excel's plain CSV on Windows.
    return new TextDecoder(locale === "ar" ? "windows-1256" : "windows-1252").decode(bytes);
  }
}

async function readWorkbook(bytes: Uint8Array): Promise<string[][]> {
  const parts = openZip(bytes);
  const xml = async (name: string) => {
    const part = parts.get(name);
    return part ? new DOMParser().parseFromString(new TextDecoder().decode(await part()), "application/xml") : null;
  };
  const all = (node: Document | Element, name: string) => [...node.getElementsByTagNameNS("*", name)];
  const [book, links] = await Promise.all([xml("xl/workbook.xml"), xml("xl/_rels/workbook.xml.rels")]);
  if (!book || !links) throw new Error("format");
  const first = all(book, "sheet").find((sheet) => (sheet.getAttribute("state") ?? "visible") === "visible");
  const id = first && [...first.attributes].find((attribute) => attribute.localName === "id")?.value;
  const target = all(links, "Relationship").find((link) => link.getAttribute("Id") === id)?.getAttribute("Target");
  if (!target) throw new Error("format");
  const [sheet, shared] = await Promise.all([xml(target.startsWith("/") ? target.slice(1) : `xl/${target}`), xml("xl/sharedStrings.xml")]);
  if (!sheet) throw new Error("format");
  // A text cut in styled runs is one text; a phonetic guide isn't part of it.
  const textOf = (node: Element) =>
    all(node, "t")
      .filter((t) => t.parentElement?.localName !== "rPh")
      .map((t) => t.textContent ?? "")
      .join("");
  const strings = shared ? all(shared, "si").map(textOf) : [];
  const rows: string[][] = [];
  for (const row of all(sheet, "row")) {
    const cells: string[] = [];
    for (const cell of all(row, "c")) {
      const place = columnOf(cell.getAttribute("r")) ?? cells.length;
      if (place >= MAX_COLUMNS) continue;
      const type = cell.getAttribute("t");
      const value = all(cell, "v")[0]?.textContent ?? "";
      while (cells.length < place) cells.push("");
      cells[place] = (type === "s" ? (strings[Number(value)] ?? "") : type === "inlineStr" ? textOf(cell) : type === "str" ? value : type === "e" || type === "b" ? "" : figure(value)).trim();
    }
    if (cells.some((cell) => cell !== "")) rows.push(cells);
  }
  return rows;
}

/** 129.90000000000001 is 129.9. */
const figure = (value: string) => (value !== "" && Number.isFinite(Number(value)) ? String(Math.round(Number(value) * 1000) / 1000) : value);

/** "AB12" is the 28th column, counted from 0. */
function columnOf(place: string | null) {
  const letters = place?.match(/^[A-Z]{1,3}/)?.[0];
  return letters ? [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1 : null;
}

/** The files in a zip, unpacked when asked for. */
function openZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("format");
  const parts = new Map<string, () => Promise<Uint8Array>>();
  let at = view.getUint32(end + 16, true);
  for (let count = view.getUint16(end + 10, true); count > 0 && view.getUint32(at, true) === 0x02014b50; count--) {
    const method = view.getUint16(at + 10, true);
    const [packed, size] = [view.getUint32(at + 20, true), view.getUint32(at + 24, true)];
    const [name, extra, comment] = [view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true)];
    const start = view.getUint32(at + 42, true);
    parts.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)), async () => {
      if (size > MAX_PART) throw new Error("size");
      const from = start + 30 + view.getUint16(start + 26, true) + view.getUint16(start + 28, true);
      const data = bytes.slice(from, from + packed);
      if (method === 0) return data;
      if (method !== 8) throw new Error("format");
      return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    });
    at += 46 + name + extra + comment;
  }
  return parts;
}

const escapeXml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");

/** A workbook with the columns Neem reads and one line to replace. */
export function exampleWorkbook(locale: Locale, product: string): Blob {
  const text = (value: string) => `<c t="inlineStr"><is><t>${escapeXml(value)}</t></is></c>`;
  const file = (name: string, xml: string) => ({ name, bytes: new TextEncoder().encode(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${xml}`) });
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const links = "http://schemas.openxmlformats.org/package/2006/relationships";
  const kind = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const pieces = zip(
    [
      file(
        "[Content_Types].xml",
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${kind}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${kind}.worksheet+xml"/></Types>`,
      ),
      file("_rels/.rels", `<Relationships xmlns="${links}"><Relationship Id="rId1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
      file("xl/workbook.xml", `<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="Neem" sheetId="1" r:id="rId1"/></sheets></workbook>`),
      file("xl/_rels/workbook.xml.rels", `<Relationships xmlns="${links}"><Relationship Id="rId1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
      file(
        "xl/worksheets/sheet1.xml",
        `<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"${locale === "ar" ? ' rightToLeft="1"' : ""}/></sheetViews><cols><col min="1" max="1" width="20" customWidth="1"/><col min="2" max="2" width="44" customWidth="1"/><col min="3" max="6" width="18" customWidth="1"/></cols><sheetData><row>${EXAMPLE_COLUMNS[locale].map(text).join("")}</row><row>${text("Neem")}${text(product)}${text("50 ml")}<c><v>149</v></c><c><v>179</v></c><c><v>10</v></c></row></sheetData></worksheet>`,
      ),
    ],
    new Date(),
  );
  return new Blob(pieces as BlobPart[], { type: `${kind}.sheet` });
}
