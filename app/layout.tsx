import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Cardia Care — Heart Health, in Context',
  description: 'A thoughtful heart-health companion grounded in trusted research. Educational support, not a medical diagnosis.',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>
}