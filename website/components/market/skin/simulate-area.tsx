import { readSearch } from "@/lib/data/marketplace";
import { currentArea } from "@/lib/market/city";

import { SimulatePage } from "./simulate";

const SHOWN = 12;

/** Simulate, with the products of the person's cities that it works on. */
export async function SimulateArea() {
  const { cards } = await readSearch("ai=0&sim=1", await currentArea());
  return <SimulatePage products={cards.slice(0, SHOWN)} />;
}
