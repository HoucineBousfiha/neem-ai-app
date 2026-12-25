import Image from "next/image";
import Link from "next/link";

import { BoxIcon, CalendarIcon, CashIcon, ChatIcon, PhoneIcon, SparklesIcon } from "@/components/icons";
import { StoreBadges } from "@/components/landing/parts";
import { images } from "@/lib/imagekit";
import type { translators } from "@/lib/market/t";

import { FaceExample } from "./face-example";
import { CARD, SECONDARY } from "./parts";

// Home's banners. Words stand in the quiet part of each photo; photos mirror in Arabic, so the quiet
// part stays on the side where reading starts.

type Say = ReturnType<typeof translators>;
type Href = (path: string) => string;

/** A main button over a photo or a deep green band. */
const ON_GREEN = "inline-flex min-h-12 items-center justify-center rounded-full bg-on-brand px-6 text-center text-[15px] font-semibold text-brand-deep hover:bg-white active:brightness-95 focus-visible:outline-on-brand";
const ZOOM = "object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100";

/** The opening: Neem starts from your skin, then the way in, with two shorter ways beside it. */
export function Opening({ web, href, under }: { web: Say["web"]; href: Href; under: { price: string; body: string; query: string } | null }) {
  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section className="relative -mx-4 -mt-4 flex min-h-[300px] flex-col justify-end overflow-hidden bg-brand-deep p-5 sm:mx-0 sm:mt-0 sm:min-h-[360px] sm:justify-center sm:rounded-2xl sm:p-10 lg:min-h-[400px] xl:flex-row xl:items-center xl:justify-between xl:gap-8">
        <Image src={images.marketLeaves} alt="" fill sizes="(min-width: 1024px) 920px, 100vw" loading="eager" fetchPriority="high" className="object-cover object-[78%_50%] rtl:-scale-x-100 sm:object-right" />
        {/* Only under the words. */}
        <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/85 via-black/60 to-black/40 sm:bg-linear-to-r sm:from-black/65 sm:via-black/50 sm:to-transparent xl:from-black/45 xl:via-black/20 xl:to-60% rtl:sm:bg-linear-to-l" />
        <div className="relative max-w-[440px]">
          <h1 className="text-[32px] leading-[1.12] font-semibold tracking-[-0.015em] text-balance text-on-brand sm:text-[44px] rtl:leading-[1.3] rtl:tracking-normal">{web("intro")}</h1>
          <p className="mt-3 max-w-[390px] text-[15.5px] leading-relaxed text-pretty text-on-brand sm:text-[17px]">{web("introBody")}</p>
          <Link href={href("/explore")} className={`${ON_GREEN} mt-5 sm:mt-7`}>
            {web("heroAction")}
          </Link>
        </div>
        <Smart web={web} href={href} />
      </section>
      <div className={`grid gap-3 sm:gap-4 ${under ? "grid-cols-2 lg:grid-cols-1" : ""}`}>
        {under && <PhotoTile href={`${href("/explore")}?${under.query}`} title={web("underTitle", { price: under.price })} body={under.body} photo={images.marketCreams} position="object-[60%_70%]" />}
        <PhotoTile href={`${href("/explore")}?sort=newest`} title={web("newTitle")} body={web("newBody")} photo={images.marketSerum} position="object-center" />
      </div>
    </div>
  );
}

