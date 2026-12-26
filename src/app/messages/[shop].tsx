import { useLocalSearchParams } from "expo-router";

import { ChatView } from "@/components/chat/chat-view";
import { aboutParam } from "@/lib/marketplace/chats";

/** A buyer's chat with a shop, from the shop's page, a product, an order or Messages. */
export default function ShopChatScreen() {
  const { shop, name, about } = useLocalSearchParams<{ shop: string; name?: string; about?: string }>();
  return <ChatView key={shop} side="buyer" chatKey={shop} nameHint={name} about={aboutParam(about)} />;
}
