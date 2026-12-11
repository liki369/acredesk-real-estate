/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Server-side Public Property & Plan Query Layer.
 * Strictly projects all property records through `toPublicPropertyDTO` and
 * `sanitizeSellerProfile` so private documents, moderation notes, reviewer_id,
 * non-published listings, and non-opted-in seller PII are never returned.
 */

import { createClient } from "@/lib/supabase/server";
import { parseGeoCoordinates } from "@/lib/utils";
import {
  toPublicPropertyDTO,
  sanitizeSellerProfile,
  sanitizePublicSpecs,
  type PublicPropertyDTO,
  type PublicSellerProfileDTO,
  type RawProfileRecord,
  type RawPromotionRecord,
  type RawPropertyRecord,
  type RawVerificationRecord,
  type SubscriptionPlan,
  type TransactionType,
} from "@/types/marketplace";

/**
 * Clean INR fallback plans matching `supabase/migrations/202612110002_marketplace_tables.sql`
 * used when `public.subscription_plans` has not yet been migrated or is unreachable.
 */
export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: "fallback-free",
    slug: "free",
    name: "Free",
    description:
      "Basic marketplace access with 1 concurrent active listing allowance (requires lifetime free entitlement or active plan).",
    price_inr: 0,
    currency: "INR",
    billing_interval: "lifetime",
    active_listing_limit: 1,
    featured_credits: 0,
    features: { analytics: "basic", support: "standard" },
    is_active: true,
  },
  {
    id: "fallback-seller-plus",
    slug: "seller_plus",
    name: "Seller Plus",
    description:
      "For active property owners and boutique agents managing multiple concurrent listings.",
    price_inr: 999,
    currency: "INR",
    billing_interval: "monthly",
    active_listing_limit: 5,
    featured_credits: 1,
    features: { analytics: "enhanced", support: "priority", featured_credits_monthly: 1 },
    is_active: true,
  },
  {
    id: "fallback-seller-pro",
    slug: "seller_pro",
    name: "Seller Pro",
    description:
      "High-volume brokerage plan with expanded active listing capacity and priority promotion credits.",
    price_inr: 2999,
    currency: "INR",
    billing_interval: "monthly",
    active_listing_limit: 25,
    featured_credits: 5,
    features: { analytics: "full", support: "dedicated", featured_credits_monthly: 5 },
    is_active: true,
  },
];

export interface PublicQueryClient {
  from: (table: string) => {
    select: (columns: string) => unknown;
  };
}

interface QueryResult<T> {
  data: T[] | null;
  error: { code?: string; message?: string } | null;
}

interface ChainableQuery<T> extends PromiseLike<QueryResult<T>> {
  eq: (col: string, val: unknown) => ChainableQuery<T>;
  in: (col: string, vals: unknown[]) => ChainableQuery<T>;
  order: (col: string, opts?: { ascending?: boolean }) => ChainableQuery<T>;
  limit: (n: number) => ChainableQuery<T>;
}

export interface GetPublicPropertiesOptions {
  limit?: number;
  category?: string;
  city?: string;
  search?: string;
  now?: Date;
  client?: PublicQueryClient;
}

type DbPropertyRow = {
  id: string;
  title: string;
  type: string;
  category?: string | null;
  transaction_type?: string | null;
  price: number | string;
  address: string;
  locality?: string | null;
  city: string;
  state?: string | null;
  country?: string | null;
  lat_lng?: unknown;
  media_urls?: string[] | null;
  status: string;
  dealer_id: string;
  specs?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

type DbPromotionRow = RawPromotionRecord & {
  property_id: string;
};

type DbVerificationRow = RawVerificationRecord & {
  property_id: string;
};

function isMissingSchemaError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const msg = (error.message ?? "").toLowerCase();
  return (
    code === "42703" ||
    code === "42P01" ||
    code === "PGRST204" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find")
  );
}

async function resolveSupabaseClient(
  provided?: PublicQueryClient
): Promise<PublicQueryClient | null> {
  if (provided) return provided;
  try {
    return (await createClient()) as unknown as PublicQueryClient;
  } catch {
    return null;
  }
}

