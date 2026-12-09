import type { Metadata } from "next";
import AppContainer from "@/components/screens/AppContainer";

const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://backdoor-city.vercel.app";

export const metadata: Metadata = {
  title: "Mystery Christmas Gift Card | BackdoorCity",
  description:
    "Curate an AI mystery itinerary from real local spots and share it as a digital Christmas gift card.",
  metadataBase: new URL(baseUrl),
  openGraph: {
    title: "Gift a Mystery Christmas Day Out | BackdoorCity",
    description:
      "Curate a mystery itinerary from local spots and share it as an unwrap-to-reveal Christmas gift card.",
    images: ["/api/og?type=gift&to=Your+Friend&from=You&city=India&stops=3"],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Gift a Mystery Christmas Day Out | BackdoorCity",
    description:
      "Curate a mystery itinerary from local spots and share it as an unwrap-to-reveal Christmas gift card.",
    images: ["/api/og?type=gift&to=Your+Friend&from=You&city=India&stops=3"],
  },
};

export default function GiftBuilderPage() {
  return <AppContainer initialView="gift" />;
}
