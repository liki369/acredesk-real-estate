import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getActivePromotion,
  toPublicPropertyDTO,
  type RawPropertyRecord,
} from '@/types/marketplace';
import {
  buildScopedStoragePath,
  checkUploadQuota,
  detectMagicMimeType,
  isOwnedStoragePath,
  parseImageDimensions,
  STORAGE_BUCKETS,
  validateStorageUpload,
} from '@/lib/storage/validation';

function makePngBytes(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(24);
  // PNG signature
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR length (13) + 'IHDR'
  buf.set([0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52], 8);
  // Width BE
  buf[16] = (width >>> 24) & 0xff;
  buf[17] = (width >>> 16) & 0xff;
  buf[18] = (width >>> 8) & 0xff;
  buf[19] = width & 0xff;
  // Height BE
  buf[20] = (height >>> 24) & 0xff;
  buf[21] = (height >>> 16) & 0xff;
  buf[22] = (height >>> 8) & 0xff;
  buf[23] = height & 0xff;
  return buf;
}

function makeJpegBytes(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, // APP0
    0xff, 0xc0, // SOF0
    0x00, 0x0b, // length 11
    0x08, // precision
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03, // components
    0x01, 0x11, 0x00,
    0xff, 0xd9, // EOI
  ]);
}

function makeWebpVp8xBytes(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(30);
  const w = width - 1;
  const h = height - 1;
  // RIFF....WEBP
  buf.set([0x52, 0x49, 0x46, 0x46], 0);
  buf.set([0x57, 0x45, 0x42, 0x50], 8);
  // VP8X
  buf.set([0x56, 0x50, 0x38, 0x58], 12);
  buf[24] = w & 0xff;
  buf[25] = (w >> 8) & 0xff;
  buf[26] = (w >> 16) & 0xff;
  buf[27] = h & 0xff;
  buf[28] = (h >> 8) & 0xff;
  buf[29] = (h >> 16) & 0xff;
  return buf;
}

function makeWebpVp8lBytes(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(25);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  buf.set([0x56, 0x50, 0x38, 0x4c], 12); // VP8L
  buf[20] = 0x2f; // VP8L signature byte at offset 20
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14);
  buf[21] = bits & 0xff;
  buf[22] = (bits >> 8) & 0xff;
  buf[23] = (bits >> 16) & 0xff;
  buf[24] = (bits >> 24) & 0xff;
  return buf;
}

function makeWebpVp8Bytes(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(30);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  buf.set([0x56, 0x50, 0x38, 0x20], 12); // 'VP8 '
  buf.set([0x9d, 0x01, 0x2a], 23); // VP8 frame start code
  buf[26] = width & 0xff;
  buf[27] = (width >> 8) & 0x3f;
  buf[28] = height & 0xff;
  buf[29] = (height >> 8) & 0x3f;
  return buf;
}

function makeJpegSof2Bytes(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, // SOI
    0xff, 0xc2, // SOF2 (progressive)
    0x00, 0x0b,
    0x08,
    (height >> 8) & 0xff, height & 0xff,
    (width >> 8) & 0xff, width & 0xff,
    0x03,
    0x01, 0x11, 0x00,
    0xff, 0xd9,
  ]);
}

function makePdfBytes(): Uint8Array {
  return new TextEncoder().encode('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n');
}

