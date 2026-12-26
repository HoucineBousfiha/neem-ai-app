"use client";

import { useState } from "react";

import { CameraIcon, CloseIcon } from "@/components/icons";
import { type Photo, PHOTO_TYPES, readPhoto } from "@/lib/seller/photos";

import { useSeller } from "./seller-context";

/** Reads chosen files into photos; one the browser can't read is left out, and said. */
function useReadPhotos() {
  const { say, w } = useSeller();
  return async (files: File[]) => {
    const read = await Promise.allSettled(files.map(readPhoto));
    if (read.some((result) => result.status === "rejected")) say({ id: "photo", tone: "bad", title: w.photoUnreadable, body: w.photoUnreadableBody });
    return read.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  };
}

/** Where photos are dropped or chosen. */
function DropZone({ multiple, label, hint, className, onFiles, invalid }: { multiple: boolean; label: string; hint?: string; className: string; onFiles: (photos: Photo[]) => void; invalid?: boolean }) {
  const read = useReadPhotos();
  const [over, setOver] = useState(false);
  const take = async (list: FileList | null) => {
    const files = [...(list ?? [])];
    if (files.length > 0) onFiles(await read(multiple ? files : files.slice(0, 1)));
  };
  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        take(event.dataTransfer.files);
      }}
      className={`flex flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-3 text-center outline-mark hover:border-mark hover:bg-highlight has-focus-visible:outline-2 ${over ? "border-mark bg-highlight" : invalid ? "border-danger bg-surface" : "border-line bg-surface"} ${className}`}>
      <CameraIcon size={26} className="text-mark" />
      <span className="text-[14.5px] font-semibold text-heading">{label}</span>
      {hint && <span className="text-[13px] leading-snug text-foreground-muted">{hint}</span>}
      <input
        type="file"
        accept={PHOTO_TYPES}
        multiple={multiple}
        onChange={(event) => {
          take(event.target.files);
          // The same file can be chosen again after it was removed.
          event.target.value = "";
        }}
        className="sr-only"
      />
    </label>
  );
}

/** A product's photos: the first is the main one, and any other can take its place. */
export function PhotosField({ photos, onChange, onMain, max, invalid }: { photos: Photo[]; onChange: (update: (now: Photo[]) => Photo[]) => void; onMain?: () => void; max: number; invalid?: boolean }) {
  const { t, w } = useSeller();
  const add = (more: Photo[]) => onChange((now) => [...now, ...more].slice(0, max));
  if (photos.length === 0) return <DropZone multiple label={w.photosChoose} hint={w.photosHint} className="min-h-[220px]" onFiles={add} invalid={invalid} />;
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {photos.map((photo, index) => (
        <li key={photo.id} className="relative aspect-square overflow-hidden rounded-xl border border-line bg-[var(--neem-stage)]">
          {/* A photo of this browser, not on ImageKit yet. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="" className="size-full object-cover" />
          <button
            type="button"
            onClick={() => onChange((now) => now.filter((item) => item.id !== photo.id))}
            aria-label={t("market.newProduct.removePhoto")}
            title={t("market.newProduct.removePhoto")}
            className="absolute end-2 top-2 flex size-9 items-center justify-center rounded-full border border-line bg-surface text-heading hover:bg-surface-muted hover:text-danger">
            <CloseIcon size={16} />
          </button>
          {index === 0 ? (
            <span className="absolute start-2 bottom-2 rounded-full bg-brand px-3 py-1 text-[12.5px] font-semibold text-on-brand">{t("market.newProduct.mainPhoto")}</span>
          ) : (
            <button type="button" onClick={() => {
                onMain?.();
                onChange((now) => [photo, ...now.filter((item) => item.id !== photo.id)]);
              }}
              className="absolute inset-x-2 bottom-2 rounded-full border border-line bg-surface px-2 py-1.5 text-[12.5px] leading-tight font-semibold text-heading hover:bg-highlight">
              {w.makeMain}
            </button>
          )}
        </li>
      ))}
      {photos.length < max && (
        <li>
          <DropZone multiple label={w.photosChoose} hint={t("market.newProduct.photoCount", { count: photos.length, max })} className="aspect-square h-full w-full" onFiles={add} />
        </li>
      )}
    </ul>
  );
}

/** One photo of a document, shown whole. */
export function DocumentPhoto({ label, hint, photo, onChange, invalid }: { label: string; hint: string; photo: Photo | null; onChange: (photo: Photo) => void; invalid?: boolean }) {
  const { w } = useSeller();
  const read = useReadPhotos();
  const take = (photos: Photo[]) => photos[0] && onChange(photos[0]);
  return (
    <div>
      <p className="text-[14px] font-medium text-heading">{label}</p>
      <p className="mt-0.5 mb-2 text-[13px] text-foreground-muted">{hint}</p>
      {photo ? (
        <div className="flex items-center gap-4 rounded-xl border border-line bg-surface p-3">
          {/* A photo of this browser, sent only with the request. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="" className="h-24 w-32 shrink-0 rounded-lg bg-[var(--neem-stage)] object-contain" />
          <label className="rounded-full border border-line bg-surface-muted px-4 py-2 text-[14px] font-semibold text-heading outline-mark hover:border-mark hover:bg-highlight has-focus-visible:outline-2">
            {w.changePhoto}
            <input
              type="file"
              accept={PHOTO_TYPES}
              onChange={async (event) => {
                const files = [...(event.target.files ?? [])];
                event.target.value = "";
                take(await read(files));
              }}
              className="sr-only"
            />
          </label>
        </div>
      ) : (
        <DropZone multiple={false} label={w.chooseBadge} className="min-h-[104px]" onFiles={take} invalid={invalid} />
      )}
    </div>
  );
}
