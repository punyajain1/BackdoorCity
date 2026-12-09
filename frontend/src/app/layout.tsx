import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { ChristmasThemeProvider } from "@/components/ui/ChristmasTheme";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "https://backdoor-city.vercel.app/"),
  title: "BackdoorCity",
  description: "A community-built wiki of the best spots across Indian cities",
  openGraph: {
    title: "BackdoorCity",
    description: "A community-built wiki of the best spots across Indian cities",
    url: "https://backdoor-city.vercel.app/",
    siteName: "BackdoorCity",
    images: [
      {
        url: "/image.png",
        width: 1200,
        height: 630,
        alt: "BackdoorCity - A community guide to India's best spots",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "BackdoorCity",
    description: "A community-built wiki of the best spots across Indian cities",
    images: ["/image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/"
      signUpFallbackRedirectUrl="/"
      appearance={{
        variables: {
          colorBackground: "#0a0a0a",
          colorForeground: "#ffffff",
          colorMutedForeground: "#a1a1aa",
          colorInput: "#000000",
          colorInputForeground: "#ffffff",
          colorPrimary: "#ffffff",
          colorPrimaryForeground: "#000000",
          colorNeutral: "#ffffff",
          borderRadius: "0.5rem",
        },
      }}
    >
      <html
        lang="en"
        className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      >
        <body className="min-h-full flex flex-col">
          <ChristmasThemeProvider>{children}</ChristmasThemeProvider>
        </body>
      </html>
    </ClerkProvider>
  );
}
