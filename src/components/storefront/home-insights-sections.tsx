"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { toast } from "sonner";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Database,
  Layers,
  Quote,
  RefreshCw,
  Search,
  Workflow,
} from "lucide-react";
import type { CatalogProduct } from "@/lib/catalog-types";

const CAPABILITIES = [
  {
    icon: BadgeCheck,
    title: "Verified Accuracy & Hygiene",
    description:
      "Deduplicated, bounce-checked records with up-to-date job titles, corporate emails, and direct phone numbers.",
  },
  {
    icon: Layers,
    title: "Deep Firmographic Fields",
    description:
      "Every file includes company name, decision-maker role, city, website, phone, and verified business email.",
  },
  {
    icon: Workflow,
    title: "CRM & GTM Ready",
    description:
      "Formatted for instant import into Salesforce, HubSpot, Pipedrive, Excel, Google Sheets, and outbound tools.",
  },
  {
    icon: RefreshCw,
    title: "Custom & Enterprise Lists",
    description:
      "Need a specific industry, region, or ABM target account list? Request a tailored dataset built to your criteria.",
  },
];

const TRUST_METRICS = [
  { label: "Verified business emails", value: "98%+" },
  { label: "Delivery formats", value: "CSV & .xlsx" },
  { label: "Deduplicated records", value: "100%" },
  { label: "Access after checkout", value: "Instant" },
];

const TESTIMONIALS = [
  {
    quote:
      "We imported the SaaS decision-makers list straight into HubSpot and booked 18 qualified demos in the first two weeks.",
    author: "Rohan Mehta",
    role: "Head of Growth, CloudScale India",
  },
  {
    quote:
      "Having clean, deduplicated phone and email columns saved our SDR team hours of manual research every week.",
    author: "Priya Nair",
    role: "Sales Operations Lead, FinBridge",
  },
  {
    quote:
      "Sample previews made it easy to verify data quality before buying. Instant CSV download worked seamlessly.",
    author: "Arjun Kapoor",
    role: "Founder, OutboundCraft Agency",
  },
];

