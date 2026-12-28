"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

const FAQ_ITEMS = [
  {
    question: "What columns are included in every database file?",
    answer:
      "Each listing clearly displays its available fields. Most B2B datasets include company name, contact or decision-maker role, business email, phone number, city/state coverage, and category details formatted for Excel, Google Sheets, and CRMs.",
  },
  {
    question: "How quickly do I get access after paying?",
    answer:
      "Immediately. Once your Razorpay payment (UPI, Card, or Netbanking) is verified—or when you pay from an approved wallet balance—the full .csv or .xlsx database unlocks straight inside your Buyer Dashboard.",
  },
  {
    question: "Can I preview a database before buying?",
    answer:
      "Yes. Open any database listing to inspect a live sample preview table (with contact details masked for privacy). Signed-in users can also download the sample CSV file before purchasing.",
  },
  {
    question: "Can I request a custom city, industry, or lead count?",
    answer:
      "Absolutely. Use the 'Request custom list' form on the home page or the 'Get free sample' modal to tell us your target industry, region, and desired lead count. Our team will prepare a tailored sample for you.",
  },
  {
    question: "How do I get a payment receipt or invoice?",
    answer:
      "Every completed order appears in your Buyer Dashboard with a one-click Receipt button containing the order reference, payment ID, amount paid in INR, date, and database details ready to print or save as PDF.",
  },
  {
    question: "Which CRM and outreach tools support these files?",
    answer:
      "All downloads are delivered as clean UTF-8 CSV or Excel (.xlsx) files that import smoothly into HubSpot, Salesforce, Pipedrive, Zoho CRM, Google Sheets, and standard email/outreach platforms.",
  },
] as const;

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="lm-faq-section" aria-label="Frequently asked questions">
      <div className="lm-faq-container">
        <div className="lm-faq-heading">
          <span className="lm-kicker">COMMON QUESTIONS</span>
          <h2>Frequently asked questions</h2>
          <p>Quick answers about data quality, previews, payments, and instant downloads.</p>
        </div>

        <div className="lm-faq-list">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <article key={item.question} className={`lm-faq-item${isOpen ? " is-open" : ""}`}>
                <button
                  type="button"
                  className="lm-faq-question"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                >
                  <span>{item.question}</span>
                  <ChevronDown size={18} className="lm-faq-chevron" aria-hidden="true" />
                </button>
                {isOpen && (
                  <div className="lm-faq-answer">
                    <p>{item.answer}</p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
