import { SettingsPage } from "@/components/market/account/settings";
import { privateMetadata } from "@/components/market/metadata";

export const generateMetadata = () => privateMetadata("en", "settings");

export default function Page() {
  return <SettingsPage />;
}
