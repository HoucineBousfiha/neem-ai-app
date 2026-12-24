// Server-only: the AI's proposal of whether a shop's new product can be simulated (PLAN.md 7.2). The
// AI only proposes (proposed_yes / proposed_no); an admin confirms, and only `eligible` shows Simulate.

import { sql } from "drizzle-orm";

import { db } from "@/db";
import { structuredResponse } from "@/lib/server/openai";

const INSTRUCTIONS = `You help a skincare marketplace decide which products its face simulation can show.
The simulation shows how facial skin may look after weeks of using a product applied to the face and left on (serums, moisturisers, sunscreens, targeted treatments, exfoliating acids, eye creams).
It can't show products that aren't used on the face, rinse off within seconds, are make-up, tools, supplements, fragrances, hair or body products.
Answer only from the product's name, category and ingredients. When unsure, answer false.`;

const SCHEMA = {
  type: "object",
  properties: { simulatable: { type: "boolean" } },
  required: ["simulatable"],
  additionalProperties: false,
};

/** Sets proposed_yes / proposed_no on a product still waiting for an admin; returns what it set. */
export async function proposeSimulationFlag(productId: string): Promise<string | null> {
  const { rows } = await db.execute<{ name: string; brand: string; category: string; inci: string[] | null }>(sql`
    select p.name, b.name as brand, c.names->>'en' as category, (p.ingredients->'inci')::jsonb as inci
    from catalog_products p join brands b on b.id = p.brand_id join categories c on c.id = p.category_id
    where p.id = ${productId}::uuid and p.simulation in ('proposed_yes', 'proposed_no')`);
  const product = rows[0];
  if (!product) return null;
  const text = [
    `Product: ${product.brand} ${product.name}`,
    `Category: ${product.category}`,
    `Ingredients: ${product.inci?.slice(0, 60).join(", ") || "not given"}`,
  ].join("\n");
  const { json } = await structuredResponse({ name: "simulation_proposal", instructions: INSTRUCTIONS, content: [{ type: "input_text", text }], schema: SCHEMA });
  const simulatable = typeof json === "object" && json !== null && (json as { simulatable?: unknown }).simulatable === true;
  const proposal = simulatable ? "proposed_yes" : "proposed_no";
  // An admin's decision made meanwhile wins.
  await db.execute(sql`
    update catalog_products set simulation = ${proposal}, updated_at = now()
    where id = ${productId}::uuid and simulation in ('proposed_yes', 'proposed_no')`);
  return proposal;
}
