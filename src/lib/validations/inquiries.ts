export const ENQUIRY_STATUSES = [
  "new",
  "contacted",
  "site_visit_requested",
  "site_visit_scheduled",
  "negotiating",
  "closed",
  "archived",
] as const;

export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const ENQUIRY_STATUS_LABELS: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  replied: "Contacted",
  site_visit_requested: "Site Visit Requested",
  site_visit_scheduled: "Site Visit Scheduled",
  negotiating: "Negotiating",
  closed: "Closed",
  archived: "Archived",
};