/** What Neem does beyond selling: a panel over the leaves on wide screens, short links under the words elsewhere. */
function Smart({ web, href }: { web: Say["web"]; href: Href }) {
  const does = [
    { to: "#try", Icon: SparklesIcon, title: web("smartTry"), body: web("smartTryBody") },
    { to: href("/#features"), Icon: ChatIcon, title: web("smartAsk"), body: web("smartAskBody") },
    { to: href("/#routine"), Icon: CalendarIcon, title: web("smartRoutine"), body: web("smartRoutineBody") },
  ];
  return (
    <div className="relative mt-6 xl:mt-0 xl:w-[292px] xl:shrink-0 xl:rounded-2xl xl:border xl:border-white/15 xl:bg-black/50 xl:p-2.5 xl:backdrop-blur-md">
      <p className="mb-1 text-[13px] text-on-brand/85 xl:mb-0 xl:px-3 xl:pt-2 xl:pb-1">{web("inApp")}</p>
      <ul className="grid grid-cols-3 gap-x-3 sm:flex sm:flex-wrap sm:gap-x-5 xl:block">
        {does.map(({ to, Icon, title, body }) => (
          <li key={to}>
            <Link href={to} className="flex min-h-11 flex-col gap-1.5 rounded-xl py-1.5 text-on-brand max-xl:hover:underline max-xl:underline-offset-4 sm:flex-row sm:items-center sm:gap-2 transition-colors focus-visible:outline-on-brand xl:items-start xl:gap-3 xl:px-3 xl:py-3 xl:hover:bg-white/10">
              <Icon size={20} className="shrink-0 xl:mt-0.5" />
              <span>
                <span className="block text-[14.5px] leading-snug font-semibold xl:text-[15.5px]">{title}</span>
                <span className="mt-0.5 hidden text-[13.5px] leading-snug text-on-brand/85 xl:block">{body}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PhotoTile({ href, title, body, photo, position }: { href: string; title: string; body: string; photo: string; position: string }) {
  return (
    <Link href={href} className={`${CARD} group flex flex-col-reverse justify-end overflow-hidden rounded-2xl hover:border-mark/40 sm:grid sm:min-h-[132px] sm:grid-cols-[minmax(0,1fr)_42%]`}>
      <span className="flex flex-col p-3.5 sm:justify-center sm:p-5">
        <span className="text-[16px] leading-snug font-semibold text-balance text-heading sm:text-[19px]">{title}</span>
        <span className="mt-1 text-[13.5px] leading-snug text-foreground-muted">{body}</span>
      </span>
      <span className="relative h-[96px] overflow-hidden sm:h-auto">
        <Image src={photo} alt="" fill sizes="(min-width: 1024px) 200px, 50vw" loading="eager" className={`${ZOOM} ${position} dark:brightness-[0.82]`} />
      </span>
    </Link>
  );
}

/** The lowered prices, on their own ground: how much, then the products. `percent` is the real largest one.
 * With a `few` products the words take the room they leave. */
export function DealsBand({ title, percent, few, web, href, children }: { title: string; percent: number; few: boolean; web: Say["web"]; href: Href; children: React.ReactNode }) {
  return (
    <section className={`-mx-4 grid gap-5 bg-highlight px-4 py-6 sm:mx-0 sm:rounded-2xl sm:p-6 lg:gap-7 ${few ? "lg:grid-cols-[minmax(0,1fr)_auto] lg:ps-10" : "lg:grid-cols-[230px_minmax(0,1fr)]"}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:flex-col lg:flex-nowrap lg:items-start lg:justify-center">
        <div>
          <h2 className="text-[16px] font-semibold text-mark">{title}</h2>
          <p className={`mt-1 text-[27px] leading-[1.12] font-semibold text-balance text-heading rtl:leading-[1.3] ${few ? "lg:text-[52px]" : "lg:text-[36px]"}`}>{web("dealsUpTo", { percent })}</p>
          <p className="mt-2 text-[14px] leading-relaxed text-foreground">{web("dealsBody")}</p>
        </div>
        <Link href={`${href("/explore")}?deal=1`} className={`${SECONDARY} bg-surface`}>
          {web("dealsAction")}
        </Link>
      </div>
      {children}
    </section>
  );
}

/** The ways in by skin concern: big words to tap, each with how many products it has. */
export function ConcernPicker({ concerns, say, href }: { concerns: { id: string; count: number }[]; say: Say; href: Href }) {
  const { t, web, concern } = say;
  return (
    <section className={`${CARD} grid overflow-hidden rounded-2xl lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]`}>
      <div className="relative flex min-h-[170px] flex-col justify-center overflow-hidden p-5 sm:p-8">
        <Image src={images.marketWall} alt="" fill sizes="(min-width: 1024px) 480px, 100vw" className="object-cover object-[50%_35%] rtl:-scale-x-100 dark:hidden" />
        <Image src={images.marketWallDark} alt="" fill sizes="(min-width: 1024px) 480px, 100vw" className="hidden object-cover object-[50%_35%] rtl:-scale-x-100 dark:block" />
        <div className="relative max-w-[290px]">
          <h2 className="text-[25px] leading-[1.15] font-semibold text-balance text-heading sm:text-[30px] rtl:leading-[1.35]">{web("concernTitle")}</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-foreground">{web("concernBody")}</p>
        </div>
      </div>
      <ul className="grid grid-cols-2 content-center gap-x-6 px-5 py-3 sm:grid-cols-3 sm:p-6">
        {concerns.map((entry) => (
          <li key={entry.id}>
            <Link href={`${href("/explore")}?concern=${entry.id}`} className="group flex min-h-[64px] flex-col justify-center">
              <span className="text-[16.5px] leading-tight font-semibold text-heading underline-offset-4 group-hover:text-mark group-hover:underline sm:text-[18px]">{concern(entry.id)}</span>
              <span className="mt-0.5 text-[13px] text-foreground-muted">{t(entry.count === 1 ? "explore.resultsOne" : "explore.resultsMany", { count: entry.count })}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What only Neem has: the preview over 90 days, shown on the app's own example. */
export function TryBand({ web, href }: { web: Say["web"]; href: Href }) {
  return (
    <section id="try" className="-mx-4 grid scroll-mt-[calc(var(--bar)+16px)] overflow-hidden bg-brand-deep sm:mx-0 sm:rounded-2xl md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <div className="flex flex-col justify-center p-5 py-8 sm:p-10">
        <h2 className="max-w-[480px] text-[27px] leading-[1.14] font-semibold tracking-[-0.01em] text-balance text-on-brand sm:text-[36px] rtl:leading-[1.35] rtl:tracking-normal">{web("tryTitle")}</h2>
        <p className="mt-3 max-w-[440px] text-[15.5px] leading-relaxed text-on-brand">{web("tryBody")}</p>
        <div className="mt-6">
          <Link href={`${href("/explore")}?sim=1`} className={ON_GREEN}>
            {web("tryAction")}
          </Link>
        </div>
        {/* The page's one place for the stores: the preview is what needs the app. */}
        <StoreBadges onDark soon className="mt-6" />
        <p className="mt-6 text-[13px] text-on-brand/80">{web("tryNote")}</p>
      </div>
      <FaceExample className="h-[340px] md:h-auto md:min-h-[400px]" />
    </section>
  );
}

/** How an order goes, from the tap to the door. */
export function HowItWorks({ web }: { web: Say["web"] }) {
  const steps = [
    { Icon: BoxIcon, title: web("how1Title"), body: web("how1Body") },
    { Icon: PhoneIcon, title: web("how2Title"), body: web("how2Body") },
    { Icon: CashIcon, title: web("how3Title"), body: web("how3Body") },
  ];
  return (
    <section className="grid gap-x-10 gap-y-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.6fr)]">
      <h2 className="text-[24px] leading-[1.15] font-semibold text-balance text-heading sm:text-[28px] rtl:leading-[1.35]">{web("howTitle")}</h2>
      <ol className="grid gap-5 sm:grid-cols-3 sm:gap-8">
        {steps.map(({ Icon, title, body }) => (
          <li key={title} className="flex gap-3.5 sm:block">
            <Icon size={26} className="shrink-0 text-mark" />
            <div className="sm:mt-3">
              <h3 className="text-[16.5px] font-semibold text-heading">{title}</h3>
              <p className="mt-1 text-[14.5px] leading-relaxed text-foreground-muted">{body}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** For shops: the way into the seller area. */
export function SellBanner({ say, href }: { say: Say; href: Href }) {
  return (
    <section className="relative -mx-4 flex min-h-[250px] flex-col justify-end overflow-hidden bg-brand-deep p-5 sm:mx-0 sm:justify-center sm:rounded-2xl sm:p-10">
      <Image src={images.marketSell} alt="" fill sizes="(min-width: 1400px) 1352px, 100vw" className="object-cover object-[80%_50%] rtl:-scale-x-100" />
      <span aria-hidden className="absolute inset-0 bg-linear-to-t from-black/70 via-black/35 to-transparent sm:bg-linear-to-r sm:from-black/65 sm:via-black/40 sm:to-65% rtl:sm:bg-linear-to-l" />
      <div className="relative max-w-[440px]">
        <h2 className="text-[27px] leading-[1.15] font-semibold text-on-brand sm:text-[34px] rtl:leading-[1.35]">{say.t("home.sellTitle")}</h2>
        <p className="mt-2 text-[15.5px] leading-relaxed text-on-brand">{say.t("home.sellBody")}</p>
        <Link href={href("/seller")} className={`${ON_GREEN} mt-5`}>
          {say.web("openSeller")}
        </Link>
      </div>
    </section>
  );
}
