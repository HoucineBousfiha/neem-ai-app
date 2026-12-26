import { MessagesPage } from "@/components/market/account/messages";
import { privateMetadata } from "@/components/market/metadata";
import { chatStrings } from "@/lib/chat/strings";

export const generateMetadata = () => privateMetadata("en", "messages");

export default async function Page() {
  return <MessagesPage strings={await chatStrings("en")} />;
}
