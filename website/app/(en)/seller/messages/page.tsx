import { SellerMessages } from "@/components/seller/messages";
import { sellerMetadata } from "@/components/seller/seller-page";
import { chatStrings } from "@/lib/chat/strings";

export const generateMetadata = () => sellerMetadata("en", "messages");

export default async function SellerMessagesPage() {
  return <SellerMessages strings={await chatStrings("en")} />;
}
