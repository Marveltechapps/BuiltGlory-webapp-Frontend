import { OrganicView } from '../../components/property/OrganicView';

export default async function OrganicPage({ searchParams }: { searchParams: Promise<{ sub?: string }> }) {
  const { sub } = await searchParams;
  return <OrganicView key={sub ?? ''} initialSub={sub} />;
}
