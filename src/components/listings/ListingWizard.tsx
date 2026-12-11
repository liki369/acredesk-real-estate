"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Phase 8: 9-Step Guided Property Listing Wizard.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Crown,
  Eye,
  FileText,
  ImagePlus,
  IndianRupee,
  Loader2,
  Lock,
  MapPin,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import {
  getListingDraftAction,
  getListingEntitlementSummaryAction,
  removePropertyFileAction,
  reorderPropertyMediaAction,
  saveListingDraftAction,
  submitListingForReviewAction,
  uploadPropertyFileAction,
} from "@/app/actions/listing-wizard";
import { formatINRPrice } from "@/components/PropertyCard";
import { PropertyDetailView } from "@/components/properties/PropertyDetailView";
import { STORAGE_BUCKETS } from "@/lib/storage/validation";
import { INDIAN_CITY_COORDINATES } from "@/lib/utils";
import {
  CATEGORY_DESCRIPTIONS,
  CATEGORY_LABELS,
  LISTING_CATEGORIES,
  WIZARD_DOCUMENTS_MAX_FILES,
  WIZARD_MEDIA_MAX_FILES,
  getCategoryGroup,
  mapCategoryToDbType,
  type ListingCategory,
  type ListingEntitlementSummary,
  type ListingWizardPayload,
  type ListingWizardSpecs,
} from "@/lib/validations/listing-wizard";
import { sanitizePublicSpecs, type PublicPropertyDTO } from "@/types/marketplace";

const STEPS = [
  { id: 1, label: "Basics" },
  { id: 2, label: "Location" },
  { id: 3, label: "Specs" },
  { id: 4, label: "Media & Docs" },
  { id: 5, label: "Pricing" },
  { id: 6, label: "Ownership" },
  { id: 7, label: "Preview" },
  { id: 8, label: "Entitlement" },
  { id: 9, label: "Submit" },
] as const;

const INITIAL_PAYLOAD: ListingWizardPayload = {
  propertyId: null,
  title: "",
  category: "house",
  transaction_type: "sale",
  description: "",
  country: "India",
  state: "",
  city: "",
  locality: "",
  address: "",
  lat: null,
  lng: null,
  price: null,
  media_urls: [],
  specs: {
    area_unit: "sq.ft",
    negotiable: false,
    ownership_declaration: {
      owner_confirmed: false,
      authority_confirmed: false,
      disclosures_accepted: false,
      disclosures_notes: "",
      rera_or_deed_ref: "",
    },
    document_paths: [],
  },
};

export interface ListingWizardProps {
  initialDraftId?: string | null;
  initialStep?: number;
}

