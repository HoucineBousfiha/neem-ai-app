import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, Text, View } from "react-native";

import { OrderStatusPill } from "@/components/market/order-status";
import { alerts } from "@/lib/alerts";
import type { ChatDraft } from "@/lib/marketplace/chats";
import { askWish, pickChatProduct } from "@/lib/marketplace/chat-pick";
import { type ChatAbout, type ChatSide, type ChatThread, fileName, formatMad, MAX_CHAT_FILE } from "@/shared/marketplace";
import { useThemeColors } from "@/theme/colors";

import { chatDay } from "./chat-time";
import { useMarketLocale } from "./chat-words";

type Tile = { key: "product" | "tryOn" | "order" | "wish" | "photo" | "camera" | "file"; icon: SymbolViewProps["name"]; onPress: () => void };

/**
 * What can be brought into the conversation (PLAN.md 7.12), under the field in place of the keyboard:
 * for a shop its products, an invitation to try one on, and the buyer's order; for a buyer a product,
 * an order, and "Help me choose"; photos and PDFs for both.
 */
export function ChatTray({ side, shop, orders, onAttach, onSend, onClose }: { side: ChatSide; shop: string; orders: ChatThread["orders"]; onAttach: (about: ChatAbout) => void; onSend: (draft: ChatDraft) => void; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const colors = useThemeColors();
  const locale = useMarketLocale();
  const [choosing, setChoosing] = useState(false);

  const wrongFile = () => alerts.warning({ id: "chat", title: t("alerts.chatFile"), message: t("alerts.chatFileBody") });

  const photo = async (camera: boolean) => {
    if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
      return alerts.warning({ id: "chat", title: t("alerts.chatCamera"), message: t("alerts.chatCameraBody"), action: { label: t("alerts.openSettings"), onPress: () => void Linking.openSettings() } });
    }
    let result: ImagePicker.ImagePickerResult;
    try {
      result = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    } catch {
      return alerts.error({ id: "chat", title: t(camera ? "scanProduct.captureFailed" : "scanProduct.galleryFailed") });
    }
    const asset = result.assets?.[0];
    if (!asset) return;
    if ((asset.fileSize ?? 0) > MAX_CHAT_FILE) return wrongFile();
    onSend({ content: { kind: "photo", url: asset.uri, full: asset.uri, width: asset.width || 1, height: asset.height || 1 }, file: { kind: "photo", uri: asset.uri, name: "" } });
    onClose();
  };

  const document = async () => {
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ["application/pdf"] });
      if (picked.canceled) return;
      const file = picked.result;
      if (file.size > MAX_CHAT_FILE || file.size === 0 || !/\.pdf$/i.test(file.name)) return wrongFile();
      const name = fileName(file.name);
      onSend({ content: { kind: "file", url: file.uri, name, size: file.size }, file: { kind: "file", uri: file.uri, name } });
      onClose();
    } catch {
      wrongFile();
    }
  };

  const product = (tryOn: boolean) => {
    onClose();
    pickChatProduct({
      side,
      shop,
      tryOn,
      onPick: (picked, simulate) => (side === "buyer" ? onAttach(picked) : onSend({ about: picked, content: { kind: "product", simulate }, sending: { kind: simulate ? "simulate" : "product" } })),
    });
  };
  const wish = () => {
    onClose();
    askWish((wanted) => onSend({ content: { kind: "wish", ...wanted }, sending: { kind: "wish", ...wanted } }));
  };

  const tiles: Tile[] = [
    { key: "product", icon: { ios: "bag", android: "shopping_bag" }, onPress: () => product(false) },
    ...(side === "shop" ? [{ key: "tryOn", icon: { ios: "sparkles", android: "auto_awesome" }, onPress: () => product(true) } as const] : [{ key: "wish", icon: { ios: "wand.and.stars", android: "auto_fix_high" }, onPress: wish } as const]),
    ...(orders.length > 0 ? [{ key: "order", icon: { ios: "shippingbox", android: "package_2" }, onPress: () => setChoosing(true) } as const] : []),
    { key: "photo", icon: { ios: "photo", android: "image" }, onPress: () => void photo(false) },
    { key: "camera", icon: { ios: "camera", android: "photo_camera" }, onPress: () => void photo(true) },
    { key: "file", icon: { ios: "doc.text", android: "description" }, onPress: () => void document() },
  ];

  if (choosing) {
    return (
      <View className="pb-1 pt-3">
        <Text accessibilityRole="header" maxFontSizeMultiplier={1.2} className="pb-1 text-left font-sans-semibold text-[15px] text-heading">
          {t("market.chat.ordersTitle")}
        </Text>
        {orders.map((order) => (
          <Pressable
            key={order.number}
            accessibilityRole="button"
            onPress={() => {
              onAttach({ kind: "order", number: order.number, status: order.status, total: order.total });
              onClose();
            }}
            className="min-h-[56px] flex-row items-center gap-3 py-2 active:opacity-60"
          >
            <View className="flex-1">
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans-medium text-[15px] text-heading">
                {t("market.chat.order", { number: order.number })}
              </Text>
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-left font-sans text-[13px] text-foreground-muted">
                {`${chatDay(order.at, t, i18n.language)} · ${formatMad(order.total, locale)}`}
              </Text>
            </View>
            <View>
              <OrderStatusPill status={order.status} />
            </View>
          </Pressable>
        ))}
      </View>
    );
  }

  return (
    <View className="flex-row flex-wrap pb-1 pt-4" style={{ rowGap: 14 }}>
      {tiles.map((tile) => (
        <Pressable key={tile.key} accessibilityRole="button" accessibilityLabel={t(`market.chat.tile.${tile.key}`)} onPress={tile.onPress} className="w-1/3 items-center gap-1.5 active:opacity-60">
          <View className="h-[54px] w-[54px] items-center justify-center rounded-[18px]" style={{ backgroundColor: tile.key === "tryOn" || tile.key === "wish" ? colors.brand : colors.marketBadge }}>
            <SymbolView name={tile.icon} size={22} tintColor={tile.key === "tryOn" || tile.key === "wish" ? colors.onBrand : colors.mark} />
          </View>
          <Text numberOfLines={2} maxFontSizeMultiplier={1.15} className="px-1 text-center font-sans-medium text-[13px] leading-[17px] text-heading">
            {t(`market.chat.tile.${tile.key}`)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
