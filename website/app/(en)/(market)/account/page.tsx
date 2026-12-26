import { ProfilePage } from "@/components/market/account/profile";
import { privateMetadata } from "@/components/market/metadata";
import { MoreProducts } from "@/components/market/more-products";

export const generateMetadata = () => privateMetadata("en", "profile");

export default function Page() {
  return <ProfilePage more={<MoreProducts />} />;
}
