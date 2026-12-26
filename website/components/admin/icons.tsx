// The dashboard's icons: 18 px, one stroke. Only for navigation and tools, never on action buttons.
const PATHS = {
  home: "M3 9.5 9 4l6 5.5M4.5 8.5V15h9V8.5",
  bag: "M4 6.5h10l.8 8.5H3.2L4 6.5ZM6.5 8V5.5a2.5 2.5 0 0 1 5 0V8",
  scale: "M9 3v12M5.5 15h7M4 5.5h10M4 5.5 2 10h4L4 5.5ZM14 5.5 12 10h4l-2-4.5Z",
  box: "M9 2.75 15 6v6l-6 3.25L3 12V6l6-3.25ZM3.2 6.1 9 9.2l5.8-3.1M9 9.2v6",
  check: "M4 3.5h10v11H4zM6.5 9l1.8 1.8 3.4-3.6",
  pencil: "M3.5 14.5 4.2 11.6 11.8 4l2.2 2.2-7.6 7.6-2.9.7ZM10.3 5.5l2.2 2.2",
  flag: "M4.5 15.5V3M4.5 3.5h9l-2 3 2 3h-9",
  tag: "M3 3.5h5.5l6 6-5.5 5.5-6-6V3.5ZM6 6.5h.01",
  star: "m9 3 1.8 3.8 4.2.6-3 2.9.7 4.2L9 12.5l-3.7 2 .7-4.2-3-2.9 4.2-.6L9 3Z",
  grid: "M3.5 3.5h4.5V8H3.5zM10 3.5h4.5V8H10zM3.5 10h4.5v4.5H3.5zM10 10h4.5v4.5H10z",
  store: "M3 7.5 4 3.5h10l1 4M3 7.5a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0M4 9.5V14.5h10V9.5M7.5 14.5v-3h3v3",
  shield: "M9 2.75 14.5 5v4c0 3-2.3 5.2-5.5 6.25C5.8 14.2 3.5 12 3.5 9V5L9 2.75ZM6.75 9l1.6 1.6 3-3.2",
  users: "M7 8.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM2.5 14.5c.3-2.5 2-4 4.5-4s4.2 1.5 4.5 4M11.8 3.8a2.4 2.4 0 0 1 0 4.5M13 10.9c1.5.500 2.4 1.8 2.6 3.6",
  phone: "M4 3h2.6l1.3 3.2-1.6 1.3a8.5 8.5 0 0 0 4.2 4.2l1.3-1.6L15 11.4V14a1.2 1.2 0 0 1-1.3 1.2A11.2 11.2 0 0 1 2.8 4.3 1.2 1.2 0 0 1 4 3Z",
  chat: "M3 4h12v8.5H8.5L5.5 15v-2.5H3V4Z",
  pin: "M9 15.5c3-3 4.75-5.3 4.75-7.75a4.75 4.75 0 0 0-9.5 0C4.25 10.2 6 12.5 9 15.5ZM9 9.25a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5Z",
  clock: "M9 15.25a6.25 6.25 0 1 0 0-12.5 6.25 6.25 0 0 0 0 12.5ZM9 5.5V9l2.5 1.5",
  menu: "M3 5h12M3 9h12M3 13h12",
  refresh: "M14.5 9a5.5 5.5 0 1 1-1.7-4M14.5 2.75V5.5h-2.75",
  search: "M8 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10ZM11.7 11.7 15 15",
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className ?? ""}`} aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
