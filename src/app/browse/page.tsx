import { BrowseView } from '../../components/property/BrowseView';

type BrowseSearch = { type?: string; search?: string; nri?: string; all?: string };

export default async function BrowsePage({ searchParams }: { searchParams: Promise<BrowseSearch> }) {
  const { type, search, nri, all } = await searchParams;
  return <BrowseView key={`${type ?? ''}|${search ?? ''}|${nri ?? ''}|${all ?? ''}`} initialType={type} initialSearch={search} initialNri={!!nri} showAll={!!all} />;
}
