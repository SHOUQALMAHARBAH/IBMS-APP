'use client';

import { useParams } from 'next/navigation';

import { pageStackStyle } from '../../../../components/lead/lead.styles';
import { OfficeStandardFile } from '../../../../components/office-standard/OfficeStandardFile';

/** One standard or procedure: its text, its versions, and who read it. */
export default function OfficeStandardPage() {
  const { key } = useParams<{ key: string }>();
  return (
    <main style={pageStackStyle}>
      <OfficeStandardFile paperKey={key} />
    </main>
  );
}
