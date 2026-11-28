import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/ui/Sidebar";
import { ThemeProvider } from "@/components/ui/ThemeProvider";

const inter = Inter({ subsets: ["latin"] });

const SITE_URL = "https://lume-study.vercel.app/";

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Lume — Offline-First Notes, PDF Annotator, AI Quiz & Study Roadmap",
    template: "%s | Lume",
  },
  description:
    "All-in-one offline study workspace with advanced Markdown notes, on-screen PDF annotation, a privacy-focused local diary, AI quiz generator, and custom AI study roadmaps.",
  keywords: [
    "offline note taking app",
    "PDF annotator web app",
    "privacy focused diary",
    "AI quiz generator",
    "AI study roadmap generator",
    "ultimate study app",
    "open source productivity workspace",
    "local first notes app",
  ],
  authors: [{ name: "Lume" }],
  creator: "Lume",
  applicationName: "Lume",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Lume",
    title: "Lume — Offline Notes, PDF Annotation, Privacy Diary & AI Study Tools",
    description:
      "Local-first workspace combining Markdown notes, PDF markup, encrypted-feel private journaling, AI quizzes, and personalized study roadmaps—zero cloud lock-in.",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Lume — Offline Notes, PDF Annotator & AI Study Workspace",
    description:
      "Take offline notes, annotate PDFs on screen, keep a private local diary, and generate AI quizzes & study roadmaps.",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
    },
  },
  verification: {
    google: "tIYX7I7NY-w94obHjXrmnz0acAhZspuEl8FdWhf6bDU",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Lume",
    url: SITE_URL,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Any",
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    description:
      "Offline-first study and productivity workspace featuring Markdown notes, on-screen PDF annotation, a privacy-focused diary, AI quiz generation, and AI study roadmaps.",
    featureList: [
      "Offline-first Markdown notes with wiki links and checklists",
      "On-screen PDF drawing and annotation",
      "Privacy-focused local storage personal diary",
      "AI Quiz Generator for active recall",
      "AI Study Roadmap Generator",
      "Focus Pomodoro Timer",
    ],
  };

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${inter.className} bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-50 transition-colors duration-300 min-h-screen`}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <ThemeProvider>
          <div className="flex min-h-screen relative">
            {/* Fixed Sidebar */}
            <Sidebar />

            {/* Main Content Area - Handles desktop sidebar offset cleanly */}
            <div className="flex-1 w-full md:pl-64 pt-16 md:pt-0 min-h-screen transition-all">
              {children}
            </div>
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}