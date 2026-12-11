/**
 * Server-Side Storage Upload Validation, Magic-Byte Inspection,
 * Image Dimension Bounds, Quotas, and Scoped Path Helpers.
 */

export const STORAGE_BUCKETS = {
  MEDIA: 'property-media',
  DOCUMENTS: 'property-documents',
} as const;

export type StorageBucket = (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS];

export type SupportedMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'application/pdf';

export const MEDIA_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const BUCKET_ALLOWED_MIMES: Record<StorageBucket, readonly SupportedMimeType[]> = {
  'property-media': ['image/jpeg', 'image/png', 'image/webp'],
  'property-documents': ['application/pdf', 'image/jpeg', 'image/png'],
};

export const BUCKET_MAX_BYTES: Record<StorageBucket, number> = {
  'property-media': MEDIA_MAX_BYTES,
  'property-documents': DOCUMENT_MAX_BYTES,
};

export const IMAGE_DIMENSION_BOUNDS = {
  minWidth: 600,
  minHeight: 400,
  maxWidth: 8000,
  maxHeight: 8000,
} as const;

export const UPLOAD_QUOTAS = {
  maxMediaPerProperty: 20,
  maxDocumentsPerProperty: 10,
  maxTotalUploadsPerUser: 200,
  maxUserStorageBytes: 500 * 1024 * 1024, // 500 MB
} as const;

const MIME_TO_EXTENSIONS: Record<SupportedMimeType, readonly string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
};

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface StorageValidationResult {
  valid: boolean;
  detectedMimeType?: SupportedMimeType;
  dimensions?: ImageDimensions;
  error?: string;
}

export interface QuotaCheckInput {
  bucket: StorageBucket;
  currentPropertyFileCount: number;
  currentUserFileCount: number;
  currentUserStorageBytes: number;
  incomingBytes: number;
}

export interface QuotaCheckResult {
  allowed: boolean;
  reason?: string;
}

function normalizeMime(mime: string | undefined): string | undefined {
  if (!mime) return undefined;
  const lower = mime.split(';')[0].trim().toLowerCase();
  if (!lower) return undefined;
  if (lower === 'image/jpg') return 'image/jpeg';
  return lower;
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (bytes.length < start + length) return '';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function uint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function uint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function uint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function uint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) >>> 0) +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

/**
 * Inspects file magic bytes to determine the true format.
 * Never trusts client-supplied Content-Type or filename extension.
 */
export function detectMagicMimeType(bytes: Uint8Array): SupportedMimeType | null {
  if (bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 4) === 'WEBP'
  ) {
    return 'image/webp';
  }

  // PDF: %PDF-
  if (bytes.length >= 5 && readAscii(bytes, 0, 5) === '%PDF-') {
    return 'application/pdf';
  }

  return null;
}

/**
 * Parses width & height directly from PNG, JPEG, or WebP binary headers.
 */
export function parseImageDimensions(
  bytes: Uint8Array,
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp'
): ImageDimensions | null {
  if (mimeType === 'image/png') {
    if (bytes.length < 24) return null;
    if (readAscii(bytes, 12, 4) !== 'IHDR') return null;
    const width = uint32BE(bytes, 16);
    const height = uint32BE(bytes, 20);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (mimeType === 'image/webp') {
    if (bytes.length < 20) return null;
    const chunk = readAscii(bytes, 12, 4);

    if (chunk === 'VP8 ') {
      if (bytes.length < 30) return null;
      if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) {
        return null;
      }
      const width = uint16LE(bytes, 26) & 0x3fff;
      const height = uint16LE(bytes, 28) & 0x3fff;
      return width > 0 && height > 0 ? { width, height } : null;
    }

    if (chunk === 'VP8L') {
      if (bytes.length < 25 || bytes[20] !== 0x2f) return null;
      const bits =
        bytes[21] |
        (bytes[22] << 8) |
        (bytes[23] << 16) |
        (bytes[24] << 24);
      const width = (bits & 0x3fff) + 1;
      const height = ((bits >> 14) & 0x3fff) + 1;
      return width > 0 && height > 0 ? { width, height } : null;
    }

    if (chunk === 'VP8X') {
      if (bytes.length < 30) return null;
      const width = uint24LE(bytes, 24) + 1;
      const height = uint24LE(bytes, 27) + 1;
      return width > 0 && height > 0 ? { width, height } : null;
    }

    return null;
  }

  if (mimeType === 'image/jpeg') {
    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    let offset = 2;

    while (offset + 3 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset++;
        continue;
      }

      // Skip fill 0xFF bytes
      while (offset < bytes.length && bytes[offset] === 0xff) {
        offset++;
      }
      if (offset >= bytes.length) break;

      const marker = bytes[offset];
      offset++;

      // Start of Scan (SOS): image frame headers precede SOS
      if (marker === 0xda) {
        break;
      }

      // Standalone markers without length
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        continue;
      }

      if (offset + 1 >= bytes.length) break;
      const segmentLength = uint16BE(bytes, offset);
      if (segmentLength < 2 || offset + segmentLength > bytes.length) break;

      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);

      if (isSof) {
        if (segmentLength < 7 || offset + 7 > bytes.length) return null;
        const height = uint16BE(bytes, offset + 3);
        const width = uint16BE(bytes, offset + 5);
        return width > 0 && height > 0 ? { width, height } : null;
      }

      offset += segmentLength;
    }
    return null;
  }

  return null;
}

