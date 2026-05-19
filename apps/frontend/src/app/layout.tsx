import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import AuthSessionSync from '@/components/common/AuthSessionSync'
import { Toaster } from '@/components/ui/overlay/toaster'
import './globals.css'

const _geist = Geist({ subsets: ["latin"] });
const _geistMono = Geist_Mono({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: 'World Globe - Interactive 3D Globe',
  description: 'Explore 100 major countries on an interactive 3D globe with country boundaries and labels',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/textures/logozgb.jpg',
        type: 'image/jpeg',
      },
    ],
    apple: '/textures/logozgb.jpg',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="bg-background">
      <body className="font-sans antialiased">
        <AuthSessionSync />
        {children}
        <Toaster />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