describe('Phase 3: PublicPropertyDTO Sanitization', () => {
  const baseRaw: RawPropertyRecord = {
    id: '11111111-1111-4111-8111-111111111111',
    title: 'Heritage Villa in Indiranagar',
    type: 'house',
    category: 'villa',
    transaction_type: 'sale',
    price: 25000000,
    address: '100 Feet Road, Indiranagar',
    locality: 'Indiranagar',
    city: 'Bengaluru',
    state: 'Karnataka',
    country: 'India',
    lat: 12.9716,
    lng: 77.5946,
    media_urls: ['https://example.com/1.jpg'],
    status: 'published',
    dealer_id: '22222222-2222-4222-8222-222222222222',
    specs: { bedrooms: 4, area_sqft: 3200 },
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-02T00:00:00Z',
    seller_private_phone: '+91-9999999999',
    seller_private_email: 'private@example.com',
    internal_notes: 'SECRET MODERATION NOTE',
    reviewer_id: '33333333-3333-4333-8333-333333333333',
    document_paths: ['22222222-2222-4222-8222-222222222222/11111111-1111-4111-8111-111111111111/deed.pdf'],
    profile: {
      id: '22222222-2222-4222-8222-222222222222',
      username: 'indiranagar_estates',
      display_name: 'Indiranagar Estates',
      city: 'Bengaluru',
      state: 'Karnataka',
      phone_public: '+91-8888888888',
      email_public: 'sales@indiranagar.example',
      whatsapp_number: '+91-8888888888',
      is_verified_seller: true,
      visibility_settings: {
        show_phone: false,
        show_email: true,
        show_whatsapp: false,
        show_location: false,
      },
    },
    promotions: [
      {
        promotion_type: 'featured',
        status: 'active',
        starts_at: '2026-12-01T00:00:00Z',
        expires_at: '2026-12-31T00:00:00Z',
      },
    ],
    verification_records: [
      {
        check_type: 'ownership_doc',
        status: 'verified',
        public_summary: 'Title deed matched',
        verified_at: '2026-12-02T00:00:00Z',
        reviewer_id: '33333333-3333-4333-8333-333333333333',
        internal_notes: 'Reviewer private comment',
        document_paths: ['private/deed.pdf'],
      },
      {
        check_type: 'rera_check',
        status: 'pending',
        internal_notes: 'Waiting for RERA certificate',
      },
    ],
  };

  it('strips private docs, moderation notes, reviewer_id, and non-opted-in seller PII', () => {
    const dto = toPublicPropertyDTO(baseRaw, new Date('2026-12-11T00:00:00Z'));
    expect(dto).not.toBeNull();
    expect(dto!.id).toBe(baseRaw.id);
    expect(dto!.active_promotion?.promotion_type).toBe('featured');

    // Excluded private top-level fields
    const serialized = JSON.stringify(dto);
    expect(serialized).not.toContain('SECRET MODERATION NOTE');
    expect(serialized).not.toContain('Reviewer private comment');
    expect(serialized).not.toContain('deed.pdf');
    expect(serialized).not.toContain('33333333-3333-4333-8333-333333333333');
    expect(serialized).not.toContain('+91-9999999999');
    expect(serialized).not.toContain('private@example.com');

    // Visibility settings respected
    expect(dto!.seller?.phone_public).toBeNull();
    expect(dto!.seller?.whatsapp_number).toBeNull();
    expect(dto!.seller?.email_public).toBe('sales@indiranagar.example');
    expect(dto!.seller?.city).toBeNull();
    expect(dto!.seller?.state).toBeNull();

    // Only verified checks are exposed
    expect(dto!.verification_checks).toHaveLength(1);
    expect(dto!.verification_checks[0].check_type).toBe('ownership_doc');
  });

  it('returns null for non-published listings', () => {
    for (const status of ['draft', 'pending_review', 'sold', 'archived', 'rejected', 'suspended'] as const) {
      expect(toPublicPropertyDTO({ ...baseRaw, status })).toBeNull();
    }
  });

  it('selects the highest-priority active promotion deterministically', () => {
    const promo = getActivePromotion(
      [
        {
          promotion_type: 'featured',
          status: 'active',
          starts_at: '2026-12-01T00:00:00Z',
          expires_at: '2026-12-31T00:00:00Z',
        },
        {
          promotion_type: 'spotlight',
          status: 'active',
          starts_at: '2026-12-01T00:00:00Z',
          expires_at: '2026-12-31T00:00:00Z',
        },
        {
          promotion_type: 'priority',
          status: 'active',
          starts_at: '2026-12-01T00:00:00Z',
          expires_at: '2026-12-31T00:00:00Z',
        },
      ],
      new Date('2026-12-11T00:00:00Z')
    );
    expect(promo?.promotion_type).toBe('spotlight');
  });
});

