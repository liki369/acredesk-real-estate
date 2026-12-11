/**
 * Marketplace 2.0 TypeScript Contracts & Public Data Projection Helpers
 */

export type PropertyStatus =
  | 'draft'
  | 'pending_review'
  | 'published'
  | 'sold'
  | 'archived'
  | 'rejected'
  | 'suspended';

export type TransactionType = 'sale' | 'rent';

export type PropertyCategory = 'house' | 'land' | 'commercial' | 'plot' | 'villa';

export type PromotionType = 'featured' | 'priority' | 'spotlight';

export type VerificationCheckType =
  | 'ownership_doc'
  | 'location_pin'
  | 'photo_authenticity'
  | 'rera_check'
  | 'physical_inspection';

export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'needs_info';

export interface ProfileVisibilitySettings {
  show_phone: boolean;
  show_email: boolean;
  show_whatsapp: boolean;
  show_location: boolean;
  show_sold_history?: boolean;
}

export interface PublicSellerProfileDTO {
  username: string | null;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  company_name: string | null;
  rera_number: string | null;
  is_verified_seller: boolean;
  city: string | null;
  state: string | null;
  phone_public: string | null;
  email_public: string | null;
  whatsapp_number: string | null;
}

export interface PublicVerificationSummary {
  check_type: VerificationCheckType;
  status: VerificationStatus;
  public_summary: string | null;
  verified_at: string | null;
}

export interface ActivePromotionBadge {
  promotion_type: PromotionType;
  starts_at: string;
  expires_at: string;
}

/**
 * PublicPropertyDTO
 * Strict public contract for /, /explore, /properties/[id], and /seller/[username].
 * Explicitly EXCLUDES:
 *  - private ownership documents (document_paths)
 *  - internal moderation notes (internal_notes)
 *  - reviewer_id
 *  - non-published listings
 *  - non-opted-in seller PII (private phone/email/whatsapp/location)
 */
export interface PublicPropertyDTO {
  id: string;
  title: string;
  type: string;
  category: string | null;
  transaction_type: TransactionType;
  price: number;
  address: string;
  locality: string | null;
  city: string;
  state: string | null;
  country: string;
  lat: number | null;
  lng: number | null;
  media_urls: string[];
  status: 'published';
  specs: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  active_promotion: ActivePromotionBadge | null;
  verification_checks: PublicVerificationSummary[];
  seller: PublicSellerProfileDTO | null;
}

export interface RawProfileRecord {
  id: string;
  username?: string | null;
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  city?: string | null;
  state?: string | null;
  phone_public?: string | null;
  email_public?: string | null;
  whatsapp_number?: string | null;
  company_name?: string | null;
  rera_number?: string | null;
  is_verified_seller?: boolean;
  visibility_settings?: Partial<ProfileVisibilitySettings> | null;
}

export interface RawVerificationRecord {
  check_type: VerificationCheckType;
  status: VerificationStatus;
  public_summary?: string | null;
  verified_at?: string | null;
  reviewer_id?: string | null;
  internal_notes?: string | null;
  document_paths?: string[];
}

export interface RawPromotionRecord {
  promotion_type: PromotionType;
  status: 'pending' | 'active' | 'expired' | 'cancelled';
  starts_at: string;
  expires_at: string;
}

export interface RawPropertyRecord {
  id: string;
  title: string;
  type: string;
  category?: string | null;
  transaction_type?: TransactionType | string;
  price: number;
  address: string;
  locality?: string | null;
  city: string;
  state?: string | null;
  country?: string | null;
  lat?: number | null;
  lng?: number | null;
  media_urls?: string[] | null;
  status: PropertyStatus;
  dealer_id: string;
  specs?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  seller_private_phone?: string | null;
  seller_private_email?: string | null;
  internal_notes?: string | null;
  reviewer_id?: string | null;
  document_paths?: string[];
  profile?: RawProfileRecord | null;
  promotions?: RawPromotionRecord[] | null;
  verification_records?: RawVerificationRecord[] | null;
}

export function sanitizeSellerProfile(
  profile: RawProfileRecord | null | undefined
): PublicSellerProfileDTO | null {
  if (!profile) return null;

  const visibility: ProfileVisibilitySettings = {
    show_phone: Boolean(profile.visibility_settings?.show_phone),
    show_email: Boolean(profile.visibility_settings?.show_email),
    show_whatsapp: Boolean(profile.visibility_settings?.show_whatsapp),
    show_location: profile.visibility_settings?.show_location ?? true,
  };

  return {
    username: profile.username ?? null,
    display_name: profile.display_name ?? null,
    bio: profile.bio ?? null,
    avatar_url: profile.avatar_url ?? null,
    company_name: profile.company_name ?? null,
    rera_number: profile.rera_number ?? null,
    is_verified_seller: Boolean(profile.is_verified_seller),
    city: visibility.show_location ? (profile.city ?? null) : null,
    state: visibility.show_location ? (profile.state ?? null) : null,
    phone_public: visibility.show_phone ? (profile.phone_public ?? null) : null,
    email_public: visibility.show_email ? (profile.email_public ?? null) : null,
    whatsapp_number: visibility.show_whatsapp ? (profile.whatsapp_number ?? null) : null,
  };
}

