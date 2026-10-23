import { useId } from "react";

import { CheckIcon } from "@/components/icons";
import { Reveal, WordReveal } from "@/components/motion";

import { AmberArt, JarArt, PumpArt, ScanGlyph, SerumArt, Sparkles, TubeArt } from "./product-art";

// The app's Home Screen widgets (Neem Routine, Neem Quick Actions, Neem Simulations), on iPhone
// and Android. Wording follows the widgets' gallery descriptions in app.json.

const WIDGETS = [
  { title: "Routine", body: "Today’s steps, ticked off" },
  { title: "Scan", body: "Check a product in one tap" },
  { title: "Ask Neem", body: "Your skincare assistant" },
  { title: "Simulations", body: "Latest result and report" },
];

export function Widgets() {
  return (
    <section id="widgets" className="relative scroll-mt-6 overflow-hidden py-20 sm:py-24">
      <div className="relative mx-auto grid max-w-[1180px] items-center gap-12 px-6 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-tagline">Widgets</p>
          <h2 className="mt-3 font-display text-[34px] font-semibold leading-[1.1] tracking-[-0.015em] text-heading sm:text-[44px]">
            <WordReveal text={"Neem, right on\nyour Home Screen."} />
          </h2>
          <Reveal delay={0.3} y={16}>
            <p className="mt-4 max-w-[440px] text-[15.5px] leading-relaxed text-foreground-muted">
              Tick off today’s routine, scan a product or ask Neem without opening the app. Your latest simulation and report stay
              one tap away.
            </p>
          </Reveal>
          <Reveal delay={0.4} y={16}>
            <ul className="mt-8 grid max-w-[440px] grid-cols-2 gap-3">
              {WIDGETS.map(({ title, body }) => (
                <li key={title} className="glass-lite rounded-[18px] px-4 py-3.5">
                  <p className="flex items-center gap-1.5 text-[14px] font-semibold text-heading">
                    <CheckIcon size={14} className="text-mark" />
                    {title}
                  </p>
                  <p className="mt-0.5 text-[12.5px] text-foreground-muted">{body}</p>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={0.5} y={16}>
            <p className="mt-6 text-[12.5px] text-foreground-subtle">On iPhone and Android, in small and medium sizes.</p>
          </Reveal>
        </div>

        <Reveal delay={0.15}>
          <HomeScreenIllustration />
        </Reveal>
      </div>
    </section>
  );
}

const PLAYFAIR = "var(--font-playfair), 'Playfair Display', Georgia, serif";
const INTER = "var(--font-inter), Inter, sans-serif";

/** A routine step: check ring (ticks in on the loop), product tile, name and detail bars. */
function Step({ y, n, art, name, detail }: { y: number; n: 1 | 2 | 3 | 4; art: React.ReactNode; name: number; detail: number }) {
  return (
    <g>
      <circle cx={172} cy={y} r={10} fill="none" stroke="#9FAAA2" strokeWidth={2} />
      <g className={`nw-check nw-c${n}`}>
        <circle cx={172} cy={y} r={11} fill="#1F4A33" />
        <path
          d={`M167 ${y + 0.5}L170.5 ${y + 4}L177 ${y - 3.5}`}
          fill="none"
          stroke="#F5EEDC"
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      <rect x={190} y={y - 20} width={40} height={40} rx={10} fill="#FFFFFF" />
      {art}
      <rect className={`nw-s${n}`} x={244} y={y - 10} width={name} height={8} rx={4} fill="#17251C" opacity={0.85} />
      <rect x={244} y={y + 5} width={detail} height={6} rx={3} fill="#8A968E" opacity={0.6} />
    </g>
  );
}

/** The Neem mark as the widgets draw it, with a cream rim around the leaf. */
function WidgetMark({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="16 17 86 86" aria-hidden="true">
      <path transform="translate(73 71) rotate(-42) scale(1.08)" fill="#A9C29A" d={FORM} />
      <path transform="translate(47 49) rotate(-42) scale(1.08)" fill="#1F4A33" d={FORM} />
      <path d={LEAF} fill="#3D6B47" stroke="#F7F2E6" strokeWidth={5} paintOrder="stroke" />
    </svg>
  );
}

const FORM = "M-17-13C-8-13-6-7.5 0-7.5C6-7.5 8-13 17-13A13 13 0 0 1 17 13C8 13 6 7.5 0 7.5C-6 7.5-8 13-17 13A13 13 0 0 1-17-13Z";
const LEAF = "M44 85C33 64 48 43 80 35C79 62 65 79 44 85Z";

/**
 * A phone Home Screen with the three widgets, surrounded by floating products. On an 8 s loop the
 * routine's steps tick off one by one while its bar fills, and a beam sweeps the scanned product
 * (CSS in globals.css, `nw-*`; Reduce Motion shows the finished routine). The phone keeps its own
 * colors in both themes, like a screenshot; the halo and sparkles follow the theme.
 */
function HomeScreenIllustration() {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const screen = `screen-${id}`;
  const port = `port-${id}`;
  const after = `after-${id}`;

  return (
    <svg
      viewBox="0 0 600 720"
      className="mx-auto block h-auto w-full max-w-[520px]"
      role="img"
      aria-label="A phone Home Screen with the Neem routine, scan and simulations widgets, surrounded by skincare products">
      <defs>
        <clipPath id={screen}>
          <rect x={122} y={22} width={356} height={676} rx={52} />
        </clipPath>
        <clipPath id={port}>
          <rect x={156} y={558} width={96} height={106} rx={18} />
        </clipPath>
        <clipPath id={after}>
          <rect x={204} y={558} width={48} height={106} />
        </clipPath>
      </defs>

      <circle cx={300} cy={360} r={280} fill="var(--highlight)" opacity={0.6} />
      <circle cx={300} cy={360} r={300} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinecap="round" strokeDasharray="1 11" />

      <rect x={110} y={10} width={380} height={700} rx={62} fill="#17251C" />
      <g clipPath={`url(#${screen})`}>
        {/* Wallpaper */}
        <rect x={122} y={22} width={356} height={676} fill="#D6C8AE" />
        <ellipse cx={160} cy={120} rx={150} ry={70} transform="rotate(-38 160 120)" fill="#C9B898" opacity={0.7} />
        <ellipse cx={460} cy={520} rx={170} ry={80} transform="rotate(-38 460 520)" fill="#E3D8C2" opacity={0.8} />
        <ellipse cx={420} cy={260} rx={120} ry={50} transform="rotate(30 420 260)" fill="#CDBD9E" opacity={0.5} />

        {/* Routine widget */}
        <rect x={140} y={56} width={320} height={300} rx={32} fill="#F7F2E6" />
        <WidgetMark x={160} y={74} size={22} />
        <text x={188} y={91} fontFamily={PLAYFAIR} fontWeight={600} fontSize={17} fill="#1F4A33">
          Morning routine
        </text>
        <rect x={402} y={81} width={40} height={7} rx={3.5} fill="#C9C3B4" />
        <rect x={160} y={106} width={110} height={6} rx={3} fill="#E4DECF" />
        <rect className="nw-prog" x={160} y={106} width={110} height={6} rx={3} fill="#3D6B47" />
        <Step y={144} n={1} art={<SerumArt x={195} y={126} width={30} height={36} />} name={150} detail={70} />
        <Step y={196} n={2} art={<TubeArt x={195} y={178} width={30} height={36} />} name={170} detail={60} />
        <Step y={248} n={3} art={<PumpArt x={195} y={230} width={30} height={36} />} name={130} detail={80} />
        <Step y={300} n={4} art={<AmberArt x={195} y={282} width={30} height={36} />} name={140} detail={90} />
        <rect x={160} y={324} width={78} height={22} rx={11} fill="#FFFFFF" />
        <WidgetMark x={168} y={328} size={14} />
        <rect x={188} y={332} width={40} height={6} rx={3} fill="#1F4A33" opacity={0.75} />
        <rect x={246} y={324} width={60} height={22} rx={11} fill="#FFFFFF" />
        <ScanGlyph x={253} y={328} size={14} color="#1F4A33" />
        <rect x={272} y={332} width={26} height={6} rx={3} fill="#1F4A33" opacity={0.75} />

        {/* Scan widget */}
        <rect x={140} y={374} width={150} height={150} rx={30} fill="#21613F" />
        <ScanGlyph x={154} y={388} size={24} color="#F5EEDC" />
        <path
          d="M214 404V398a6 6 0 0 1 6-6h6M264 392h6a6 6 0 0 1 6 6v6M276 458v6a6 6 0 0 1-6 6h-6M226 470h-6a6 6 0 0 1-6-6v-6"
          fill="none"
          stroke="#B9CC9F"
          strokeWidth={3}
          strokeLinecap="round"
        />
        <PumpArt x={228} y={398} width={34} height={66} />
        <g className="nw-scan">
          <rect x={219} y={400} width={52} height={2.5} rx={1.25} fill="#D9F0C0" />
          <rect x={219} y={400} width={52} height={10} fill="#D9F0C0" opacity={0.18} />
        </g>
        <text fontFamily={PLAYFAIR} fontWeight={600} fontSize={15} fill="#F5EEDC">
          <tspan x={154} y={498}>
            Scan a
          </tspan>
          <tspan x={154} y={514}>
            product
          </tspan>
        </text>

        {/* Other apps, and the Neem app icon */}
        <rect x={310} y={374} width={66} height={66} rx={16} fill="#EFE8DA" />
        <circle cx={343} cy={407} r={14} fill="#C9705A" opacity={0.75} />
        <rect x={394} y={374} width={66} height={66} rx={16} fill="#A9C29A" />
        <rect x={410} y={392} width={34} height={30} rx={7} fill="#FAF8F2" opacity={0.85} />
        <rect x={310} y={458} width={66} height={66} rx={16} fill="#8FA8B8" />
        <path d="M330 498L343 476L356 498Z" fill="#FAF8F2" opacity={0.85} />
        <svg x={394} y={458} width={66} height={66} viewBox="0 0 120 120" aria-hidden="true">
          <rect width={120} height={120} rx={28} fill="#1F4A33" />
          <path transform="translate(73 71) rotate(-42) scale(1.08)" fill="#B9CC9F" d={FORM} />
          <path transform="translate(47 49) rotate(-42) scale(1.08)" fill="#F5EEDC" d={FORM} />
          <path d={LEAF} fill="#3D6B47" stroke="#1F4A33" strokeWidth={3} paintOrder="stroke" />
        </svg>

        {/* Simulations widget: an illustrated face, Day 0 on the left, Day 90 on the right. */}
        <rect x={140} y={544} width={320} height={134} rx={30} fill="#F7F2E6" />
        <g clipPath={`url(#${port})`}>
          <rect x={156} y={558} width={96} height={106} fill="#E9DFCC" />
          <path d="M166 668C170 644 186 636 204 636C222 636 238 644 242 668Z" fill="#A9C29A" />
          <rect x={196} y={620} width={16} height={22} rx={7} fill="#E7B48F" />
          <ellipse cx={204} cy={604} rx={24} ry={29} fill="#E7B48F" />
          <path d="M180 596C180 578 190 572 204 572C218 572 228 578 228 596C220 586 188 586 180 596Z" fill="#3A2418" />
          <circle cx={194} cy={613} r={1.8} fill="#B45F47" opacity={0.6} />
          <circle cx={198} cy={620} r={1.4} fill="#B45F47" opacity={0.6} />
          <circle cx={190} cy={605} r={1.3} fill="#B45F47" opacity={0.6} />
          <g clipPath={`url(#${after})`}>
            <ellipse cx={204} cy={604} rx={24} ry={29} fill="#EBBC98" />
            <path d="M180 596C180 578 190 572 204 572C218 572 228 578 228 596C220 586 188 586 180 596Z" fill="#3A2418" />
            <circle cx={214} cy={616} r={4} fill="#E58A76" opacity={0.25} />
          </g>
          <ellipse cx={196} cy={604} rx={2} ry={2.6} fill="#3A2418" />
          <ellipse cx={212} cy={604} rx={2} ry={2.6} fill="#3A2418" />
          <path d="M198 617Q204 622 210 617" fill="none" stroke="#3A2418" strokeWidth={1.6} strokeLinecap="round" opacity={0.8} />
          <line x1={204} y1={558} x2={204} y2={664} stroke="#FAF8F2" strokeWidth={1.5} />
        </g>
        <text x={266} y={582} fontFamily={PLAYFAIR} fontWeight={600} fontSize={15} fill="#1F4A33">
          Your simulations
        </text>
        <rect x={266} y={594} width={150} height={7} rx={3.5} fill="#17251C" opacity={0.75} />
        <rect x={266} y={608} width={80} height={6} rx={3} fill="#8A968E" opacity={0.6} />
        <rect x={266} y={630} width={104} height={28} rx={14} fill="#1F4A33" />
        <text x={318} y={648} textAnchor="middle" fontFamily={INTER} fontWeight={600} fontSize={10.5} fill="#FAF8F2">
          Download report
        </text>
        <rect x={378} y={630} width={68} height={28} rx={14} fill="#FFFFFF" />
        <text x={412} y={648} textAnchor="middle" fontFamily={INTER} fontWeight={600} fontSize={10.5} fill="#1F4A33">
          History
        </text>
      </g>

      {/* Floating products */}
      <g className="nw-float">
        <g transform="translate(66 230) rotate(-14)">
          <SerumArt x={-42} y={-77} width={84} height={154} />
        </g>
      </g>
      <g className="nw-float nw-f2">
        <g transform="translate(540 470) rotate(12)">
          <TubeArt x={-38} y={-70} width={76} height={140} />
        </g>
      </g>
      <g className="nw-float nw-f3">
        <g transform="translate(62 600)">
          <JarArt x={-46} y={-84} width={92} height={168} />
        </g>
      </g>

      <Sparkles
        items={[
          { x: 64, y: 80, s: 1, d: "" },
          { x: 540, y: 150, s: 0.8, d: "nw-t2" },
          { x: 556, y: 650, s: 0.7, d: "nw-t3" },
          { x: 40, y: 420, s: 0.6, d: "nw-t2" },
        ]}
      />
    </svg>
  );
}
