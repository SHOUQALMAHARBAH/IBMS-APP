'use client';

import { useParams } from 'next/navigation';
import { SettlementRecord } from '../../../../../components/commission/SettlementRecord';
import { pageStackStyle } from '../../../../../components/lead/lead.styles';

/** MODULE 9 items 5 and 14 — one settlement with an insurer, reached from «التسويات». */
export default function CommissionSettlementPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <main style={pageStackStyle}>
      <SettlementRecord key={id} id={id} />
    </main>
  );
}
