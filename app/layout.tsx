import type { Metadata } from 'next';
import '@fontsource-variable/manrope';
import '@fontsource-variable/dm-sans';
import '@fontsource-variable/playfair-display';
import './styles.css';

export const metadata: Metadata = {
  title: 'LabLens — Clarity Between Appointments',
  description:
    'See how your blood test results change over time. Organize, review and compare lab reports privately in your browser.',
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
