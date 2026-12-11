/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public Property Detail Page (/properties/[id]) — Server Component.
 * Enforces PublicPropertyDTO and deduplicated view tracking.
 */

import React from "react";
import { createHash } from "crypto";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { PropertyDetailView } from "@/components/properties/PropertyDetailView";
import { formatINRPrice, formatPropertyLocation } from "@/components/PropertyCard";
import {
  getPublicPropertyById,
  recordPropertyView,
} from "@/lib/queries/properties";

export const dynamic = "force-dynamic";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://acredesk-real-estate.vercel.app";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const property = await getPublicPropertyById(id);

  if (!property) {
    return {
      title: "Property Not Found | AcreDesk™",
    };
  }

  const location = formatPropertyLocation(property);
  const price = formatINRPrice(property.price);
  const title = `${property.title} — ${price} | AcreDesk™`;
  const description = `${property.title} for sale in ${location} (${price}). Inspect verified checks, specs, and connect with the seller on AcreDesk.`;
  const canonicalUrl = `${SITE_URL}/properties/${property.id}`;
  const primaryImage = property.media_urls[0];

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "website",
      ...(primaryImage ? { images: [{ url: primaryImage, alt: property.title }] } : {}),
    },
  };
}

async function computeVisitorHash(): Promise<string> {
  try {
    const hdrs = await headers();
    const forwarded = hdrs.get("x-forwarded-for") || hdrs.get("x-real-ip") || "anonymous";
    const ua = hdrs.get("user-agent") || "unknown";
    return createHash("sha256")
      .update(`${forwarded}|${ua}`)
      .digest("hex")
      .slice(0, 32);
  } catch {
    return "anonymous-visitor";
  }
}

export default async function PropertyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const property = await getPublicPropertyById(id);

  if (!property) {
    notFound();
  }

  // Deduplicated view tracking (gracefully no-ops if property_views table is not yet migrated)
  const visitorHash = await computeVisitorHash();
  await recordPropertyView(property.id, visitorHash);

  const location = formatPropertyLocation(property);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    name: property.title,
    url: `${SITE_URL}/properties/${property.id}`,
    datePosted: property.created_at,
    ...(property.media_urls.length > 0 ? { image: property.media_urls } : {}),
    offers: {
      "@type": "Offer",
      price: property.price,
      priceCurrency: "INR",
      availability: "https://schema.org/InStock",
    },
    address: {
      "@type": "PostalAddress",
      addressLocality: property.locality || property.city,
      addressRegion: property.state || undefined,
      addressCountry: property.country || "IN",
      streetAddress: location,
    },
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <main className="flex-1">
        <PropertyDetailView property={property} />
      </main>
    </div>
  );
}
