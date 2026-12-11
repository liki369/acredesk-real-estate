"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 10: Buyer & Seller Enquiries & Threaded Messaging Server Actions.
 * Enforces strict participant authorization (buyer_id = auth.uid(), seller_id = auth.uid()),
 * validated status transitions, message rate limiting, and legacy public.leads preservation.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient, createAdminClient } from "@/lib/supabase/server";
import {
  ENQUIRY_STATUSES,
  type EnquiryStatus,
} from "@/lib/validations/inquiries";

const VALID_STATUS_TRANSITIONS: Record<string, readonly string[]> = {
  new: [
    "new",
    "contacted",
    "site_visit_requested",
    "site_visit_scheduled",
    "negotiating",
    "closed",
    "archived",
  ],
  replied: [
    "contacted",
    "site_visit_requested",
    "site_visit_scheduled",
    "negotiating",
    "closed",
    "archived",
  ],
  contacted: [
    "contacted",
    "site_visit_requested",
    "site_visit_scheduled",
    "negotiating",
    "closed",
    "archived",
  ],
  site_visit_requested: [
    "contacted",
    "site_visit_requested",
    "site_visit_scheduled",
    "negotiating",
    "closed",
    "archived",
  ],
  site_visit_scheduled: [
    "site_visit_scheduled",
    "negotiating",
    "closed",
    "archived",
  ],
  negotiating: ["negotiating", "site_visit_scheduled", "closed", "archived"],
  closed: ["closed", "archived"],
  archived: ["archived", "contacted"],
};

