import Link from "next/link";
import { ArrowRight, Clock } from "lucide-react";

export function DashboardSectionPlaceholder({
  eyebrow,
  title,
  description,
  primaryAction,
  secondaryAction,
}: {
  eyebrow: string;
  title: string;
  description: string;
  primaryAction: { label: string; href: string };
  secondaryAction?: { label: string; href: string };
}) {
  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground mb-1">
          {eyebrow}
        </p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
      </div>

      <div className="bg-card border border-border rounded-2xl p-8 sm:p-10 shadow-sm max-w-2xl space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gold/20 border border-gold/40 text-xs font-semibold text-foreground">
          <Clock className="w-3.5 h-3.5 text-foreground" />
          <span>Workspace Scheduled for Upcoming Release</span>
        </div>

        <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <Link
            href={primaryAction.href}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-semibold transition-colors"
          >
            <span>{primaryAction.label}</span>
            <ArrowRight className="w-4 h-4 text-gold" />
          </Link>

          {secondaryAction && (
            <Link
              href={secondaryAction.href}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-border bg-background hover:bg-secondary text-foreground text-sm font-medium transition-colors"
            >
              <span>{secondaryAction.label}</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