async function fetchRawPublishedSaleRows(
  client: PublicQueryClient,
  limit: number
): Promise<DbPropertyRow[]> {
  // Attempt Phase 3+ schema query first
  const extendedSelect =
    "id, title, type, category, transaction_type, price, address, locality, city, state, country, lat_lng, media_urls, status, dealer_id, specs, created_at, updated_at";

  const extendedQuery = (
    client.from("properties").select(extendedSelect) as ChainableQuery<DbPropertyRow>
  )
    .eq("status", "published")
    .eq("transaction_type", "sale")
    .order("created_at", { ascending: false })
    .limit(limit);

  const extendedRes = await extendedQuery;

  if (!extendedRes.error) {
    return Array.isArray(extendedRes.data) ? extendedRes.data : [];
  }

  // Graceful fallback if Phase 3 migrations have not yet been applied
  if (isMissingSchemaError(extendedRes.error)) {
    const baseSelect =
      "id, title, type, price, address, city, lat_lng, media_urls, status, dealer_id, specs, created_at, updated_at";
    const baseQuery = (
      client.from("properties").select(baseSelect) as ChainableQuery<DbPropertyRow>
    )
      .eq("status", "published")
      .order("created_at", { ascending: false })
      .limit(limit);

    const baseRes = await baseQuery;
    if (!baseRes.error && Array.isArray(baseRes.data)) {
      return baseRes.data;
    }
  }

  return [];
}

async function fetchRelatedMarketplaceData(
  client: PublicQueryClient,
  propertyIds: string[],
  dealerIds: string[]
): Promise<{
  promotionsByProperty: Map<string, RawPromotionRecord[]>;
  verificationsByProperty: Map<string, RawVerificationRecord[]>;
  profilesByDealer: Map<string, RawProfileRecord>;
}> {
  const promotionsByProperty = new Map<string, RawPromotionRecord[]>();
  const verificationsByProperty = new Map<string, RawVerificationRecord[]>();
  const profilesByDealer = new Map<string, RawProfileRecord>();

  if (propertyIds.length === 0) {
    return { promotionsByProperty, verificationsByProperty, profilesByDealer };
  }

  const [promoSettled, verifSettled, profileSettled] = await Promise.allSettled([
    (
      client
        .from("property_promotions")
        .select("property_id, promotion_type, status, starts_at, expires_at") as ChainableQuery<DbPromotionRow>
    )
      .in("property_id", propertyIds)
      .eq("status", "active"),
    (
      client
        .from("property_verification_records")
        .select("property_id, check_type, status, public_summary, verified_at") as ChainableQuery<DbVerificationRow>
    )
      .in("property_id", propertyIds)
      .eq("status", "verified"),
    dealerIds.length > 0
      ? (
          client
            .from("profiles")
            .select(
              "id, username, display_name, bio, avatar_url, city, state, phone_public, email_public, whatsapp_number, company_name, rera_number, is_verified_seller, visibility_settings"
            ) as ChainableQuery<RawProfileRecord>
        ).in("id", dealerIds)
      : Promise.resolve({ data: [] as RawProfileRecord[], error: null }),
  ]);

  if (
    promoSettled.status === "fulfilled" &&
    !promoSettled.value.error &&
    Array.isArray(promoSettled.value.data)
  ) {
    for (const row of promoSettled.value.data) {
      const list = promotionsByProperty.get(row.property_id) ?? [];
      list.push({
        promotion_type: row.promotion_type,
        status: row.status,
        starts_at: row.starts_at,
        expires_at: row.expires_at,
      });
      promotionsByProperty.set(row.property_id, list);
    }
  }

  if (
    verifSettled.status === "fulfilled" &&
    !verifSettled.value.error &&
    Array.isArray(verifSettled.value.data)
  ) {
    for (const row of verifSettled.value.data) {
      const list = verificationsByProperty.get(row.property_id) ?? [];
      list.push({
        check_type: row.check_type,
        status: row.status,
        public_summary: row.public_summary ?? null,
        verified_at: row.verified_at ?? null,
      });
      verificationsByProperty.set(row.property_id, list);
    }
  }

  if (
    profileSettled.status === "fulfilled" &&
    !profileSettled.value.error &&
    Array.isArray(profileSettled.value.data)
  ) {
    for (const profile of profileSettled.value.data) {
      if (profile?.id) {
        profilesByDealer.set(profile.id, profile);
      }
    }
  }

  return { promotionsByProperty, verificationsByProperty, profilesByDealer };
}

function parseOptionalCoords(rawLatLng: unknown): { lat: number | null; lng: number | null } {
  if (typeof rawLatLng !== "string" || rawLatLng.trim().length === 0) {
    return { lat: null, lng: null };
  }
  const parsed = parseGeoCoordinates(rawLatLng);
  return { lat: parsed.lat, lng: parsed.lng };
}

