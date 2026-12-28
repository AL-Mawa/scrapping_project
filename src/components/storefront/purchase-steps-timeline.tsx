"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, CreditCard, Database, Download, UserPlus } from "lucide-react";

const STEPS = [
  {
    number: "01",
    title: "Choose database",
    description:
      "Filter curated business databases by industry, city, and price. Preview masked sample rows upfront.",
    icon: Database,
    href: "/catalog",
    cta: "Browse catalog",
  },
  {
    number: "02",
    title: "Register to buy",
    description:
      "Create your free account in seconds so your orders, invoices, and downloads stay protected.",
    icon: UserPlus,
  },
  {
    number: "03",
    title: "Complete purchase",
    description:
      "Pay the exact listing price directly with Razorpay or use your approved wallet balance.",
    icon: CreditCard,
  },
  {
    number: "04",
    title: "Download instantly",
    description:
      "Access your full .csv or .xlsx database immediately inside your Buyer Dashboard.",
    icon: Download,
    href: "/dashboard",
    cta: "Go to dashboard",
  },
] as const;

export function PurchaseStepsTimeline() {
  const sectionRef = useRef<HTMLElement>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setActive(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setActive(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section
      ref={sectionRef}
      className={`lm-steps-section${active ? " is-animated" : ""}`}
      aria-label="How LeadMarket works"
    >
      <div className="lm-steps-container">
        <div className="lm-steps-heading">
          <span className="lm-kicker">HOW IT WORKS</span>
          <h2>From discovery to download in 4 simple steps.</h2>
          <p>A fast, transparent path from choosing your target market to launching outreach.</p>
        </div>

        <div className="lm-steps-graph-wrap">
          {/* Desktop horizontal SVG line-graph track */}
          <svg
            className="lm-steps-line-svg"
            viewBox="0 0 1000 120"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="lmStepsGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="oklch(0.47 0.14 148)" />
                <stop offset="55%" stopColor="oklch(0.59 0.16 148)" />
                <stop offset="100%" stopColor="oklch(0.66 0.17 152)" />
              </linearGradient>
            </defs>
            {/* Static dashed base curve */}
            <path
              className="lm-steps-path-bg"
              d="M 125 60 C 215 60, 285 24, 375 24 C 465 24, 535 96, 625 96 C 715 96, 785 40, 875 40"
              fill="none"
            />
            {/* Animated progress curve */}
            <path
              className="lm-steps-path-progress"
              d="M 125 60 C 215 60, 285 24, 375 24 C 465 24, 535 96, 625 96 C 715 96, 785 40, 875 40"
              fill="none"
              stroke="url(#lmStepsGrad)"
            />
            {/* Subtle line-graph area fill */}
            <path
              className="lm-steps-area"
              d="M 125 60 C 215 60, 285 24, 375 24 C 465 24, 535 96, 625 96 C 715 96, 785 40, 875 40 L 875 120 L 125 120 Z"
            />
          </svg>

          <ol className="lm-steps-grid">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.number}
                  className={`lm-step-item lm-step-${index + 1}`}
                  style={{ "--lm-step-delay": `${0.12 + index * 0.36}s` } as React.CSSProperties}
                >
                  <div className="lm-step-node-wrap">
                    <span className="lm-step-node">
                      <Icon size={20} strokeWidth={2.2} />
                    </span>
                    <span className="lm-step-number">STEP {step.number}</span>
                  </div>
                  <div className="lm-step-card">
                    <h3>{step.title}</h3>
                    <p>{step.description}</p>
                    {"href" in step && (
                      <Link href={step.href} className="lm-step-link">
                        {step.cta} <ArrowRight size={13} />
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
