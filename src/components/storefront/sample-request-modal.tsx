"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Check, CheckCircle2, ChevronDown, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { DEFAULT_DATABASE_OPTIONS } from "@/lib/sample-requests";

const BENEFITS = [
  "Free sample database on request",
  "Company, role, email & phone fields in one file",
  "Filter by state, city and industry",
  "Delivered as Excel / CSV",
];

export function SampleRequestModal({
  open,
  onClose,
  categories = [],
  defaultDatabase,
  defaultEmail,
  defaultName,
  source = "modal",
}: {
  open: boolean;
  onClose: () => void;
  categories?: string[] | undefined;
  defaultDatabase?: string | undefined;
  defaultEmail?: string | undefined;
  defaultName?: string | undefined;
  source?: "modal" | "home_custom_form" | "catalog" | undefined;
}) {
  const databaseOptions = useMemo(() => {
    const merged = new Set<string>();
    for (const item of DEFAULT_DATABASE_OPTIONS) merged.add(item);
    for (const cat of categories) {
      const cleaned = cat.trim();
      if (cleaned) merged.add(cleaned);
    }
    if (defaultDatabase?.trim()) merged.add(defaultDatabase.trim());
    return Array.from(merged);
  }, [categories, defaultDatabase]);

  const [name, setName] = useState(defaultName ?? "");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState(defaultEmail ?? "");
  const [requiredDatabase, setRequiredDatabase] = useState<string>(
    defaultDatabase?.trim() || DEFAULT_DATABASE_OPTIONS[0],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (open) {
      setError("");
      setSubmitted(false);
      if (defaultEmail && !email) setEmail(defaultEmail);
      if (defaultName && !name) setName(defaultName);
      if (defaultDatabase?.trim()) setRequiredDatabase(defaultDatabase.trim());
    }
  }, [open, defaultDatabase, defaultEmail, defaultName, email, name]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    setError("");

    const trimmedName = name.trim();
    const trimmedMobile = mobile.trim();
    const trimmedEmail = email.trim();
    const trimmedDatabase = requiredDatabase.trim();

    if (trimmedName.length < 2) {
      setError("Enter your full name.");
      return;
    }
    const digits = trimmedMobile.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15 || !/^[+\d\s()-]+$/.test(trimmedMobile)) {
      setError("Enter a valid mobile number.");
      return;
    }
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError("Enter a valid email address.");
      return;
    }
    if (!trimmedDatabase) {
      setError("Select a required database.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/sample-requests", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          mobile: trimmedMobile,
          email: trimmedEmail,
          requiredDatabase: trimmedDatabase,
          source,
        }),
      });
      const result = (await response.json()) as { ok?: boolean; message?: string; error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Could not submit your request. Please try again.");
      }

      setSubmitted(true);
      toast.success("Free sample request received!");
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not submit your request. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="lm-sample-modal">
        <div className="lm-sample-modal-grid">
          <div className="lm-sample-modal-brand">
            <span className="lm-sample-modal-kicker">LEADMARKET</span>
            <h2>Verified B2B company data, ready to use</h2>
            <ul className="lm-sample-modal-benefits">
              {BENEFITS.map((benefit) => (
                <li key={benefit}>
                  <span className="lm-sample-check" aria-hidden="true">
                    <Check size={13} strokeWidth={2.75} />
                  </span>
                  <span>{benefit}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="lm-sample-modal-form-wrap">
            {submitted ? (
              <div className="lm-sample-modal-success" role="status">
                <div className="lm-sample-success-icon">
                  <CheckCircle2 size={32} />
                </div>
                <DialogHeader className="lm-sample-header">
                  <DialogTitle>Request received!</DialogTitle>
                  <DialogDescription>
                    We&apos;ve saved your request for <strong>{requiredDatabase}</strong>. Our team
                    will send the Excel / CSV sample to <strong>{email}</strong> shortly.
                  </DialogDescription>
                </DialogHeader>
                <div className="lm-sample-success-actions">
                  <Button className="lm-primary-button lm-sample-submit" type="button" onClick={onClose}>
                    Done
                  </Button>
                  <button
                    type="button"
                    className="lm-sample-another-link"
                    onClick={() => {
                      setSubmitted(false);
                      setMobile("");
                      setError("");
                    }}
                  >
                    Request another database
                  </button>
                </div>
              </div>
            ) : (
              <>
                <DialogHeader className="lm-sample-header">
                  <DialogTitle>Get Free Sample Database</DialogTitle>
                  <DialogDescription>Fields marked * are required</DialogDescription>
                </DialogHeader>

                <form className="lm-sample-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
                  <label className="lm-sample-field">
                    <span>
                      Name <em aria-hidden="true">*</em>
                    </span>
                    <Input
                      name="name"
                      autoComplete="name"
                      placeholder="Your full name"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                    />
                  </label>

                  <label className="lm-sample-field">
                    <span>
                      Mobile Number <em aria-hidden="true">*</em>
                    </span>
                    <Input
                      name="mobile"
                      type="tel"
                      autoComplete="tel"
                      placeholder="+91 98765 43210"
                      required
                      maxLength={24}
                      value={mobile}
                      onChange={(event) => setMobile(event.target.value)}
                    />
                  </label>

                  <label className="lm-sample-field">
                    <span>
                      Email <em aria-hidden="true">*</em>
                    </span>
                    <Input
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                      required
                      maxLength={254}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </label>

                  <label className="lm-sample-field">
                    <span>
                      Required Database <em aria-hidden="true">*</em>
                    </span>
                    <div className="lm-sample-select-wrap">
                      <select
                        name="requiredDatabase"
                        required
                        value={requiredDatabase}
                        onChange={(event) => setRequiredDatabase(event.target.value)}
                      >
                        {databaseOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                      <ChevronDown size={16} aria-hidden="true" />
                    </div>
                  </label>

                  {error && (
                    <p className="lm-form-error" role="alert">
                      {error}
                    </p>
                  )}

                  <Button className="lm-primary-button lm-sample-submit" type="submit" disabled={busy}>
                    {busy ? <LoaderCircle className="lm-spinner" size={16} /> : null}
                    {busy ? "Submitting…" : "Submit"}
                  </Button>
                </form>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