/**
 * Fetches published, sales-scoped properties and projects them strictly into PublicPropertyDTO[].
 * Returns `[]` cleanly when 0 properties exist or when the DB is unreachable.
 */
export async function getPublicProperties(
  options: GetPublicPropertiesOptions = {}
): Promise<PublicPropertyDTO[]> {
  const { limit = 24, category, city, search, now = new Date(), client: providedClient } = options;

  const client = await resolveSupabaseClient(providedClient);
  if (!client) return [];

  try {
    const fetchLimit = Math.max(limit, 24);
    const rows = await fetchRawPublishedSaleRows(client, fetchLimit);
    if (rows.length === 0) return [];

    const propertyIds = rows.map((r) => r.id).filter(Boolean);
    const dealerIds = Array.from(new Set(rows.map((r) => r.dealer_id).filter(Boolean)));

    const { promotionsByProperty, verificationsByProperty, profilesByDealer } =
      await fetchRelatedMarketplaceData(client, propertyIds, dealerIds);

    const projected: PublicPropertyDTO[] = [];

    for (const row of rows) {
      const coords = parseOptionalCoords(row.lat_lng);
      const rawRecord: RawPropertyRecord = {
        id: row.id,
        title: row.title,
        type: row.type,
        category: row.category ?? null,
        transaction_type: row.transaction_type ?? "sale",
        price: Number(row.price),
        address: row.address,
        locality: row.locality ?? null,
        city: row.city,
        state: row.state ?? null,
        country: row.country ?? "India",
        lat: coords.lat,
        lng: coords.lng,
        media_urls: Array.isArray(row.media_urls) ? row.media_urls : [],
        status: row.status as RawPropertyRecord["status"],
        dealer_id: row.dealer_id,
        specs: row.specs ?? {},
        created_at: row.created_at,
        updated_at: row.updated_at,
        profile: profilesByDealer.get(row.dealer_id) ?? null,
        promotions: promotionsByProperty.get(row.id) ?? [],
        verification_records: verificationsByProperty.get(row.id) ?? [],
      };

      const dto = toPublicPropertyDTO(rawRecord, now);
      if (!dto) continue;
      if (dto.transaction_type !== "sale") continue;

      if (category && category !== "all") {
        const cat = (dto.category || dto.type || "").toLowerCase();
        if (cat !== category.toLowerCase()) continue;
      }

      if (city && city !== "all") {
        if (dto.city.toLowerCase() !== city.toLowerCase()) continue;
      }

      if (search && search.trim().length > 0) {
        const q = search.trim().toLowerCase();
        const haystack = `${dto.title} ${dto.city} ${dto.locality ?? ""} ${dto.address}`.toLowerCase();
        if (!haystack.includes(q)) continue;
      }

      projected.push(dto);
    }

    return projected.slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * Fetches published sale listings that currently have an active promotion
 * (from `public.property_promotions`). Never fabricates featured listings.
 */
export async function getFeaturedPublicProperties(
  limit = 6,
  options: Omit<GetPublicPropertiesOptions, "limit"> = {}
): Promise<PublicPropertyDTO[]> {
  const all = await getPublicProperties({ ...options, limit: Math.max(limit * 3, 24) });
  return all.filter((item) => item.active_promotion !== null).slice(0, limit);
}

/**
 * Fetches recently published sale listings (including free listings).
 * Returns `[]` cleanly when 0 published listings exist.
 */
export async function getRecentPublicProperties(
  limit = 6,
  options: Omit<GetPublicPropertiesOptions, "limit"> = {}
): Promise<PublicPropertyDTO[]> {
  return getPublicProperties({ ...options, limit });
}

/**
 * Fetches active INR subscription plans from `public.subscription_plans`.
 * Falls back to `DEFAULT_SUBSCRIPTION_PLANS` if the table is not yet migrated.
 */
export async function getActiveSubscriptionPlans(
  providedClient?: PublicQueryClient
): Promise<SubscriptionPlan[]> {
  const client = await resolveSupabaseClient(providedClient);
  if (!client) {
    return DEFAULT_SUBSCRIPTION_PLANS;
  }

  try {
    const query = (
      client
        .from("subscription_plans")
        .select(
          "id, slug, name, description, price_inr, currency, billing_interval, active_listing_limit, featured_credits, features, is_active"
        ) as ChainableQuery<SubscriptionPlan>
    )
      .eq("is_active", true)
      .order("price_inr", { ascending: true });

    const { data, error } = await query;

    if (error || !Array.isArray(data) || data.length === 0) {
      return DEFAULT_SUBSCRIPTION_PLANS;
    }

    return data.map((plan) => ({
      id: plan.id,
      slug: plan.slug,
      name: plan.name,
      description: plan.description ?? null,
      price_inr: Number(plan.price_inr),
      currency: "INR",
      billing_interval: plan.billing_interval,
      active_listing_limit: Number(plan.active_listing_limit),
      featured_credits: Number(plan.featured_credits ?? 0),
      features: plan.features && typeof plan.features === "object" ? plan.features : {},
      is_active: Boolean(plan.is_active),
    }));
  } catch {
    return DEFAULT_SUBSCRIPTION_PLANS;
  }
}

/* ============================================================================
 * Phase 6 — Public Marketplace Discovery, Property Detail & Seller Storefront
 * ============================================================================ */

export type PublicPropertySortOption =
  | "recent"
  | "price_asc"
  | "price_desc"
  | "area_desc"
  | "featured";

export interface PublicPropertySearchFilters {
  q?: string;
  city?: string;
  locality?: string;
  category?: string;
  /** Extensible in types for future rental support; strictly enforced as 'sale' at launch. */
  transaction_type?: TransactionType;
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  maxArea?: number;
  bedrooms?: number;
  bathrooms?: number;
  premiumOnly?: boolean;
  verifiedOnly?: boolean;
  sort?: PublicPropertySortOption;
  page?: number;
  pageSize?: number;
  now?: Date;
  client?: PublicQueryClient;
}

export interface PublicPropertySearchResult {
  items: PublicPropertyDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  availableCities: string[];
  availableCategories: string[];
}

export interface PublicSoldPropertySummary {
  id: string;
  title: string;
  type: string;
  category: string | null;
  price: number;
  locality: string | null;
  city: string;
  state: string | null;
  media_urls: string[];
  specs: Record<string, unknown>;
  sold_at: string;
}

export interface PublicSellerStorefrontDTO {
  seller: PublicSellerProfileDTO;
  memberSince: string | null;
  activeListings: PublicPropertyDTO[];
  soldHistory: PublicSoldPropertySummary[];
  stats: {
    activeCount: number;
    soldCount: number;
    verifiedListingsCount: number;
  };
}

function extractNumericSpec(
  specs: Record<string, unknown> | null | undefined,
  keys: readonly string[]
): number | null {
  if (!specs) return null;
  for (const key of keys) {
    const val = specs[key];
    if (typeof val === "number" && Number.isFinite(val) && val > 0) {
      return val;
    }
    if (typeof val === "string" && val.trim().length > 0) {
      const cleaned = val.replace(/,/g, "").match(/[\d.]+/);
      if (cleaned) {
        const parsed = Number(cleaned[0]);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }
    }
  }
  return null;
}

function getNumericArea(dto: PublicPropertyDTO): number | null {
  return extractNumericSpec(dto.specs, [
    "area_sqft",
    "super_built_up_area",
    "built_up_area",
    "plot_area",
    "area",
    "size",
  ]);
}

function getNumericBedrooms(dto: PublicPropertyDTO): number | null {
  return extractNumericSpec(dto.specs, ["bedrooms", "bhk"]);
}

function getNumericBathrooms(dto: PublicPropertyDTO): number | null {
  return extractNumericSpec(dto.specs, ["bathrooms", "baths"]);
}

const PROMO_RANK: Record<string, number> = {
  spotlight: 3,
  priority: 2,
  featured: 1,
};

function mapDbRowToRawProperty(
  row: DbPropertyRow,
  promotionsByProperty: Map<string, RawPromotionRecord[]>,
  verificationsByProperty: Map<string, RawVerificationRecord[]>,
  profilesByDealer: Map<string, RawProfileRecord>
): RawPropertyRecord {
  const coords = parseOptionalCoords(row.lat_lng);
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    category: row.category ?? null,
    transaction_type: row.transaction_type ?? "sale",
    price: Number(row.price),
    address: row.address,
    locality: row.locality ?? null,
    city: row.city,
    state: row.state ?? null,
    country: row.country ?? "India",
    lat: coords.lat,
    lng: coords.lng,
    media_urls: Array.isArray(row.media_urls) ? row.media_urls : [],
    status: row.status as RawPropertyRecord["status"],
    dealer_id: row.dealer_id,
    specs: row.specs ?? {},
    created_at: row.created_at,
    updated_at: row.updated_at,
    profile: profilesByDealer.get(row.dealer_id) ?? null,
    promotions: promotionsByProperty.get(row.id) ?? [],
    verification_records: verificationsByProperty.get(row.id) ?? [],
  };
}

/**
 * Searches published, sales-only properties with filtering, sorting, and pagination.
 * Strictly enforces `transaction_type = 'sale'` (rental UI/filters disabled at launch).
 */
export async function searchPublicProperties(
  filters: PublicPropertySearchFilters = {}
): Promise<PublicPropertySearchResult> {
  const page = Math.max(1, Math.floor(filters.page ?? 1));
  const pageSize = Math.min(48, Math.max(1, Math.floor(filters.pageSize ?? 12)));
  const now = filters.now ?? new Date();

  const emptyResult: PublicPropertySearchResult = {
    items: [],
    total: 0,
    page,
    pageSize,
    totalPages: 0,
    availableCities: [],
    availableCategories: [],
  };

  const client = await resolveSupabaseClient(filters.client);
  if (!client) return emptyResult;

  try {
    const rows = await fetchRawPublishedSaleRows(client, 200);
    if (rows.length === 0) return emptyResult;

    const propertyIds = rows.map((r) => r.id).filter(Boolean);
    const dealerIds = Array.from(new Set(rows.map((r) => r.dealer_id).filter(Boolean)));

    const { promotionsByProperty, verificationsByProperty, profilesByDealer } =
      await fetchRelatedMarketplaceData(client, propertyIds, dealerIds);

    const allDtos: PublicPropertyDTO[] = [];
    const citySet = new Set<string>();
    const categorySet = new Set<string>();

    for (const row of rows) {
      const raw = mapDbRowToRawProperty(
        row,
        promotionsByProperty,
        verificationsByProperty,
        profilesByDealer
      );
      const dto = toPublicPropertyDTO(raw, now);
      if (!dto) continue;
      // Launch scope: strictly sales only (even if caller passes transaction_type: 'rent')
      if (dto.transaction_type !== "sale") continue;

      allDtos.push(dto);
      if (dto.city?.trim()) citySet.add(dto.city.trim());
      const cat = (dto.category || dto.type || "").trim();
      if (cat) categorySet.add(cat);
    }

    const q = filters.q?.trim().toLowerCase() ?? "";
    const cityFilter = filters.city?.trim().toLowerCase() ?? "";
    const localityFilter = filters.locality?.trim().toLowerCase() ?? "";
    const categoryFilter = filters.category?.trim().toLowerCase() ?? "";

    const filtered = allDtos.filter((dto) => {
      if (q) {
        const haystack = `${dto.title} ${dto.city} ${dto.locality ?? ""} ${dto.address} ${dto.state ?? ""} ${dto.category ?? ""} ${dto.type}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (cityFilter && cityFilter !== "all") {
        if (dto.city.toLowerCase() !== cityFilter) return false;
      }

      if (localityFilter) {
        const loc = (dto.locality ?? dto.address ?? "").toLowerCase();
        if (!loc.includes(localityFilter)) return false;
      }

      if (categoryFilter && categoryFilter !== "all") {
        const cat = (dto.category || dto.type || "").toLowerCase();
        if (cat !== categoryFilter) return false;
      }

      if (typeof filters.minPrice === "number" && Number.isFinite(filters.minPrice) && filters.minPrice > 0) {
        if (dto.price < filters.minPrice) return false;
      }

      if (typeof filters.maxPrice === "number" && Number.isFinite(filters.maxPrice) && filters.maxPrice > 0) {
        if (dto.price > filters.maxPrice) return false;
      }

      if (typeof filters.minArea === "number" && Number.isFinite(filters.minArea) && filters.minArea > 0) {
        const area = getNumericArea(dto);
        if (area === null || area < filters.minArea) return false;
      }

      if (typeof filters.maxArea === "number" && Number.isFinite(filters.maxArea) && filters.maxArea > 0) {
        const area = getNumericArea(dto);
        if (area === null || area > filters.maxArea) return false;
      }

      if (typeof filters.bedrooms === "number" && Number.isFinite(filters.bedrooms) && filters.bedrooms > 0) {
        const beds = getNumericBedrooms(dto);
        if (beds === null || beds < filters.bedrooms) return false;
      }

      if (typeof filters.bathrooms === "number" && Number.isFinite(filters.bathrooms) && filters.bathrooms > 0) {
        const baths = getNumericBathrooms(dto);
        if (baths === null || baths < filters.bathrooms) return false;
      }

      if (filters.premiumOnly) {
        if (!dto.active_promotion) return false;
      }

      if (filters.verifiedOnly) {
        if (!dto.verification_checks.some((c) => c.status === "verified")) return false;
      }

      return true;
    });

    const sortMode: PublicPropertySortOption = filters.sort ?? "recent";
    filtered.sort((a, b) => {
      switch (sortMode) {
        case "price_asc":
          return a.price - b.price;
        case "price_desc":
          return b.price - a.price;
        case "area_desc": {
          const areaA = getNumericArea(a) ?? 0;
          const areaB = getNumericArea(b) ?? 0;
          return areaB - areaA;
        }
        case "featured": {
          const rankA = a.active_promotion ? (PROMO_RANK[a.active_promotion.promotion_type] ?? 1) : 0;
          const rankB = b.active_promotion ? (PROMO_RANK[b.active_promotion.promotion_type] ?? 1) : 0;
          if (rankB !== rankA) return rankB - rankA;
          return Date.parse(b.created_at) - Date.parse(a.created_at);
        }
        case "recent":
        default:
          return Date.parse(b.created_at) - Date.parse(a.created_at);
      }
    });

    const total = filtered.length;
    const totalPages = total === 0 ? 0 : Math.ceil(total / pageSize);
    const safePage = totalPages === 0 ? 1 : Math.min(page, totalPages);
    const startIdx = (safePage - 1) * pageSize;
    const items = filtered.slice(startIdx, startIdx + pageSize);

    return {
      items,
      total,
      page: safePage,
      pageSize,
      totalPages,
      availableCities: Array.from(citySet).sort((a, b) => a.localeCompare(b)),
      availableCategories: Array.from(categorySet).sort((a, b) => a.localeCompare(b)),
    };
  } catch {
    return emptyResult;
  }
}

/**
 * Fetches a single published sales property by ID and projects it into PublicPropertyDTO.
 * Returns null if not found, unpublished, or non-sale.
 */
export async function getPublicPropertyById(
  id: string,
  options: { now?: Date; client?: PublicQueryClient } = {}
): Promise<PublicPropertyDTO | null> {
  if (!id || typeof id !== "string" || id.trim().length === 0) return null;
  const now = options.now ?? new Date();
  const client = await resolveSupabaseClient(options.client);
  if (!client) return null;

  try {
    const extendedSelect =
      "id, title, type, category, transaction_type, price, address, locality, city, state, country, lat_lng, media_urls, status, dealer_id, specs, created_at, updated_at";

    let row: DbPropertyRow | null = null;

    const extendedRes = await (
      client.from("properties").select(extendedSelect) as ChainableQuery<DbPropertyRow>
    )
      .eq("id", id)
      .eq("status", "published")
      .eq("transaction_type", "sale")
      .limit(1);

    if (!extendedRes.error) {
      row = Array.isArray(extendedRes.data) && extendedRes.data.length > 0 ? extendedRes.data[0] : null;
    } else if (isMissingSchemaError(extendedRes.error)) {
      const baseSelect =
        "id, title, type, price, address, city, lat_lng, media_urls, status, dealer_id, specs, created_at, updated_at";
      const baseRes = await (
        client.from("properties").select(baseSelect) as ChainableQuery<DbPropertyRow>
      )
        .eq("id", id)
        .eq("status", "published")
        .limit(1);

      if (!baseRes.error && Array.isArray(baseRes.data) && baseRes.data.length > 0) {
        row = baseRes.data[0];
      }
    }

    if (!row) return null;

    const { promotionsByProperty, verificationsByProperty, profilesByDealer } =
      await fetchRelatedMarketplaceData(client, [row.id], row.dealer_id ? [row.dealer_id] : []);

    const raw = mapDbRowToRawProperty(
      row,
      promotionsByProperty,
      verificationsByProperty,
      profilesByDealer
    );
    const dto = toPublicPropertyDTO(raw, now);
    if (!dto || dto.transaction_type !== "sale") return null;

    return dto;
  } catch {
    return null;
  }
}

/**
 * Fetches multiple published sales properties by IDs and projects them into PublicPropertyDTO[],
 * preserving the order of `ids` where possible.
 */
export async function getPublicPropertiesByIds(
  ids: string[],
  options: { now?: Date; client?: PublicQueryClient } = {}
): Promise<PublicPropertyDTO[]> {
  const uniqueIds = Array.from(
    new Set(ids.map((id) => (typeof id === "string" ? id.trim() : "")).filter(Boolean))
  );
  if (uniqueIds.length === 0) return [];

  const now = options.now ?? new Date();
  const client = await resolveSupabaseClient(options.client);
  if (!client) return [];

  try {
    const extendedSelect =
      "id, title, type, category, transaction_type, price, address, locality, city, state, country, lat_lng, media_urls, status, dealer_id, specs, created_at, updated_at";

    let rows: DbPropertyRow[] = [];

    const extendedRes = await (
      client.from("properties").select(extendedSelect) as ChainableQuery<DbPropertyRow>
    )
      .in("id", uniqueIds)
      .eq("status", "published")
      .eq("transaction_type", "sale");

    if (!extendedRes.error && Array.isArray(extendedRes.data)) {
      rows = extendedRes.data;
    } else if (isMissingSchemaError(extendedRes.error)) {
      const baseSelect =
        "id, title, type, price, address, city, lat_lng, media_urls, status, dealer_id, specs, created_at, updated_at";
      const baseRes = await (
        client.from("properties").select(baseSelect) as ChainableQuery<DbPropertyRow>
      )
        .in("id", uniqueIds)
        .eq("status", "published");

      if (!baseRes.error && Array.isArray(baseRes.data)) {
        rows = baseRes.data;
      }
    }

    if (rows.length === 0) return [];

    const propertyIds = rows.map((r) => r.id);
    const dealerIds = rows.map((r) => r.dealer_id).filter((d): d is string => Boolean(d));

    const { promotionsByProperty, verificationsByProperty, profilesByDealer } =
      await fetchRelatedMarketplaceData(client, propertyIds, dealerIds);

    const byId = new Map<string, PublicPropertyDTO>();
    for (const row of rows) {
      const raw = mapDbRowToRawProperty(
        row,
        promotionsByProperty,
        verificationsByProperty,
        profilesByDealer
      );
      const dto = toPublicPropertyDTO(raw, now);
      if (dto && dto.transaction_type === "sale") {
        byId.set(dto.id, dto);
      }
    }

    return uniqueIds.map((id) => byId.get(id)).filter((item): item is PublicPropertyDTO => Boolean(item));
  } catch {
    return [];
  }
}

type DbProfileStorefrontRow = RawProfileRecord & {
  created_at?: string | null;
};

/**
 * Fetches a public seller storefront by `profiles.username`.
 * Strictly enforces `visibility_settings` via `sanitizeSellerProfile()` and
 * never exposes internal user IDs, private emails/phones, or non-published drafts.
 */
export async function getPublicSellerStorefrontByUsername(
  username: string,
  options: { now?: Date; client?: PublicQueryClient } = {}
): Promise<PublicSellerStorefrontDTO | null> {
  const normalizedUsername = username?.trim();
  if (!normalizedUsername) return null;

  const now = options.now ?? new Date();
  const client = await resolveSupabaseClient(options.client);
  if (!client) return null;

  try {
    const profileRes = await (
      client
        .from("profiles")
        .select(
          "id, username, display_name, bio, avatar_url, city, state, phone_public, email_public, whatsapp_number, company_name, rera_number, is_verified_seller, visibility_settings, created_at"
        ) as ChainableQuery<DbProfileStorefrontRow>
    )
      .eq("username", normalizedUsername)
      .limit(1);

    if (profileRes.error || !Array.isArray(profileRes.data) || profileRes.data.length === 0) {
      return null;
    }

    const rawProfile = profileRes.data[0];
    const sanitizedSeller = sanitizeSellerProfile(rawProfile);
    if (!sanitizedSeller) return null;

    const dealerId = rawProfile.id;
    const extendedSelect =
      "id, title, type, category, transaction_type, price, address, locality, city, state, country, lat_lng, media_urls, status, dealer_id, specs, created_at, updated_at";

    const propsRes = await (
      client.from("properties").select(extendedSelect) as ChainableQuery<DbPropertyRow>
    )
      .eq("dealer_id", dealerId)
      .in("status", ["published", "sold"])
      .eq("transaction_type", "sale")
      .order("created_at", { ascending: false })
      .limit(100);

    let propRows: DbPropertyRow[] = [];
    if (!propsRes.error && Array.isArray(propsRes.data)) {
      propRows = propsRes.data;
    } else if (isMissingSchemaError(propsRes.error)) {
      const baseSelect =
        "id, title, type, price, address, city, lat_lng, media_urls, status, dealer_id, specs, created_at, updated_at";
      const baseRes = await (
        client.from("properties").select(baseSelect) as ChainableQuery<DbPropertyRow>
      )
        .eq("dealer_id", dealerId)
        .in("status", ["published", "sold"])
        .order("created_at", { ascending: false })
        .limit(100);
      if (!baseRes.error && Array.isArray(baseRes.data)) {
        propRows = baseRes.data;
      }
    }

    const publishedRows = propRows.filter((r) => r.status === "published");
    const soldRows = propRows.filter(
      (r) => r.status === "sold" && (r.transaction_type ?? "sale") === "sale"
    );

    const publishedIds = publishedRows.map((r) => r.id).filter(Boolean);
    const profilesMap = new Map<string, RawProfileRecord>([[dealerId, rawProfile]]);

    const { promotionsByProperty, verificationsByProperty } =
      publishedIds.length > 0
        ? await fetchRelatedMarketplaceData(client, publishedIds, [])
        : {
            promotionsByProperty: new Map<string, RawPromotionRecord[]>(),
            verificationsByProperty: new Map<string, RawVerificationRecord[]>(),
          };

    const activeListings: PublicPropertyDTO[] = [];
    for (const row of publishedRows) {
      const raw = mapDbRowToRawProperty(
        row,
        promotionsByProperty,
        verificationsByProperty,
        profilesMap
      );
      const dto = toPublicPropertyDTO(raw, now);
      if (dto && dto.transaction_type === "sale") {
        activeListings.push(dto);
      }
    }

    activeListings.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

    const showSoldHistory = rawProfile.visibility_settings?.show_sold_history !== false;

    const soldHistory: PublicSoldPropertySummary[] = showSoldHistory
      ? soldRows.map((row) => ({
          id: row.id,
          title: row.title,
          type: row.type,
          category: row.category ?? null,
          price: Number(row.price),
          locality: row.locality ?? null,
          city: row.city,
          state: row.state ?? null,
          media_urls: Array.isArray(row.media_urls) ? [...row.media_urls] : [],
          specs: sanitizePublicSpecs(row.specs),
          sold_at: row.updated_at || row.created_at,
        }))
      : [];

    const verifiedListingsCount = activeListings.filter((item) =>
      item.verification_checks.some((c) => c.status === "verified")
    ).length;

    return {
      seller: sanitizedSeller,
      memberSince: rawProfile.created_at ?? null,
      activeListings,
      soldHistory,
      stats: {
        activeCount: activeListings.length,
        soldCount: soldHistory.length,
        verifiedListingsCount,
      },
    };
  } catch {
    return null;
  }
}

export interface ViewTrackingClient {
  from: (table: string) => {
    insert: (row: Record<string, unknown>) => PromiseLike<{ error: { code?: string; message?: string } | null }>;
  };
}

/**
 * Deduplicated view tracking helper writing to `public.property_views`
 * using a 1-hour UTC window bucket (`(property_id, visitor_hash, window_bucket)`).
 * Gracefully no-ops if `property_views` has not yet been migrated or on duplicate bucket (`23505`).
 */
export async function recordPropertyView(
  propertyId: string,
  visitorHash: string,
  options: { viewerId?: string | null; now?: Date; client?: ViewTrackingClient } = {}
): Promise<{ recorded: boolean }> {
  if (!propertyId || !visitorHash) return { recorded: false };

  const now = options.now ?? new Date();
  const bucketMs = Math.floor(now.getTime() / (60 * 60 * 1000)) * (60 * 60 * 1000);
  const windowBucket = new Date(bucketMs).toISOString();

  try {
    const client =
      options.client ?? ((await createClient()) as unknown as ViewTrackingClient);
    if (!client) return { recorded: false };

    const { error } = await client.from("property_views").insert({
      property_id: propertyId,
      viewer_id: options.viewerId ?? null,
      visitor_hash: visitorHash,
      window_bucket: windowBucket,
    });

    if (error) {
      // 23505 = unique_violation (already counted in this time window); 42P01/PGRST205 = table not migrated
      return { recorded: false };
    }

    return { recorded: true };
  } catch {
    return { recorded: false };
  }
}