export function validateStorageUpload(params: {
  bucket: StorageBucket;
  bytes: Uint8Array;
  declaredMimeType?: string;
  fileName?: string;
}): StorageValidationResult {
  const { bucket, bytes, declaredMimeType, fileName } = params;

  if (!bytes || bytes.length === 0) {
    return { valid: false, error: 'Uploaded file is empty.' };
  }

  const maxBytes = BUCKET_MAX_BYTES[bucket];
  if (bytes.length > maxBytes) {
    const maxMb = Math.round(maxBytes / (1024 * 1024));
    return {
      valid: false,
      error: `File exceeds maximum allowed size of ${maxMb}MB for ${bucket}.`,
    };
  }

  const detectedMimeType = detectMagicMimeType(bytes);
  if (!detectedMimeType) {
    return {
      valid: false,
      error: 'Unsupported or unrecognized file signature (magic bytes).',
    };
  }

  const allowedMimes = BUCKET_ALLOWED_MIMES[bucket];
  if (!allowedMimes.includes(detectedMimeType)) {
    return {
      valid: false,
      error: `Detected file type ${detectedMimeType} is not allowed in ${bucket}.`,
    };
  }

  const normalizedDeclared = normalizeMime(declaredMimeType);
  if (normalizedDeclared && normalizedDeclared !== detectedMimeType) {
    return {
      valid: false,
      error: `Declared MIME type (${normalizedDeclared}) does not match file signature (${detectedMimeType}).`,
    };
  }

  if (fileName) {
    const ext = fileName.split('.').pop()?.trim().toLowerCase();
    const validExts = MIME_TO_EXTENSIONS[detectedMimeType];
    if (!ext || !validExts.includes(ext)) {
      return {
        valid: false,
        error: `File extension (.${ext ?? ''}) does not match detected type (${detectedMimeType}).`,
      };
    }
  }

  if (bucket === STORAGE_BUCKETS.MEDIA && detectedMimeType !== 'application/pdf') {
    const dimensions = parseImageDimensions(bytes, detectedMimeType);
    if (!dimensions) {
      return {
        valid: false,
        error: 'Unable to parse image dimensions from file header.',
      };
    }

    const { minWidth, minHeight, maxWidth, maxHeight } = IMAGE_DIMENSION_BOUNDS;
    if (
      dimensions.width < minWidth ||
      dimensions.height < minHeight ||
      dimensions.width > maxWidth ||
      dimensions.height > maxHeight
    ) {
      return {
        valid: false,
        error: `Image dimensions (${dimensions.width}x${dimensions.height}) must be between ${minWidth}x${minHeight} and ${maxWidth}x${maxHeight}.`,
      };
    }

    return { valid: true, detectedMimeType, dimensions };
  }

  return { valid: true, detectedMimeType };
}

export function checkUploadQuota(input: QuotaCheckInput): QuotaCheckResult {
  const {
    bucket,
    currentPropertyFileCount,
    currentUserFileCount,
    currentUserStorageBytes,
    incomingBytes,
  } = input;

  if (incomingBytes <= 0) {
    return { allowed: false, reason: 'Incoming file size must be positive.' };
  }

  const propertyLimit =
    bucket === STORAGE_BUCKETS.MEDIA
      ? UPLOAD_QUOTAS.maxMediaPerProperty
      : UPLOAD_QUOTAS.maxDocumentsPerProperty;

  if (currentPropertyFileCount >= propertyLimit) {
    return {
      allowed: false,
      reason: `Per-property upload limit reached (${propertyLimit} files for ${bucket}).`,
    };
  }

  if (currentUserFileCount >= UPLOAD_QUOTAS.maxTotalUploadsPerUser) {
    return {
      allowed: false,
      reason: `Per-user upload count limit reached (${UPLOAD_QUOTAS.maxTotalUploadsPerUser} files).`,
    };
  }

  if (currentUserStorageBytes + incomingBytes > UPLOAD_QUOTAS.maxUserStorageBytes) {
    return {
      allowed: false,
      reason: 'Per-user storage quota exceeded.',
    };
  }

  return { allowed: true };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function buildScopedStoragePath(params: {
  userId: string;
  propertyId: string;
  detectedMimeType: SupportedMimeType;
  uniqueId?: string;
}): string {
  const { userId, propertyId, detectedMimeType, uniqueId } = params;

  if (!UUID_REGEX.test(userId) || !UUID_REGEX.test(propertyId)) {
    throw new Error('userId and propertyId must be valid UUIDs.');
  }

  const ext = MIME_TO_EXTENSIONS[detectedMimeType][0];
  const fileToken = uniqueId ?? crypto.randomUUID();
  const safeToken = fileToken.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeToken) {
    throw new Error('Invalid uniqueId for storage path.');
  }

  return `${userId}/${propertyId}/${safeToken}.${ext}`;
}

export function isOwnedStoragePath(path: string, userId: string): boolean {
  if (!path || path.includes('..') || path.includes('\\') || path.startsWith('/')) {
    return false;
  }
  const segments = path.split('/');
  return (
    segments.length >= 3 &&
    segments.every((seg) => seg.length > 0) &&
    UUID_REGEX.test(userId) &&
    segments[0] === userId &&
    UUID_REGEX.test(segments[1])
  );
}

export function extractStoragePathFromMediaUrl(
  urlOrPath: string,
  bucket: StorageBucket
): string | null {
  const trimmed = urlOrPath.trim();
  if (!trimmed) return null;

  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return trimmed;
  }

  const markers = [
    `/storage/v1/object/public/${bucket}/`,
    `/storage/v1/object/sign/${bucket}/`,
    `/storage/v1/object/authenticated/${bucket}/`,
  ];

  for (const marker of markers) {
    const idx = trimmed.indexOf(marker);
    if (idx !== -1) {
      const after = trimmed.slice(idx + marker.length);
      const withoutQuery = after.split('?')[0];
      return decodeURIComponent(withoutQuery);
    }
  }

  return null;
}
