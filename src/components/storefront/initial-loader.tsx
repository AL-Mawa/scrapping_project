"use client";

import { useEffect, useState } from "react";
import { Database } from "lucide-react";

const STORAGE_KEY = "lm_intro_loader_seen";
const LOADER_DURATION_MS = 2000;
const FADE_DURATION_MS = 380;

export function InitialLoader() {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(STORAGE_KEY) === "1") return;
      window.sessionStorage.setItem(STORAGE_KEY, "1");
    } catch {
      // Proceed even if sessionStorage is unavailable
    }

    setVisible(true);
    const fadeTimer = window.setTimeout(() => {
      setFading(true);
    }, LOADER_DURATION_MS);
    const hideTimer = window.setTimeout(() => {
      setVisible(false);
    }, LOADER_DURATION_MS + FADE_DURATION_MS);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`lm-intro-loader${fading ? " is-fading" : ""}`}
      role="status"
      aria-live="polite"
      aria-label="Loading LeadMarket"
    >
      <div className="lm-intro-loader-inner">
        <div className="lm-intro-logo-wrap">
          <span className="lm-brand-mark lm-intro-logo-mark">
            <Database size={26} strokeWidth={2.4} />
          </span>
          <span className="lm-intro-pulse" aria-hidden="true" />
        </div>
        <strong className="lm-intro-brand-name">leadmarket</strong>
        <span className="lm-intro-tagline">BUSINESS DATA, BETTER DECISIONS</span>
        <div className="lm-intro-progress" aria-hidden="true">
          <span className="lm-intro-progress-bar" />
        </div>
      </div>
    </div>
  );
}