export interface InquiryMessageDTO {
  id: string;
  inquiry_id: string;
  sender_id: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export interface InquiryPropertySummary {
  id: string;
  title: string;
  city: string;
  price: number;
  status: string;
  cover_url: string | null;
}

export interface InquiryParticipantSummary {
  id: string;
  display_name: string | null;
  username: string | null;
  company_name: string | null;
}

export interface EnquiryThreadDTO {
  id: string;
  property_id: string | null;
  buyer_id: string;
  seller_id: string;
  status: string;
  subject: string | null;
  preferred_visit_at: string | null;
  created_at: string;
  updated_at: string;
  property: InquiryPropertySummary | null;
  counterpart: InquiryParticipantSummary | null;
  messages: InquiryMessageDTO[];
}

export interface LegacyLeadSummary {
  id: string;
  property_id: string | null;
  stage: string;
  customer_name: string;
  customer_email: string | null;
  notes: string | null;
  created_at: string;
}

const MessageBodySchema = z
  .string()
  .trim()
  .min(2, "Message must be at least 2 characters.")
  .max(2000, "Message must be under 2,000 characters.");

const MESSAGE_RATE_LIMIT_MAX = 10;
const MESSAGE_RATE_LIMIT_WINDOW_MS = 60_000;

async function checkMessageRateLimit(
  adminClient: Awaited<ReturnType<typeof createAdminClient>>,
  userId: string
): Promise<{ allowed: boolean; error?: string }> {
  const cutoffIso = new Date(
    Date.now() - MESSAGE_RATE_LIMIT_WINDOW_MS
  ).toISOString();

  const { data: recentMsgs, error } = await adminClient
    .from("inquiry_messages")
    .select("id")
    .eq("sender_id", userId)
    .gte("created_at", cutoffIso);

  if (!error && Array.isArray(recentMsgs) && recentMsgs.length >= MESSAGE_RATE_LIMIT_MAX) {
    return {
      allowed: false,
      error:
        "Rate limit exceeded. Please wait a minute before sending more messages.",
    };
  }

  return { allowed: true };
}

async function hydrateInquiries(
  adminClient: Awaited<ReturnType<typeof createAdminClient>>,
  inquiries: Record<string, unknown>[],
  role: "buyer" | "seller"
): Promise<EnquiryThreadDTO[]> {
  if (inquiries.length === 0) return [];

  const inquiryIds = inquiries.map((i) => i.id as string);
  const propertyIds = Array.from(
    new Set(
      inquiries
        .map((i) => i.property_id as string | null)
        .filter((id): id is string => Boolean(id))
    )
  );
  const counterpartIds = Array.from(
    new Set(
      inquiries.map((i) =>
        role === "buyer" ? (i.seller_id as string) : (i.buyer_id as string)
      )
    )
  );

  const [propsRes, profilesRes, msgsRes] = await Promise.all([
    propertyIds.length > 0
      ? adminClient
          .from("properties")
          .select("id, title, city, price, status, media_urls")
          .in("id", propertyIds)
      : Promise.resolve({ data: [] }),
    counterpartIds.length > 0
      ? adminClient
          .from("profiles")
          .select("id, display_name, username, company_name")
          .in("id", counterpartIds)
      : Promise.resolve({ data: [] }),
    adminClient
      .from("inquiry_messages")
      .select("id, inquiry_id, sender_id, body, is_read, created_at")
      .in("inquiry_id", inquiryIds)
      .order("created_at", { ascending: true }),
  ]);

  const propMap = new Map<string, InquiryPropertySummary>();
  for (const p of propsRes.data ?? []) {
    const media = Array.isArray(p.media_urls) ? (p.media_urls as string[]) : [];
    propMap.set(p.id as string, {
      id: p.id as string,
      title: (p.title as string) || "Property",
      city: (p.city as string) || "",
      price: Number(p.price ?? 0),
      status: (p.status as string) || "published",
      cover_url: media[0] ?? null,
    });
  }

  const profileMap = new Map<string, InquiryParticipantSummary>();
  for (const pr of profilesRes.data ?? []) {
    profileMap.set(pr.id as string, {
      id: pr.id as string,
      display_name: (pr.display_name as string | null) ?? null,
      username: (pr.username as string | null) ?? null,
      company_name: (pr.company_name as string | null) ?? null,
    });
  }

  const msgMap = new Map<string, InquiryMessageDTO[]>();
  for (const m of msgsRes.data ?? []) {
    const iid = m.inquiry_id as string;
    const list = msgMap.get(iid) ?? [];
    list.push({
      id: m.id as string,
      inquiry_id: iid,
      sender_id: m.sender_id as string,
      body: m.body as string,
      is_read: Boolean(m.is_read),
      created_at: m.created_at as string,
    });
    msgMap.set(iid, list);
  }

  return inquiries.map((inq) => {
    const id = inq.id as string;
    const pid = (inq.property_id as string | null) ?? null;
    const cid =
      role === "buyer" ? (inq.seller_id as string) : (inq.buyer_id as string);

    return {
      id,
      property_id: pid,
      buyer_id: inq.buyer_id as string,
      seller_id: inq.seller_id as string,
      status: (inq.status as string) || "new",
      subject: (inq.subject as string | null) ?? null,
      preferred_visit_at: (inq.preferred_visit_at as string | null) ?? null,
      created_at: inq.created_at as string,
      updated_at: inq.updated_at as string,
      property: pid ? (propMap.get(pid) ?? null) : null,
      counterpart: profileMap.get(cid) ?? null,
      messages: msgMap.get(id) ?? [],
    };
  });
}

// ============================================================================
// Buyer Actions
// ============================================================================

export async function listMySentEnquiries(): Promise<{
  success: boolean;
  error?: string;
  data: EnquiryThreadDTO[];
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      error: "Unauthorized: Authentication required.",
      data: [],
    };
  }

  const adminClient = await createAdminClient();
  const { data: inquiries, error } = await adminClient
    .from("property_inquiries")
    .select("*")
    .eq("buyer_id", user.id)
    .order("updated_at", { ascending: false });

  if (error) {
    return {
      success: false,
      error: "Failed to load your sent enquiries.",
      data: [],
    };
  }

  const hydrated = await hydrateInquiries(
    adminClient,
    Array.isArray(inquiries) ? inquiries : [],
    "buyer"
  );

  return { success: true, data: hydrated };
}

export async function sendEnquiryMessage(input: {
  inquiryId: string;
  body: string;
}): Promise<{
  success: boolean;
  error?: string;
  data?: InquiryMessageDTO;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const bodyParsed = MessageBodySchema.safeParse(input.body);
  if (!bodyParsed.success) {
    return {
      success: false,
      error: bodyParsed.error.issues[0]?.message || "Invalid message.",
    };
  }

  const adminClient = await createAdminClient();
  const { data: inquiry, error: fetchErr } = await adminClient
    .from("property_inquiries")
    .select("id, buyer_id, seller_id, status")
    .eq("id", input.inquiryId)
    .single();

  if (fetchErr || !inquiry) {
    return { success: false, error: "Enquiry thread not found." };
  }

  if (inquiry.buyer_id !== user.id && inquiry.seller_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: You are not a participant in this enquiry.",
    };
  }

  if (inquiry.status === "closed" || inquiry.status === "archived") {
    return {
      success: false,
      error: "This enquiry is closed and cannot receive new messages.",
    };
  }

  const rate = await checkMessageRateLimit(adminClient, user.id);
  if (!rate.allowed) {
    return { success: false, error: rate.error };
  }

  const { data: msg, error: insertErr } = await adminClient
    .from("inquiry_messages")
    .insert({
      inquiry_id: inquiry.id,
      sender_id: user.id,
      body: bodyParsed.data,
    })
    .select("id, inquiry_id, sender_id, body, is_read, created_at")
    .single();

  if (insertErr || !msg) {
    return { success: false, error: "Failed to send message." };
  }

  await adminClient
    .from("property_inquiries")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", inquiry.id);

  revalidatePath("/dashboard/enquiries");
  revalidatePath("/dashboard/enquiries-received");

  return {
    success: true,
    data: msg as InquiryMessageDTO,
  };
}

