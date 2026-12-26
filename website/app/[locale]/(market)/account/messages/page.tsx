import { MessagesPage } from "@/components/market/account/messages";
import { privateMetadata } from "@/components/market/metadata";
import { chatStrings } from "@/lib/chat/strings";
import type { Locale } from "@/lib/i18n";

type Props = { params: Promise<{ locale: Locale }> };

export const generateMetadata = async ({ params }: Props) => privateMetadata((await params).locale, "messages");

export default async function Page({ params }: Props) {
  return <MessagesPage strings={await chatStrings((await params).locale)} />;
}
