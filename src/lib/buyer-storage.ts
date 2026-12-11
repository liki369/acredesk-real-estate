"use client";
/**
 * © 2026 AcreDesk™. All Rights Reserved.
 *
 * Client-side localStorage helpers for Save (`acredesk_saved`) and
 * Compare (`acredesk_compare`) shortlist interactions.
 */

import { formatINRPrice, formatPropertyLocation } from "@/components/PropertyCard";
import type { PublicPropertyDTO } from "@/types/marketplace";

export const SAVED_STORAGE_KEY = "acredesk_saved";
export const COMPARE_STORAGE_KEY = "acredesk_compare";
export const MAX_COMPARE_ITEMS = 4;

export interface SavedLocalItem {
  id: string;
  title: string;
  type: string;
  price: string;
  location: string;
  city: string;
  image?: string;
}

export function getSavedPropertyIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_STORAGE_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => (item && typeof item === "object" ? String((item as { id?: unknown }).id ?? "") : ""))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function toggleSavedPropertyInStorage(property: PublicPropertyDTO): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_STORAGE_KEY) || "[]");
    const list: SavedLocalItem[] = Array.isArray(raw) ? raw : [];
    const exists = list.some((item) => String(item.id) === String(property.id));

    if (exists) {
      const next = list.filter((item) => String(item.id) !== String(property.id));
      localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify(next));
      return false;
    }

    const entry: SavedLocalItem = {
      id: property.id,
      title: property.title,
      type: property.category || property.type,
      price: formatINRPrice(property.price),
      location: formatPropertyLocation(property),
      city: property.city,
      image: property.media_urls[0] || undefined,
    };
    localStorage.setItem(SAVED_STORAGE_KEY, JSON.stringify([entry, ...list]));
    return true;
  } catch {
    return false;
  }
}

export function getComparedPropertyIds(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(COMPARE_STORAGE_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.map((id) => String(id)).filter(Boolean);
  } catch {
    return [];
  }
}

export function toggleComparePropertyInStorage(propertyId: string): {
  ids: string[];
  added: boolean;
  limitReached: boolean;
} {
  if (typeof window === "undefined") {
    return { ids: [], added: false, limitReached: false };
  }
  try {
    const current = getComparedPropertyIds();
    if (current.includes(propertyId)) {
      const next = current.filter((id) => id !== propertyId);
      localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(next));
      return { ids: next, added: false, limitReached: false };
    }
    if (current.length >= MAX_COMPARE_ITEMS) {
      return { ids: current, added: false, limitReached: true };
    }
    const next = [...current, propertyId];
    localStorage.setItem(COMPARE_STORAGE_KEY, JSON.stringify(next));
    return { ids: next, added: true, limitReached: false };
  } catch {
    return { ids: [], added: false, limitReached: false };
  }
}
