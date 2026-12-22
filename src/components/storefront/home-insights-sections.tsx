"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { BadgeCheck, CheckCircle2, Layers, Quote, RefreshCw, Workflow } from "lucide-react";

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

  const handleRequestSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!industry.trim() || !email.trim()) return;
    setSubmitted(true);
    toast.success(`Custom list request received for ${industry.trim()}`);
  };

  return (
    <>
      <section className="lm-section" aria-label="Data quality and capabilities">
        <div style={{ width: "min(1200px, calc(100% - 64px))", marginInline: "auto", paddingBlock: "64px" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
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
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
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
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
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
            style={{
              padding: "32px",
              borderRadius: "16px",
              border: "1px solid oklch(0.90 0.03 149)",
              background: "oklch(0.985 0.012 149)",
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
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
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  padding: "20px",
                  borderRadius: "12px",
                  background: "var(--lm-white)",
                  border: "1px solid oklch(0.88 0.04 149)",
                  color: "var(--lm-navy)",
                  fontSize: "14px",
                  fontWeight: 500,
                }}
              >
                <CheckCircle2 size={20} style={{ color: "var(--lm-green)", flexShrink: 0 }} />
                <span>
                  Request received for <strong>{industry}</strong>. We&apos;ll send a custom sample to{" "}
                  <strong>{email}</strong>.
                </span>
              </div>
            ) : (
              <form
                onSubmit={handleRequestSubmit}
                style={{
                  padding: "22px",
                  borderRadius: "12px",
                  background: "var(--lm-white)",
                  border: "1px solid oklch(0.92 0.01 255)",
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: "12px",
                }}
              >
                <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12px", fontWeight: 600, color: "var(--lm-navy)" }}>
                  Target industry
                  <input
                    type="text"
                    required
                    placeholder="e.g. SaaS, Healthcare"
                    value={industry}
                    onChange={(e) => setIndustry(e.target.value)}
                    style={{
                      height: "40px",
                      padding: "0 12px",
                      borderRadius: "8px",
                      border: "1px solid oklch(0.88 0.01 255)",
                      fontSize: "13.5px",
                      fontWeight: 400,
                    }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12px", fontWeight: 600, color: "var(--lm-navy)" }}>
                  City / Country
                  <input
                    type="text"
                    placeholder="e.g. Bengaluru, India"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    style={{
                      height: "40px",
                      padding: "0 12px",
                      borderRadius: "8px",
                      border: "1px solid oklch(0.88 0.01 255)",
                      fontSize: "13.5px",
                      fontWeight: 400,
                    }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12px", fontWeight: 600, color: "var(--lm-navy)" }}>
                  Desired lead count
                  <input
                    type="text"
                    placeholder="e.g. 10,000"
                    value={leadCount}
                    onChange={(e) => setLeadCount(e.target.value)}
                    style={{
                      height: "40px",
                      padding: "0 12px",
                      borderRadius: "8px",
                      border: "1px solid oklch(0.88 0.01 255)",
                      fontSize: "13.5px",
                      fontWeight: 400,
                    }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "5px", fontSize: "12px", fontWeight: 600, color: "var(--lm-navy)" }}>
                  Work email
                  <input
                    type="email"
                    required
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    style={{
                      height: "40px",
                      padding: "0 12px",
                      borderRadius: "8px",
                      border: "1px solid oklch(0.88 0.01 255)",
                      fontSize: "13.5px",
                      fontWeight: 400,
                    }}
                  />
                </label>
                <button
                  type="submit"
                  className="lm-primary-button"
                  style={{
                    gridColumn: "1 / -1",
                    height: "42px",
                    marginTop: "4px",
                    padding: "0 18px",
                    borderRadius: "8px",
                    border: "none",
                    cursor: "pointer",
                    fontSize: "14px",
                    fontWeight: 600,
                    color: "var(--lm-white)",
                  }}
                >
                  Request custom list
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
