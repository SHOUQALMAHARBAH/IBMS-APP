import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/**
 * What a customer opens from a message. ⛔ The tab carries no name of this system: he knows the office,
 * and its name is put there by the page once the api has said it.
 */
export const metadata: Metadata = {
  title: 'صفحة العميل',
  description: '',
  robots: { index: false, follow: false },
};

export default function CustomerPagesLayout({
  children,
}: {
  children: ReactNode;
}) {
  return children;
}
