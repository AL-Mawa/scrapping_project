export type ReviewAvatarTone = "green" | "navy" | "teal";

export interface PublicReview {
  id: string;
  productId?: string | undefined;
  productName?: string | undefined;
  name: string;
  initials: string;
  role: string;
  company: string;
  city: string;
  industry: string;
  rating: number;
  date: string;
  quote: string;
  avatarTone: ReviewAvatarTone;
  isVerifiedPurchase: boolean;
}

export interface MyReviewSummary {
  id: string;
  productId: string;
  rating: number;
  quote: string;
  role: string;
  company: string;
  city: string;
  updatedAt: string;
}

export interface ReviewDocument {
  _id: string;
  userId: string;
  productId: string;
  productName: string;
  industry: string;
  reviewerName: string;
  role: string;
  company: string;
  city: string;
  rating: number;
  quote: string;
  avatarTone: ReviewAvatarTone;
  createdAt: Date;
  updatedAt: Date;
}

export function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "LM";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ""}${parts[parts.length - 1]![0] ?? ""}`.toUpperCase();
}

export function pickAvatarTone(seed: string): ReviewAvatarTone {
  const tones: ReviewAvatarTone[] = ["green", "navy", "teal"];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  return tones[Math.abs(hash) % tones.length]!;
}

export function formatReviewDate(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  if (!Number.isFinite(date.getTime())) return "Recently";
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