export function HomeInsightsSections() {
  const [industry, setIndustry] = useState("");
  const [location, setLocation] = useState("");
  const [leadCount, setLeadCount] = useState("");
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/catalog", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { products?: CatalogProduct[] } | null) => {
        if (active && Array.isArray(data?.products)) {
          setCatalogProducts(data.products);
        }
      })
      .catch(() => {
        // Keep form working even if live catalog preview fails
      })
      .finally(() => {
        if (active) setCatalogLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  const hasSearchQuery = Boolean(industry.trim() || location.trim() || leadCount.trim());

  const matchingProducts = useMemo(() => {
    if (!hasSearchQuery || catalogProducts.length === 0) return [];
    const industryTerms = industry
      .toLowerCase()
      .split(/[\s,;/]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    const locationTerms = location
      .toLowerCase()
      .split(/[\s,;/]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    const minLeadsRaw = Number(leadCount.replace(/[^\d]/g, ""));
    const minLeads = Number.isFinite(minLeadsRaw) && minLeadsRaw > 0 ? minLeadsRaw : 0;

    return catalogProducts
      .filter((product) => {
        const text = [
          product.name,
          product.description,
          product.category?.name ?? "",
          product.location_coverage,
        ]
          .join(" ")
          .toLowerCase();
        const locationText = [product.location_coverage, product.name, product.description]
          .join(" ")
          .toLowerCase();

        const industryOk =
          industryTerms.length === 0 || industryTerms.some((term) => text.includes(term));
        const locationOk =
          locationTerms.length === 0 ||
          locationTerms.some((term) => locationText.includes(term));
        const countOk = minLeads === 0 || product.lead_count >= minLeads;

        return industryOk && locationOk && countOk;
      })
      .slice(0, 3);
  }, [catalogProducts, hasSearchQuery, industry, leadCount, location]);

  const handleRequestSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const cleanIndustry = industry.trim();
    const cleanEmail = email.trim();
    if (cleanIndustry.length < 2) {
      setFormError("Enter at least 2 characters for target industry.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setFormError("Enter a valid work email address.");
      return;
    }

    setFormError("");
    setBusy(true);
    try {
      const details = [
        cleanIndustry,
        location.trim() ? `(${location.trim()})` : "",
        leadCount.trim() ? `— ${leadCount.trim()} leads` : "",
      ]
        .filter(Boolean)
        .join(" ")
        .slice(0, 160);

      const response = await fetch("/api/sample-requests", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `Custom List (${cleanEmail.split("@")[0] || "Lead"})`.slice(0, 120),
          email: cleanEmail,
          mobile: "",
          requiredDatabase: details,
          source: "home_custom_form",
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Could not submit your request. Please try again.");
      }
      setSubmitted(true);
      toast.success(`Custom list request saved for ${cleanIndustry}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not submit request.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="lm-section" aria-label="Data quality and capabilities">
        <div className="lm-insights-container">
          <div
            className="lm-insights-hero-grid"
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
              gap: "48px",
              alignItems: "start",
              marginBottom: "48px",
            }}
          >
            <div>
              <div className="lm-section-heading" style={{ marginBottom: "28px" }}>
                <div>
                  <span className="lm-kicker">DATA QUALITY &amp; ENRICHMENT</span>
                  <h2>Built for clean CRM &amp; outbound workflows.</h2>
                  <p>
                    Structured, deduplicated business data ready for your sales, marketing, and RevOps teams.
                  </p>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: "20px",
                  paddingTop: "24px",
                  borderTop: "1px solid oklch(0.92 0.01 255)",
                }}
              >
                {TRUST_METRICS.map((metric) => (
                  <div key={metric.label} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                    <strong style={{ fontSize: "26px", color: "var(--lm-navy)", letterSpacing: "-0.5px" }}>
                      {metric.value}
                    </strong>
                    <span style={{ fontSize: "13px", color: "var(--lm-muted)" }}>{metric.label}</span>
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                gap: "16px",
              }}
            >
              {CAPABILITIES.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.title}
                    className="lm-card"
                    style={{
                      padding: "20px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "10px",
                      borderRadius: "14px",
                      background: "oklch(0.985 0.004 255)",
                      border: "1px solid oklch(0.94 0.01 255)",
                    }}
                  >
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: "10px",
                        display: "grid",
                        placeItems: "center",
                        background: "oklch(0.95 0.04 149)",
                        color: "var(--lm-green)",
                      }}
                    >
                      <Icon size={18} />
                    </div>
                    <h3 style={{ fontSize: "15.5px", fontWeight: 600, margin: 0, color: "var(--lm-navy)" }}>
                      {item.title}
                    </h3>
                    <p style={{ fontSize: "13px", lineHeight: 1.55, color: "var(--lm-muted)", margin: 0 }}>
                      {item.description}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
              gap: "18px",
              marginBottom: "24px",
            }}
          >
            {TESTIMONIALS.map((item) => (
              <blockquote
                key={item.author}
                className="lm-card"
                style={{
                  margin: 0,
                  padding: "22px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "14px",
                  border: "1px solid oklch(0.93 0.01 255)",
                  borderLeft: "3px solid var(--lm-green)",
                  borderRadius: "12px",
                  background: "oklch(0.99 0.003 255)",
                }}
              >
                <Quote size={18} style={{ color: "var(--lm-green)", opacity: 0.7 }} />
                <p style={{ fontSize: "14px", lineHeight: 1.6, color: "var(--lm-navy)", margin: 0 }}>
                  &ldquo;{item.quote}&rdquo;
                </p>
                <footer style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                  <strong style={{ fontSize: "13.5px", color: "var(--lm-navy)" }}>{item.author}</strong>
                  <span style={{ fontSize: "12.5px", color: "var(--lm-muted)" }}>{item.role}</span>
                </footer>
              </blockquote>
            ))}
          </div>

          <div
            className="lm-custom-dataset-card"
            style={{
              padding: "32px",
              borderRadius: "16px",
              border: "1px solid oklch(0.90 0.03 149)",
              background: "oklch(0.985 0.012 149)",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
              gap: "28px",
              alignItems: "center",
            }}
          >
            <div>
              <span className="lm-kicker">CUSTOM DATASET</span>
              <h3 style={{ fontSize: "22px", fontWeight: 700, margin: "6px 0 8px", color: "var(--lm-navy)" }}>
                Need a custom industry or location list?
              </h3>
              <p style={{ fontSize: "14px", lineHeight: 1.6, color: "var(--lm-muted)", margin: "0 0 16px" }}>
                Tell us your target market and we&apos;ll prepare a tailored sample for your team.
              </p>
              <ul
                style={{
                  listStyle: "none",
                  padding: 0,
                  margin: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  fontSize: "13.5px",
                  color: "var(--lm-navy)",
                }}
              >
                <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={15} style={{ color: "var(--lm-green)", flexShrink: 0 }} />
                  <span>Tailored industry, role &amp; city filters</span>
                </li>
                <li style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <CheckCircle2 size={15} style={{ color: "var(--lm-green)", flexShrink: 0 }} />
                  <span>Sample CSV preview before purchase</span>
                </li>
              </ul>
            </div>

            {submitted ? (
              <div className="lm-custom-success-card" role="status">
                <CheckCircle2 size={22} style={{ color: "var(--lm-green)", flexShrink: 0 }} />
                <div>
                  <strong>Request saved!</strong>
                  <p>
                    We&apos;ve saved your custom list request for <strong>{industry}</strong>
                    {location.trim() ? ` (${location.trim()})` : ""}. Our team will send a sample
                    to <strong>{email}</strong>.
                  </p>
                  <button
                    type="button"
                    className="lm-custom-reset-link"
                    onClick={() => {
                      setSubmitted(false);
                      setIndustry("");
                      setLocation("");
                      setLeadCount("");
                      setFormError("");
                    }}
                  >
                    Submit another request
                  </button>
                </div>
              </div>
            ) : (
              <form className="lm-custom-dataset-form" onSubmit={handleRequestSubmit}>
                <label>
                  Target industry
                  <input
                    type="text"
                    required
                    placeholder="e.g. SaaS, Healthcare"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                  />
                </label>
                <label>
                  City / Country
                  <input
                    type="text"
                    placeholder="e.g. Bengaluru, India"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </label>
                <label>
                  Desired lead count
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 10,000"
                    value={leadCount}
                    onChange={(e) => setLeadCount(e.target.value)}
                  />
                </label>
                <label>
                  Work email
                  <input
                    type="email"
                    required
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>

                {hasSearchQuery && catalogLoaded && (
                  <div className="lm-custom-matches" aria-live="polite">
                    {matchingProducts.length > 0 ? (
                      <>
                        <span className="lm-custom-matches-label">
                          <Database size={13} />
                          {matchingProducts.length} matching{" "}
                          {matchingProducts.length === 1 ? "database" : "databases"} ready now
                        </span>
                        <div className="lm-custom-matches-list">
                          {matchingProducts.map((product) => (
                            <Link
                              key={product.id}
                              href={`/catalog/${encodeURIComponent(product.slug)}`}
                              className="lm-custom-match-item"
                            >
                              <span>
                                <strong>{product.name}</strong>
                                <small>
                                  {product.lead_count.toLocaleString("en-IN")} records ·{" "}
                                  {product.location_coverage}
                                </small>
                              </span>
                              <span className="lm-custom-match-price">
                                ₹{product.selling_price.toLocaleString("en-IN")}
                                <ArrowRight size={13} />
                              </span>
                            </Link>
                          ))}
                        </div>
                      </>
                    ) : (
                      <span className="lm-custom-matches-empty">
                        <Search size={13} /> No instant catalog match yet — submit below for a
                        custom list.
                      </span>
                    )}
                  </div>
                )}

                {formError && (
                  <p className="lm-form-error" role="alert" style={{ gridColumn: "1 / -1", margin: 0 }}>
                    {formError}
                  </p>
                )}
                <button
                  type="submit"
                  className="lm-primary-button"
                  disabled={busy}
                  style={{
                    gridColumn: "1 / -1",
                    height: "42px",
                    marginTop: "4px",
                    padding: "0 18px",
                    borderRadius: "8px",
                    border: "none",
                    cursor: busy ? "wait" : "pointer",
                    fontSize: "14px",
                    fontWeight: 600,
                    color: "var(--lm-white)",
                  }}
                >
                  {busy ? "Saving request…" : "Request custom list"}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
