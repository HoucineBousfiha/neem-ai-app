"use client";

import { motion } from "motion/react";
import Link from "next/link";

import { ChevronDownIcon } from "@/components/icons";
import { useLocale } from "@/components/locale";
import { riseChild, staggerInView } from "@/components/motion";
import { Rich } from "@/components/rich";

import { SectionHeading } from "./parts";

// Questions and answers per language: faq.items in lib/i18n/dict.
export function Faq() {
  const { t, href } = useLocale();
  return (
    <section id="faq" className="relative scroll-mt-6 py-20 sm:py-24">
      <div className="mx-auto max-w-[820px] px-6">
        <SectionHeading title={t.faq.title} subtitle={t.faq.subtitle} />
        <motion.div className="mt-12 space-y-3" {...staggerInView(0.08)}>
          {t.faq.items.map((item, i) => (
            <motion.details
              variants={riseChild}
              key={item.q}
              name="faq"
              open={i === 0}
              className="glass-lite reveal group rounded-[22px] px-6 transition-shadow open:shadow-[0_20px_44px_-28px_var(--glass-shadow)]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[15.5px] font-medium text-heading [&::-webkit-details-marker]:hidden">
                {item.q}
                <span className="glass-lite flex size-8 shrink-0 items-center justify-center rounded-full text-mark transition-transform duration-300 group-open:rotate-180">
                  <ChevronDownIcon size={16} />
                </span>
              </summary>
              <div className="pe-12 pb-6 text-[14.5px] leading-relaxed text-foreground-muted">
                <Rich
                  text={item.a}
                  tags={{
                    link: (text) => (
                      <Link href={href("/privacy")} className="font-medium text-mark underline underline-offset-2">
                        {text}
                      </Link>
                    ),
                  }}
                />
              </div>
            </motion.details>
          ))}
        </motion.div>
        <p className="mt-8 text-center text-[14px] text-foreground-muted">
          {t.faq.still}{" "}
          <Link href={href("/contact")} className="font-semibold text-mark underline underline-offset-2">
            {t.faq.contact}
          </Link>
        </p>
      </div>
    </section>
  );
}
