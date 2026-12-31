'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { InsurerStatement } from '../../../../../components/commission/InsurerStatement';
import { pageStackStyle } from '../../../../../components/lead/lead.styles';

/** MODULE 9 item 7 — one insurer's statement, reached from «كشف الشركات» and from the bell. */
export default function CommissionStatementPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <InsurerStatement key={id} insurerId={id} />
      </Suspense>
    </main>
  );
}