describe('Phase 3: Storage Magic-Byte, Dimension, Size & Quota Validation', () => {
  it('detects magic-byte signatures accurately and rejects spoofed extensions/MIMEs', () => {
    const png = makePngBytes(1200, 800);
    const jpg = makeJpegBytes(1024, 768);
    const webp = makeWebpVp8xBytes(800, 600);
    const pdf = makePdfBytes();

    expect(detectMagicMimeType(png)).toBe('image/png');
    expect(detectMagicMimeType(jpg)).toBe('image/jpeg');
    expect(detectMagicMimeType(webp)).toBe('image/webp');
    expect(detectMagicMimeType(pdf)).toBe('application/pdf');
    expect(detectMagicMimeType(new Uint8Array([1, 2, 3, 4]))).toBeNull();

    // Spoofed PDF disguised as .jpg in property-media
    const spoofed = validateStorageUpload({
      bucket: STORAGE_BUCKETS.MEDIA,
      bytes: pdf,
      declaredMimeType: 'image/jpeg',
      fileName: 'photo.jpg',
    });
    expect(spoofed.valid).toBe(false);

    // Valid PNG in property-media
    const validPng = validateStorageUpload({
      bucket: STORAGE_BUCKETS.MEDIA,
      bytes: png,
      declaredMimeType: 'image/png',
      fileName: 'front.png',
    });
    expect(validPng.valid).toBe(true);
    expect(validPng.dimensions).toEqual({ width: 1200, height: 800 });

    // Valid JPEG (SOF0 & SOF2) & WebP (VP8X, VP8L, VP8 ) dimension parsing
    expect(parseImageDimensions(jpg, 'image/jpeg')).toEqual({ width: 1024, height: 768 });
    expect(parseImageDimensions(makeJpegSof2Bytes(1280, 720), 'image/jpeg')).toEqual({ width: 1280, height: 720 });
    expect(parseImageDimensions(webp, 'image/webp')).toEqual({ width: 800, height: 600 });
    expect(parseImageDimensions(makeWebpVp8lBytes(1024, 768), 'image/webp')).toEqual({ width: 1024, height: 768 });
    expect(parseImageDimensions(makeWebpVp8Bytes(900, 600), 'image/webp')).toEqual({ width: 900, height: 600 });

    // Declared MIME with charset/parameters should normalize cleanly
    expect(
      validateStorageUpload({
        bucket: STORAGE_BUCKETS.MEDIA,
        bytes: makeWebpVp8lBytes(800, 600),
        declaredMimeType: 'image/webp; charset=binary',
        fileName: 'lossless.webp',
      }).valid
    ).toBe(true);

    // Valid PDF in property-documents
    const validPdf = validateStorageUpload({
      bucket: STORAGE_BUCKETS.DOCUMENTS,
      bytes: pdf,
      declaredMimeType: 'application/pdf',
      fileName: 'title-deed.pdf',
    });
    expect(validPdf.valid).toBe(true);
  });

  it('enforces image dimension bounds and file size limits', () => {
    const tooSmall = validateStorageUpload({
      bucket: STORAGE_BUCKETS.MEDIA,
      bytes: makePngBytes(400, 300),
      declaredMimeType: 'image/png',
      fileName: 'thumb.png',
    });
    expect(tooSmall.valid).toBe(false);

    const tooLarge = validateStorageUpload({
      bucket: STORAGE_BUCKETS.MEDIA,
      bytes: makePngBytes(8500, 4000),
      declaredMimeType: 'image/png',
      fileName: 'huge.png',
    });
    expect(tooLarge.valid).toBe(false);

    const oversizedMedia = new Uint8Array(5 * 1024 * 1024 + 1);
    oversizedMedia.set(makePngBytes(1000, 800), 0);
    const overLimit = validateStorageUpload({
      bucket: STORAGE_BUCKETS.MEDIA,
      bytes: oversizedMedia,
    });
    expect(overLimit.valid).toBe(false);
  });

  it('enforces per-property/user quotas and scoped path ownership', () => {
    expect(
      checkUploadQuota({
        bucket: STORAGE_BUCKETS.MEDIA,
        currentPropertyFileCount: 20,
        currentUserFileCount: 20,
        currentUserStorageBytes: 1024,
        incomingBytes: 1024,
      }).allowed
    ).toBe(false);

    expect(
      checkUploadQuota({
        bucket: STORAGE_BUCKETS.DOCUMENTS,
        currentPropertyFileCount: 2,
        currentUserFileCount: 10,
        currentUserStorageBytes: 500 * 1024 * 1024,
        incomingBytes: 1024,
      }).allowed
    ).toBe(false);

    const userId = '11111111-1111-4111-8111-111111111111';
    const propertyId = '22222222-2222-4222-8222-222222222222';
    const scoped = buildScopedStoragePath({
      userId,
      propertyId,
      detectedMimeType: 'image/webp',
      uniqueId: 'hero-1',
    });

    expect(scoped).toBe(`${userId}/${propertyId}/hero-1.webp`);
    expect(isOwnedStoragePath(scoped, userId)).toBe(true);
    expect(isOwnedStoragePath(`../${propertyId}/hero-1.webp`, userId)).toBe(false);
    expect(isOwnedStoragePath(`${userId}/${propertyId}/`, userId)).toBe(false);
    expect(isOwnedStoragePath(`${userId}/${propertyId}//hero-1.webp`, userId)).toBe(false);
    expect(isOwnedStoragePath(`${userId}\\${propertyId}\\hero-1.webp`, userId)).toBe(false);
    expect(isOwnedStoragePath(scoped, '33333333-3333-4333-8333-333333333333')).toBe(false);
  });
});

