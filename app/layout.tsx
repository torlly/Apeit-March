import type { Metadata, Viewport } from 'next'
import './globals.css'

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#9333ea' },
    { media: '(prefers-color-scheme: dark)', color: '#9333ea' },
  ],
}

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_BASE_URL || 'https://apeit.com'),
  title: {
    default: 'Apeit Admin Dashboard - Airdrop Program',
    template: '%s | Apeit Airdrop Program',
  },
  description: 'Comprehensive tax monitoring and management system with cryptocurrency airdrop program. Track transactions, manage eligible users, and process airdrops across Solana, Ethereum, and BNB chains.',
  keywords: [
    'airdrop',
    'cryptocurrency airdrop',
    'blockchain airdrop',
    'tax monitoring',
    'apeit',
    'crypto tax',
    'solana airdrop',
    'ethereum airdrop',
    'BNB airdrop',
    'cryptocurrency management',
    'blockchain transactions',
    'crypto wallet tracking',
    'decentralized finance',
    'defi airdrop',
    'token distribution',
  ],
  authors: [{ name: 'Apeit' }],
  creator: 'Apeit',
  publisher: 'Apeit',
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/icon.jpg', sizes: 'any' },
      { url: '/icon.jpg', type: 'image/jpeg' },
    ],
    apple: [
      { url: '/icon.jpg', sizes: '180x180', type: 'image/jpeg' },
    ],
    shortcut: '/icon.jpg',
  },
  manifest: '/manifest.json',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: '/',
    siteName: 'Apeit Admin Dashboard',
    title: 'Apeit Admin Dashboard - Airdrop Program',
    description: 'Comprehensive tax monitoring and management system with cryptocurrency airdrop program. Track transactions, manage eligible users, and process airdrops across Solana, Ethereum, and BNB chains.',
    images: [
      {
        url: '/logo.png',
        width: 1200,
        height: 630,
        alt: 'Apeit Airdrop Program',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Apeit Admin Dashboard - Airdrop Program',
    description: 'Comprehensive tax monitoring and management system with cryptocurrency airdrop program.',
    images: ['/logo.png'],
    creator: '@apeit',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION,
  },
  alternates: {
    canonical: '/',
  },
  category: 'Cryptocurrency',
  classification: 'Business',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  )
}



