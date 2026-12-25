import { NeemMark } from "@/components/brand";
import { Backdrop, StoreBadges } from "@/components/landing/parts";
import { getDict, type Locale } from "@/lib/i18n";
import { images } from "@/lib/imagekit";

/** Closing invitation under articles and the index: try a free simulation in the app. */
export function BlogCta({ locale }: { locale: Locale }) {
  const t = getDict(locale).blog.cta;
  return (
    <section className="relative overflow-hidden rounded-[32px] bg-[#0C2417] shadow-[0_50px_100px_-50px_rgba(11,58,36,0.8)]">
      <Backdrop src={images.showcaseBackdrop} className="rtl:-scale-x-100" imageClassName="object-cover object-[75%_50%]" dim={false} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A2015]/90 via-[#0A2015]/60 to-transparent rtl:bg-gradient-to-l"
      />
      <div className="relative px-7 py-12 sm:px-12 sm:py-14">
        <span className="flex size-12 items-center justify-center rounded-2xl border border-white/25 bg-white/10 backdrop-blur-md">
          <NeemMark size={32} tone="reversed" />
        </span>
        <h2 className="mt-6 max-w-[520px] font-display text-[30px] leading-[1.12] font-semibold tracking-[-0.015em] text-white sm:text-[38px]">
          {t.title}
        </h2>
        <p className="mt-3 max-w-[480px] text-[15px] leading-relaxed text-white/80">{t.body}</p>
        <StoreBadges className="mt-7" onDark />
      </div>
    </section>
  );
}
