import { Suspense } from 'react';
import { OrganicView } from '../../components/property/OrganicView';
import { PageLoading } from '../../components/ui/StateViews';

export default function OrganicPage() {
  return <Suspense fallback={<PageLoading label="Loading Organic" />}><OrganicView /></Suspense>;
}
