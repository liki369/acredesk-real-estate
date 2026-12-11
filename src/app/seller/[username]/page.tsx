/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Public Seller Storefront Page (/seller/[username]) — Server Component.
 * Respects profiles.visibility_settings via sanitizeSellerProfile().
 */

import React from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { SellerStorefrontView } from "@/components/seller/SellerStorefrontView";
import { getPublicSellerStorefrontByUsername } from "@/lib/queries/properties";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const decoded = decodeURIComponent(username);
  const storefront = await getPublicSellerStorefrontByUsername(decoded);

  if (!storefront) {
    return {
      title: "Seller Not Found | AcreDesk™",
    };
  }

  const name =
    storefront.seller.display_name ||
    storefront.seller.company_name ||
    `@${storefront.seller.username || decoded}`;

  return {
    title: `${name} — Seller Storefront | AcreDesk™`,
    description: `View active properties for sale and sold history from ${name} on AcreDesk.`,
  };
}

export default async function SellerStorefrontPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const decoded = decodeURIComponent(username);
  const storefront = await getPublicSellerStorefrontByUsername(decoded);

  if (!storefront) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <Navbar />
      <main className="flex-1">
        <SellerStorefrontView storefront={storefront} />
      </main>
    </div>
  );
}
