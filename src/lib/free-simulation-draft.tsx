import { createContext, type ReactNode, use, useState } from "react";

import type { SkinConcern } from "@/lib/skin-concerns";

/** The product photo from the scan step: a local file until it is uploaded for analysis. */
export type ProductPhoto = { uri: string; width: number; height: number; source: "camera" | "library" };

type Draft = {
  description: string;
  setDescription: (text: string) => void;
  concerns: ReadonlySet<SkinConcern>;
  toggleConcern: (concern: SkinConcern) => void;
  productPhoto: ProductPhoto | null;
  setProductPhoto: (photo: ProductPhoto | null) => void;
};

const DraftContext = createContext<Draft | null>(null);

/**
 * What the user entered across the free simulation steps. Lives in the flow's layout, so going
 * back a step and returning keeps it; the step that creates the skin profile reads it from here.
 */
export function FreeSimulationDraftProvider({ children }: { children: ReactNode }) {
  const [description, setDescription] = useState("");
  const [concerns, setConcerns] = useState<ReadonlySet<SkinConcern>>(new Set());
  const [productPhoto, setProductPhoto] = useState<ProductPhoto | null>(null);

  const toggleConcern = (concern: SkinConcern) =>
    setConcerns((current) => {
      const next = new Set(current);
      if (!next.delete(concern)) next.add(concern);
      return next;
    });

  return <DraftContext value={{ description, setDescription, concerns, toggleConcern, productPhoto, setProductPhoto }}>{children}</DraftContext>;
}

export function useFreeSimulationDraft() {
  const value = use(DraftContext);
  if (!value) throw new Error("useFreeSimulationDraft must be used inside the free-simulation layout");
  return value;
}
