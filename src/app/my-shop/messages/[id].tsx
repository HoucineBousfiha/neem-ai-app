import { useLocalSearchParams } from "expo-router";

import { ChatView } from "@/components/chat/chat-view";

/** The shop's chat with a buyer. */
export default function BuyerChatScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  return <ChatView key={id} side="shop" chatKey={id} nameHint={name} />;
}
