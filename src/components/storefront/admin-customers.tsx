"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, LoaderCircle, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type AdminCustomerRecord = {
  id: string;
  email: string;
  fullName: string;
  companyName: string;
  emailVerified: boolean;
  walletBalancePaise: number;
  purchaseCount: number;
  createdAt: string | null;
};

function moneyPaise(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

function escapeCsvCell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AdminCustomers({ onCountChange }: { onCountChange?: (count: number) => void }) {
  const [customers, setCustomers] = useState<AdminCustomerRecord[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const onCountChangeRef = useRef(onCountChange);

  useEffect(() => {
    onCountChangeRef.current = onCountChange;
  }, [onCountChange]);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/customers", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = (await response.json()) as {
        customers?: AdminCustomerRecord[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error || "Could not load customers.");
      }
      const list = result.customers ?? [];
      setCustomers(list);
      onCountChangeRef.current?.(list.length);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load customers.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.email.toLowerCase().includes(q) ||
        c.fullName.toLowerCase().includes(q) ||
        c.companyName.toLowerCase().includes(q),
    );
  }, [customers, search]);

  const exportCsv = () => {
    const header = ["Name", "Email", "Company", "Verified", "Wallet (INR)", "Purchases", "Joined"];
    const lines = [
      header.map(escapeCsvCell).join(","),
      ...filtered.map((c) =>
        [
          c.fullName,
          c.email,
          c.companyName,
          c.emailVerified ? "Yes" : "No",
          (c.walletBalancePaise / 100).toFixed(2),
          String(c.purchaseCount),
          c.createdAt ?? "",
        ]
          .map(escapeCsvCell)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `customers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="lm-admin-section">
      <div className="lm-admin-overview-head">
        <div>
          <h3>Customers ({customers.length})</h3>
          <p>Registered buyer accounts stored in MongoDB with wallet balance and purchase totals.</p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadCustomers()}
            disabled={loading}
          >
            {loading ? <LoaderCircle className="lm-spinner" size={14} /> : <RefreshCw size={14} />}
            Refresh
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={filtered.length === 0}
          >
            <Download size={14} />
            Export CSV
          </Button>
        </div>
      </div>

      <div className="lm-admin-product-filters">
        <label className="lm-admin-search">
          <Search size={16} />
          <span className="sr-only">Search customers</span>
          <Input
            value={search}
            placeholder="Search by name, email, or company"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </div>

      {error && (
        <p className="lm-form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="lm-empty-orders">Loading customers…</p>
      ) : filtered.length === 0 ? (
        <p className="lm-empty-orders">
          {customers.length ? "No customers match your search." : "No registered customers yet."}
        </p>
      ) : (
        <div className="lm-admin-table-wrap">
          <table className="lm-admin-table">
            <thead>
              <tr>
                <th>Customer</th>
                <th>Company</th>
                <th>Status</th>
                <th>Wallet</th>
                <th>Purchases</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((customer) => (
                <tr key={customer.id}>
                  <td>
                    <strong>{customer.fullName || "Unnamed buyer"}</strong>
                    <div className="lm-muted" style={{ fontSize: "12px" }}>
                      {customer.email}
                    </div>
                  </td>
                  <td>{customer.companyName || "—"}</td>
                  <td>
                    <span
                      className={`lm-order-status ${
                        customer.emailVerified ? "lm-status-paid" : "lm-status-demo"
                      }`}
                    >
                      {customer.emailVerified ? "Verified" : "Unverified"}
                    </span>
                  </td>
                  <td>{moneyPaise(customer.walletBalancePaise)}</td>
                  <td>{customer.purchaseCount}</td>
                  <td>
                    {customer.createdAt
                      ? new Date(customer.createdAt).toLocaleDateString("en-IN")
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