describe('Phase 3: SQL Migration Idempotency & Non-Recursive RLS Invariants', () => {
  const migrationsDir = path.resolve(process.cwd(), 'supabase', 'migrations');
  const m1 = fs.readFileSync(path.join(migrationsDir, '202612110001_marketplace_extensions.sql'), 'utf8');
  const m2 = fs.readFileSync(path.join(migrationsDir, '202612110002_marketplace_tables.sql'), 'utf8');
  const m3 = fs.readFileSync(path.join(migrationsDir, '202612110003_storage_and_rls.sql'), 'utf8');
  const m4 = fs.readFileSync(path.join(migrationsDir, '202612110004_idempotent_legacy_entitlements.sql'), 'utf8');

  it('uses idempotent DDL and ON CONFLICT guards across all Phase 3 migrations', () => {
    expect(m1).toContain("ADD VALUE IF NOT EXISTS 'archived'");
    expect(m1).toContain('ADD COLUMN IF NOT EXISTS transaction_type');
    expect(m2).toContain('CREATE TABLE IF NOT EXISTS public.profiles');
    expect(m2).toContain('UNIQUE (user_id, grant_type)');
    expect(m2).toContain('ON CONFLICT (slug) DO NOTHING');
    expect(m3).toContain('ON CONFLICT (id) DO UPDATE SET');
    expect(m3).toContain('DROP POLICY IF EXISTS');
    expect(m4).toContain('ON CONFLICT (user_id, grant_type) DO NOTHING');
  });

  it('enforces non-recursive SECURITY DEFINER is_superadmin() and participant-only inquiry RLS', () => {
    expect(m3).toContain('CREATE OR REPLACE FUNCTION public.is_superadmin()');
    expect(m3).toContain('SECURITY DEFINER');
    expect(m3).toContain('SET search_path = public');
    // Legacy recursive subquery must not be recreated
    expect(m3).not.toContain('(SELECT role FROM public.users WHERE id = (SELECT auth.uid()))');
    // Participant-only inquiry & message policies
    expect(m3).toContain('buyer_id = auth.uid()');
    expect(m3).toContain('seller_id = auth.uid()');
    expect(m3).toContain('p.dealer_id = seller_id');
  });
});
