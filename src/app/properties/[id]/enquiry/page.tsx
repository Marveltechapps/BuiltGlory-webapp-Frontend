import { EnquiryForm } from '../../../../components/property/EnquiryForm';
import { RequireAuth } from '../../../../components/layout/RequireAuth';

export default async function EnquiryPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ nri?: string }> }) {
  const { id } = await params;
  const { nri } = await searchParams;
  return <RequireAuth title="Sign in to submit an enquiry" sub="Enquiries are linked to your verified mobile number."><EnquiryForm propertyId={id} nri={!!nri} /></RequireAuth>;
}
