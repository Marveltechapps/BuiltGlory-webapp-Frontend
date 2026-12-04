import { NriMaintenance } from '../../components/property/NriMaintenance';

export default async function NriMaintenancePage({ searchParams }: { searchParams: Promise<{ property?: string }> }) {
  const { property } = await searchParams;
  return <NriMaintenance key={property ?? ''} propertyId={property} />;
}
