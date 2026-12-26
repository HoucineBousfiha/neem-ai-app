// Server-only. The look of Neem's emails: colours (light and dark), the page around the text, its
// paragraphs, its one button and the logo, in the reader's language. No imports, so Node's test runner can load it.

export type EmailLanguage = "en" | "fr" | "ar";

export const PALETTE = {
  canvas: "#F7F2E8",
  card: "#FCF9F2",
  rim: "#E7DFCF",
  heading: "#0B3A24",
  ink: "#1F2937",
  muted: "#475569",
  brand: "#1F6B40",
  onBrand: "#F7F2E8",
  note: "#EEF3EA",
};

const DARK = {
  canvas: "#0B110E",
  card: "#18221D",
  rim: "#26322B",
  heading: "#F1ECE0",
  ink: "#F5F3EC",
  muted: "#A7B0AA",
  mark: "#8FB898",
  note: "#1E2B24",
};

export const escape = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);

const IMAGES = process.env.IMAGEKIT_URL_ENDPOINT || process.env.EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT;
const LOGOS = { neem: { file: "neem-symbol-light-v2.png", name: "Neem" }, plus: { file: "neem-plus-symbol-light-v2.png", name: "Neem Plus" } };

/** The Neem or Neem Plus mark on a white tile, so it reads in dark mail apps too; its name when images aren't set up. */
export function logoTile(which: keyof typeof LOGOS) {
  const { file, name } = LOGOS[which];
  if (!IMAGES) return `<span class="heading" dir="ltr" style="font-size:22px;color:${PALETTE.heading}">${name}</span>`;
  // At twice its shown size.
  const src = `${IMAGES}/neem/brand/${file}?tr=w-88,h-88,cm-pad_resize,bg-FFFFFF:w-112,h-112,cm-pad_resize,bg-FFFFFF`;
  return `<img src="${escape(src)}" width="56" height="56" alt="${name}" style="display:block;width:56px;height:56px;border:0;border-radius:14px">`;
}

/** Sides, fonts and pieces for the language (Arabic runs right to left, in its own fonts). */
export function emailStyles(language: EmailLanguage) {
  const rtl = language === "ar";
  const start = rtl ? "right" : "left";
  const end = rtl ? "left" : "right";
  const font = rtl
    ? "'Segoe UI', Tahoma, 'Geeza Pro', Arial, sans-serif"
    : "Inter, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
  const display = rtl ? font : "'Playfair Display', Georgia, 'Times New Roman', serif";
  const p = (content: string, tone: "ink" | "muted" = "ink", style = "") =>
    `<p class="${tone}" style="margin:0 0 16px;font-size:16px;line-height:1.6;color:${PALETTE[tone]};${style}">${content}</p>`;
  const button = ({ label, url }: { label: string; url: string }) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="border-radius:999px;background:${PALETTE.brand}"><a href="${escape(url)}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:600;color:${PALETTE.onBrand};text-decoration:none">${escape(label)}</a></td></tr></table>`;
  return { start, end, font, display, p, button };
}

/** The whole email around its card. `header`: the logo's HTML. `card`: the text's HTML, under the subject. */
export function emailPage({ language, subject, preview, header, card, help, footer }: { language: EmailLanguage; subject: string; preview: string; header: string; card: string; help: string; footer: string }) {
  const { start, font, display } = emailStyles(language);
  return `<!doctype html>
<html lang="${language}" dir="${language === "ar" ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=Playfair+Display:wght@500&display=swap" rel="stylesheet">
<style>
@media (prefers-color-scheme: dark) {
  .bg { background: ${DARK.canvas} !important; }
  .card { background: ${DARK.card} !important; border-color: ${DARK.rim} !important; }
  .heading { color: ${DARK.heading} !important; }
  .ink { color: ${DARK.ink} !important; }
  .muted { color: ${DARK.muted} !important; }
  .mark { color: ${DARK.mark} !important; }
  .rule { border-color: ${DARK.rim} !important; }
  .note { background: ${DARK.note} !important; color: ${DARK.ink} !important; }
  .link { color: ${DARK.mark} !important; }
}
</style>
</head>
<body class="bg" style="margin:0;padding:0;background:${PALETTE.canvas};font-family:${font}">
<div style="display:none;max-height:0;overflow:hidden">${escape(preview)}</div>
<table role="presentation" class="bg" width="100%" cellpadding="0" cellspacing="0" style="background:${PALETTE.canvas}">
<tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 8px 24px;text-align:${start}">${header}</td></tr>
<tr><td class="card" style="background:${PALETTE.card};border:1px solid ${PALETTE.rim};border-radius:24px;padding:36px 28px;text-align:${start}">
<h1 class="heading" style="margin:0 0 20px;font-family:${display};font-weight:500;font-size:24px;line-height:1.3;color:${PALETTE.heading}">${escape(subject)}</h1>
${card}
</td></tr>
<tr><td style="padding:24px 8px 0;text-align:${start}">
<p class="muted" style="margin:0 0 8px;font-size:13px;line-height:1.6;color:${PALETTE.muted}">${escape(help)}</p>
<p class="muted" style="margin:0;font-size:12px;line-height:1.6;color:${PALETTE.muted}">${escape(footer)}</p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}
