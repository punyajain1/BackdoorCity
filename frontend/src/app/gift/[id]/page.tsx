import type { Metadata } from "next";
import GiftCardPageClient from "@/components/gift/GiftCardPageClient";
import { fetchMysteryGiftByCode } from "@/lib/mysteryGift";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "https://backdoor-city.vercel.app";
  const gift = await fetchMysteryGiftByCode(id);

  if (!gift) {
    return {
      title: "Mystery Christmas Gift Card | BackdoorCity",
      description: "Tap to unwrap a mystery city itinerary curated on BackdoorCity.",
      metadataBase: new URL(baseUrl),
      openGraph: {
        title: "A Mystery Christmas Gift Card | BackdoorCity",
        description: "Tap to unwrap your secret city stops.",
        images: ["/api/og?type=gift"],
      },
    };
  }

  const ogParams = new URLSearchParams({
    type: "gift",
    to: gift.recipientName,
    from: gift.senderName,
    city: gift.cityName,
    stops: String(gift.stops.length),
    title: gift.title,
  });

  const ogImage = `/api/og?${ogParams.toString()}`;
  const title = `🎁 For ${gift.recipientName}: ${gift.title} | BackdoorCity`;
  const description = `${gift.senderName} sent you a ${gift.stops.length}-stop mystery Christmas itinerary in ${gift.cityName}. Tap to unwrap your destinations!`;

  return {
    title,
    description,
    metadataBase: new URL(baseUrl),
    openGraph: {
      title,
      description,
      images: [ogImage],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
  };
}

export default async function GiftCardDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const gift = await fetchMysteryGiftByCode(id);

  return <GiftCardPageClient code={id} initialGift={gift} />;
}
