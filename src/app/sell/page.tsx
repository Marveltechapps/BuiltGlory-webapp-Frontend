import { SellWizard } from '../../components/sell/SellWizard';

export default async function SellPage({ searchParams }: { searchParams: Promise<{ draft?: string; type?: string }> }) {
  const { draft, type } = await searchParams;
  return <SellWizard key={`${draft ?? 'new'}|${type ?? ''}`} draftId={draft} initialType={type} />;
}
