/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Dynamic Static-Generated Legal Policy Route (/legal/[slug]).
 * Renders all canonical and alias policy pages from `src/lib/legal/policies.ts`.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LegalPolicyLayout } from "@/components/legal/LegalPolicyLayout";
import { ALL_LEGAL_SLUGS, getPolicyBySlug } from "@/lib/legal/policies";

const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL || "https://acredesk-real-estate.vercel.app";

export function generateStaticParams() {
  return ALL_LEGAL_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const policy = getPolicyBySlug(slug);

  if (!policy) {
    return {
      title: "Policy Not Found | AcreDesk™",
    };
  }

  const canonicalPath = `/legal/${policy.slug}`;

  return {
    title: `${policy.title} | AcreDesk™`,
    description: policy.summary,
    alternates: {
      canonical: `${SITE_URL}${canonicalPath}`,
    },
    openGraph: {
      title: `${policy.title} | AcreDesk™`,
      description: policy.summary,
      url: `${SITE_URL}${canonicalPath}`,
      type: "article",
    },
  };
}

export default async function LegalPolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const policy = getPolicyBySlug(slug);

  if (!policy) {
    notFound();
  }

  return <LegalPolicyLayout policy={policy} />;
}
