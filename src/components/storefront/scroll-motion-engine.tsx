"use client";

import { useEffect } from "react";

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function ScrollMotionEngine({ pageKey }: { pageKey: string }) {
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const heroCopy = document.querySelector<HTMLElement>(".lm-hero-copy");
    const heroVisual = document.querySelector<HTMLElement>(".lm-hero-visual");
    const floatingNote = document.querySelector<HTMLElement>(".lm-floating-note");
    const industryChips = document.querySelector<HTMLElement>(".lm-industry-chips");
    const motionCards = Array.from(
      document.querySelectorAll<HTMLElement>(
        "main .lm-product-card, main .lm-category-card, main .lm-faq-item, main .lm-review-card, main .lm-card, main .lm-trust-card, main .lm-custom-dataset-card, main .lm-contact-glass-card",
      ),
    );
    const motionHeadings = Array.from(
      document.querySelectorAll<HTMLElement>(
        "main .lm-section-heading, main .lm-steps-heading, main .lm-reviews-heading, main .lm-faq-heading",
      ),
    );

    const isMobile = () => window.innerWidth <= 768;
    let rafId = 0;

    const update = () => {
      rafId = 0;
      const vh = window.innerHeight || 1;
      const scrollY = window.scrollY;
      const mobile = isMobile();

      // 1. Live depth parallax + subtle tilt on Hero
      const heroProgress = clamp(scrollY / Math.max(vh * 0.9, 1), 0, 1.2);
      if (heroCopy) {
        const y = heroProgress * (mobile ? -18 : -44);
        const s = 1 - heroProgress * 0.03;
        heroCopy.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
      }
      if (heroVisual) {
        const y = heroProgress * (mobile ? -20 : -68);
        const r = mobile ? 0 : heroProgress * 2.2 - 0.6;
        const rx = mobile ? 0 : heroProgress * 5;
        const s = 1 - heroProgress * 0.04;
        heroVisual.style.transform = `perspective(1200px) translate3d(0, ${y.toFixed(1)}px, 0) rotate(${r.toFixed(2)}deg) rotateX(${rx.toFixed(2)}deg) scale(${s.toFixed(3)})`;
      }
      if (floatingNote && !mobile) {
        const y = heroProgress * -52;
        const x = heroProgress * 16;
        floatingNote.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      }

      // 2. Subtle horizontal scroll glide on Industry chips strip
      if (industryChips) {
        const rect = industryChips.getBoundingClientRect();
        const centerDist = (rect.top + rect.height / 2 - vh / 2) / vh;
        const shift = clamp(centerDist * (mobile ? -14 : -38), -40, 40);
        industryChips.style.transform = `translate3d(${shift.toFixed(1)}px, 0, 0)`;
      }

      // 3. Continuous scroll-linked glide, scale & 3D tilt on cards
      for (const card of motionCards) {
        const rect = card.getBoundingClientRect();
        // Progress: -1 below viewport, 0 centered, +1 above viewport
        const raw = (vh * 0.55 - (rect.top + rect.height * 0.35)) / (vh * 0.85);
        const p = clamp(raw, -1.2, 1.2);
        const dist = Math.abs(p);

        // Smooth glide into place approaching center, gentle lift leaving top
        const y = p < 0 ? -p * (mobile ? 20 : 34) : -p * (mobile ? 8 : 14);
        const scale = 1 - Math.min(dist, 1) * (mobile ? 0.025 : 0.045);
        const rx = mobile ? 0 : p < 0 ? -p * 4.5 : -p * 2;
        const op = p < -0.75 ? clamp(1 - (-p - 0.75) * 1.4, 0.35, 1) : 1;

        card.style.transform = `perspective(1000px) translate3d(0, ${y.toFixed(1)}px, 0) rotateX(${rx.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        card.style.opacity = op.toFixed(2);
      }

      // 4. Gentle scroll glide on section headings
      for (const heading of motionHeadings) {
        const rect = heading.getBoundingClientRect();
        const raw = (vh * 0.6 - (rect.top + rect.height * 0.5)) / (vh * 0.9);
        const p = clamp(raw, -1, 1);
        const y = p < 0 ? -p * (mobile ? 14 : 24) : -p * (mobile ? 5 : 10);
        heading.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
      }
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      for (const el of [heroCopy, heroVisual, floatingNote, industryChips, ...motionCards, ...motionHeadings]) {
        if (el) {
          el.style.transform = "";
          el.style.opacity = "";
        }
      }
    };
  }, [pageKey]);

  return null;
}
