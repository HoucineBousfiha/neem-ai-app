// Generic skincare products, no brands (the widget illustrations' product set): one shape per
// product type. Each is its own <svg>, so it works standalone or nested inside a larger SVG
// illustration (pass x/y/width/height). Product colors are part of the drawing, in both themes.

type ArtProps = {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  className?: string;
};

function Art({ children, ...props }: ArtProps & { children: React.ReactNode }) {
  return (
    <svg viewBox="-25 -46 50 92" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

/** Serums, boosters, essences. */
export function SerumArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path d="M-5-42C-5-47 5-47 5-42V-33H-5Z" fill="#1F4A33" />
      <rect x={-8} y={-34} width={16} height={9} rx={2} fill="#3D6B47" />
      <rect x={-5} y={-25} width={10} height={5} fill="#8FBDB2" />
      <rect x={-15} y={-21} width={30} height={62} rx={9} fill="#A9D1C7" />
      <path d="M-15 14H15V32A9 9 0 0 1 6 41H-6A9 9 0 0 1-15 32Z" fill="#6FA597" />
      <rect x={-10} y={-9} width={20} height={18} rx={3} fill="#FAF8F2" />
      <rect x={-6} y={-4} width={12} height={2.6} rx={1.3} fill="#3D6B47" />
      <rect x={-6} y={1} width={8} height={2.2} rx={1.1} fill="#A9C29A" />
      <rect x={-11} y={-17} width={3} height={50} rx={1.5} fill="#FFFFFF" opacity={0.45} />
    </Art>
  );
}

/** Eye serums, oils. */
export function AmberArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path d="M-5-42C-5-47 5-47 5-42V-33H-5Z" fill="#17251C" />
      <rect x={-8} y={-34} width={16} height={9} rx={2} fill="#2E3E34" />
      <rect x={-5} y={-25} width={10} height={5} fill="#A8683A" />
      <rect x={-15} y={-21} width={30} height={62} rx={9} fill="#C27F48" />
      <path d="M-15 14H15V32A9 9 0 0 1 6 41H-6A9 9 0 0 1-15 32Z" fill="#94552B" />
      <rect x={-10} y={-9} width={20} height={18} rx={3} fill="#FAF8F2" />
      <rect x={-10} y={-9} width={20} height={5} rx={2} fill="#C9705A" />
      <rect x={-6} y={0} width={12} height={2.6} rx={1.3} fill="#17251C" opacity={0.7} />
      <rect x={-11} y={-17} width={3} height={50} rx={1.5} fill="#FFFFFF" opacity={0.35} />
    </Art>
  );
}

/** Sunscreens, lotions. */
export function TubeArt(props: ArtProps) {
  return (
    <Art {...props}>
      <rect x={-15} y={-44} width={30} height={7} rx={2} fill="#D99A3D" />
      <path d="M-14-38H14L12 22H-12Z" fill="#F2C46D" />
      <rect x={-10} y={22} width={20} height={20} rx={5} fill="#1F4A33" />
      <circle cx={0} cy={-15} r={6} fill="#FAF8F2" />
      <path
        d="M0-26V-24M0-6V-4M-11-15H-9M9-15H11M-7.8-22.8L-6.4-21.4M6.4-8.6L7.8-7.2M7.8-22.8L6.4-21.4M-6.4-8.6L-7.8-7.2"
        stroke="#FAF8F2"
        strokeWidth={2}
        strokeLinecap="round"
      />
      <rect x={-8} y={2} width={16} height={3} rx={1.5} fill="#1F4A33" opacity={0.7} />
      <rect x={-6} y={8} width={12} height={2.4} rx={1.2} fill="#1F4A33" opacity={0.4} />
      <rect x={-10} y={-34} width={3} height={50} rx={1.5} fill="#FFFFFF" opacity={0.35} />
    </Art>
  );
}

/** Treatments, niacinamide. */
export function PumpArt(props: ArtProps) {
  return (
    <Art {...props}>
      <path d="M-4-44H11V-40H4V-34H-4Z" fill="#17251C" />
      <rect x={-6} y={-34} width={12} height={9} rx={1.5} fill="#2E3E34" />
      <rect x={-14} y={-25} width={28} height={67} rx={7} fill="#FFFFFF" stroke="#E4DECF" strokeWidth={1.5} />
      <rect x={-13.25} y={-6} width={26.5} height={26} fill="#E3EBD6" />
      <path d="M0-1C3 3 5 6 5 9A5 5 0 0 1-5 9C-5 6-3 3 0-1Z" fill="#3D6B47" />
      <rect x={-7} y={27} width={14} height={2.6} rx={1.3} fill="#B9C2BC" />
    </Art>
  );
}

/** Moisturizers, masks. Drawn low and wide in the shared frame. */
export function JarArt(props: ArtProps) {
  return (
    <Art {...props}>
      <rect x={-20} y={-16} width={40} height={13} rx={4} fill="#1F4A33" />
      <rect x={-22} y={-4} width={44} height={34} rx={9} fill="#F5EEDC" stroke="#E4DECF" strokeWidth={1.5} />
      <rect x={-12} y={5} width={24} height={14} rx={3} fill="#FFFFFF" />
      <path d="M-5 16C-7 10-3 6 5 8C5 13 1 16-5 16Z" fill="#3D6B47" />
      <rect x={-17} y={-1} width={3} height={26} rx={1.5} fill="#FFFFFF" opacity={0.6} />
    </Art>
  );
}

/** Cleansers, toners. */
export function CleanserArt(props: ArtProps) {
  return (
    <Art {...props}>
      <rect x={-7} y={-44} width={14} height={11} rx={3} fill="#3D6B47" />
      <rect x={-10} y={-34} width={20} height={5} rx={1.5} fill="#2F5838" />
      <path d="M-12-29H12V35A7 7 0 0 1 5 42H-5A7 7 0 0 1-12 35Z" fill="#DCE7EE" />
      <circle cx={-3} cy={-12} r={4} fill="#FFFFFF" opacity={0.85} />
      <circle cx={4} cy={-4} r={2.6} fill="#FFFFFF" opacity={0.85} />
      <circle cx={-1} cy={2} r={1.8} fill="#FFFFFF" opacity={0.85} />
      <rect x={-7} y={14} width={14} height={3} rx={1.5} fill="#1F4A33" opacity={0.6} />
      <rect x={-5} y={20} width={10} height={2.4} rx={1.2} fill="#1F4A33" opacity={0.35} />
    </Art>
  );
}

/** The four-point sparkle the illustrations scatter around (fill from currentColor). */
const SPARK = "M0-11C1.2-3.5 3.5-1.2 11 0C3.5 1.2 1.2 3.5 0 11C-1.2 3.5-3.5 1.2-11 0C-3.5-1.2-1.2-3.5 0-11Z";

/** The scan-viewfinder glyph from the app's Scan action. */
export function ScanGlyph({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  return (
    <svg x={x} y={y} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8.5 9v6M11 9v6M13.5 9v6M15.5 9v6"
        fill="none"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Twinkling sparkles in the theme's mark color. */
export function Sparkles({ items }: { items: { x: number; y: number; s: number; d: string }[] }) {
  return (
    <g fill="var(--mark)">
      {items.map(({ x, y, s, d }) => (
        <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
          <path d={SPARK} className={`nw-twinkle ${d}`} />
        </g>
      ))}
    </g>
  );
}
