// The Skincare Report as a printable HTML document (expo-print renders it into a PDF on the phone).
// Pure: strings, dates and images come in through `Env`, so nothing here touches the app. Every
// value from the user's records is escaped; images arrive as data URIs (iOS can't print others).
import type { ReportContent, ReportProduct, JourneyEvent } from "./select.ts";
import type { ReportConcern, ReportRoutine, ReportSimulation } from "./types.ts";

type Translate = (key: string, options?: Record<string, unknown>) => string;

export type Env = {
  t: Translate;
  /** "rtl" for Arabic. */
  dir: "ltr" | "rtl";
  lang: string;
  /** "20 Oct 2026", in the report's language. */
  date: (iso: string | Date) => string;
  /** The same for a local calendar day ("2026-10-20"). */
  day: (key: string) => string;
  /** A reminder time, e.g. "8:00 AM". */
  time: (minutes: number) => string;
  /** The image's data URI, or undefined when it couldn't be downloaded (a placeholder shows). */
  image: (url: string | null) => string | undefined;
  /** A @font-face rule for Playfair Display (empty: the serif fallback is used). */
  fontFace: string;
  /** Android: page margins come from CSS (its print view runs no script, so it gets no sheets). */
  pageMargin: string | null;
  /**
   * The paper in points: each sheet is one page of this size. `zoom` scales the sheets to the print
   * layout: WebKit (iOS) lays a printed page out 1.25 times wider than the paper, then shrinks it to
   * fit, so a sheet drawn at 1.25 fills the page exactly.
   */
  page: { width: number; height: number; zoom: number };
};

/** White space around each sheet's content, in px. */
export const SHEET_MARGIN = 40;

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => ESCAPES[c]);

