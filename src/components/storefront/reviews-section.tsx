"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Quote, Star } from "lucide-react";
import type { PublicReview } from "@/lib/reviews";

const SAMPLE_REVIEWS: readonly PublicReview[] = [
  {
    id: "sample-rev-1",
    name: "Rohan Deshmukh",
    initials: "RD",
    role: "Head of Sales",
    company: "TexLine Exports",
    city: "Surat",
    industry: "Textiles & Garments",
    rating: 5,
    date: "2 weeks ago",
    quote:
      "Downloaded the garment & textile supplier database and plugged it straight into Zoho CRM. Saved our outbound team weeks of manual prospecting and bounce rates stayed very low.",
    avatarTone: "green",
    isVerifiedPurchase: false,
  },
  {
    id: "sample-rev-2",
    name: "Priya Nair",
    initials: "PN",
    role: "Growth Manager",
    company: "CloudMetric Labs",
    city: "Bengaluru",
    industry: "B2B SaaS",
    rating: 5,
    date: "1 month ago",
    quote:
      "Previewing masked rows before buying gave us confidence in the column structure. Checkout via UPI took less than a minute and the CSV was unlocked in our dashboard immediately.",
    avatarTone: "navy",
    isVerifiedPurchase: false,
  },
  {
    id: "sample-rev-3",
    name: "Amitabh Kulkarni",
    initials: "AK",
    role: "Business Development Lead",
    company: "Kulkarni Industrial Supply",
    city: "Pune",
    industry: "Manufacturing",
    rating: 4,
    date: "1 month ago",
    quote:
      "Clean Excel formatting with well-organized city and category columns. We requested a slightly narrower regional list through the custom form and got a helpful sample the next day.",
    avatarTone: "teal",
    isVerifiedPurchase: false,
  },
  {
    id: "sample-rev-4",
    name: "Neha Malhotra",
    initials: "NM",
    role: "Co-founder",
    company: "Brickline Commercial",
    city: "Gurugram",
    industry: "Real Estate",
    rating: 5,
    date: "6 weeks ago",
    quote:
      "Transparent pricing and instant downloadable receipts make it easy to expense for our sales team. We picked up two city lists and booked 14 qualified discovery calls in week one.",
    avatarTone: "green",
    isVerifiedPurchase: false,
  },
  {
    id: "sample-rev-5",
    name: "Siddharth Verma",
    initials: "SV",
    role: "Operations Director",
    company: "SwiftRoute Freight",
    city: "Mumbai",
    industry: "Logistics",
    rating: 5,
    date: "2 months ago",
    quote:
      "Finally a database marketplace where you actually see the record count and columns upfront instead of guessing. The sample CSV matched the paid dataset structure 1-to-1.",
    avatarTone: "navy",
    isVerifiedPurchase: false,
  },
  {
    id: "sample-rev-6",
    name: "Dr. Kavita Iyer",
    initials: "KI",
    role: "Partnerships Lead",
    company: "MedBridge Diagnostics",
    city: "Chennai",
    industry: "Healthcare",
    rating: 5,
    date: "2 months ago",
    quote:
      "Super straightforward workflow — browse, inspect the sample, pay securely with Razorpay, and download. Our outreach campaigns launched the same afternoon.",
    avatarTone: "teal",
    isVerifiedPurchase: false,
  },
];

export function ReviewsSection() {
  const [buyerReviews, setBuyerReviews] = useState<PublicReview[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/reviews", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as { reviews?: PublicReview[] };
      })
      .then((data) => {
        if (active && Array.isArray(data?.reviews)) {
          setBuyerReviews(data.reviews);
        }
      })
      .catch(() => {
        // Keep sample reviews visible if the API cannot be reached.
      });
    return () => {
      active = false;
    };
  }, []);

  const displayedReviews: readonly PublicReview[] =
    buyerReviews.length > 0 ? [...buyerReviews, ...SAMPLE_REVIEWS] : SAMPLE_REVIEWS;

  const averageRating = (
    displayedReviews.reduce((sum, item) => sum + item.rating, 0) / displayedReviews.length
  ).toFixed(1);

  const summaryLabel =
    buyerReviews.length > 0
      ? `${buyerReviews.length} verified buyer ${buyerReviews.length === 1 ? "review" : "reviews"} · ${SAMPLE_REVIEWS.length} sample`
      : `${SAMPLE_REVIEWS.length} sample reviews`;

  return (
    <section className="lm-reviews-section" aria-labelledby="lm-reviews-title">
      <div className="lm-reviews-container">
        <div className="lm-reviews-heading">
          <span className="lm-kicker">CUSTOMER REVIEWS</span>
          <h2 id="lm-reviews-title">Trusted by growing sales teams</h2>
          <p>
            See how B2B founders, agencies, and revenue teams use LeadMarket databases to build
            pipeline faster.
          </p>

          <div className="lm-reviews-summary" aria-label={`Average rating ${averageRating} out of 5`}>
            <div className="lm-reviews-summary-stars" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} size={15} fill="currentColor" strokeWidth={1.6} />
              ))}
            </div>
            <strong>{averageRating} / 5</strong>
            <span className="lm-reviews-divider" aria-hidden="true" />
            <small>{summaryLabel}</small>
          </div>

          <div className="lm-reviews-cta-row">
            <Link href="/dashboard" className="lm-reviews-cta-link">
              Purchased a database? Share your review in Dashboard
              <ArrowRight size={14} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <div className="lm-reviews-grid">
          {displayedReviews.map((review) => (
            <article
              key={review.id}
              className={`lm-review-card${review.isVerifiedPurchase ? " is-verified-buyer" : ""}`}
            >
              <div className="lm-review-card-top">
                <div
                  className="lm-review-stars"
                  aria-label={`${review.rating} out of 5 stars`}
                >
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      size={14}
                      fill={i < review.rating ? "currentColor" : "none"}
                      className={i < review.rating ? "is-filled" : "is-empty"}
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <span
                  className={`lm-review-industry${review.isVerifiedPurchase ? " lm-review-verified-pill" : ""}`}
                >
                  {review.isVerifiedPurchase ? "Verified purchase" : review.industry}
                </span>
              </div>

              <div className="lm-review-quote-wrap">
                <Quote size={16} className="lm-review-quote-icon" aria-hidden="true" />
                <p className="lm-review-quote">{review.quote}</p>
              </div>

              <footer className="lm-review-footer">
                <div
                  className={`lm-review-avatar lm-review-avatar-${review.avatarTone}`}
                  aria-hidden="true"
                >
                  {review.initials}
                </div>
                <div className="lm-review-author">
                  <strong>
                    {review.name}
                    <BadgeCheck
                      size={14}
                      className="lm-review-verified"
                      aria-label={review.isVerifiedPurchase ? "Verified buyer" : "Sample profile"}
                    />
                  </strong>
                  <span>
                    {review.company ? `${review.role}, ${review.company}` : review.role}
                  </span>
                  <small>
                    {[review.city, review.productName, review.date].filter(Boolean).join(" · ")}
                  </small>
                </div>
              </footer>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
