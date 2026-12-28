"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="lm-app lm-error-page">
      <div className="lm-error-card">
        <span className="lm-error-icon">
          <AlertTriangle size={28} />
        </span>
        <span className="lm-kicker">SOMETHING WENT WRONG</span>
        <h1>We hit an unexpected issue</h1>
        <p>Please try again, or return to the homepage to continue browsing databases.</p>
        <div className="lm-error-actions">
          <button type="button" className="lm-primary-button" onClick={() => reset()}>
            <RotateCcw size={16} /> Try again
          </button>
          <Link href="/" className="lm-text-link">
            Back to homepage
          </Link>
        </div>
      </div>
    </div>
  );
}