// Brand colors (the light palette in src/theme/colors.ts): a printed page is always light.
const CSS = `
:root {
  --forest: #0B3A24; --brand: #1F6B40; --mark: #1C683E; --sage: #A7C4A0; --cream: #F7F2E8;
  --glow: #FCF8EF; --ink: #1F2937; --muted: #475569; --line: #E4DECF; --studio: #EFE9DE;
  --studio-deep: #DDD3C2; --honey: #8E6E26;
}
* { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
html, body { margin: 0; padding: 0; background: #FFFFFF; }
/* Sheets: the script below lays the report out page by page, each page a sheet of the paper's size
   with one large, very faint Neem symbol in its middle, behind the content (cards and photos cover
   it, the white space shows it). Without the script, the report flows as plain pages instead. */
.sheet { position: relative; overflow: hidden; break-after: page; page-break-after: always; }
.sheet:last-child { break-after: auto; page-break-after: auto; }
.sheet.grow { overflow: visible; }
.sheet-body { position: relative; z-index: 1; display: flow-root; }
.sheet-body > :first-child { margin-top: 0 !important; }
.watermark { position: absolute; top: 50%; left: 50%; width: 420px; height: 420px; margin: -210px 0 0 -210px;
  opacity: 0.045; z-index: 0; pointer-events: none; }
body { font-family: -apple-system, "SF Pro Text", Roboto, "Noto Sans", "Noto Naskh Arabic", "Geeza Pro", sans-serif;
  color: var(--ink); font-size: 10px; line-height: 1.5; text-align: start; }
.display { font-family: "Playfair Display", Georgia, "Times New Roman", serif; color: var(--forest); font-weight: 600; }
h1 { font-size: 30px; line-height: 1.15; margin: 0; }
h2 { font-size: 19px; line-height: 1.25; margin: 0 0 4px; break-after: avoid; page-break-after: avoid; }
h3 { font-size: 13px; line-height: 1.3; margin: 0; }
p { margin: 0; }
.muted { color: var(--muted); }
.small { font-size: 8.5px; line-height: 1.45; }
.section { margin-top: 26px; }
.page { break-before: page; page-break-before: always; }
.intro { color: var(--muted); margin-bottom: 12px; max-width: 470px; }
.keep { break-inside: avoid; page-break-inside: avoid; }
.card { background: var(--glow); border: 0.75px solid var(--line); border-radius: 14px; padding: 12px 14px; margin-bottom: 10px; }
.row { display: flex; gap: 12px; align-items: flex-start; }
.grow { flex: 1; min-width: 0; }
.wrap { overflow-wrap: anywhere; word-break: break-word; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
.chip { border: 0.75px solid var(--sage); border-radius: 999px; padding: 1px 7px; font-size: 8.5px; color: var(--forest); background: #FFFFFF; }
.chip.solid { background: var(--brand); border-color: var(--brand); color: var(--cream); }
.chip.quiet { border-color: var(--line); color: var(--muted); }
.label { font-size: 8px; letter-spacing: 0.6px; text-transform: uppercase; color: var(--mark); font-weight: 600; margin-top: 8px; margin-bottom: 2px; }
.rule { height: 0.75px; background: var(--line); margin: 14px 0; }
.thumb { width: 60px; height: 60px; border-radius: 12px; object-fit: cover; background: var(--studio); flex: none; }
.placeholder { width: 60px; height: 60px; border-radius: 12px; flex: none; background: linear-gradient(180deg, var(--studio), var(--studio-deep)); }
.cover { padding: 4px 0 0; }
/* The app's horizontal lockup (src/components/brand/brand-lockup.tsx): symbol, "Neem" wordmark and the
   tagline under it, in the logo's forest and leaf greens. It never mirrors; in RTL it sits at the start. */
.lockup-row { text-align: start; }
.brand { display: inline-flex; align-items: center; gap: 12px; direction: ltr; }
.brand-text { text-align: left; }
.brand-name { display: block; font-family: "Playfair Display", Georgia, "Times New Roman", serif; font-weight: 600;
  font-size: 33px; line-height: 36px; color: #1F4A33; }
.brand-tagline { display: block; font-weight: 500; font-size: 10px; line-height: 13px; color: #3D6B47;
  text-transform: uppercase; letter-spacing: 2px; }
/* Letter spacing breaks the joins between Arabic letters. */
[dir="rtl"] .brand-tagline { letter-spacing: 0; }
.meta { margin-top: 10px; color: var(--muted); }
.meta div { margin-top: 1px; }
.notice { border-radius: 12px; padding: 9px 12px; background: #F1F5EE; border: 0.75px solid var(--sage); color: var(--forest); margin-top: 10px; }
.stats { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.stat { width: calc(25% - 6px); background: var(--glow); border: 0.75px solid var(--line); border-radius: 12px; padding: 9px 10px; }
.stat b { display: block; font-family: "Playfair Display", Georgia, serif; font-size: 20px; color: var(--forest); font-weight: 600; line-height: 1.1; }
.stat span { font-size: 8.5px; color: var(--muted); }
table { width: 100%; border-collapse: collapse; }
th { text-align: start; font-size: 8px; letter-spacing: 0.5px; text-transform: uppercase; color: var(--mark); padding: 4px 6px; border-bottom: 0.75px solid var(--sage); }
td { padding: 5px 6px; border-bottom: 0.75px solid var(--line); vertical-align: top; }
tr { break-inside: avoid; page-break-inside: avoid; }
.face { width: 92px; height: 110px; border-radius: 14px; object-fit: cover; flex: none; background: linear-gradient(180deg, var(--studio), var(--studio-deep)); }
.quote { border-inline-start: 2px solid var(--sage); padding-inline-start: 8px; color: var(--ink); font-style: italic; margin-top: 2px; }
.slot { margin-bottom: 8px; }
.frames { display: flex; gap: 6px; margin-top: 10px; }
.frame { flex: 1; text-align: center; }
.frame img, .frame .empty { width: 100%; aspect-ratio: 1024 / 1229; border-radius: 10px; object-fit: cover; display: block;
  background: linear-gradient(180deg, var(--studio), var(--studio-deep)); }
.frame .empty { display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: 8px; padding: 6px; }
.frame .day { margin-top: 3px; font-weight: 600; color: var(--forest); font-size: 9px; }
.badge { display: inline-block; border-radius: 999px; padding: 1px 6px; font-size: 7.5px; letter-spacing: 0.4px; text-transform: uppercase;
  background: #FBF3E2; color: var(--honey); border: 0.75px solid #E3C98A; }
.timeline td.date { white-space: nowrap; color: var(--muted); width: 96px; }
.ingredients { color: var(--muted); font-size: 8px; line-height: 1.45; }
.footer { margin-top: 28px; padding-top: 10px; border-top: 0.75px solid var(--line); color: var(--muted); font-size: 8px; }
`;

