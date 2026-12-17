"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CircleCheck, Database, LogOut, RefreshCw, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import Link from "next/link";

type PendingTopup = {
  id: string;
  userEmail: string;
  amountPaise: number;
  orderId: string;
  paymentId: string;
  createdAt: string;
  verifiedAt: string;
};

async function parseResponse<T>(response: Response) {
  const result = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(result.error || "The request could not be completed.");
  return result;
}

const formatMoney = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);

export function AdminWalletTopups({ onLogout }: { onLogout: () => Promise<void> }) {
  const [topups, setTopups] = useState<PendingTopup[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [databaseStatus, setDatabaseStatus] = useState("");
  const [databaseBusy, setDatabaseBusy] = useState(false);

  const request = useCallback(async <T,>(path: string, init?: RequestInit) => {
    const response = await fetch(path, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
    return parseResponse<T>(response);
  }, []);

  const loadTopups = useCallback(async () => {
    setLoading(true);
    setError("");
    setTopups(null);
    try {
      const result = await request<{ topups: PendingTopup[] }>("/api/admin/topups");
      setTopups(result.topups);
    } catch (reason) {
      setTopups(null);
      setError(reason instanceof Error ? reason.message : "Could not load wallet top-ups.");
    } finally {
      setLoading(false);
    }
  }, [request]);

  useEffect(() => {
    void loadTopups();
  }, [loadTopups]);

  const approve = async (topup: PendingTopup) => {
    setBusyId(topup.id);
    setError("");
    setMessage("");
    try {
      await request(`/api/admin/topups/${encodeURIComponent(topup.id)}`, { method: "POST" });
      setMessage(
        `Approved ${formatMoney(topup.amountPaise)} for ${topup.userEmail || "the customer"}.`,
      );
      await loadTopups();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Top-up approval failed.");
    } finally {
      setBusyId("");
    }
  };

  const testDatabase = async () => {
    setDatabaseBusy(true);
    setDatabaseStatus("");
    setError("");
    try {
      await request("/api/admin/database-health");
      setDatabaseStatus("MongoDB Atlas connection succeeded.");
    } catch (reason) {
      setDatabaseStatus("");
      setError(reason instanceof Error ? reason.message : "MongoDB connection test failed.");
    } finally {
      setDatabaseBusy(false);
    }
  };

  const logout = async () => {
    setError("");
    try {
      await onLogout();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not end the admin session.");
    }
  };

  return (
    <section className="lm-wallet-admin section-pad">
      <header className="lm-wallet-admin-header">
        <div>
          <span className="lm-kicker">ADMINISTRATOR WORKSPACE</span>
          <h1>Wallet top-up approvals</h1>
          <p>Approve only payments confirmed as captured by Razorpay test mode.</p>
        </div>
        <div className="lm-wallet-admin-actions">
          <Button variant="outline" onClick={() => void logout()}>
            <LogOut size={16} /> Sign out
          </Button>
          <Button variant="outline" onClick={() => void testDatabase()} disabled={databaseBusy}>
            <Database size={16} /> {databaseBusy ? "Testing…" : "Test MongoDB"}
          </Button>
          <Button variant="outline" onClick={() => void loadTopups()} disabled={loading}>
            <RefreshCw size={16} /> Refresh
          </Button>
        </div>
      </header>
      <div className="lm-wallet-admin-trust">
        <ShieldCheck size={18} />
        Approval creates the wallet credit and immutable ledger entry in one MongoDB transaction.
      </div>
      {databaseStatus && (
        <p className="lm-form-success" role="status">
          {databaseStatus}
        </p>
      )}
      {error && (
        <p className="lm-form-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="lm-form-success" role="status">
          {message}
        </p>
      )}
      {loading ? (
        <p className="lm-dashboard-muted" role="status">
          Loading pending top-ups…
        </p>
      ) : topups?.length ? (
        <div className="lm-wallet-admin-list">
          {topups.map((topup) => (
            <article className="lm-wallet-admin-card" key={topup.id}>
              <div>
                <span className="lm-kicker">VERIFIED PAYMENT · AWAITING APPROVAL</span>
                <h2>{formatMoney(topup.amountPaise)}</h2>
                <p>{topup.userEmail || "Customer email unavailable"}</p>
                <small>
                  Verified {new Date(topup.verifiedAt).toLocaleString("en-IN")} · Order{" "}
                  {topup.orderId}
                </small>
              </div>
              <Button
                className="lm-primary-button"
                onClick={() => void approve(topup)}
                disabled={busyId !== ""}
              >
                {busyId === topup.id ? (
                  "Approving…"
                ) : (
                  <>
                    <CircleCheck size={16} /> Approve top-up
                  </>
                )}
              </Button>
            </article>
          ))}
        </div>
      ) : topups ? (
        <div className="lm-dashboard-empty">
          <CircleCheck size={22} />
          <strong>No top-ups awaiting approval</strong>
          <span>Captured customer payments will appear here for review.</span>
        </div>
      ) : (
        <div className="lm-dashboard-empty">
          <Database size={22} />
          <strong>Top-up queue unavailable</strong>
          <span>Could not load approval records. Check the error above and retry.</span>
          <Button variant="outline" onClick={() => void loadTopups()}>
            Retry
          </Button>
        </div>
      )}
      <Link className="lm-text-link lm-wallet-admin-back" href="/admin">
        <ArrowLeft size={15} /> Back to admin workspace
      </Link>
    </section>
  );
}
