"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Server Actions for public marketplace buyer interactions:
 * - Property Enquiry / Site Visit Request
 * - Report Suspicious Listing
 */

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const EnquiryInputSchema = z.object({
  propertyId: z.string().uuid("Invalid property identifier."),
  message: z
    .string()
    .trim()
    .min(10, "Please enter at least 10 characters in your message.")
    .max(2000, "Message must be under 2,000 characters."),
  requestType: z.enum(["enquiry", "site_visit"]).default("enquiry"),
  preferredVisitAt: z.string().trim().optional().nullable(),
});

const ReportInputSchema = z.object({
  propertyId: z.string().uuid("Invalid property identifier."),
  reason: z.enum([
    "fake_listing",
    "already_sold",
    "wrong_price",
    "spam",
    "offensive",
    "other",
  ]),
  details: z
    .string()
    .trim()
    .max(1500, "Details must be under 1,500 characters.")
    .optional()
    .default(""),
});

export interface MarketplaceActionResult {
  ok: boolean;
  requiresAuth?: boolean;
  message?: string;
  error?: string;
}

export async function submitPropertyEnquiryAction(
  input: z.infer<typeof EnquiryInputSchema>
): Promise<MarketplaceActionResult> {
  const parsed = EnquiryInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid enquiry input.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        ok: false,
        requiresAuth: true,
        error: "Please sign in to contact the seller or request a site visit.",
      };
    }

    const { data: property, error: propError } = await supabase
      .from("properties")
      .select("id, title, dealer_id, status")
      .eq("id", parsed.data.propertyId)
      .eq("status", "published")
      .single();

    if (propError || !property) {
      return {
        ok: false,
        error: "This property is no longer available for enquiries.",
      };
    }

    if (property.dealer_id === user.id) {
      return {
        ok: false,
        error: "You cannot send a buyer enquiry on your own listing.",
      };
    }

    // Basic rate limit on enquiry creation (max 5 new enquiries per 60s)
    const cutoffIso = new Date(Date.now() - 60_000).toISOString();
    const { data: recentInquiries } = await supabase
      .from("property_inquiries")
      .select("id")
      .eq("buyer_id", user.id)
      .gte("created_at", cutoffIso);

    if (Array.isArray(recentInquiries) && recentInquiries.length >= 5) {
      return {
        ok: false,
        error:
          "You are sending enquiries too quickly. Please wait a minute before trying again.",
      };
    }

    let preferredVisitIso: string | null = null;
    if (parsed.data.requestType === "site_visit" && parsed.data.preferredVisitAt) {
      const visitDate = new Date(parsed.data.preferredVisitAt);
      if (Number.isNaN(visitDate.getTime())) {
        return {
          ok: false,
          error: "Please provide a valid preferred visit date and time.",
        };
      }
      preferredVisitIso = visitDate.toISOString();
    }

    const { data: inquiry, error: inquiryError } = await supabase
      .from("property_inquiries")
      .insert({
        property_id: property.id,
        buyer_id: user.id,
        seller_id: property.dealer_id,
        status: parsed.data.requestType === "site_visit" ? "site_visit_requested" : "new",
        subject:
          parsed.data.requestType === "site_visit"
            ? `Site visit request: ${property.title}`
            : `Enquiry: ${property.title}`,
        preferred_visit_at: preferredVisitIso,
      })
      .select("id")
      .single();

    if (inquiryError || !inquiry) {
      return {
        ok: false,
        error:
          "Enquiry service is currently being finalized. Please try again shortly.",
      };
    }

    await supabase.from("inquiry_messages").insert({
      inquiry_id: inquiry.id,
      sender_id: user.id,
      body: parsed.data.message,
    });

    return {
      ok: true,
      message:
        parsed.data.requestType === "site_visit"
          ? "Your site visit request has been sent to the seller."
          : "Your enquiry has been sent to the seller.",
    };
  } catch {
    return {
      ok: false,
      error: "Unable to submit enquiry right now. Please try again later.",
    };
  }
}

export async function reportPropertyAction(
  input: z.infer<typeof ReportInputSchema>
): Promise<MarketplaceActionResult> {
  const parsed = ReportInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message || "Invalid report submission.",
    };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return {
        ok: false,
        requiresAuth: true,
        error: "Please sign in to submit a listing report.",
      };
    }

    const { error } = await supabase.from("property_reports").insert({
      property_id: parsed.data.propertyId,
      reporter_id: user.id,
      reason: parsed.data.reason,
      details: parsed.data.details || null,
    });

    if (error) {
      return {
        ok: false,
        error: "Unable to record report right now. Please use our Contact Desk.",
      };
    }

    return {
      ok: true,
      message: "Thank you. Our moderation team has received your report.",
    };
  } catch {
    return {
      ok: false,
      error: "Unable to record report right now. Please use our Contact Desk.",
    };
  }
}
