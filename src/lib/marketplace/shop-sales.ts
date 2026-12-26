import type { ShopSalesResponse } from "@/lib/server/routes/my-shop/sales";
import type { SalesPeriod } from "@/shared/marketplace";

import { useCatalog } from "./catalog";

/** How the shop sells over a period. An order moving on, here or elsewhere, reads it again. */
export const useShopSales = (period: SalesPeriod) => useCatalog<ShopSalesResponse>(`/api/my-shop/sales?period=${period}`);