// The Neem symbol (src/components/brand/neem-mark.tsx), light version, leaf gap and vein cut out.
// `id` keeps each copy's masks apart (the brand mark and the page watermark share one document).
const logo = (size: number, id: string) => `<svg width="${size}" height="${size}" viewBox="16 17 86 86" aria-hidden="true">
<defs>
<mask id="${id}-gap" maskUnits="userSpaceOnUse" x="-20" y="-20" width="160" height="160"><rect x="-20" y="-20" width="160" height="160" fill="#fff"/>
<path d="M44 85C33 64 48 43 80 35C79 62 65 79 44 85Z" fill="#000" stroke="#000" stroke-width="6" stroke-linejoin="round"/></mask>
<mask id="${id}-vein" maskUnits="userSpaceOnUse" x="-20" y="-20" width="160" height="160"><rect x="-20" y="-20" width="160" height="160" fill="#fff"/>
<path d="M47.5 80C51.5 63 60 51 73 41.5" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round"/></mask>
</defs>
<g mask="url(#${id}-gap)">
<path transform="translate(73 71) rotate(-42) scale(1.08)" d="M-17-13C-8-13-6-7.5 0-7.5C6-7.5 8-13 17-13A13 13 0 0 1 17 13C8 13 6 7.5 0 7.5C-6 7.5-8 13-17 13A13 13 0 0 1-17-13Z" fill="#A9C29A"/>
<path transform="translate(47 49) rotate(-42) scale(1.08)" d="M-17-13C-8-13-6-7.5 0-7.5C6-7.5 8-13 17-13A13 13 0 0 1 17 13C8 13 6 7.5 0 7.5C-6 7.5-8 13-17 13A13 13 0 0 1-17-13Z" fill="#1F4A33"/>
</g>
<g mask="url(#${id}-vein)"><path d="M44 85C33 64 48 43 80 35C79 62 65 79 44 85Z" fill="#3D6B47"/></g>
</svg>`;

/**
 * The same symbol for the cover, drawn without masks: on the white page, the gap around the leaf and
 * its vein are white strokes. WebKit stops applying an SVG's masks once the paginator moves it into its
 * sheet; the watermark keeps masks because each sheet makes its own copy.
 */
const coverMark = (size: number) => `<svg width="${size}" height="${size}" viewBox="16 17 86 86" aria-hidden="true">
<path transform="translate(73 71) rotate(-42) scale(1.08)" d="M-17-13C-8-13-6-7.5 0-7.5C6-7.5 8-13 17-13A13 13 0 0 1 17 13C8 13 6 7.5 0 7.5C-6 7.5-8 13-17 13A13 13 0 0 1-17-13Z" fill="#A9C29A"/>
<path transform="translate(47 49) rotate(-42) scale(1.08)" d="M-17-13C-8-13-6-7.5 0-7.5C6-7.5 8-13 17-13A13 13 0 0 1 17 13C8 13 6 7.5 0 7.5C-6 7.5-8 13-17 13A13 13 0 0 1-17-13Z" fill="#1F4A33"/>
<path d="M44 85C33 64 48 43 80 35C79 62 65 79 44 85Z" fill="#FFFFFF" stroke="#FFFFFF" stroke-width="6" stroke-linejoin="round"/>
<path d="M44 85C33 64 48 43 80 35C79 62 65 79 44 85Z" fill="#3D6B47"/>
<path d="M47.5 80C51.5 63 60 51 73 41.5" fill="none" stroke="#FFFFFF" stroke-width="1.8" stroke-linecap="round"/>
</svg>`;

const P = "skincareReport.pdf";

function img(env: Env, url: string | null, cls: string, alt = "", style = "") {
  const src = env.image(url);
  const css = style ? ` style="${style}"` : "";
  return src
    ? `<img class="${cls}"${css} src="${src}" alt="${escapeHtml(alt)}"/>`
    : `<div class="${cls === "thumb" ? "placeholder" : cls}"${css}></div>`;
}

const concernName = (env: Env, c: string) => env.t(`skinConcerns.${c}`);
const severityName = (env: Env, s: string) => env.t(`skinProfile.severity.${s}`);
/** Items of a list, with the language's comma (Arabic uses "،"). */
const list = (env: Env, items: string[]) => items.join(env.dir === "rtl" ? "، " : ", ");
const areaNames = (env: Env, areas: string[]) => list(env, areas.map((a) => env.t(`${P}.areas.${a}`)));
const categoryName = (env: Env, category: string | null) => (category ? env.t(`productCategories.${category}`, { defaultValue: category }) : null);
const productName = (env: Env, p: { name: string | null; brand: string | null }) => p.name ?? p.brand ?? env.t(`${P}.unnamedProduct`);

