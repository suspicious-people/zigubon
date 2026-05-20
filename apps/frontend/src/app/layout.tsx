import type { Metadata } from "next";
import { Geist_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import AuthSessionSync from "@/components/common/AuthSessionSync";
import { Toaster } from "@/components/ui/overlay/toaster";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "World Globe - Interactive 3D Globe",
  description:
    "Explore 100 major countries on an interactive 3D globe with country boundaries and labels",
  generator: "v0.app",
  icons: {
    icon: [
      {
        url: "/textures/logozgb.jpg",
        type: "image/jpeg",
      },
    ],
    apple: "/textures/logozgb.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistMono.variable} bg-background`}>
      <body className="font-sans antialiased">
        <AuthSessionSync />
        {children}
        <Toaster />
        {process.env.NODE_ENV === "production" && <Analytics />}
      </body>
    </html>
  );
}
