import { z } from "zod";

export const LISTING_CATEGORIES = [
  "house",
  "villa",
  "apartment",
  "residential_plot",
  "agricultural_land",
  "commercial_property",
  "commercial_plot",
  "other",
] as const;

export type ListingCategory = (typeof LISTING_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ListingCategory, string> = {
  house: "Independent House",
  villa: "Luxury Villa",
  apartment: "Apartment / Flat",
  residential_plot: "Residential Plot",
  agricultural_land: "Agricultural Land",
  commercial_property: "Commercial Property",
  commercial_plot: "Commercial Plot",
  other: "Other Property",
};

export const CATEGORY_DESCRIPTIONS: Record<ListingCategory, string> = {
  house: "Standalone residential home with private land or compound",
  villa: "Gated or independent luxury villa with premium amenities",
  apartment: "Residential flat or penthouse in a multi-unit building",
  residential_plot: "Approved residential land parcel ready for construction",
  agricultural_land: "Farmland, orchard, or plantation acreage",
  commercial_property: "Office, retail, warehouse, or hospitality building",
  commercial_plot: "Zoned commercial land parcel for business development",
  other: "Mixed-use, farmhouse, or special-category real estate",
};

export const WIZARD_MEDIA_MAX_FILES = 15;
export const WIZARD_DOCUMENTS_MAX_FILES = 5;

export type CategoryGroup = "residential" | "land" | "commercial" | "other";

export function getCategoryGroup(category: ListingCategory): CategoryGroup {
  if (category === "house" || category === "villa" || category === "apartment") {
    return "residential";
  }
  if (category === "residential_plot" || category === "agricultural_land") {
    return "land";
  }
  if (category === "commercial_property" || category === "commercial_plot") {
    return "commercial";
  }
  return "other";
}

export function mapCategoryToDbType(
  category: ListingCategory
): "house" | "land" | "commercial" {
  if (category === "residential_plot" || category === "agricultural_land") {
    return "land";
  }
  if (category === "commercial_property" || category === "commercial_plot") {
    return "commercial";
  }
  return "house";
}

export interface ListingWizardSpecs {
  // Common
  description?: string;
  area_unit?: string;
  facing?: string;
  // Residential (house, villa, apartment)
  bedrooms?: number | null;
  bathrooms?: number | null;
  floors?: number | null;
  built_up_area?: number | null;
  plot_area?: number | null;
  furnishing?: string;
  // Land (residential_plot, agricultural_land)
  land_area?: number | null;
  land_classification?: string;
  road_access?: string;
  land_use_details?: string;
  // Commercial (commercial_property, commercial_plot)
  commercial_category?: string;
  parking_spaces?: number | null;
  commercial_usage?: string;
  // Pricing
  negotiable?: boolean;
  pricing_notes?: string;
  // Ownership declaration
  ownership_declaration?: {
    owner_confirmed: boolean;
    authority_confirmed: boolean;
    disclosures_accepted: boolean;
    disclosures_notes?: string;
    rera_or_deed_ref?: string;
  };
  // Private supporting documents (excluded from PublicPropertyDTO)
  document_paths?: string[];
  has_exact_coordinates?: boolean;
}

export interface ListingWizardPayload {
  propertyId?: string | null;
  title: string;
  category: ListingCategory;
  transaction_type: "sale" | "rent";
  description: string;
  country: string;
  state: string;
  city: string;
  locality: string;
  address: string;
  lat: number | null;
  lng: number | null;
  price: number | null;
  media_urls: string[];
  specs: ListingWizardSpecs;
}

const HttpUrlSchema = z
  .string()
  .trim()
  .url("Media URL must be a valid URL.")
  .refine((u) => /^https?:\/\//i.test(u), {
    message: "Media URL must use http:// or https://.",
  });

const TransactionTypeSaleSchema = z
  .string()
  .default("sale")
  .refine((val) => val === "sale", {
    message:
      "Rental listings are currently disabled. Only property sales (transaction_type = 'sale') are supported.",
  });

export const DraftListingSchema = z.object({
  propertyId: z.string().uuid().optional().nullable(),
  title: z
    .string()
    .trim()
    .max(140, "Title must be 140 characters or fewer.")
    .default("Untitled Draft Listing"),
  category: z.enum(LISTING_CATEGORIES).default("house"),
  transaction_type: TransactionTypeSaleSchema,
  description: z.string().trim().max(5000).default(""),
  country: z.string().trim().min(1).max(80).default("India"),
  state: z.string().trim().max(80).default(""),
  city: z.string().trim().max(80).default(""),
  locality: z.string().trim().max(120).default(""),
  address: z.string().trim().max(300).default(""),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  price: z.number().min(0).nullable().optional(),
  media_urls: z.array(HttpUrlSchema).max(WIZARD_MEDIA_MAX_FILES).default([]),
  specs: z.record(z.string(), z.unknown()).default({}),
});

export const SubmitListingSchema = z.object({
  propertyId: z.string().uuid().optional().nullable(),
  title: z
    .string()
    .trim()
    .min(5, "Title must be at least 5 characters.")
    .max(140, "Title must be 140 characters or fewer."),
  category: z.enum(LISTING_CATEGORIES),
  transaction_type: TransactionTypeSaleSchema,
  description: z
    .string()
    .trim()
    .min(20, "Please provide a description of at least 20 characters.")
    .max(5000),
  country: z.string().trim().min(2).max(80).default("India"),
  state: z.string().trim().min(2, "State is required.").max(80),
  city: z.string().trim().min(2, "City is required.").max(80),
  locality: z.string().trim().min(2, "Locality is required.").max(120),
  address: z.string().trim().min(5, "Full address is required.").max(300),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  price: z
    .number({ message: "Asking price in INR is required." })
    .positive("Asking price must be greater than ₹0."),
  media_urls: z
    .array(HttpUrlSchema)
    .min(1, "Please upload at least 1 property image before submitting.")
    .max(WIZARD_MEDIA_MAX_FILES),
  specs: z
    .object({
      ownership_declaration: z.object({
        owner_confirmed: z.literal(true, {
          message: "You must confirm property ownership.",
        }),
        authority_confirmed: z.literal(true, {
          message: "You must confirm authority to list this property.",
        }),
        disclosures_accepted: z.literal(true, {
          message: "You must accept the required legal disclosures.",
        }),
        disclosures_notes: z.string().optional(),
        rera_or_deed_ref: z.string().optional(),
      }),
    })
    .passthrough(),
});

export interface ListingEntitlementSummary {
  freeEntitlementStatus: "available" | "consumed" | "revoked" | "none";
  hasAvailableFreeEntitlement: boolean;
  planName: string;
  planSlug: string;
  subscriptionStatus: string;
  activeListingLimit: number;
  activeListingsUsed: number;
  remainingConcurrentAllowance: number;
  canSubmitForReview: boolean;
  reason: string | null;
}
