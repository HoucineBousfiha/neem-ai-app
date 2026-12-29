"use client";

import type { ProductDetail } from "@neem/lib/server/marketplace/catalog";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { ChevronDownIcon, CloseIcon } from "@/components/icons";

import { useMarket } from "./context";
import { ProductImage } from "./parts";
import { CARD_PHOTO } from "./product-card";
import { openedAt } from "./product-link";

/**
 * The photos: a row that swipes on a phone, with small ones beside it on a computer (resting on one
 * shows it). A tap opens the photo over the whole page.
 */
export function Gallery({ images, name, icon }: { images: ProductDetail["images"]; name: string; icon: string | null }) {
  const { t, web } = useMarket();
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  const card = openedAt(usePathname());
  const count = images.length;
  const stage = "relative -mx-4 overflow-hidden bg-[var(--neem-stage)] sm:mx-0 sm:rounded-xl sm:border sm:border-line";
  if (count === 0)
    return (
      <div className={`${stage} h-[260px] md:h-[420px]`}>
        <ProductImage path={null} icon={icon} sizes="100vw" />
      </div>
    );

  const show = (next: number) => {
    if (next < 0 || next >= count) return;
    const element = row.current!;
    // In Arabic the row runs from the right, below zero.
    const reading = getComputedStyle(element).direction === "rtl" ? -1 : 1;
    element.scrollTo({ left: reading * next * element.clientWidth, behavior: "instant" });
    setIndex(next);
  };
  const arrow = "absolute top-1/2 z-10 hidden size-11 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface text-heading opacity-0 transition-[opacity,background-color,border-color] hover:border-mark hover:bg-highlight group-hover:opacity-100 focus-visible:opacity-100 disabled:hidden pointer-fine:flex";
  return (
    <div className="min-w-0 lg:flex lg:gap-3">
      {count > 1 && (
        <ul className="no-scrollbar hidden max-h-[580px] w-[76px] shrink-0 flex-col gap-2.5 overflow-y-auto lg:flex">
          {images.map((image, i) => (
            <li key={image.path} className="shrink-0">
              <button
                type="button"
                aria-label={t("product.gallery", { index: i + 1, count })}
                aria-current={i === index}
                onClick={() => show(i)}
                onMouseEnter={() => show(i)}
                className={`block size-[72px] overflow-hidden rounded-lg border-2 ${i === index ? "border-mark" : "border-line"}`}>
                <ProductImage path={image.path} icon={icon} sizes="72px" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className={`${stage} group min-w-0 flex-1`}>
        <div
          ref={row}
          onScroll={(event) => {
            const element = event.currentTarget;
            const at = Math.round(Math.abs(element.scrollLeft) / element.clientWidth);
            if (at !== index) setIndex(Math.min(count - 1, at));
          }}
          className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain">
          {images.map((image, i) => (
            <button
              key={image.path}
              type="button"
              tabIndex={i === index ? 0 : -1}
              onClick={() => setOpen(true)}
              aria-label={t("product.openPhoto", { index: i + 1, count })}
              className="relative block aspect-square w-full sm:max-md:max-h-[560px] shrink-0 cursor-zoom-in snap-center snap-always">
              <ProductImage path={image.path} icon={icon} alt={name} sizes="(min-width: 1024px) 600px, (min-width: 768px) 55vw, 100vw" preload={i === 0} contain first={i === 0 && card?.imagePath === image.path ? CARD_PHOTO : undefined} />
            </button>
          ))}
        </div>
        {count > 1 && (
          <>
            <button type="button" disabled={index === 0} onClick={() => show(index - 1)} aria-label={web("previous")} className={`${arrow} start-3`}>
              <ChevronDownIcon size={18} className="rotate-90 rtl:-rotate-90" />
            </button>
            <button type="button" disabled={index === count - 1} onClick={() => show(index + 1)} aria-label={web("next")} className={`${arrow} end-3`}>
              <ChevronDownIcon size={18} className="-rotate-90 rtl:rotate-90" />
            </button>
            <span aria-hidden="true" className="pointer-events-none absolute end-3 bottom-3 rounded-full bg-black/55 px-2.5 py-1 text-[12.5px] font-medium text-white">
              <bdi dir="ltr">
                {index + 1} / {count}
              </bdi>
            </span>
          </>
        )}
      </div>
      <FullScreen images={images} name={name} index={index} setIndex={show} open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function FullScreen({ images, name, index, setIndex, open, onClose }: { images: ProductDetail["images"]; name: string; index: number; setIndex: (index: number) => void; open: boolean; onClose: () => void }) {
  const { t, web, locale } = useMarket();
  const ref = useRef<HTMLDialogElement>(null);
  const start = useRef<number | null>(null);
  const count = images.length;
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  const move = (by: number) => setIndex(index + by);
  // The next photo waits on the reading side: at the left in Arabic.
  const forward = locale === "ar" ? -1 : 1;
  const arrow = "absolute top-1/2 z-10 flex size-12 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/75 disabled:pointer-events-none disabled:opacity-30";
  return (
    <dialog
      ref={ref}
      aria-label={name}
      onClose={onClose}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") move(forward);
        if (event.key === "ArrowLeft") move(-forward);
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-black/95">
      {open && (
        <div
          // Two fingers zoom, as on any photo.
          className="relative size-full [touch-action:pan-y_pinch-zoom]"
          onPointerDown={(event) => {
            start.current = event.isPrimary ? event.clientX : null;
          }}
          onPointerUp={(event) => {
            const moved = start.current === null ? 0 : event.clientX - start.current;
            start.current = null;
            if (Math.abs(moved) > 50) move(moved < 0 ? forward : -forward);
          }}>
          <Image src={images[index]!.path} alt={t("product.gallery", { index: index + 1, count })} fill sizes="100vw" draggable={false} className="object-contain" />
          <button type="button" onClick={onClose} aria-label={t("product.closePhotos")} className="absolute end-4 top-4 z-10 flex size-12 items-center justify-center rounded-full bg-black/45 text-white hover:bg-black/75">
            <CloseIcon />
          </button>
          {count > 1 && (
            <>
              <button type="button" disabled={index === 0} onClick={() => move(-1)} aria-label={web("previous")} className={`${arrow} start-4`}>
                <ChevronDownIcon className="rotate-90 rtl:-rotate-90" />
              </button>
              <button type="button" disabled={index === count - 1} onClick={() => move(1)} aria-label={web("next")} className={`${arrow} end-4`}>
                <ChevronDownIcon className="-rotate-90 rtl:rotate-90" />
              </button>
            </>
          )}
        </div>
      )}
    </dialog>
  );
}