export async function withdrawEnquiry(
  inquiryId: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  if (!inquiryId) {
    return { success: false, error: "Missing enquiry ID." };
  }

  const adminClient = await createAdminClient();
  const { data: inquiry, error: fetchErr } = await adminClient
    .from("property_inquiries")
    .select("id, buyer_id, status")
    .eq("id", inquiryId)
    .single();

  if (fetchErr || !inquiry) {
    return { success: false, error: "Enquiry not found." };
  }

  if (inquiry.buyer_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: Only the buyer who sent this enquiry can withdraw it.",
    };
  }

  if (inquiry.status === "closed") {
    return { success: true };
  }

  const { error: updateErr } = await adminClient
    .from("property_inquiries")
    .update({
      status: "closed",
      updated_at: new Date().toISOString(),
    })
    .eq("id", inquiryId);

  if (updateErr) {
    return { success: false, error: "Failed to withdraw enquiry." };
  }

  await adminClient.from("inquiry_messages").insert({
    inquiry_id: inquiryId,
    sender_id: user.id,
    body: "Buyer withdrew this enquiry.",
  });

  revalidatePath("/dashboard/enquiries");
  revalidatePath("/dashboard/enquiries-received");

  return { success: true };
}

// ============================================================================
// Seller Actions
// ============================================================================

export async function listReceivedEnquiries(filters?: {
  propertyId?: string;
  status?: string;
}): Promise<{
  success: boolean;
  error?: string;
  data: EnquiryThreadDTO[];
  legacyLeads: LegacyLeadSummary[];
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false,
      error: "Unauthorized: Authentication required.",
      data: [],
      legacyLeads: [],
    };
  }

  const adminClient = await createAdminClient();
  let query = adminClient
    .from("property_inquiries")
    .select("*")
    .eq("seller_id", user.id)
    .order("updated_at", { ascending: false });

  if (filters?.propertyId && filters.propertyId !== "all") {
    query = query.eq("property_id", filters.propertyId);
  }
  if (filters?.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }

  const [inquiriesRes, legacyRes] = await Promise.all([
    query,
    // Preserve & surface legacy public.leads assigned to this user (including property_id: null)
    adminClient
      .from("leads")
      .select("id, property_id, stage, customer_info, created_at")
      .eq("assigned_agent_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (inquiriesRes.error) {
    return {
      success: false,
      error: "Failed to load received enquiries.",
      data: [],
      legacyLeads: [],
    };
  }

  const hydrated = await hydrateInquiries(
    adminClient,
    Array.isArray(inquiriesRes.data) ? inquiriesRes.data : [],
    "seller"
  );

  const legacyLeads: LegacyLeadSummary[] = (legacyRes.data ?? []).map((l) => {
    const info = (l.customer_info as Record<string, unknown>) || {};
    return {
      id: l.id as string,
      property_id: (l.property_id as string | null) ?? null,
      stage: (l.stage as string) || "new",
      customer_name: (info.name as string) || "Legacy Contact",
      customer_email: (info.email as string | null) ?? null,
      notes: (info.notes as string | null) ?? null,
      created_at: l.created_at as string,
    };
  });

  return { success: true, data: hydrated, legacyLeads };
}

export async function replyToReceivedEnquiry(input: {
  inquiryId: string;
  body: string;
}): Promise<{
  success: boolean;
  error?: string;
  data?: InquiryMessageDTO;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const bodyParsed = MessageBodySchema.safeParse(input.body);
  if (!bodyParsed.success) {
    return {
      success: false,
      error: bodyParsed.error.issues[0]?.message || "Invalid reply message.",
    };
  }

  const adminClient = await createAdminClient();
  const { data: inquiry, error: fetchErr } = await adminClient
    .from("property_inquiries")
    .select("id, seller_id, status")
    .eq("id", input.inquiryId)
    .single();

  if (fetchErr || !inquiry) {
    return { success: false, error: "Enquiry not found." };
  }

  if (inquiry.seller_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: Only the property seller can reply to this enquiry.",
    };
  }

  if (
    inquiry.status === "closed" ||
    inquiry.status === "archived" ||
    inquiry.status === "spam"
  ) {
    return {
      success: false,
      error: "This enquiry is closed and cannot receive new replies.",
    };
  }

  const rate = await checkMessageRateLimit(adminClient, user.id);
  if (!rate.allowed) {
    return { success: false, error: rate.error };
  }

  const { data: msg, error: insertErr } = await adminClient
    .from("inquiry_messages")
    .insert({
      inquiry_id: inquiry.id,
      sender_id: user.id,
      body: bodyParsed.data,
    })
    .select("id, inquiry_id, sender_id, body, is_read, created_at")
    .single();

  if (insertErr || !msg) {
    return { success: false, error: "Failed to send reply." };
  }

  const nextStatus = inquiry.status === "new" ? "contacted" : inquiry.status;
  await adminClient
    .from("property_inquiries")
    .update({
      status: nextStatus,
      updated_at: new Date().toISOString(),
    })
    .eq("id", inquiry.id);

  revalidatePath("/dashboard/enquiries");
  revalidatePath("/dashboard/enquiries-received");

  return { success: true, data: msg as InquiryMessageDTO };
}

