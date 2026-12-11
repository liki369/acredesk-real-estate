"use server";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Proprietary Lead Intake & CRM Pipeline Module.
 * Unauthorized copying, scraping, or distribution is strictly prohibited.
 */

import { createClient, createAdminClient } from "@/lib/supabase/server";
import { LeadInsertSchema, LeadStageEnum } from "@/lib/validations";
import { revalidatePath } from "next/cache";

export type LeadActionState = {
  error?: string;
  details?: unknown;
  success?: boolean;
} | null;

// Called by the public Customer Landing Page/Contact Form
export async function submitLead(
  _prevState: LeadActionState,
  formData: FormData
): Promise<LeadActionState> {
  // We use the admin client because public visitors aren't logged in,
  // and our DB RLS requires Leads to only be read/updated by assigned agents.
  // We bypass RLS to *insert* a new lead on behalf of the public user.
  const supabaseAdmin = await createAdminClient();

  const rawPropId = formData.get("property_id") as string | null;
  const isUuid =
    rawPropId &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawPropId);
  const property_id = isUuid ? rawPropId : undefined;
  const property_name = (formData.get("property_name") as string | null) || undefined;

  const rawData = {
    property_id,
    customer_info: {
      name: formData.get("name")?.toString() ?? "",
      email: formData.get("email")?.toString() ?? "",
      phone: formData.get("phone")?.toString() || undefined,
      budget: formData.get("budget")?.toString() || undefined,
      viewing_preference: formData.get("viewing_preference")?.toString() || undefined,
      notes: formData.get("notes")?.toString() || undefined,
      property_name,
    },
  };

  const validated = LeadInsertSchema.safeParse(rawData);
  if (!validated.success) {
    return { error: "Invalid form data", details: validated.error.flatten() };
  }

  // Determine an agent to assign this lead to (prioritize superadmin).
  const { data: adminUsers } = await supabaseAdmin
    .from("users")
    .select("id")
    .eq("role", "superadmin")
    .limit(1);

  let assignedAgentId = adminUsers?.[0]?.id;

  if (!assignedAgentId) {
    const { data: anyUser } = await supabaseAdmin
      .from("users")
      .select("id")
      .limit(1);
    assignedAgentId = anyUser?.[0]?.id;
  }

  if (!assignedAgentId) {
    return { error: "Unable to allocate agent for inquiry." };
  }

  const { error } = await supabaseAdmin.from("leads").insert({
    property_id: validated.data.property_id,
    customer_info: validated.data.customer_info,
    stage: "new",
    assigned_agent_id: assignedAgentId,
  });

  if (error) {
    console.error("Lead Insert Error:", error);
    return { error: "Failed to submit enquiry" };
  }

  revalidatePath("/admin/dashboard");
  return { success: true };
}

// Called by the internal Dealer & Admin Dashboard CRM
export async function updateLeadStage(leadId: string, newStage: string) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized: Authentication required." };
  }

  if (!leadId) {
    return { error: "Missing lead ID." };
  }

  const stageValidation = LeadStageEnum.safeParse(newStage);
  if (!stageValidation.success) {
    return { error: "Invalid lead stage." };
  }

  const supabaseAdmin = await createAdminClient();

  const { data: userRecord } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  const { data: leadRecord } = await supabaseAdmin
    .from("leads")
    .select("assigned_agent_id")
    .eq("id", leadId)
    .single();

  if (!leadRecord) {
    return { error: "Lead not found." };
  }

  if (userRecord?.role !== "superadmin" && leadRecord.assigned_agent_id !== user.id) {
    return { error: "Forbidden: You do not have permission to update this lead." };
  }

  const { error } = await supabaseAdmin
    .from("leads")
    .update({ stage: stageValidation.data, updated_at: new Date().toISOString() })
    .eq("id", leadId);

  if (error) {
    console.error("Update Lead Stage Error:", error);
    return { error: "Failed to update lead status" };
  }

  revalidatePath("/crm");
  revalidatePath("/admin/dashboard");
  return { success: true };
}

// Permanently delete a lead from the database
export async function deleteLead(leadId: string) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { error: "Unauthorized: Authentication required." };
  }

  if (!leadId) {
    return { error: "Missing lead ID." };
  }

  const supabaseAdmin = await createAdminClient();

  const { data: userRecord } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  const { data: leadRecord } = await supabaseAdmin
    .from("leads")
    .select("assigned_agent_id")
    .eq("id", leadId)
    .single();

  if (!leadRecord) {
    return { error: "Lead not found." };
  }

  if (userRecord?.role !== "superadmin" && leadRecord.assigned_agent_id !== user.id) {
    return { error: "Forbidden: You do not have permission to delete this lead." };
  }

  const { error } = await supabaseAdmin
    .from("leads")
    .delete()
    .eq("id", leadId);

  if (error) {
    console.error("Delete Lead Error:", error);
    return { error: "Failed to delete lead" };
  }

  revalidatePath("/crm");
  revalidatePath("/admin/dashboard");
  return { success: true };
}
