import { useTranslation } from "react-i18next";
import { View } from "react-native";

import { CartView } from "@/components/market/cart-view";
import { PageHeader } from "@/components/page/page-header";
import { useTabBarSpace } from "@/components/tabs/tab-bar-space";

/** The Cart tab. (Named `basket` because /cart is the same cart as a page of its own, with Back.) */
export default function CartTab() {
  const { t } = useTranslation();
  const space = useTabBarSpace();
  return (
    <View className="flex-1 bg-canvas">
      <PageHeader title={t("market.cart.title")} />
      <CartView bottomSpace={space} />
    </View>
  );
}
