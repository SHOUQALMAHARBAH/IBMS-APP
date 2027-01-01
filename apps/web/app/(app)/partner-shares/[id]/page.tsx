'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { PartnerStatement } from '../../../../components/partner-share/PartnerStatement';
import { pageStackStyle } from '../../../../components/lead/lead.styles';

/** MODULE 13 part 2 item 5 — one partner's statement, reached from the list of partners. */
export default function PartnerStatementPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <PartnerStatement key={id} partnerId={id} />
      </Suspense>
    </main>
  );
}
