import { FavoritesPage } from "@/components/market/account/favorites";
import { privateMetadata } from "@/components/market/metadata";

export const generateMetadata = () => privateMetadata("en", "favorites");

export default function Page() {
  return <FavoritesPage />;
}
