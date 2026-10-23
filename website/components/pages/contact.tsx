import Link from "next/link";

import { ContactForm } from "@/components/contact-form";
import { Footer } from "@/components/footer";
import { ArrowRightIcon, ShieldIcon, SparklesIcon } from "@/components/icons";
import { Backdrop } from "@/components/landing/parts";
import { Navbar } from "@/components/navbar";
import { images } from "@/lib/imagekit";
import { Rich } from "@/components/rich";
import { getDict, localeHref, type Locale } from "@/lib/i18n";
import { legal } from "@/lib/site";

export function ContactPage({ locale }: { locale: Locale }) {
  const t = getDict(locale).contact;
  const privacyEmail = legal.privacyEmail.replace(/[[\]]/g, "");
  return (
    <>
      <Navbar />
      <main>
        <header className="relative overflow-hidden">
          <Backdrop src={images.heroBackdrop} preload imageClassName="object-cover object-[80%_40%] opacity-70" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-r from-canvas via-canvas/85 to-canvas/30" />
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-canvas" />
          <div className="relative mx-auto max-w-[1180px] px-6 pt-36 pb-12 sm:pt-44 sm:pb-16">
            <p className="text-[12px] font-semibold tracking-[0.16em] text-tagline uppercase">{t.eyebrow}</p>
            <h1 className="mt-4 font-display text-[44px] leading-[1.05] font-semibold tracking-[-0.02em] text-heading sm:text-[60px]">
              {t.title}
            </h1>
            <p className="mt-5 max-w-[560px] text-[16px] leading-relaxed text-foreground-muted">{t.intro}</p>
          </div>
        </header>

        <div className="mx-auto grid max-w-[1180px] gap-8 px-6 pb-24 lg:grid-cols-[1fr_340px] lg:gap-10">
          <ContactForm supportEmail={legal.supportEmail} />

          <aside className="space-y-5">
            <section className="glass rounded-[24px] p-6">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-heading">
                <SparklesIcon size={16} className="text-mark" /> {t.quick}
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-foreground-muted">{t.quickIntro}</p>
              <ul className="mt-3 space-y-1">
                {t.quickItems.map((item) => (
                  <li key={item.anchor}>
                    <Link
                      href={`${localeHref(locale, "/support")}#${item.anchor}`}
                      className="group flex items-center justify-between rounded-xl px-2 py-2 text-[13.5px] text-foreground transition-colors hover:bg-highlight/60 hover:text-heading">
                      {item.label}
                      <ArrowRightIcon size={14} className="text-mark transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section className="glass rounded-[24px] p-6">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-heading">
                <ShieldIcon size={16} className="text-mark" /> {t.privacy}
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-foreground-muted">
                <Rich
                  text={t.privacyBody}
                  tags={{
                    mail: (
                      <a href={`mailto:${privacyEmail}`} dir="ltr" className="font-medium text-mark underline underline-offset-2">
                        {privacyEmail}
                      </a>
                    ),
                    b: (text) => <strong>{text}</strong>,
                  }}
                />
              </p>
            </section>

            <p className="px-2 text-[12.5px] leading-relaxed text-foreground-subtle">
              {t.reply}
            </p>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}