const PROMOTION_PRIORITY: Record<PromotionType, number> = {
  spotlight: 3,
  priority: 2,
  featured: 1,
};

export function getActivePromotion(
  promotions: RawPromotionRecord[] | null | undefined,
  now: Date = new Date()
): ActivePromotionBadge | null {
  if (!promotions || promotions.length === 0) return null;

  const nowMs = now.getTime();
  const activePromotions = promotions.filter((promo) => {
    if (promo.status !== 'active') return false;
    const startMs = Date.parse(promo.starts_at);
    const endMs = Date.parse(promo.expires_at);
    return Number.isFinite(startMs) && Number.isFinite(endMs) && startMs <= nowMs && endMs > nowMs;
  });

  if (activePromotions.length === 0) return null;

  activePromotions.sort(
    (a, b) => (PROMOTION_PRIORITY[b.promotion_type] ?? 0) - (PROMOTION_PRIORITY[a.promotion_type] ?? 0)
  );
  const active = activePromotions[0];

  return {
    promotion_type: active.promotion_type,
    starts_at: active.starts_at,
    expires_at: active.expires_at,
  };
}

const PRIVATE_SPEC_KEYS = new Set([
  'document_paths',
  'internal_notes',
  'reviewer_id',
  'seller_private_phone',
  'seller_private_email',
  'private_notes',
]);

export function sanitizePublicSpecs(
  specs: Record<string, unknown> | null | undefined
): Record<string, unknown> {
  if (!specs || typeof specs !== 'object') return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(specs)) {
    if (!PRIVATE_SPEC_KEYS.has(key)) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

/**
 * Projects a raw database property record into a sanitized PublicPropertyDTO.
 * Returns null for any non-published listing.
 */
export function toPublicPropertyDTO(
  raw: RawPropertyRecord,
  now: Date = new Date()
): PublicPropertyDTO | null {
  if (raw.status !== 'published') {
    return null;
  }

  const verificationChecks: PublicVerificationSummary[] = (raw.verification_records ?? [])
    .filter((rec) => rec.status === 'verified')
    .map((rec) => ({
      check_type: rec.check_type,
      status: rec.status,
      public_summary: rec.public_summary ?? null,
      verified_at: rec.verified_at ?? null,
    }));

  return {
    id: raw.id,
    title: raw.title,
    type: raw.type,
    category: raw.category ?? null,
    transaction_type: raw.transaction_type === 'rent' ? 'rent' : 'sale',
    price: Number(raw.price),
    address: raw.address,
    locality: raw.locality ?? null,
    city: raw.city,
    state: raw.state ?? null,
    country: raw.country ?? 'India',
    lat: raw.lat ?? null,
    lng: raw.lng ?? null,
    media_urls: Array.isArray(raw.media_urls) ? [...raw.media_urls] : [],
    status: 'published',
    specs: sanitizePublicSpecs(raw.specs),
    created_at: raw.created_at,
    updated_at: raw.updated_at,
    active_promotion: getActivePromotion(raw.promotions, now),
    verification_checks: verificationChecks,
    seller: sanitizeSellerProfile(raw.profile),
  };
}

export interface SubscriptionPlan {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  price_inr: number;
  currency: 'INR';
  billing_interval: 'lifetime' | 'monthly' | 'yearly';
  active_listing_limit: number;
  featured_credits: number;
  features: Record<string, unknown>;
  is_active: boolean;
}

export interface UserSubscription {
  id: string;
  user_id: string;
  plan_id: string;
  status: 'active' | 'past_due' | 'grace_period' | 'cancelled' | 'expired';
  starts_at: string;
  expires_at: string | null;
  grace_until: string | null;
  cancelled_at: string | null;
}

export interface ListingEntitlement {
  id: string;
  user_id: string;
  grant_type: 'free_first_listing' | 'promo_credit' | 'admin_grant';
  status: 'available' | 'consumed' | 'revoked';
  consumed_property_id: string | null;
  consumed_at: string | null;
}

export interface PropertyInquiry {
  id: string;
  property_id: string | null;
  buyer_id: string;
  seller_id: string;
  legacy_lead_id: string | null;
  status: 'new' | 'replied' | 'site_visit_requested' | 'site_visit_scheduled' | 'closed' | 'archived' | 'spam';
  subject: string | null;
  preferred_visit_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface InquiryMessage {
  id: string;
  inquiry_id: string;
  sender_id: string;
  body: string;
  is_read: boolean;
  created_at: string;
}
