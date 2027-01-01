'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { ReviewScreen } from '../../../../../../../components/office-form/ReviewScreen';
import { pageStackStyle } from '../../../../../../../components/lead/lead.styles';

/** One version of a form: checked before it is switched on, and read after. */
export default function OfficeFormVersionPage() {
  const { versionId } = useParams<{ versionId: string }>();
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <ReviewScreen key={versionId} versionId={versionId} />
      </Suspense>
    </main>
  );
}
