"use client";

import { useReducedMotion } from "motion/react";
import { useId } from "react";

import { useLocale } from "@/components/locale";
import { fmt } from "@/lib/i18n";

import { AmberArt, SerumArt, Sparkles } from "./product-art";

// Arabic letters fall through to the Arabic face (loaded on /ar pages).
const PLAYFAIR = "var(--font-playfair), 'Playfair Display', var(--font-arabic, Georgia), Georgia, serif";
const INTER = "var(--font-inter), Inter, var(--font-arabic, sans-serif), sans-serif";
const EASE_IN_OUT = "0.42 0 0.58 1;0.42 0 0.58 1";
const SKIN = "M112 182C110 146 132 132 160 132C188 132 210 146 208 182C196 160 124 160 112 182Z";

/**
 * The Neem Simulations widget, drawn: an illustrated (generic) face whose slider sweeps between
 * Day 0 and Day 90 while the timeline fills, then a "report ready" card pops in, on a 6 s loop
 * (CSS in globals.css, `nw-*`). The slider uses SVG <animate>, since browsers don't reliably
 * repaint a CSS-animated clip path; Reduce Motion holds it in the middle. The widget keeps its
 * light colors in both themes, dimmed a little in dark mode; the halo and sparkles follow the theme.
 */
export function SimulationsIllustration() {
  const { t } = useLocale();
  const s = t.features.simulations;
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const portrait = `portrait-${id}`;
  const wipe = `wipe-${id}`;
  const reduce = useReducedMotion();
  const sweep = { dur: "6s", repeatCount: "indefinite", calcMode: "spline", keyTimes: "0;0.5;1", keySplines: EASE_IN_OUT } as const;

  return (
    <svg
      viewBox="0 0 600 420"
      className="block h-auto w-full select-none dark:brightness-[0.9]"
      // A picture of the widget: its layout stays as drawn in every language.
      direction="ltr"
      role="img"
      aria-label={s.label}>
      <defs>
        <clipPath id={portrait}>
          <rect x={60} y={104} width={200} height={214} rx={28} />
        </clipPath>
        <clipPath id={wipe}>
          <rect x={160} y={104} width={200} height={214}>
            {!reduce && <animate attributeName="x" values="110;210;110" {...sweep} />}
          </rect>
        </clipPath>
      </defs>

      <ellipse cx={300} cy={212} rx={286} ry={196} fill="var(--highlight)" opacity={0.6} />
      <ellipse cx={300} cy={356} rx={230} ry={12} fill="#17251C" opacity={0.07} />

      <rect x={36} y={80} width={528} height={262} rx={40} fill="#F7F2E6" stroke="#E4DECF" strokeWidth={1.5} />

      <g clipPath={`url(#${portrait})`}>
        {/* Day 0: soft spots */}
        <rect x={60} y={104} width={200} height={214} fill="#E9DFCC" />
        <path d="M80 330C86 284 120 270 160 270C200 270 234 284 240 330Z" fill="#A9C29A" />
        <rect x={146} y={234} width={28} height={44} rx={12} fill="#E2AD87" />
        <ellipse cx={113} cy={198} rx={6} ry={10} fill="#E2AD87" />
        <ellipse cx={207} cy={198} rx={6} ry={10} fill="#E2AD87" />
        <ellipse cx={160} cy={194} rx={47} ry={57} fill="#E2AD87" />
        <path d={SKIN} fill="#3A2418" />
        {[
          [136, 214, 3.2, 0.55],
          [145, 224, 2.4, 0.55],
          [184, 212, 3, 0.55],
          [177, 226, 2.2, 0.55],
          [150, 178, 2.2, 0.5],
          [176, 180, 2, 0.5],
          [130, 200, 2, 0.5],
          [190, 198, 1.8, 0.5],
        ].map(([cx, cy, r, o]) => (
          <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} fill="#B45F47" opacity={o} />
        ))}

        {/* Day 90: clearer, not airbrushed */}
        <g clipPath={`url(#${wipe})`}>
          <ellipse cx={160} cy={194} rx={47} ry={57} fill="#EBBC98" />
          <ellipse cx={207} cy={198} rx={6} ry={10} fill="#EBBC98" />
          <ellipse cx={113} cy={198} rx={6} ry={10} fill="#EBBC98" />
          <path d={SKIN} fill="#3A2418" />
          <ellipse cx={174} cy={186} rx={14} ry={20} fill="#FFFFFF" opacity={0.14} />
          <circle cx={140} cy={214} r={9} fill="#E58A76" opacity={0.22} />
          <circle cx={180} cy={214} r={9} fill="#E58A76" opacity={0.22} />
        </g>

        <path d="M134 180Q143 175 152 179" fill="none" stroke="#3A2418" strokeWidth={2.2} strokeLinecap="round" opacity={0.5} />
        <path d="M168 179Q177 175 186 180" fill="none" stroke="#3A2418" strokeWidth={2.2} strokeLinecap="round" opacity={0.5} />
        <ellipse cx={143} cy={195} rx={3.6} ry={4.6} fill="#3A2418" />
        <ellipse cx={177} cy={195} rx={3.6} ry={4.6} fill="#3A2418" />
        <path d="M161 202Q156 213 163 216" fill="none" stroke="#3A2418" strokeWidth={2} strokeLinecap="round" opacity={0.4} />
        <path d="M149 228Q160 238 171 228" fill="none" stroke="#3A2418" strokeWidth={2.6} strokeLinecap="round" opacity={0.8} />

        <g transform="translate(-100 0)">
          {!reduce && <animateTransform attributeName="transform" type="translate" values="-150 0;-50 0;-150 0" {...sweep} />}
          <line x1={260} y1={104} x2={260} y2={318} stroke="#FAF8F2" strokeWidth={2.5} />
          <circle cx={260} cy={250} r={12} fill="#FAF8F2" />
          <path
            d="M256 246L252 250L256 254M264 246L268 250L264 254"
            fill="none"
            stroke="#1F4A33"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        <rect x={72} y={116} width={100} height={24} rx={12} fill="#FAF8F2" opacity={0.94} />
        <text x={122} y={132} textAnchor="middle" fontFamily={INTER} fontWeight={600} fontSize={11} fill="#1F4A33">
          {s.aiIllustration}
        </text>
        <rect x={72} y={286} width={52} height={22} rx={11} fill="#17251C" opacity={0.55} />
        <text x={98} y={301} textAnchor="middle" fontFamily={INTER} fontWeight={600} fontSize={11} fill="#FAF8F2">
          {fmt(t.day, { n: 0 })}
        </text>
        <rect x={196} y={286} width={52} height={22} rx={11} fill="#1F4A33" />
        <text x={222} y={301} textAnchor="middle" fontFamily={INTER} fontWeight={600} fontSize={11} fill="#FAF8F2">
          {fmt(t.day, { n: 90 })}
        </text>
      </g>

      <text x={288} y={140} fontFamily={PLAYFAIR} fontWeight={600} fontSize={26} fill="#1F4A33">
        {s.yours}
      </text>
      <rect x={288} y={156} width={210} height={10} rx={5} fill="#17251C" opacity={0.8} />
      <rect x={288} y={176} width={120} height={8} rx={4} fill="#8A968E" opacity={0.6} />

      {/* Day 0 → 90 timeline */}
      <rect x={288} y={214} width={244} height={5} rx={2.5} fill="#E4DECF" />
      <rect className="nw-tl" x={288} y={214} width={244} height={5} rx={2.5} fill="#3D6B47" />
      {[290, 370, 450, 530].map((cx) => (
        <circle key={cx} cx={cx} cy={216.5} r={6} fill="#FAF8F2" stroke="#3D6B47" strokeWidth={2} />
      ))}
      <g fontFamily={INTER} fontSize={11} fill="#5C6B61">
        <text x={288} y={242}>
          {fmt(t.day, { n: 0 })}
        </text>
        <text x={370} y={242} textAnchor="middle">
          30
        </text>
        <text x={450} y={242} textAnchor="middle">
          60
        </text>
        <text x={534} y={242} textAnchor="end">
          {fmt(t.day, { n: 90 })}
        </text>
      </g>

      <rect x={288} y={266} width={158} height={42} rx={21} fill="#1F4A33" />
      <path
        d="M306 277H313L318 282V296A1.5 1.5 0 0 1 316.5 297.5H306A1.5 1.5 0 0 1 304.5 296V278.5A1.5 1.5 0 0 1 306 277ZM313 277V282H318M311.3 285.5V292.5M308.6 290L311.3 292.7L314 290"
        fill="none"
        stroke="#FAF8F2"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <text x={326} y={292} fontFamily={INTER} fontWeight={600} fontSize={13} fill="#FAF8F2">
        {s.download}
      </text>
      <rect x={454} y={266} width={96} height={42} rx={21} fill="#FFFFFF" stroke="#ECE6D8" />
      <circle cx={475} cy={287} r={7.5} fill="none" stroke="#1F4A33" strokeWidth={1.6} />
      <path d="M475 283V287.5L478 289.5" fill="none" stroke="#1F4A33" strokeWidth={1.6} strokeLinecap="round" />
      <text x={489} y={292} fontFamily={INTER} fontWeight={600} fontSize={13} fill="#1F4A33">
        {s.history}
      </text>

      {/* Report ready */}
      <g className="nw-pop">
        <rect x={420} y={22} width={150} height={58} rx={18} fill="#FFFFFF" stroke="#E4DECF" strokeWidth={1.5} />
        <circle cx={446} cy={51} r={13} fill="#1F4A33" />
        <path d="M440 51.5L444.5 56L452.5 47" fill="none" stroke="#F5EEDC" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
        <rect x={468} y={42} width={84} height={8} rx={4} fill="#17251C" opacity={0.8} />
        <rect x={468} y={56} width={54} height={7} rx={3.5} fill="#A9C29A" />
      </g>

      <g className="nw-float">
        <g transform="translate(40 352) rotate(-12)">
          <AmberArt x={-30} y={-55} width={60} height={110} />
        </g>
      </g>
      <g className="nw-float nw-f2">
        <g transform="translate(70 52) rotate(16)">
          <SerumArt x={-24} y={-44} width={48} height={88} />
        </g>
      </g>

      <Sparkles
        items={[
          { x: 300, y: 52, s: 1, d: "" },
          { x: 580, y: 200, s: 0.7, d: "nw-t2" },
          { x: 520, y: 384, s: 0.8, d: "nw-t3" },
        ]}
      />
    </svg>
  );
}