function concernsTable(env: Env, concerns: ReportConcern[]) {
  if (concerns.length === 0) return "";
  const rows = concerns
    .map(
      (c) =>
        `<tr><td>${escapeHtml(concernName(env, c.concern))}</td><td>${escapeHtml(severityName(env, c.severity))}</td><td class="muted">${escapeHtml(areaNames(env, c.areas))}</td></tr>`,
    )
    .join("");
  return `<table><thead><tr><th>${escapeHtml(env.t(`${P}.concern`))}</th><th>${escapeHtml(env.t(`${P}.visibility`))}</th><th>${escapeHtml(env.t(`${P}.areasHeader`))}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function cover(content: ReportContent, env: Env) {
  const { t } = env;
  const { data, range, stats } = content;
  const title = content.kind === "complete" ? t(`${P}.titleComplete`) : t(`${P}.titlePeriod`);
  const meta = [
    data.account.firstName ? t(`${P}.preparedFor`, { name: data.account.firstName }) : null,
    t(`${P}.generatedOn`, { date: env.date(content.generatedAt) }),
    range
      ? t(`${P}.periodLine`, { from: env.day(range.fromKey), to: env.day(range.toKey) })
      : stats.since
        ? t(`${P}.sinceLine`, { date: env.date(stats.since) })
        : null,
  ].filter(Boolean);

  const tiles: [string, number][] =
    content.kind === "complete"
      ? [
          ["products", stats.productsScanned],
          ["simulations", stats.simulationsSaved],
          ["routinesActive", stats.routinesActive],
          ["steps", stats.stepsCheckedOff],
        ]
      : [
          ["scans", stats.scans],
          ["simulations", stats.simulationsSaved],
          ["routinesStarted", stats.routinesStarted],
          ["steps", stats.stepsCheckedOff],
        ];

  return `<div class="cover">
  <div class="lockup-row"><div class="brand">${coverMark(48)}<div class="brand-text"><span class="brand-name">Neem</span><span class="brand-tagline">${escapeHtml(t("welcome.tagline"))}</span></div></div></div>
  <h1 class="display" style="margin-top:22px">${escapeHtml(title)}</h1>
  <p class="muted" style="margin-top:6px;font-size:11px">${escapeHtml(t(`${P}.tagline`))}</p>
  <div class="meta">${meta.map((m) => `<div>${escapeHtml(m)}</div>`).join("")}</div>
  ${content.quietPeriod ? `<div class="notice">${escapeHtml(t(`${P}.quietPeriod`))}</div>` : ""}
  <div class="section keep"><h2 class="display">${escapeHtml(t(`${P}.atAGlance`))}</h2>
    <div class="stats">${tiles.map(([key, n]) => `<div class="stat"><b>${n}</b><span>${escapeHtml(t(`${P}.stats.${key}`))}</span></div>`).join("")}</div>
  </div>
  ${profileSection(content, env)}
</div>`;
}

function profileSection(content: ReportContent, env: Env) {
  const { t } = env;
  const { profile, face } = content.data;
  const snapshot = content.range ? `<p class="small muted kn" style="margin-bottom:8px">${escapeHtml(t(`${P}.snapshot`, { date: env.date(content.generatedAt) }))}</p>` : "";
  if (!profile) {
    return `<div class="section"><h2 class="display">${escapeHtml(t(`${P}.profile`))}</h2>${snapshot}<p class="muted">${escapeHtml(t(`${P}.noProfile`))}</p></div>`;
  }
  const status = profile.confirmedAt ? t(`${P}.profileConfirmed`, { date: env.date(profile.confirmedAt) }) : t(`${P}.profileDraft`);
  const faceBlock = face
    ? `<div style="text-align:center;width:92px">${img(env, face.image, "face")}<p class="small muted" style="margin-top:4px">${escapeHtml(face.personalized ? t(`${P}.faceYours`) : t(`${P}.faceOriginal`))}</p></div>`
    : "";
  return `<div class="section"><h2 class="display">${escapeHtml(t(`${P}.profile`))}</h2>${snapshot}
  <div class="card keep"><div class="row">${faceBlock}<div class="grow">
    <p class="small muted">${escapeHtml(status)}</p>
    ${profile.description ? `<div class="label">${escapeHtml(t(`${P}.inYourWords`))}</div><p class="quote wrap" dir="auto">${escapeHtml(profile.description)}</p>` : ""}
    <div style="margin-top:8px">${concernsTable(env, profile.concerns)}</div>
    <p class="small muted" style="margin-top:8px">${escapeHtml(t("skinProfile.notDiagnosis"))}</p>
  </div></div></div></div>`;
}

function productCard(env: Env, product: ReportProduct) {
  const { t } = env;
  const { scan, routine } = product;
  const details = [scan.brand && scan.name ? scan.brand : null, categoryName(env, scan.category), scan.size].filter(Boolean).join(" · ");
  const status = routine
    ? `<span class="chip solid">${escapeHtml(routine.status === "paused" ? t(`${P}.inRoutinePaused`) : t(`${P}.inRoutine`))}</span>`
    : `<span class="chip quiet">${escapeHtml(t(`${P}.scannedOnly`))}</span>`;
  const chips = [
    status,
    scan.verified ? `<span class="chip">${escapeHtml(t(`${P}.verified`))}</span>` : "",
    scan.source === "manual" ? `<span class="chip quiet">${escapeHtml(t(`${P}.typed`))}</span>` : "",
  ].join("");
  const actives = scan.actives.map((a) => (a.strength ? `${a.name} ${a.strength}` : a.name));
  return `<div class="card keep"><div class="row">${img(env, scan.image, "thumb", productName(env, scan))}<div class="grow wrap">
    <h3 class="display" dir="auto">${escapeHtml(productName(env, scan))}</h3>
    ${details ? `<p class="muted">${escapeHtml(details)}</p>` : ""}
    <div class="chips">${chips}</div>
    <p class="small muted" style="margin-top:6px">${escapeHtml(t(`${P}.scannedOn`, { dates: list(env, product.scannedAt.map((d) => env.date(d))) }))}</p>
    ${actives.length ? `<div class="label">${escapeHtml(t(`${P}.actives`))}</div><p dir="auto">${escapeHtml(actives.join(" · "))}</p>` : ""}
    ${scan.claims.length ? `<div class="label">${escapeHtml(t(`${P}.claims`))}</div><p dir="auto">${escapeHtml(scan.claims.join(" · "))}</p>` : ""}
    <div class="label">${escapeHtml(t(`${P}.ingredients`))}</div>
    <p class="ingredients" dir="auto">${escapeHtml(scan.ingredients.length ? scan.ingredients.join(", ") : t(`${P}.noIngredients`))}</p>
    ${product.simulations ? `<p class="small muted" style="margin-top:6px">${escapeHtml(t(`${P}.relatedSimulations`, { count: product.simulations }))}</p>` : ""}
  </div></div></div>`;
}

function productsSection(content: ReportContent, env: Env) {
  const { t } = env;
  const period = content.range !== null;
  const body = content.products.length
    ? content.products.map((p) => productCard(env, p)).join("")
    : `<p class="muted">${escapeHtml(t(period ? `${P}.noProductsPeriod` : `${P}.noProducts`))}</p>`;
  return `<div class="section page"><h2 class="display">${escapeHtml(t(`${P}.products`))}</h2>
  <p class="intro">${escapeHtml(t(period ? `${P}.productsIntroPeriod` : `${P}.productsIntro`))}</p>${body}</div>`;
}

function frequencyText(env: Env, r: ReportRoutine) {
  const { t } = env;
  // Weeks start on Monday, as on My Schedule.
  if (r.frequency === "custom") return list(env, [1, 2, 3, 4, 5, 6, 0].filter((d) => r.weekdays.includes(d)).map((d) => t(`weekdays.short.d${d}`)));
  if (r.frequency === "daily") return t("schedule.frequency.daily");
  const perWeek = r.label?.timesPerWeek;
  const plan = t("schedule.frequency.label");
  if (!perWeek) return plan;
  return `${plan} · ${perWeek >= 7 ? t("schedule.frequency.daily") : t(`${P}.perWeek`, { count: perWeek })}`;
}

function routineRow(env: Env, r: ReportRoutine, slot: "morning" | "evening") {
  const { t } = env;
  const reminder = slot === "morning" ? r.morningReminder : r.eveningReminder;
  const status = r.status === "paused" && r.pausedOn ? t(`${P}.pausedSince`, { date: env.day(r.pausedOn) }) : t(`${P}.since`, { date: env.day(r.startsOn) });
  const details = [r.productBrand, categoryName(env, r.productCategory)].filter(Boolean).join(" · ");
  return `<tr><td style="width:44px">${img(env, r.image, "thumb", r.productName, "width:36px;height:36px;border-radius:9px")}</td>
  <td class="wrap"><b>${escapeHtml(r.productName)}</b>${details ? `<br/><span class="muted">${escapeHtml(details)}</span>` : ""}<br/><span class="small ${r.status === "paused" ? "" : "muted"}">${escapeHtml(status)}</span></td>
  <td>${escapeHtml(frequencyText(env, r))}</td>
  <td>${escapeHtml(reminder === null ? t("schedule.reminderOff") : env.time(reminder))}</td></tr>`;
}

function routineSection(content: ReportContent, env: Env) {
  const { t } = env;
  const snapshot = content.range ? `<p class="small muted kn" style="margin-bottom:8px">${escapeHtml(t(`${P}.snapshot`, { date: env.date(content.generatedAt) }))}</p>` : "";
  if (content.routines.length === 0) {
    return `<div class="section"><h2 class="display">${escapeHtml(t(`${P}.routine`))}</h2>${snapshot}<p class="muted">${escapeHtml(t(`${P}.noRoutine`))}</p></div>`;
  }
  const slots = (["morning", "evening"] as const)
    .map((slot) => {
      const items = content.routines.filter((r) => r[slot]);
      if (items.length === 0) return "";
      return `<div class="slot"><div class="label kn" style="font-size:9px">${escapeHtml(t(`schedule.${slot}`))}</div>
      <table class="split"><thead><tr><th></th><th></th><th>${escapeHtml(t(`${P}.frequency`))}</th><th>${escapeHtml(t(`${P}.reminders`))}</th></tr></thead>
      <tbody>${items.map((r) => routineRow(env, r, slot)).join("")}</tbody></table></div>`;
    })
    .join("");
  return `<div class="section"><h2 class="display">${escapeHtml(t(`${P}.routine`))}</h2>${snapshot}
  <p class="intro">${escapeHtml(t(`${P}.routineIntro`))}</p>${slots}</div>`;
}

function eventText(env: Env, e: JourneyEvent) {
  const { t } = env;
  switch (e.kind) {
    case "profileConfirmed":
      return t(`${P}.events.profileConfirmed`);
    case "productScanned":
      return e.product ? t(`${P}.events.productScanned`, { product: e.product }) : t(`${P}.events.productScannedUnnamed`);
    case "simulationSaved":
      return e.product ? t(`${P}.events.simulationSaved`, { product: e.product }) : t(`${P}.events.simulationSavedUnnamed`);
    default:
      return t(`${P}.events.${e.kind}`, { product: e.product });
  }
}

function journeySection(content: ReportContent, env: Env) {
  const { t } = env;
  const body = content.events.length
    ? `<table class="timeline split"><tbody>${content.events
        .map((e) => `<tr><td class="date">${escapeHtml(env.date(e.at))}</td><td class="wrap">${escapeHtml(eventText(env, e))}</td></tr>`)
        .join("")}</tbody></table>`
    : `<p class="muted">${escapeHtml(t(`${P}.noEvents`))}</p>`;
  return `<div class="section"><h2 class="display">${escapeHtml(t(`${P}.journey`))}</h2><p class="intro">${escapeHtml(t(`${P}.journeyIntro`))}</p>${body}</div>`;
}

function simulationCard(env: Env, sim: ReportSimulation) {
  const { t } = env;
  const product = productName(env, sim.product);
  const details = [sim.product.brand && sim.product.name ? sim.product.brand : null, categoryName(env, sim.product.category)].filter(Boolean).join(" · ");
  const frames = sim.frames
    .map((f) => {
      const label = t("simulation.day", { day: f.day });
      const src = f.image ? env.image(f.image) : undefined;
      const picture = src
        ? `<img src="${src}" alt="${escapeHtml(label)}"/>`
        : `<div class="empty">${escapeHtml(f.status === "locked" ? t(`${P}.dayLocked`) : t(`${P}.dayMissing`))}</div>`;
      return `<div class="frame">${picture}<div class="day">${escapeHtml(label)}</div></div>`;
    })
    .join("");
  const summaries = sim.summaries
    ? (["day0", "day30", "day60", "day90"] as const)
        .filter((k) => sim.summaries?.[k] && sim.frames.some((f) => `day${f.day}` === k && f.status === "completed"))
        .map((k) => `<tr><td class="date">${escapeHtml(t("simulation.day", { day: Number(k.slice(3)) }))}</td><td class="wrap" lang="${escapeHtml(sim.locale)}" dir="auto">${escapeHtml(sim.summaries![k])}</td></tr>`)
        .join("")
    : "";
  return `<div class="card keep">
  <div class="row"><div class="grow wrap"><h3 class="display" dir="auto">${escapeHtml(product)}</h3>
    <p class="muted">${escapeHtml([details, t(`${P}.savedOn`, { date: env.date(sim.savedAt) })].filter(Boolean).join(" · "))}</p></div>
    <span class="badge">${escapeHtml(t(`${P}.illustration`))}</span></div>
  <div class="frames">${frames}</div>
  <div class="label">${escapeHtml(t(`${P}.profileUsed`))}</div>
  <div class="chips">${sim.profile.map((c) => `<span class="chip">${escapeHtml(`${concernName(env, c.concern)} · ${severityName(env, c.severity)}`)}</span>`).join("")}</div>
  <p class="small muted" style="margin-top:6px">${escapeHtml(
    [t(`${P}.faceGender.${sim.faceGender}`), sim.relevanceScore !== null ? t(`${P}.relevance`, { score: sim.relevanceScore }) : null].filter(Boolean).join(" · "),
  )}</p>
  ${sim.conservative ? `<p class="small muted" style="margin-top:4px">${escapeHtml(t("timelineSummary.noteConservative"))}</p>` : ""}
  ${summaries ? `<div class="label">${escapeHtml(t(`${P}.timelineNotes`))}</div><table class="timeline"><tbody>${summaries}</tbody></table>` : ""}
</div>`;
}

/** A simulation's report: its cover, the simulation itself, its product, and that product's routine. */
function simulationReport(content: ReportContent, env: Env) {
  const { t } = env;
  const sim = content.simulations[0];
  const meta = [
    content.data.account.firstName ? t(`${P}.preparedFor`, { name: content.data.account.firstName }) : null,
    t(`${P}.generatedOn`, { date: env.date(content.generatedAt) }),
    t(`${P}.savedLine`, { date: env.date(sim.savedAt) }),
  ].filter(Boolean);
  const product = content.products[0];
  return `<div class="cover">
  <div class="lockup-row"><div class="brand">${coverMark(48)}<div class="brand-text"><span class="brand-name">Neem</span><span class="brand-tagline">${escapeHtml(t("welcome.tagline"))}</span></div></div></div>
  <h1 class="display" style="margin-top:22px">${escapeHtml(t(`${P}.titleSimulation`))}</h1>
  <p class="muted" style="margin-top:6px;font-size:11px">${escapeHtml(t(`${P}.taglineSimulation`))}</p>
  <div class="meta">${meta.map((m) => `<div>${escapeHtml(m)}</div>`).join("")}</div>
</div>
<div class="section"><h2 class="display">${escapeHtml(t(`${P}.theSimulation`))}</h2>
  <div class="notice kn" style="margin:4px 0 12px">${escapeHtml(t(`${P}.simulationsNote`))}</div>${simulationCard(env, sim)}</div>
<div class="section"><h2 class="display">${escapeHtml(t(`${P}.theProduct`))}</h2>
  <p class="intro">${escapeHtml(t(`${P}.productIntroSimulation`))}</p>${product ? productCard(env, product) : `<p class="muted">${escapeHtml(t(`${P}.noProductSimulation`))}</p>`}</div>
${content.routines.length ? routineSection(content, env) : ""}`;
}

function simulationsSection(content: ReportContent, env: Env) {
  const { t } = env;
  const period = content.range !== null;
  const body = content.simulations.length
    ? content.simulations.map((s) => simulationCard(env, s)).join("")
    : `<p class="muted">${escapeHtml(t(period ? `${P}.noSimulationsPeriod` : `${P}.noSimulations`))}</p>`;
  return `<div class="section page"><h2 class="display">${escapeHtml(t(`${P}.simulations`))}</h2>
  <div class="notice kn" style="margin:4px 0 12px">${escapeHtml(t(`${P}.simulationsNote`))}</div>${body}</div>`;
}

function summarySection(content: ReportContent, env: Env) {
  const { t } = env;
  const { stats, range } = content;
  const rows: [string, number][] = [
    ["products", stats.productsScanned],
    ["scans", stats.scans],
    ["simulations", stats.simulationsSaved],
    ...(range ? [["routinesStarted", stats.routinesStarted] as [string, number]] : []),
    // Current state, not activity: only in the complete report.
    ...(range
      ? []
      : ([
          ["routinesActive", stats.routinesActive],
          ["routinesPaused", stats.routinesPaused],
        ] as [string, number][])),
    ["steps", stats.stepsCheckedOff],
    ["stepDays", stats.daysWithSteps],
  ];
  const intro = range ? t(`${P}.summaryIntroPeriod`, { from: env.day(range.fromKey), to: env.day(range.toKey) }) : t(`${P}.summaryIntro`);
  return `<div class="section"><h2 class="display">${escapeHtml(t(`${P}.summary`))}</h2><p class="intro">${escapeHtml(intro)}</p>
  <table class="split"><tbody>${rows.map(([key, n]) => `<tr><td>${escapeHtml(t(`${P}.stats.${key}`))}</td><td style="text-align:end;font-weight:600;color:var(--forest)">${n}</td></tr>`).join("")}</tbody></table></div>`;
}


/**
 * Runs in the print view as the document loads (iOS; Android's print view runs no script and keeps
 * the plain flow). Moves the report's blocks into page-sized sheets: a block that doesn't fit starts
 * the next sheet, headings move with the block they introduce, and long tables split by row (with
 * their header repeated). Each sheet gets its own watermark. On any error the plain flow stays.
 */
const PAGINATE = `(function (cfg) {
  var flow = document.getElementById("flow");
  if (!flow) return;
  var original = flow.innerHTML;
  var root = null;
  try {
    // A little shorter than the paper, so rounding never spills a sliver onto a blank page.
    var height = cfg.height - 3;
    var inner = height - 2 * cfg.margin - 2;
    var mark = document.getElementById("watermark-template").innerHTML;
    var container = function (el) { return el.classList.contains("section") || el.classList.contains("cover") || el.classList.contains("slot"); };
    var keepNext = function (el) { return el.tagName === "H2" || el.classList.contains("intro") || el.classList.contains("kn"); };
    var atoms = [];
    var flatten = function (el) {
      var top = parseFloat(getComputedStyle(el).marginTop) || 0;
      Array.prototype.slice.call(el.children).forEach(function (child, i) {
        if (i === 0) {
          if (el.classList.contains("page") || el.dataset.brk) child.dataset.brk = "1";
          if (top > (parseFloat(getComputedStyle(child).marginTop) || 0)) child.style.marginTop = top + "px";
        }
        if (container(child)) flatten(child); else atoms.push(child);
      });
    };
    Array.prototype.slice.call(flow.children).forEach(function (child) { if (container(child)) flatten(child); else atoms.push(child); });

    root = document.createElement("div");
    document.body.appendChild(root);
    var count = 0;
    var body = null;
    var sheet = function () {
      var s = document.createElement("div");
      s.className = "sheet";
      s.style.width = cfg.width + "px";
      s.style.height = height + "px";
      s.style.zoom = String(cfg.zoom);
      s.style.padding = cfg.margin + "px";
      var w = document.createElement("div");
      w.className = "watermark";
      w.innerHTML = mark.split("wmk-").join("wmk" + count++ + "-");
      s.appendChild(w);
      var b = document.createElement("div");
      b.className = "sheet-body";
      s.appendChild(b);
      root.appendChild(s);
      return b;
    };
    var over = function () { return body.offsetHeight > inner; };
    // Moves rows to a copy of the table (same header) until the rest fits; at least one row stays.
    var split = function (table) {
      var rows = table.tBodies[0];
      var rest = table.cloneNode(false);
      rest.removeAttribute("style");
      if (table.tHead) rest.appendChild(table.tHead.cloneNode(true));
      var restRows = document.createElement("tbody");
      rest.appendChild(restRows);
      while (over() && rows.rows.length > 1) restRows.insertBefore(rows.rows[rows.rows.length - 1], restRows.firstChild);
      if (over()) {
        while (restRows.rows.length) rows.appendChild(restRows.rows[0]);
        return false;
      }
      if (restRows.rows.length) { rest.dataset.brk = "1"; return rest; }
      return true;
    };
    var splittable = function (el) { return el.tagName === "TABLE" && el.classList.contains("split") && el.tBodies.length > 0; };

    body = sheet();
    for (var i = 0; i < atoms.length; i++) {
      var atom = atoms[i];
      if (atom.dataset.brk && body.children.length) body = sheet();
      body.appendChild(atom);
      if (!over()) continue;
      if (splittable(atom)) {
        var done = split(atom);
        if (done) { if (done !== true) atoms.splice(i + 1, 0, done); continue; }
      }
      if (body.children.length > 1) {
        var carry = [body.removeChild(atom)];
        while (body.children.length > 1 && keepNext(body.lastElementChild)) carry.unshift(body.removeChild(body.lastElementChild));
        body = sheet();
        carry.forEach(function (el) { body.appendChild(el); });
        if (over() && splittable(atom)) {
          var again = split(atom);
          if (again && again !== true) atoms.splice(i + 1, 0, again);
        }
      }
      // A block taller than a page: its sheet runs on over the next pages.
      if (over()) { body.parentNode.classList.add("grow"); body.parentNode.style.height = "auto"; }
    }
    flow.parentNode.removeChild(flow);
  } catch (err) {
    if (root && root.parentNode) root.parentNode.removeChild(root);
    flow.innerHTML = original;
  }
})`;

export function reportHtml(content: ReportContent, env: Env) {
  const { t } = env;
  const page = env.pageMargin ? `@page { margin: ${env.pageMargin}; }` : "";
  return `<!DOCTYPE html>
<html lang="${escapeHtml(env.lang)}" dir="${env.dir}">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>${escapeHtml(content.kind === "simulation" ? t(`${P}.titleSimulation`) : t("skincareReport.title"))}</title>
<style>${env.fontFace}${page}${CSS}</style></head>
<body>
<template id="watermark-template">${logo(420, "wmk")}</template>
<div id="flow">
${
  content.kind === "simulation"
    ? simulationReport(content, env)
    : [cover, productsSection, routineSection, journeySection, simulationsSection, summarySection].map((section) => section(content, env)).join("\n")
}
<div class="footer keep">
  <p style="font-weight:600;color:var(--forest)">${escapeHtml(t(`${P}.aboutTitle`))}</p>
  <p style="margin-top:2px">${escapeHtml(t(`${P}.disclaimer`))}</p>
  <p style="margin-top:4px">${escapeHtml(t(`${P}.privacy`))}</p>
  <p style="margin-top:8px">${escapeHtml(t(`${P}.footer`, { date: env.date(content.generatedAt) }))}</p>
</div>
</div>
<script>
// Fonts and images are in the page itself, so the layout is final once it has loaded.
window.addEventListener("load", function () { ${PAGINATE}(${JSON.stringify({ ...env.page, margin: SHEET_MARGIN })}); });
</script>
</body></html>`;
}
