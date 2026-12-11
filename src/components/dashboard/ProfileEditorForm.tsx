"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, ExternalLink, Loader2, ShieldAlert, Save } from "lucide-react";
import { updateMyProfile, type MemberProfileData } from "@/app/actions/profile";

export function ProfileEditorForm({ initialProfile }: { initialProfile: MemberProfileData }) {
  const [displayName, setDisplayName] = useState(initialProfile.display_name ?? "");
  const [username, setUsername] = useState(initialProfile.username ?? "");
  const [bio, setBio] = useState(initialProfile.bio ?? "");
  const [city, setCity] = useState(initialProfile.city ?? "");
  const [stateName, setStateName] = useState(initialProfile.state ?? "");
  const [phonePublic, setPhonePublic] = useState(initialProfile.phone_public ?? "");
  const [emailPublic, setEmailPublic] = useState(initialProfile.email_public ?? "");
  const [whatsappNumber, setWhatsappNumber] = useState(initialProfile.whatsapp_number ?? "");

  const [visibility, setVisibility] = useState({
    show_phone: initialProfile.visibility_settings.show_phone,
    show_email: initialProfile.visibility_settings.show_email,
    show_whatsapp: initialProfile.visibility_settings.show_whatsapp,
    show_location: initialProfile.visibility_settings.show_location,
    show_sold_history: initialProfile.visibility_settings.show_sold_history,
  });

  const [savedUsername, setSavedUsername] = useState(initialProfile.username);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const res = await updateMyProfile({
      display_name: displayName,
      username: username.trim().toLowerCase() || null,
      bio: bio || null,
      city: city || null,
      state: stateName || null,
      phone_public: phonePublic || null,
      email_public: emailPublic || null,
      whatsapp_number: whatsappNumber || null,
      visibility_settings: visibility,
    });

    setSaving(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    if (res.data) {
      setSavedUsername(res.data.username);
      setUsername(res.data.username ?? "");
    }
    setSuccess(res.message || "Profile saved.");
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="bg-destructive/10 border border-destructive/30 text-destructive p-3.5 rounded-xl text-sm flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 p-3.5 rounded-xl text-sm flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{success}</span>
          </div>
          {savedUsername && (
            <Link
              href={`/seller/${savedUsername}`}
              target="_blank"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline shrink-0"
            >
              <span>View Public Storefront</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      )}

      {/* Identity & Public Handle */}
      <div className="bg-card border border-border rounded-xl p-6 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border pb-4">
          <div>
            <h2 className="font-serif text-xl font-semibold text-foreground">Public Identity</h2>
            <p className="text-xs text-muted-foreground">
              Shown on your property listings and public seller storefront.
            </p>
          </div>
          {savedUsername && (
            <Link
              href={`/seller/${savedUsername}`}
              target="_blank"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-secondary text-xs font-semibold text-foreground transition-colors"
            >
              <span>/seller/{savedUsername}</span>
              <ExternalLink className="w-3.5 h-3.5 text-primary" />
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="profile-display-name" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Display Name *
            </label>
            <input
              id="profile-display-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Ananya Estates"
              className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
            />
          </div>

          <div>
            <label htmlFor="profile-username" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Public Username
            </label>
            <input
              id="profile-username"
              type="text"
              maxLength={30}
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
              placeholder="e.g. ananya-estates"
              className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              3–30 lowercase letters, numbers, or hyphens. Unlocks /seller/username.
            </p>
          </div>

          <div className="md:col-span-2">
            <label htmlFor="profile-bio" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Bio &amp; Advisory Focus
            </label>
            <textarea
              id="profile-bio"
              rows={3}
              maxLength={600}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Share your background, local market expertise, or property focus..."
              className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary resize-none"
            />
          </div>

          <div>
            <label htmlFor="profile-city" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              City
            </label>
            <input
              id="profile-city"
              type="text"
              maxLength={80}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Bengaluru"
              className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
            />
          </div>

          <div>
            <label htmlFor="profile-state" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              State
            </label>
            <input
              id="profile-state"
              type="text"
              maxLength={80}
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="e.g. Karnataka"
              className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
            />
          </div>
        </div>
      </div>

      {/* Public Contact & Granular Privacy Toggles */}
      <div className="bg-card border border-border rounded-xl p-6 space-y-5 shadow-sm">
        <div className="border-b border-border pb-4">
          <h2 className="font-serif text-xl font-semibold text-foreground">
            Public Contact &amp; Visibility Controls
          </h2>
          <p className="text-xs text-muted-foreground">
            Your private account phone and email remain hidden unless you opt in to display public contact details below.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="profile-phone-public" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Public Phone
            </label>
            <input
              id="profile-phone-public"
              type="tel"
              value={phonePublic}
              onChange={(e) => setPhonePublic(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
            />
          </div>

          <div>
            <label htmlFor="profile-email-public" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              Public Email
            </label>
            <input
              id="profile-email-public"
              type="email"
              value={emailPublic}
              onChange={(e) => setEmailPublic(e.target.value)}
              placeholder="contact@yourdomain.in"
              className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
            />
          </div>

          <div>
            <label htmlFor="profile-whatsapp" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              WhatsApp Number
            </label>
            <input
              id="profile-whatsapp"
              type="tel"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full bg-background border border-input rounded-lg px-3.5 py-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-primary"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
          {[
            {
              key: "show_phone" as const,
              label: "Show Public Phone",
              desc: "Display public phone on listings",
            },
            {
              key: "show_email" as const,
              label: "Show Public Email",
              desc: "Display public email on storefront",
            },
            {
              key: "show_whatsapp" as const,
              label: "Show WhatsApp",
              desc: "Allow WhatsApp contact link",
            },
            {
              key: "show_location" as const,
              label: "Show City & State",
              desc: "Display city/state on storefront",
            },
            {
              key: "show_sold_history" as const,
              label: "Show Sold History",
              desc: "Display past sold listings publicly",
            },
          ].map((toggle) => (
            <label
              key={toggle.key}
              className="flex items-start gap-3 p-3.5 rounded-lg border border-border bg-background cursor-pointer hover:border-primary/40 transition-colors"
            >
              <input
                type="checkbox"
                checked={visibility[toggle.key]}
                onChange={(e) =>
                  setVisibility((prev) => ({ ...prev, [toggle.key]: e.target.checked }))
                }
                className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
              />
              <div>
                <span className="block text-sm font-medium text-foreground">{toggle.label}</span>
                <span className="block text-xs text-muted-foreground">{toggle.desc}</span>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold transition-colors shadow-sm disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Saving Profile...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4 text-gold" />
              <span>Save Profile Changes</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
