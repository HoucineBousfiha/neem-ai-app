import { useSyncExternalStore } from "react";

import { useCartCount } from "./cart";
import { getFlights, subscribeFlights } from "./cart-flight";

/** The count a cart badge shows: items still flying to the cart are counted when they land. */
export function useShownCartCount() {
  const flying = useSyncExternalStore(subscribeFlights, () => getFlights().length);
  return Math.max(0, useCartCount() - flying);
}
