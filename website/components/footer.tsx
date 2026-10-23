import Link from "next/link";

import { legal, nav } from "@/lib/site";

import { BrandLockup } from "./brand";
import { ThemeSwitcher } from "./theme";

export function Footer() {
  return (
    <footer className="relative border-t border-line bg-background/60">
      <div className="mx-auto grid max-w-[1180px] gap-10 px-6 py-14 md:grid-cols-[1.3fr_1fr_1fr_1.2fr]">
        <div>
          <BrandLockup />
          <p className="mt-5 max-w-xs text-[13.5px] leading-relaxed text-foreground-muted">
            See how a skincare product could work for your skin — before you start. AI-generated previews, not medical
            advice.
          </p>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold tracking-[0.14em] text-foreground-subtle uppercase">Product</h2>
          <ul className="mt-4 space-y-2.5">
            {nav
              .filter((item) => item.href.startsWith("/#"))
              .map((item) => (
                <li key={item.id}>
                  <Link href={item.href} className="text-[14px] text-foreground-muted transition-colors hover:text-heading">
                    {item.label}
                  </Link>
                </li>
              ))}
          </ul>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold tracking-[0.14em] text-foreground-subtle uppercase">Company</h2>
          <ul className="mt-4 space-y-2.5">
            <li>
              <Link href="/about" className="text-[14px] text-foreground-muted transition-colors hover:text-heading">
                About us
              </Link>
            </li>
            <li>
              <Link href="/blog" className="text-[14px] text-foreground-muted transition-colors hover:text-heading">
                Blog
              </Link>
            </li>
            <li>
              <Link href="/terms" className="text-[14px] text-foreground-muted transition-colors hover:text-heading">
                Terms of Service
              </Link>
            </li>
            <li>
              <Link href="/privacy" className="text-[14px] text-foreground-muted transition-colors hover:text-heading">
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link href="/support" className="text-[14px] text-foreground-muted transition-colors hover:text-heading">
                Help &amp; Support
              </Link>
            </li>
            <li>
              <Link href="/contact" className="text-[14px] text-foreground-muted transition-colors hover:text-heading">
                Contact us
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h2 className="text-[11px] font-semibold tracking-[0.14em] text-foreground-subtle uppercase">Appearance</h2>
          <div className="mt-4">
            <ThemeSwitcher />
          </div>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-2 px-6 py-6 text-[12.5px] text-foreground-subtle sm:flex-row sm:items-center sm:justify-between">
          <p>
            © 2026 {legal.entityName}. All rights reserved.
          </p>
          <p>Neem is not a medical device and does not provide medical advice.</p>
        </div>
      </div>
    </footer>
  );
}
