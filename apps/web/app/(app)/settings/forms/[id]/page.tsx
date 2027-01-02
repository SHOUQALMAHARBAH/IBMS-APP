'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { FormRecordView } from '../../../../../components/office-form/FormRecordView';
import { pageStackStyle } from '../../../../../components/lead/lead.styles';

/** One of the office's forms, reached from their list. */
export default function OfficeFormPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <main style={pageStackStyle}>
      <Suspense fallback={null}>
        <FormRecordView key={id} id={id} />
      </Suspense>
    </main>
  );
}
