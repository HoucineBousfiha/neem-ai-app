import type { Metadata } from "next";
import Link from "next/link";

import { ContactForm } from "@/components/contact-form";
import { Footer } from "@/components/footer";
import { ArrowRightIcon, ShieldIcon, SparklesIcon } from "@/components/icons";
import { Backdrop } from "@/components/landing/parts";
import { Navbar } from "@/components/navbar";
import { images } from "@/lib/imagekit";
import { legal } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Email the Neem team: questions about your account, scans, simulations, routines or Neem Plus.",
};

const QUICK_ANSWERS = [
  { href: "/support#scanning", label: "A label can’t be read" },
  { href: "/support#simulations", label: "A simulation didn’t finish" },
  { href: "/support#routines", label: "Reminders don’t arrive" },
  { href: "/support#plus", label: "Restore or cancel Neem Plus" },
];

export default function ContactPage() {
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
            <p className="text-[12px] font-semibold tracking-[0.16em] text-tagline uppercase">Help · Contact</p>
            <h1 className="mt-4 font-display text-[44px] leading-[1.05] font-semibold tracking-[-0.02em] text-heading sm:text-[60px]">
              Contact us
            </h1>
            <p className="mt-5 max-w-[560px] text-[16px] leading-relaxed text-foreground-muted">
              A question, a problem, or an idea for Neem? Write to us and a person from the team will get back to you.
            </p>
          </div>
        </header>

        <div className="mx-auto grid max-w-[1180px] gap-8 px-6 pb-24 lg:grid-cols-[1fr_340px] lg:gap-10">
          <ContactForm supportEmail={legal.supportEmail} />

          <aside className="space-y-5">
            <section className="glass rounded-[24px] p-6">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-heading">
                <SparklesIcon size={16} className="text-mark" /> Quick answers
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-foreground-muted">These are answered in Help &amp; Support:</p>
              <ul className="mt-3 space-y-1">
                {QUICK_ANSWERS.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className="group flex items-center justify-between rounded-xl px-2 py-2 text-[13.5px] text-foreground transition-colors hover:bg-highlight/60 hover:text-heading">
                      {item.label}
                      <ArrowRightIcon size={14} className="text-mark transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>

            <section className="glass rounded-[24px] p-6">
              <h2 className="flex items-center gap-2 text-[14px] font-semibold text-heading">
                <ShieldIcon size={16} className="text-mark" /> Privacy requests
              </h2>
              <p className="mt-1.5 text-[13px] leading-relaxed text-foreground-muted">
                To access, correct or delete your data, email{" "}
                <a href={`mailto:${privacyEmail}`} className="font-medium text-mark underline underline-offset-2">
                  {privacyEmail}
                </a>{" "}
                from your account’s address. You can also delete your account in the app: <strong>Profile → Delete account</strong>.
              </p>
            </section>

            <p className="px-2 text-[12.5px] leading-relaxed text-foreground-subtle">
              We usually reply within {"[2 business days]"}. Neem doesn’t give medical advice: for a skin condition or a reaction to a product,
              please see a dermatologist.
            </p>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}
