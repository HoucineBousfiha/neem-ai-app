import { exploreMetadata, ExplorePage, type SearchParams } from "@/components/market/explore";

type Props = { searchParams: SearchParams };

export const generateMetadata = ({ searchParams }: Props) => exploreMetadata("en", searchParams);

export default function Page({ searchParams }: Props) {
  return <ExplorePage locale="en" searchParams={searchParams} />;
}
