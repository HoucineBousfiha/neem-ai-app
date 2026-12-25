import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CartView } from "@/components/market/cart-view";
import { HeaderBack, PageHeader } from "@/components/page/page-header";

/** The cart opened from a product or a shop: Back returns there. The Cart tab shows the same cart. */
export default function CartPage() {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  return (
    <View className="flex-1 bg-canvas">
      <PageHeader
        title={t("market.cart.title")}
        start={<HeaderBack label={t("market.product.back")} onPress={() => (router.canGoBack() ? router.back() : router.replace("/home"))} />}
      />
      <CartView bottomSpace={bottom} />
    </View>
  );
}