export function ListingWizard({
  initialDraftId = null,
  initialStep = 1,
}: ListingWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<number>(
    initialStep >= 1 && initialStep <= 9 ? initialStep : 1
  );
  const [form, setForm] = useState<ListingWizardPayload>(INITIAL_PAYLOAD);
  const [entitlement, setEntitlement] =
    useState<ListingEntitlementSummary | null>(null);
  const [loadingDraft, setLoadingDraft] = useState<boolean>(
    Boolean(initialDraftId)
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [autosaveStatus, setAutosaveStatus] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const isDirtyRef = useRef(false);
  const formRef = useRef(form);

  useEffect(() => {
    formRef.current = form;
  }, [form]);

  // Load draft if ?draft=<id> is provided, otherwise load entitlement summary
  useEffect(() => {
    let active = true;

    async function init() {
      if (initialDraftId) {
        setLoadingDraft(true);
        const res = await getListingDraftAction(initialDraftId);
        if (!active) return;
        if (!res.success || !res.data) {
          setLoadError(res.error || "Could not load draft.");
          setLoadingDraft(false);
          return;
        }
        setForm(res.data.draft);
        setEntitlement(res.data.entitlement);
        isDirtyRef.current = false;
        setLoadingDraft(false);
      } else {
        const entRes = await getListingEntitlementSummaryAction();
        if (!active) return;
        if (entRes.success && entRes.data) {
          setEntitlement(entRes.data);
        }
      }
    }

    init();
    return () => {
      active = false;
    };
  }, [initialDraftId]);

  const updateForm = useCallback(
    (updater: (prev: ListingWizardPayload) => ListingWizardPayload) => {
      isDirtyRef.current = true;
      setActionError(null);
      setForm((prev) => updater(prev));
    },
    []
  );

  const updateSpecs = useCallback(
    (patch: Partial<ListingWizardSpecs>) => {
      updateForm((prev) => ({
        ...prev,
        specs: {
          ...prev.specs,
          ...patch,
        },
      }));
    },
    [updateForm]
  );

  const handleSaveDraft = useCallback(
    async (silent = false): Promise<string | null> => {
      const current = formRef.current;
      if (!silent) {
        setActionError(null);
        setActionSuccess(null);
      }
      setAutosaveStatus("saving");

      const res = await saveListingDraftAction(current);
      if (!res.success || !res.data) {
        setAutosaveStatus("error");
        if (!silent) {
          setActionError(res.error || "Failed to save draft.");
        }
        return null;
      }

      isDirtyRef.current = false;
      setAutosaveStatus("saved");
      setLastSavedAt(
        new Date(res.data.updatedAt).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        })
      );

      if (!current.propertyId) {
        setForm((prev) => ({ ...prev, propertyId: res.data!.propertyId }));
        router.replace(`/dashboard/listings/new?draft=${res.data.propertyId}`, {
          scroll: false,
        });
      }

      if (!silent) {
        setActionSuccess("Draft saved. Your listing entitlement was not consumed.");
      }

      return res.data.propertyId;
    },
    [router]
  );

  // Debounced autosave when dirty and either propertyId exists or user has entered a title
  useEffect(() => {
    if (loadingDraft) return;
    if (!isDirtyRef.current) return;
    if (!form.propertyId && form.title.trim().length < 3) return;

    const timer = setTimeout(() => {
      if (isDirtyRef.current) {
        void handleSaveDraft(true);
      }
    }, 2500);

    return () => clearTimeout(timer);
  }, [form, loadingDraft, handleSaveDraft]);

  const ensureDraftId = async (): Promise<string | null> => {
    if (formRef.current.propertyId) {
      return formRef.current.propertyId;
    }
    return handleSaveDraft(true);
  };

  const handleMediaUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setActionError(null);
    setUploadingMedia(true);

    try {
      const propId = await ensureDraftId();
      if (!propId) {
        setActionError("Please enter a title first so we can initialize your draft.");
        setUploadingMedia(false);
        return;
      }

      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        if (formRef.current.media_urls.length + uploadedUrls.length >= WIZARD_MEDIA_MAX_FILES) {
          setActionError(`Maximum ${WIZARD_MEDIA_MAX_FILES} images allowed per property.`);
          break;
        }
        const fd = new FormData();
        fd.set("propertyId", propId);
        fd.set("bucket", STORAGE_BUCKETS.MEDIA);
        fd.set("file", file);

        const res = await uploadPropertyFileAction(fd);
        if (!res.success || !res.data) {
          setActionError(res.error || `Failed to upload ${file.name}`);
        } else {
          uploadedUrls.push(res.data.url);
        }
      }

      if (uploadedUrls.length > 0) {
        setForm((prev) => ({
          ...prev,
          media_urls: [...prev.media_urls, ...uploadedUrls],
        }));
      }
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleDocumentUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setActionError(null);
    setUploadingDoc(true);

    try {
      const propId = await ensureDraftId();
      if (!propId) {
        setActionError("Please enter a title first so we can initialize your draft.");
        setUploadingDoc(false);
        return;
      }

      const existingDocs = formRef.current.specs.document_paths ?? [];
      const addedDocs: string[] = [];

      for (const file of Array.from(files)) {
        if (existingDocs.length + addedDocs.length >= WIZARD_DOCUMENTS_MAX_FILES) {
          setActionError(
            `Maximum ${WIZARD_DOCUMENTS_MAX_FILES} supporting documents allowed.`
          );
          break;
        }
        const fd = new FormData();
        fd.set("propertyId", propId);
        fd.set("bucket", STORAGE_BUCKETS.DOCUMENTS);
        fd.set("file", file);

        const res = await uploadPropertyFileAction(fd);
        if (!res.success || !res.data) {
          setActionError(res.error || `Failed to upload ${file.name}`);
        } else {
          addedDocs.push(res.data.path);
        }
      }

      if (addedDocs.length > 0) {
        setForm((prev) => ({
          ...prev,
          specs: {
            ...prev.specs,
            document_paths: [...(prev.specs.document_paths ?? []), ...addedDocs],
          },
        }));
      }
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleRemoveMedia = async (url: string) => {
    setActionError(null);
    if (form.propertyId) {
      const res = await removePropertyFileAction({
        propertyId: form.propertyId,
        bucket: STORAGE_BUCKETS.MEDIA,
        filePathOrUrl: url,
      });
      if (!res.success) {
        setActionError(res.error || "Failed to remove image.");
        return;
      }
    }
    setForm((prev) => ({
      ...prev,
      media_urls: prev.media_urls.filter((m) => m !== url),
    }));
  };

  const handleRemoveDoc = async (docPath: string) => {
    setActionError(null);
    if (form.propertyId) {
      const res = await removePropertyFileAction({
        propertyId: form.propertyId,
        bucket: STORAGE_BUCKETS.DOCUMENTS,
        filePathOrUrl: docPath,
      });
      if (!res.success) {
        setActionError(res.error || "Failed to remove document.");
        return;
      }
    }
    setForm((prev) => ({
      ...prev,
      specs: {
        ...prev.specs,
        document_paths: (prev.specs.document_paths ?? []).filter(
          (d) => d !== docPath
        ),
      },
    }));
  };

  const handleSetCover = async (index: number) => {
    if (index === 0 || index < 0 || index >= form.media_urls.length) return;
    const next = [...form.media_urls];
    const [picked] = next.splice(index, 1);
    next.unshift(picked);
    setForm((prev) => ({ ...prev, media_urls: next }));
    if (form.propertyId) {
      await reorderPropertyMediaAction({
        propertyId: form.propertyId,
        mediaUrls: next,
      });
    }
  };

  const handleMoveMedia = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= form.media_urls.length) return;
    const next = [...form.media_urls];
    const temp = next[index];
    next[index] = next[target];
    next[target] = temp;
    setForm((prev) => ({ ...prev, media_urls: next }));
    if (form.propertyId) {
      await reorderPropertyMediaAction({
        propertyId: form.propertyId,
        mediaUrls: next,
      });
    }
  };

  const handleSubmitForReview = async () => {
    setActionError(null);
    setActionSuccess(null);
    setSubmitting(true);

    try {
      const res = await submitListingForReviewAction(form);
      if (!res.success || !res.data) {
        setActionError(res.error || "Submission failed. Please check all steps.");
        setSubmitting(false);
        return;
      }

      setActionSuccess("Listing submitted for moderation review!");
      router.push("/dashboard/inventory?submitted=1");
    } catch {
      setActionError("An unexpected error occurred while submitting.");
      setSubmitting(false);
    }
  };

  const categoryGroup = getCategoryGroup(form.category);

  // Build PublicPropertyDTO for Step 7 Preview
  const previewProperty: PublicPropertyDTO = useMemo(() => {
    const nowIso = new Date().toISOString();
    return {
      id: form.propertyId || "00000000-0000-0000-0000-000000000000",
      title: form.title.trim() || "Untitled Property Preview",
      type: mapCategoryToDbType(form.category),
      category: form.category,
      transaction_type: "sale",
      price: form.price ?? 0,
      address: form.address.trim() || "Address pending",
      locality: form.locality.trim() || null,
      city: form.city.trim() || "Bengaluru",
      state: form.state.trim() || null,
      country: form.country || "India",
      lat: form.lat ?? null,
      lng: form.lng ?? null,
      media_urls: form.media_urls,
      status: "published",
      specs: sanitizePublicSpecs({
        ...form.specs,
        description: form.description,
      }),
      created_at: nowIso,
      updated_at: nowIso,
      active_promotion: null,
      verification_checks: [],
      seller: null,
    };
  }, [form]);

  const refreshEntitlementOnStep8 = async (nextStep: number) => {
    setStep(nextStep);
    if (nextStep === 8 || nextStep === 9) {
      const res = await getListingEntitlementSummaryAction(form.propertyId);
      if (res.success && res.data) {
        setEntitlement(res.data);
      }
    }
  };

  if (loadingDraft) {
    return (
      <div className="bg-card border border-border rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
        <p className="text-sm font-medium">Loading your listing draft...</p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="bg-card border border-destructive/30 rounded-2xl p-8 text-center space-y-4">
        <p className="text-sm font-semibold text-destructive">{loadError}</p>
        <Link
          href="/dashboard/inventory"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold"
        >
          Back to My Listings
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header + Autosave bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-card border border-border rounded-2xl p-5 sm:p-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
            Seller Workspace · Property Sales Only
          </p>
          <h1 className="text-2xl font-serif font-semibold text-foreground mt-1">
            {form.propertyId ? "Edit Property Listing" : "List a New Property"}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {autosaveStatus === "saving" && "Autosaving draft..."}
            {autosaveStatus === "saved" && `Saved ${lastSavedAt ? `at ${lastSavedAt}` : ""}`}
            {autosaveStatus === "error" && "Autosave paused"}
            {autosaveStatus === "idle" &&
              (form.propertyId ? "Draft ready" : "Draft not saved yet")}
          </span>
          <button
            type="button"
            onClick={() => handleSaveDraft(false)}
            disabled={autosaveStatus === "saving"}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-background hover:bg-muted text-sm font-medium text-foreground transition-colors"
          >
            <Save className="w-4 h-4" />
            Save Draft
          </button>
        </div>
      </div>

      {/* 9-Step Progress Indicator */}
      <div className="bg-card border border-border rounded-2xl p-4 overflow-x-auto">
        <div className="flex items-center justify-between min-w-[680px] gap-1">
          {STEPS.map((s) => {
            const isCurrent = step === s.id;
            const isCompleted = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => refreshEntitlementOnStep8(s.id)}
                className={`flex-1 flex flex-col items-center gap-1.5 py-2 px-2 rounded-xl transition-colors ${
                  isCurrent
                    ? "bg-primary/10 text-primary"
                    : isCompleted
                      ? "text-foreground hover:bg-muted/60"
                      : "text-muted-foreground hover:bg-muted/40"
                }`}
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border ${
                    isCurrent
                      ? "bg-primary text-primary-foreground border-primary"
                      : isCompleted
                        ? "bg-emerald-700 text-white border-emerald-700"
                        : "bg-background border-border text-muted-foreground"
                  }`}
                >
                  {isCompleted ? <Check className="w-3.5 h-3.5" /> : s.id}
                </span>
                <span className="text-[11px] font-medium whitespace-nowrap">
                  {s.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Feedback Alerts */}
      {actionError && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive font-medium">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-800 dark:text-emerald-300 font-medium">
          {actionSuccess}
        </div>
      )}

      {/* Step Content Card */}
      <div className="bg-card border border-border rounded-2xl p-6 sm:p-8 space-y-6">
        {/* STEP 1: PROPERTY BASICS */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-semibold text-foreground">
                Step 1: Property Basics
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Start with a clear headline, category, and detailed description for buyers.
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Listing Title <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) =>
                  updateForm((p) => ({ ...p, title: e.target.value }))
                }
                placeholder="e.g., 4 BHK Independent Villa with Private Garden in Whitefield"
                maxLength={140}
                className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Transaction Type
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center justify-between rounded-xl border-2 border-primary bg-primary/5 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      For Sale
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Outright property sale in INR
                    </p>
                  </div>
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                </div>
                <div
                  aria-disabled="true"
                  className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-4 py-3 opacity-60 cursor-not-allowed"
                >
                  <div>
                    <p className="text-sm font-semibold text-muted-foreground">
                      For Rent / Lease
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Disabled at launch (Sales-only marketplace)
                    </p>
                  </div>
                  <Lock className="w-4 h-4 text-muted-foreground" />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Property Category <span className="text-destructive">*</span>
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {LISTING_CATEGORIES.map((cat) => {
                  const selected = form.category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() =>
                        updateForm((p) => ({
                          ...p,
                          category: cat as ListingCategory,
                        }))
                      }
                      className={`text-left rounded-xl border p-3.5 transition-all ${
                        selected
                          ? "border-primary bg-primary/5 ring-1 ring-primary"
                          : "border-border hover:border-primary/40 bg-background"
                      }`}
                    >
                      <p className="text-sm font-semibold text-foreground">
                        {CATEGORY_LABELS[cat]}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {CATEGORY_DESCRIPTIONS[cat]}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-foreground">
                Property Description <span className="text-destructive">*</span>
              </label>
              <textarea
                rows={5}
                value={form.description}
                onChange={(e) =>
                  updateForm((p) => ({ ...p, description: e.target.value }))
                }
                placeholder="Describe highlights, neighborhood connectivity, water/power supply, nearby landmarks, and legal status..."
                className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
            </div>
          </div>
        )}

        {/* STEP 2: LOCATION */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-semibold text-foreground flex items-center gap-2">
                <MapPin className="w-5 h-5 text-primary" />
                Step 2: Location Details
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Provide accurate Indian address details so buyers can discover your property.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Country</label>
                <input
                  type="text"
                  value={form.country}
                  readOnly
                  className="w-full rounded-xl border border-input bg-muted/50 px-4 py-2.5 text-sm text-muted-foreground"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  State <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={form.state}
                  onChange={(e) =>
                    updateForm((p) => ({ ...p, state: e.target.value }))
                  }
                  placeholder="e.g., Karnataka, Maharashtra, Telangana"
                  className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  City <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={form.city}
                  onChange={(e) =>
                    updateForm((p) => ({ ...p, city: e.target.value }))
                  }
                  placeholder="e.g., Bengaluru, Mumbai, Hyderabad"
                  className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  Locality / Micro-Market <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={form.locality}
                  onChange={(e) =>
                    updateForm((p) => ({ ...p, locality: e.target.value }))
                  }
                  placeholder="e.g., Whitefield, Bandra West, Jubilee Hills"
                  className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                Street Address / Landmark <span className="text-destructive">*</span>
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) =>
                  updateForm((p) => ({ ...p, address: e.target.value }))
                }
                placeholder="Plot/House number, Road name, PIN code"
                className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
              />
            </div>

            <div className="border-t border-border pt-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Map Coordinates (Optional)
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Leave blank to use your city center, or enter exact latitude/longitude.
                  </p>
                </div>
                {form.city.trim() &&
                  INDIAN_CITY_COORDINATES[form.city.trim().toLowerCase()] && (
                    <button
                      type="button"
                      onClick={() => {
                        const coords =
                          INDIAN_CITY_COORDINATES[form.city.trim().toLowerCase()];
                        updateForm((p) => ({
                          ...p,
                          lat: coords.lat,
                          lng: coords.lng,
                        }));
                      }}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Fill {form.city} center
                    </button>
                  )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="number"
                  step="any"
                  value={form.lat ?? ""}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      lat: e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                  placeholder="Latitude (e.g., 12.9716)"
                  className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                />
                <input
                  type="number"
                  step="any"
                  value={form.lng ?? ""}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      lng: e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                  placeholder="Longitude (e.g., 77.5946)"
                  className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: SPECIFICATIONS */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-semibold text-foreground flex items-center gap-2">
                <Building2 className="w-5 h-5 text-primary" />
                Step 3: {CATEGORY_LABELS[form.category]} Specifications
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Fields tailored to your selected property category.
              </p>
            </div>

            {categoryGroup === "residential" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Bedrooms (BHK)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.specs.bedrooms ?? ""}
                    onChange={(e) =>
                      updateSpecs({
                        bedrooms:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g., 3"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Bathrooms</label>
                  <input
                    type="number"
                    min={0}
                    value={form.specs.bathrooms ?? ""}
                    onChange={(e) =>
                      updateSpecs({
                        bathrooms:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g., 3"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Floors</label>
                  <input
                    type="number"
                    min={0}
                    value={form.specs.floors ?? ""}
                    onChange={(e) =>
                      updateSpecs({
                        floors:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g., 2"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    Built-up Area (sq.ft)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.specs.built_up_area ?? ""}
                    onChange={(e) =>
                      updateSpecs({
                        built_up_area:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g., 2400"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Plot Area (sq.ft)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.specs.plot_area ?? ""}
                    onChange={(e) =>
                      updateSpecs({
                        plot_area:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g., 1800"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Furnishing</label>
                  <select
                    value={form.specs.furnishing ?? ""}
                    onChange={(e) =>
                      updateSpecs({ furnishing: e.target.value })
                    }
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  >
                    <option value="">Select furnishing</option>
                    <option value="unfurnished">Unfurnished</option>
                    <option value="semi_furnished">Semi-Furnished</option>
                    <option value="fully_furnished">Fully Furnished</option>
                  </select>
                </div>
              </div>
            )}

            {categoryGroup === "land" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Land Area</label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={form.specs.land_area ?? ""}
                      onChange={(e) =>
                        updateSpecs({
                          land_area:
                            e.target.value === "" ? null : Number(e.target.value),
                        })
                      }
                      placeholder="e.g., 2400 or 2.5"
                      className="flex-1 rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                    />
                    <select
                      value={form.specs.area_unit ?? "sq.ft"}
                      onChange={(e) =>
                        updateSpecs({ area_unit: e.target.value })
                      }
                      className="w-32 rounded-xl border border-input bg-background px-3 py-2.5 text-sm"
                    >
                      <option value="sq.ft">sq.ft</option>
                      <option value="sq.yd">sq.yd</option>
                      <option value="acres">Acres</option>
                      <option value="hectares">Hectares</option>
                      <option value="guntha">Guntha</option>
                    </select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    Land Classification
                  </label>
                  <input
                    type="text"
                    value={form.specs.land_classification ?? ""}
                    onChange={(e) =>
                      updateSpecs({ land_classification: e.target.value })
                    }
                    placeholder="e.g., NA Converted, Dry Agricultural, Wet Irrigated"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Road Access</label>
                  <input
                    type="text"
                    value={form.specs.road_access ?? ""}
                    onChange={(e) =>
                      updateSpecs({ road_access: e.target.value })
                    }
                    placeholder="e.g., 40 ft Blacktop Tar Road"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Facing</label>
                  <select
                    value={form.specs.facing ?? ""}
                    onChange={(e) => updateSpecs({ facing: e.target.value })}
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  >
                    <option value="">Select facing</option>
                    <option value="East">East</option>
                    <option value="West">West</option>
                    <option value="North">North</option>
                    <option value="South">South</option>
                    <option value="North-East">North-East</option>
                    <option value="Corner Plot">Corner Plot</option>
                  </select>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <label className="text-sm font-medium">Land-Use Details</label>
                  <textarea
                    rows={3}
                    value={form.specs.land_use_details ?? ""}
                    onChange={(e) =>
                      updateSpecs({ land_use_details: e.target.value })
                    }
                    placeholder="Zoning approval, water source, fencing, or crop details..."
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            {categoryGroup === "commercial" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    Commercial Category
                  </label>
                  <select
                    value={form.specs.commercial_category ?? ""}
                    onChange={(e) =>
                      updateSpecs({ commercial_category: e.target.value })
                    }
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  >
                    <option value="">Select commercial type</option>
                    <option value="Office Space">Office Space</option>
                    <option value="Retail / Showroom">Retail / Showroom</option>
                    <option value="Warehouse / Logistics">
                      Warehouse / Logistics
                    </option>
                    <option value="Industrial">Industrial</option>
                    <option value="Hospitality">Hospitality</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    Built-up / Plot Area (sq.ft)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={form.specs.built_up_area ?? ""}
                    onChange={(e) =>
                      updateSpecs({
                        built_up_area:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g., 5500"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Parking Spaces</label>
                  <input
                    type="number"
                    min={0}
                    value={form.specs.parking_spaces ?? ""}
                    onChange={(e) =>
                      updateSpecs({
                        parking_spaces:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g., 6"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">
                    Permitted Usage / Zoning
                  </label>
                  <input
                    type="text"
                    value={form.specs.commercial_usage ?? ""}
                    onChange={(e) =>
                      updateSpecs({ commercial_usage: e.target.value })
                    }
                    placeholder="e.g., IT/ITES, Retail High-Street, Grade-A"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            {categoryGroup === "other" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Total Area (sq.ft)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.specs.built_up_area ?? ""}
                    onChange={(e) =>
                      updateSpecs({
                        built_up_area:
                          e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="e.g., 4000"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Facing / Access</label>
                  <input
                    type="text"
                    value={form.specs.facing ?? ""}
                    onChange={(e) => updateSpecs({ facing: e.target.value })}
                    placeholder="e.g., North-East, Main Road"
                    className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* STEP 4: IMAGES & DOCUMENTS */}
        {step === 4 && (
          <div className="space-y-8">
            <div>
              <h2 className="text-xl font-serif font-semibold text-foreground flex items-center gap-2">
                <ImagePlus className="w-5 h-5 text-primary" />
                Step 4: Property Images & Supporting Documents
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Photos are stored in <code className="text-xs">property-media</code> (max {WIZARD_MEDIA_MAX_FILES} images, 5MB each, min 600×400px). Supporting documents are kept private in <code className="text-xs">property-documents</code> (max {WIZARD_DOCUMENTS_MAX_FILES} files, 10MB each).
              </p>
            </div>

            {/* Public Media Upload */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-foreground">
                  Property Gallery ({form.media_urls.length}/{WIZARD_MEDIA_MAX_FILES})
                </h3>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold cursor-pointer hover:bg-primary/90">
                  {uploadingMedia ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  Upload Photos
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={uploadingMedia}
                    onChange={(e) => {
                      void handleMediaUpload(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              {form.media_urls.length === 0 ? (
                <div className="border-2 border-dashed border-border rounded-2xl p-8 text-center text-sm text-muted-foreground">
                  No photos uploaded yet. Upload clear exterior & interior photos (JPEG, PNG, or WebP).
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {form.media_urls.map((url, idx) => (
                    <div
                      key={`${url}-${idx}`}
                      className="rounded-xl border border-border overflow-hidden bg-background"
                    >
                      <div className="relative h-44 bg-muted">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={url}
                          alt={`Property photo ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute top-2 left-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary text-primary-foreground text-[11px] font-semibold">
                            <Star className="w-3 h-3 fill-current" />
                            Cover Image
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1">
                          {idx !== 0 && (
                            <button
                              type="button"
                              onClick={() => handleSetCover(idx)}
                              className="px-2 py-1 rounded bg-muted hover:bg-muted/80 font-medium"
                            >
                              Make Cover
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveMedia(idx, -1)}
                            className="px-2 py-1 rounded border border-border disabled:opacity-40"
                            title="Move earlier"
                          >
                            ←
                          </button>
                          <button
                            type="button"
                            disabled={idx === form.media_urls.length - 1}
                            onClick={() => handleMoveMedia(idx, 1)}
                            className="px-2 py-1 rounded border border-border disabled:opacity-40"
                            title="Move later"
                          >
                            →
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveMedia(url)}
                          className="p-1.5 rounded text-destructive hover:bg-destructive/10"
                          title="Remove image"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Private Documents Upload */}
            <div className="border-t border-border pt-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                    <Lock className="w-4 h-4 text-primary" />
                    Private Ownership / Verification Documents (
                    {(form.specs.document_paths ?? []).length}/
                    {WIZARD_DOCUMENTS_MAX_FILES})
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    Never shown publicly. Used only by AcreDesk verification reviewers.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border bg-background hover:bg-muted text-xs font-semibold cursor-pointer">
                  {uploadingDoc ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <FileText className="w-4 h-4" />
                  )}
                  Upload Document
                  <input
                    type="file"
                    multiple
                    accept="application/pdf,image/jpeg,image/png"
                    className="hidden"
                    disabled={uploadingDoc}
                    onChange={(e) => {
                      void handleDocumentUpload(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>

              {(form.specs.document_paths ?? []).length > 0 && (
                <ul className="space-y-2">
                  {(form.specs.document_paths ?? []).map((docPath) => (
                    <li
                      key={docPath}
                      className="flex items-center justify-between rounded-xl border border-border px-4 py-2.5 text-xs bg-background"
                    >
                      <span className="truncate font-mono text-muted-foreground">
                        {docPath}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveDoc(docPath)}
                        className="text-destructive hover:underline font-medium ml-3"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* STEP 5: PRICING */}
        {step === 5 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-semibold text-foreground flex items-center gap-2">
                <IndianRupee className="w-5 h-5 text-primary" />
                Step 5: Pricing (INR)
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Set a transparent asking price in Indian Rupees (₹).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-start">
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  Asking Price (INR) <span className="text-destructive">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.price ?? ""}
                  onChange={(e) =>
                    updateForm((p) => ({
                      ...p,
                      price:
                        e.target.value === "" ? null : Number(e.target.value),
                    }))
                  }
                  placeholder="e.g., 12500000"
                  className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm"
                />
                {form.price && form.price > 0 ? (
                  <p className="text-xs font-semibold text-primary">
                    Formatted Display: {formatINRPrice(form.price)}
                  </p>
                ) : null}
              </div>

              <div className="rounded-xl border border-border p-4 bg-background space-y-2">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(form.specs.negotiable)}
                    onChange={(e) =>
                      updateSpecs({ negotiable: e.target.checked })
                    }
                    className="w-4 h-4 accent-primary"
                  />
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      Price is Negotiable
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Indicates openness to serious buyer offers.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">
                Additional Pricing Notes (Optional)
              </label>
              <textarea
                rows={3}
                value={form.specs.pricing_notes ?? ""}
                onChange={(e) => updateSpecs({ pricing_notes: e.target.value })}
                placeholder="e.g., Registration & stamp duty extra, car parking included..."
                className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
              />
            </div>
          </div>
        )}

        {/* STEP 6: OWNERSHIP DECLARATION */}
        {step === 6 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-semibold text-foreground flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-primary" />
                Step 6: Ownership Declaration & Disclosures
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Confirm your legal authority to list this property on AcreDesk.
              </p>
            </div>

            <div className="space-y-4">
              <label className="flex items-start gap-3 rounded-xl border border-border p-4 cursor-pointer bg-background">
                <input
                  type="checkbox"
                  checked={Boolean(
                    form.specs.ownership_declaration?.owner_confirmed
                  )}
                  onChange={(e) =>
                    updateSpecs({
                      ownership_declaration: {
                        owner_confirmed: e.target.checked,
                        authority_confirmed: Boolean(
                          form.specs.ownership_declaration?.authority_confirmed
                        ),
                        disclosures_accepted: Boolean(
                          form.specs.ownership_declaration?.disclosures_accepted
                        ),
                        disclosures_notes:
                          form.specs.ownership_declaration?.disclosures_notes ??
                          "",
                        rera_or_deed_ref:
                          form.specs.ownership_declaration?.rera_or_deed_ref ??
                          "",
                      },
                    })
                  }
                  className="mt-0.5 w-4 h-4 accent-primary"
                />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Ownership Declaration
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    I confirm I am the legal owner or authorized representative of this property.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-xl border border-border p-4 cursor-pointer bg-background">
                <input
                  type="checkbox"
                  checked={Boolean(
                    form.specs.ownership_declaration?.authority_confirmed
                  )}
                  onChange={(e) =>
                    updateSpecs({
                      ownership_declaration: {
                        owner_confirmed: Boolean(
                          form.specs.ownership_declaration?.owner_confirmed
                        ),
                        authority_confirmed: e.target.checked,
                        disclosures_accepted: Boolean(
                          form.specs.ownership_declaration?.disclosures_accepted
                        ),
                        disclosures_notes:
                          form.specs.ownership_declaration?.disclosures_notes ??
                          "",
                        rera_or_deed_ref:
                          form.specs.ownership_declaration?.rera_or_deed_ref ??
                          "",
                      },
                    })
                  }
                  className="mt-0.5 w-4 h-4 accent-primary"
                />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Authority to List
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    I have valid consent and legal authority to market this property for sale in India.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 rounded-xl border border-border p-4 cursor-pointer bg-background">
                <input
                  type="checkbox"
                  checked={Boolean(
                    form.specs.ownership_declaration?.disclosures_accepted
                  )}
                  onChange={(e) =>
                    updateSpecs({
                      ownership_declaration: {
                        owner_confirmed: Boolean(
                          form.specs.ownership_declaration?.owner_confirmed
                        ),
                        authority_confirmed: Boolean(
                          form.specs.ownership_declaration?.authority_confirmed
                        ),
                        disclosures_accepted: e.target.checked,
                        disclosures_notes:
                          form.specs.ownership_declaration?.disclosures_notes ??
                          "",
                        rera_or_deed_ref:
                          form.specs.ownership_declaration?.rera_or_deed_ref ??
                          "",
                      },
                    })
                  }
                  className="mt-0.5 w-4 h-4 accent-primary"
                />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Accuracy & Platform Disclosures
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    All property specifications, pricing, and photos are genuine and accurate. AcreDesk is a marketplace platform and conducts verification checks only where documented.
                  </p>
                </div>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  RERA / Title Deed Reference (Optional)
                </label>
                <input
                  type="text"
                  value={
                    form.specs.ownership_declaration?.rera_or_deed_ref ?? ""
                  }
                  onChange={(e) =>
                    updateSpecs({
                      ownership_declaration: {
                        owner_confirmed: Boolean(
                          form.specs.ownership_declaration?.owner_confirmed
                        ),
                        authority_confirmed: Boolean(
                          form.specs.ownership_declaration?.authority_confirmed
                        ),
                        disclosures_accepted: Boolean(
                          form.specs.ownership_declaration?.disclosures_accepted
                        ),
                        disclosures_notes:
                          form.specs.ownership_declaration?.disclosures_notes ??
                          "",
                        rera_or_deed_ref: e.target.value,
                      },
                    })
                  }
                  placeholder="e.g., PRM/KA/RERA/1251/..."
                  className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  Supporting Documents Attached
                </label>
                <div className="rounded-xl border border-border bg-muted/40 px-4 py-2.5 text-sm text-muted-foreground">
                  {(form.specs.document_paths ?? []).length} private document(s) linked
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 7: LIVE PROPERTY PREVIEW */}
        {step === 7 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-serif font-semibold text-foreground flex items-center gap-2">
                  <Eye className="w-5 h-5 text-primary" />
                  Step 7: Public Listing Preview
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  This is how buyers will view your listing once approved and published. Private documents are excluded.
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-border overflow-hidden bg-background p-4">
              <PropertyDetailView property={previewProperty} />
            </div>
          </div>
        )}

        {/* STEP 8: LISTING ENTITLEMENT */}
        {step === 8 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-semibold text-foreground flex items-center gap-2">
                <Crown className="w-5 h-5 text-gold" />
                Step 8: Listing Entitlement & Allowance
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Opening or saving a draft never consumes your one-time free listing entitlement. Entitlements are only checked and applied when you submit for review.
              </p>
            </div>

            {entitlement ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-border p-5 bg-background space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    One-Time Lifetime Free Listing
                  </p>
                  <p className="text-lg font-serif font-semibold text-foreground">
                    {entitlement.hasAvailableFreeEntitlement
                      ? "Available (1 Free Listing)"
                      : entitlement.freeEntitlementStatus === "consumed"
                        ? "Already Used"
                        : "Not Available"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {entitlement.hasAvailableFreeEntitlement
                      ? "Will be consumed when you click Submit for Review in Step 9."
                      : "Free lifetime allowance is granted once per member and cannot be reset by archiving or deleting."}
                  </p>
                </div>

                <div className="rounded-2xl border border-border p-5 bg-background space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Concurrent Active Allowance ({entitlement.planName})
                  </p>
                  <p className="text-lg font-serif font-semibold text-foreground">
                    {entitlement.activeListingsUsed} / {entitlement.activeListingLimit} Active Used
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Remaining concurrent slots: {entitlement.remainingConcurrentAllowance}. Drafts and archived listings do not count against this limit.
                  </p>
                </div>

                {!entitlement.canSubmitForReview && entitlement.reason && (
                  <div className="md:col-span-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <p className="text-sm text-amber-900 dark:text-amber-200 font-medium">
                      {entitlement.reason}
                    </p>
                    <Link
                      href="/dashboard/subscription"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-semibold shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      View Plans
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Checking your account entitlement...
              </p>
            )}
          </div>
        )}

        {/* STEP 9: SUBMISSION */}
        {step === 9 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-serif font-semibold text-foreground flex items-center gap-2">
                <Send className="w-5 h-5 text-primary" />
                Step 9: Review & Submit
              </h2>
              <p className="text-sm text-muted-foreground mt-1">
                Save your progress as a draft or submit your property for moderation review.
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-background p-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Title</span>
                <span className="font-semibold text-foreground">
                  {form.title || "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Category</span>
                <span className="font-medium text-foreground">
                  {CATEGORY_LABELS[form.category]} (For Sale)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Location</span>
                <span className="font-medium text-foreground">
                  {[form.locality, form.city, form.state]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Asking Price</span>
                <span className="font-semibold text-primary">
                  {form.price ? formatINRPrice(form.price) : "—"}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Media & Docs</span>
                <span className="font-medium text-foreground">
                  {form.media_urls.length} photo(s),{" "}
                  {(form.specs.document_paths ?? []).length} private doc(s)
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleSaveDraft(false)}
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-border bg-background hover:bg-muted text-sm font-semibold text-foreground"
              >
                <Save className="w-4 h-4" />
                Save Draft (No Entitlement Used)
              </button>
              <button
                type="button"
                onClick={handleSubmitForReview}
                disabled={
                  submitting ||
                  (entitlement !== null && !entitlement.canSubmitForReview)
                }
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 text-sm font-semibold"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Submit for Review
              </button>
            </div>
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="flex items-center justify-between pt-6 border-t border-border">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => refreshEntitlementOnStep8(Math.max(1, step - 1))}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-border bg-background hover:bg-muted disabled:opacity-40 text-sm font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            Previous
          </button>

          {step < 9 && (
            <button
              type="button"
              onClick={() => refreshEntitlementOnStep8(Math.min(9, step + 1))}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm font-semibold"
            >
              Next Step
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
