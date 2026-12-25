"use client";

import { useEffect, useRef } from "react";

import { CloseIcon } from "@/components/icons";

import { useMarket } from "./context";

/**
 * A sheet from the bottom on a phone, a card in the middle on a computer. The browser's own dialog:
 * it traps the focus, closes with Escape and gives the focus back.
 */
type DialogProps = { open: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean };

export function Dialog(props: DialogProps) {
  const { t } = useMarket();
  return <DialogFrame {...props} closeLabel={t("quickAdd.close")} />;
}

/** The same dialog outside the marketplace's pages (the seller area), which name its close button. */
export function DialogFrame({ open, onClose, title, children, footer, wide = false, closeLabel }: DialogProps & { closeLabel: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onCancel={(event) => {
        // Escape asks the page first, which may want to keep what was typed.
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={`market-dialog m-0 mt-auto max-h-[88dvh] w-full max-w-none overflow-hidden rounded-t-2xl bg-canvas text-foreground sm:m-auto sm:rounded-2xl ${wide ? "sm:max-w-[640px]" : "sm:max-w-[460px]"}`}>
      {open && (
        <div className="flex max-h-[88dvh] flex-col">
          <header className="flex items-center justify-between gap-3 border-b border-line py-3 ps-5 pe-3">
            <h2 className="text-[17px] font-semibold text-heading">{title}</h2>
            <button type="button" onClick={onClose} aria-label={closeLabel} className="flex size-10 items-center justify-center rounded-full text-foreground-muted hover:bg-surface-muted hover:text-heading">
              <CloseIcon size={18} />
            </button>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
          {footer && <footer className="border-t border-line bg-surface p-4">{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
