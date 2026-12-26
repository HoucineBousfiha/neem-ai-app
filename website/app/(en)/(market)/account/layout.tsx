import { AccountArea } from "@/components/market/account/account-area";

export default function Layout({ children }: { children: React.ReactNode }) {
  return <AccountArea locale="en">{children}</AccountArea>;
}
