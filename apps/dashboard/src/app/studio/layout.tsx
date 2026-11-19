import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { studioEnabled } from '../../server/config';

export const metadata: Metadata = { title: 'Studio · Canonical DS Dashboard' };

/** Off unless STUDIO_ENABLED=1 (dev and e2e): production gets a 404 until real admin auth exists (see actions.ts). */
export default function StudioLayout({ children }: { children: ReactNode }) {
  if (!studioEnabled()) notFound();
  return children;
}
