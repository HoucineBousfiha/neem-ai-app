// DEMO DATA: placeholder listings and shops so Home shows what the marketplace will look like before
// real shops list products (P1, PLAN.md 7.6). Delete this file, and the Home sections that read it,
// once the catalog API serves real offers. Prices are in centimes, like the real data.

import type { LocalizedText } from "@/shared/marketplace";

/** Which category icon a placeholder product shows instead of a photo (category-icon.ts names). */
export type DemoKind = "serum" | "sunscreen" | "moisturiser" | "cleanser" | "toner" | "eye" | "mask" | "lip";

export type DemoShop = {
  id: string;
  name: string;
  initials: string;
  rating: number;
  reviews: number;
  products: number;
  city: LocalizedText;
  verified: boolean;
};

export type DemoProduct = {
  id: string;
  name: string;
  brand: string;
  kind: DemoKind;
  shopId: string;
  price: number;
  /** Price before a deal, when the listing is on offer. */
  wasPrice?: number;
  rating: number;
  simulatable: boolean;
};

const casablanca: LocalizedText = { en: "Casablanca", fr: "Casablanca", ar: "الدار البيضاء" };
const rabat: LocalizedText = { en: "Rabat", fr: "Rabat", ar: "الرباط" };
const marrakech: LocalizedText = { en: "Marrakech", fr: "Marrakech", ar: "مراكش" };
const tangier: LocalizedText = { en: "Tangier", fr: "Tanger", ar: "طنجة" };

export const DEMO_CITY = casablanca;

export const demoShops: DemoShop[] = [
  { id: "skinlab", name: "SkinLab Beauty", initials: "SL", rating: 4.8, reviews: 1240, products: 312, city: casablanca, verified: true },
  { id: "dermacare", name: "DermaCare", initials: "D", rating: 4.7, reviews: 860, products: 245, city: rabat, verified: true },
  { id: "argan", name: "Argan House", initials: "AH", rating: 4.6, reviews: 410, products: 98, city: marrakech, verified: true },
  { id: "pharma", name: "Pharma Nour", initials: "PN", rating: 4.5, reviews: 290, products: 520, city: tangier, verified: false },
];

export const shopById = (id: string) => demoShops.find((shop) => shop.id === id) ?? demoShops[0];

export const demoPopular: DemoProduct[] = [
  { id: "p1", name: "Niacinamide 10% + Zinc 1%", brand: "The Ordinary", kind: "serum", shopId: "skinlab", price: 14900, rating: 4.8, simulatable: true },
  { id: "p2", name: "Anthelios UVMune 400 SPF50+", brand: "La Roche-Posay", kind: "sunscreen", shopId: "dermacare", price: 18900, rating: 4.9, simulatable: true },
  { id: "p3", name: "Moisturising Cream", brand: "CeraVe", kind: "moisturiser", shopId: "pharma", price: 16500, rating: 4.7, simulatable: true },
  { id: "p4", name: "Effaclar Purifying Gel", brand: "La Roche-Posay", kind: "cleanser", shopId: "skinlab", price: 13900, rating: 4.6, simulatable: false },
];

export const demoDeals: DemoProduct[] = [
  { id: "d1", name: "Hyaluronic Acid 2% + B5", brand: "The Ordinary", kind: "serum", shopId: "argan", price: 11900, wasPrice: 14900, rating: 4.7, simulatable: true },
  { id: "d2", name: "Sensibio H2O", brand: "Bioderma", kind: "toner", shopId: "dermacare", price: 12900, wasPrice: 16900, rating: 4.8, simulatable: false },
  { id: "d3", name: "Cicaplast Lèvres B5", brand: "La Roche-Posay", kind: "lip", shopId: "pharma", price: 5900, wasPrice: 7900, rating: 4.5, simulatable: false },
];

export const demoNew: DemoProduct[] = [
  { id: "n1", name: "Eye Repair Cream", brand: "CeraVe", kind: "eye", shopId: "skinlab", price: 21900, rating: 4.6, simulatable: true },
  { id: "n2", name: "Argan Clay Mask", brand: "Argan House", kind: "mask", shopId: "argan", price: 9900, rating: 4.4, simulatable: true },
  { id: "n3", name: "Glow Toner 7%", brand: "The Ordinary", kind: "toner", shopId: "dermacare", price: 12500, rating: 4.7, simulatable: true },
  { id: "n4", name: "Hydro Boost Gel", brand: "Neutrogena", kind: "moisturiser", shopId: "pharma", price: 17900, rating: 4.5, simulatable: true },
];

export const demoBrands = ["The Ordinary", "La Roche-Posay", "CeraVe", "Bioderma", "Avène", "Vichy", "Neutrogena", "Nuxe"];
