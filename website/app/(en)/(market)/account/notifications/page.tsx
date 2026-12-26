import { NotificationsPage } from "@/components/market/account/notifications";
import { privateMetadata } from "@/components/market/metadata";

export const generateMetadata = () => privateMetadata("en", "notifications");

export default function Page() {
  return <NotificationsPage />;
}
