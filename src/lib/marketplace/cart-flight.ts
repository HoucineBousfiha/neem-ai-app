import type { RefObject } from "react";
import type { View } from "react-native";
import { Dimensions, I18nManager } from "react-native";
import { makeMutable } from "react-native-reanimated";
import { initialWindowMetrics } from "react-native-safe-area-context";

// Add to cart, as a little story told with the Neem mark (its leaves hold the products like a
// basket): the product flies from where it was tapped to the cart button in the page's header, the
// mark's leaves close around the cart and the products drop in, then it all folds into the cart,
// which bounces while its count goes up. Pure state here; the layer that draws it is
// src/components/market/cart-flight-layer.tsx.

export type Point = { x: number; y: number };
/** `to`: the cart button's centre (or the corner it lives in); undefined while it is being found. */
export type Flight = { id: number; from: Point; to?: Point; imagePath: string | null; quiet?: boolean };

/** Where the last touch began, in window points: the place a flight takes off from. */
let lastTouch: Point | null = null;
export function recordTouch(point: Point) {
  lastTouch = point;
}

// The cart buttons of the screens in view, measured when a flight starts (headers scroll and slide).
const targets = new Set<RefObject<View | null>>();
export function registerCartTarget(ref: RefObject<View | null>) {
  targets.add(ref);
  return () => {
    targets.delete(ref);
  };
}

function measure(ref: RefObject<View | null>) {
  return new Promise<{ x: number; y: number; width: number; height: number } | null>((resolve) => {
    const view = ref.current;
    if (!view) return resolve(null);
    view.measureInWindow((x, y, width, height) => resolve(width > 0 ? { x, y, width, height } : null));
  });
}

/**
 * Where the headers keep the cart button (the top end corner): the flight's aim when no cart button
 * is in view (the header scrolled away), so the product still goes up toward the cart, not nowhere.
 */
function cartCorner(): Point {
  const { width } = Dimensions.get("window");
  const top = initialWindowMetrics?.insets.top ?? 0;
  return { x: I18nManager.isRTL ? 44 : width - 44, y: top + 32 };
}

/** The centre of a cart button that is on screen now, or null when none is (e.g. scrolled away). */
async function visibleCart(): Promise<Point | null> {
  const { width, height } = Dimensions.get("window");
  const boxes = await Promise.all([...targets].map(measure));
  const shown = boxes.filter((box): box is NonNullable<typeof box> => !!box && box.y + box.height / 2 > 0 && box.y < height && box.x >= 0 && box.x < width);
  // The one nearest the top: a header's, rather than anything lower down.
  const best = shown.sort((a, b) => a.y - b.y)[0];
  return best ? { x: best.x + best.width / 2, y: best.y + best.height / 2 } : null;
}

// Flights under way, for the layer that draws them.
let flights: Flight[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
export const subscribeFlights = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const getFlights = () => flights;

/** The cart button's bounce on landing (0 → 1 → 0), shared by every cart button in view. */
export const cartBounce = makeMutable(0);

let cartOnScreen = false;
export const isCartOnScreen = () => cartOnScreen;
/** Set while the cart itself is the screen in view. */
export const setCartOnScreen = (shown: boolean) => {
  cartOnScreen = shown;
};

/**
 * Sends an added product to the cart, from the last touch. `imagePath` is its ImageKit photo, shown
 * in the token that flies. With no cart button in view, it flies to the corner the headers keep it in.
 * `quiet`: no "Added to cart" message on landing, where the button that was tapped already says it.
 */
export function flyToCart(imagePath: string | null, { quiet = false }: { quiet?: boolean } = {}) {
  // Already looking at the cart: the item shows up in it, there is nowhere to fly to.
  if (cartOnScreen) return;
  const from = lastTouch ?? { x: Dimensions.get("window").width / 2, y: Dimensions.get("window").height / 2 };
  const id = nextId++;
  // Counted at once (the badge waits), drawn once the cart button is found.
  flights = [...flights, { id, from, imagePath, quiet }];
  emit();
  void visibleCart().then((cart) => {
    const to = cart ?? cartCorner();
    flights = flights.map((flight) => (flight.id === id ? { ...flight, to } : flight));
    emit();
  });
}

/** A flight's end: it leaves the layer (and the badge counts its item). */
export function landFlight(id: number) {
  flights = flights.filter((flight) => flight.id !== id);
  emit();
}
