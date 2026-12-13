import { type Metadata } from 'next'
import { ClerkProvider } from '@clerk/nextjs'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import Navbar from '@/components/NavBar'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: 'CodeShare',
  description: 'Share and discover code snippets',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <ClerkProvider>
      {/*
        `suppressHydrationWarning` on <html>/<body> is deliberate: browser extensions
        (ColorZilla, CRX emulators, Grammarly, ...) add attributes such as
        `cz-shortcut-listen` or `crxemulator` before React hydrates, which React
        reports as a hydration mismatch. It only silences that warning one level
        deep — it does not hide mismatches inside the page.
      */}
      <html lang="en" suppressHydrationWarning>
        <body
          className={`${geistSans.variable} ${geistMono.variable} antialiased`}
          suppressHydrationWarning
        >
          <Navbar/>
          {children}
        </body>
      </html>
    </ClerkProvider>
  )
}