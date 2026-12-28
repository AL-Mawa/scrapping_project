export const SAMPLE_REQUEST_STATUSES = ["new", "contacted", "sent", "closed"] as const;
export type SampleRequestStatus = (typeof SAMPLE_REQUEST_STATUSES)[number];

export const DEFAULT_DATABASE_OPTIONS = [
  "B2B Company Database",
  "SaaS & Tech Decision Makers",
  "Manufacturers & Exporters",
  "Healthcare & Pharma",
  "Real Estate & Construction",
  "Retail & E-commerce",
  "Financial Services & CA Firms",
  "Custom Industry / City List",
] as const;

export type SampleRequestRecord = {
  id: string;
  name: string;
  mobile: string;
  email: string;
  requiredDatabase: string;
  source: "modal" | "home_custom_form" | "catalog";
  status: SampleRequestStatus;
  createdAt: string;
  updatedAt: string;
};

export type SampleRequestDocument = {
  _id: string;
  name: string;
  mobile: string;
  email: string;
  emailNormalized: string;
  requiredDatabase: string;
  source: "modal" | "home_custom_form" | "catalog";
  status: SampleRequestStatus;
  createdAt: Date;
  updatedAt: Date;
};