export async function updateEnquiryStatus(input: {
  inquiryId: string;
  status: string;
}): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  if (!ENQUIRY_STATUSES.includes(input.status as EnquiryStatus)) {
    return { success: false, error: "Invalid enquiry status." };
  }

  const adminClient = await createAdminClient();
  const { data: inquiry, error: fetchErr } = await adminClient
    .from("property_inquiries")
    .select("id, seller_id, status")
    .eq("id", input.inquiryId)
    .single();

  if (fetchErr || !inquiry) {
    return { success: false, error: "Enquiry not found." };
  }

  if (inquiry.seller_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: Only the seller can update enquiry status.",
    };
  }

  const allowedNext = VALID_STATUS_TRANSITIONS[inquiry.status] ?? ENQUIRY_STATUSES;
  if (!allowedNext.includes(input.status)) {
    return {
      success: false,
      error: `Cannot transition enquiry from "${inquiry.status}" to "${input.status}".`,
    };
  }

  const { error } = await adminClient
    .from("property_inquiries")
    .update({
      status: input.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.inquiryId);

  if (error) {
    return { success: false, error: "Failed to update enquiry status." };
  }

  revalidatePath("/dashboard/enquiries");
  revalidatePath("/dashboard/enquiries-received");

  return { success: true };
}

export async function scheduleSiteVisit(input: {
  inquiryId: string;
  scheduledAt: string;
  notes?: string;
}): Promise<{
  success: boolean;
  error?: string;
  scheduledAt?: string;
  message?: InquiryMessageDTO;
}> {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { success: false, error: "Unauthorized: Authentication required." };
  }

  const visitDate = new Date(input.scheduledAt);
  if (Number.isNaN(visitDate.getTime())) {
    return { success: false, error: "Please provide a valid site visit date and time." };
  }

  const adminClient = await createAdminClient();
  const { data: inquiry, error: fetchErr } = await adminClient
    .from("property_inquiries")
    .select("id, seller_id, status")
    .eq("id", input.inquiryId)
    .single();

  if (fetchErr || !inquiry) {
    return { success: false, error: "Enquiry not found." };
  }

  if (inquiry.seller_id !== user.id) {
    return {
      success: false,
      error: "Forbidden: Only the seller can schedule a site visit.",
    };
  }

  if (
    inquiry.status === "closed" ||
    inquiry.status === "archived" ||
    inquiry.status === "spam"
  ) {
    return {
      success: false,
      error: "Cannot schedule a site visit for a closed or archived enquiry.",
    };
  }

  const iso = visitDate.toISOString();
  const { error: updateErr } = await adminClient
    .from("property_inquiries")
    .update({
      preferred_visit_at: iso,
      status: "site_visit_scheduled",
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.inquiryId);

  if (updateErr) {
    return { success: false, error: "Failed to schedule site visit." };
  }

  const formatted = visitDate.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const noteSuffix = input.notes?.trim() ? ` Note: ${input.notes.trim()}` : "";

  const { data: msg } = await adminClient
    .from("inquiry_messages")
    .insert({
      inquiry_id: input.inquiryId,
      sender_id: user.id,
      body: `Site visit scheduled for ${formatted}.${noteSuffix}`,
    })
    .select("id, inquiry_id, sender_id, body, is_read, created_at")
    .single();

  revalidatePath("/dashboard/enquiries");
  revalidatePath("/dashboard/enquiries-received");

  return {
    success: true,
    scheduledAt: iso,
    message: (msg as InquiryMessageDTO | null) ?? undefined,
  };
}
