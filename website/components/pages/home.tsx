import { Footer } from "@/components/footer";
import { Intro } from "@/components/intro";
import { Download } from "@/components/landing/download";
import { Faq } from "@/components/landing/faq";
import { Features } from "@/components/landing/features";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Pricing } from "@/components/landing/pricing";
import { Routine } from "@/components/landing/routine";
import { Showcase } from "@/components/landing/showcase";
import { Trust } from "@/components/landing/trust";
import { Widgets } from "@/components/landing/widgets";
import { Navbar } from "@/components/navbar";

/** The landing page, in the language of its layout (the sections read it from the locale context). */
export function HomePage() {
  return (
    <>
      <Intro />
      <Navbar />
      <main>
        <Hero />
        <HowItWorks />
        <Showcase />
        <Features />
        <Routine />
        <Widgets />
        <Trust />
        <Pricing />
        <Faq />
        <Download />
      </main>
      <Footer />
    </>
  );
}
