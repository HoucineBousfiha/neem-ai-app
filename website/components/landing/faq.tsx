"use client";

import { motion } from "motion/react";
import Link from "next/link";

import { ChevronDownIcon } from "@/components/icons";
import { riseChild, staggerInView } from "@/components/motion";

import { SectionHeading } from "./parts";

const FAQ: { q: string; a: React.ReactNode }[] = [
  {
    q: "Do I need to upload a selfie?",
    a: "No. Neem never asks for a photo of you. You choose one of 18 realistic AI face models, from fair to deep skin, describe your skin, and the simulation is shown on that model.",
  },
  {
    q: "Is Neem a medical device?",
    a: "No. Neem shows AI-generated cosmetic previews for information only. It doesn’t diagnose, treat or give medical advice, and real results vary. For any skin condition, talk to a dermatologist.",
  },
  {
    q: "How does Neem decide how my skin could change?",
    a: "Neem reads the product’s label — its ingredients, claims and category — and compares it with your skin profile. The simulation stays conservative when the evidence is weak, and only shows change for the concerns the product targets.",
  },
  {
    q: "Can I use it in my language?",
    a: "Yes. The app is available in English, French and Arabic, and the AI writes your profile, product analysis and summaries in the language you pick.",
  },
  {
    q: "What happens after my free simulation?",
    a: "Your free simulation stays saved, with Day 0 and Day 90. Neem Plus unlocks Day 30 and 60, up to 5 simulations a day, the Neem AI assistant, your Skincare Report and side-by-side comparisons of your simulations.",
  },
  {
    q: "What is the Skincare Report?",
    a: "A PDF of your skin profile, scanned products, routine, journey and simulations, for all your history or the last 7, 30 or 90 days, or for a single simulation from History, in your language. It’s part of Neem Plus. Neem makes it on your phone and doesn’t keep a copy: save it or share it from your share sheet. It’s for your personal records, not a medical document.",
  },
  {
    q: "What is the Neem AI assistant?",
    a: "A skincare assistant included with Neem Plus. Ask about your skin, a product you scanned, your routine or a past simulation, typing or speaking in English, French or Arabic, and it answers from your own Neem data. It can also prepare your Skincare Report as a PDF. It can start a simulation or update a routine, but only after you tap Confirm. It gives general information, not medical advice.",
  },
  {
    q: "How do I cancel my subscription?",
    a: "Neem Plus is managed by the App Store or Google Play. Cancel in your store account settings at least 24 hours before the renewal date. Deleting your Neem account does not cancel the subscription.",
  },
  {
    q: "How is my data handled?",
    a: (
      <>
        Your product photos and generated images are stored privately, and you can delete your account and data from the app at any time.
        Read the{" "}
        <Link href="/privacy" className="font-medium text-mark underline underline-offset-2">
          Privacy Policy
        </Link>
        .
      </>
    ),
  },
];

export function Faq() {
  return (
    <section id="faq" className="relative scroll-mt-6 py-20 sm:py-24">
      <div className="mx-auto max-w-[820px] px-6">
        <SectionHeading title="Questions, answered" subtitle="Everything you need to know before your first simulation." />
        <motion.div className="mt-12 space-y-3" {...staggerInView(0.08)}>
          {FAQ.map((item, i) => (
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
              <div className="pe-12 pb-6 text-[14.5px] leading-relaxed text-foreground-muted">{item.a}</div>
            </motion.details>
          ))}
        </motion.div>
        <p className="mt-8 text-center text-[14px] text-foreground-muted">
          Still have a question?{" "}
          <Link href="/contact" className="font-semibold text-mark underline underline-offset-2">
            Contact us
          </Link>
        </p>
      </div>
    </section>
  );
}
