"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SAMPLE_REQUEST_STATUSES,
  type SampleRequestRecord,
  type SampleRequestStatus,
} from "@/lib/sample-requests";

const STATUS_LABELS: Record<SampleRequestStatus, string> = {
  new: "New",
  contacted: "Contacted",
  sent: "Sample sent",
  closed: "Closed",
};

function escapeCsvCell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function AdminSampleRequests() {
  const [requests, setRequests] = useState<SampleRequestRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/sample-requests", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = (await response.json()) as {
        requests?: SampleRequestRecord[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error || "Could not load sample requests.");
      }
      setRequests(result.requests ?? []);
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : "Could not load sample requests.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRequests();
  }, [loadRequests]);

  const updateStatus = async (id: string, status: SampleRequestStatus) => {
    setBusyId(id);
    setError("");
    try {
      const response = await fetch(`/api/admin/sample-requests/${encodeURIComponent(id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = (await response.json()) as {
        request?: SampleRequestRecord;
        error?: string;
      };
      if (!response.ok || !result.request) {
        throw new Error(result.error || "Could not update request status.");
      }
      setRequests((prev) => prev.map((row) => (row.id === id ? result.request! : row)));
    } catch (updateError) {
      setError(
        updateError instanceof Error ? updateError.message : "Could not update request status.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const deleteRequest = async (id: string) => {
    setBusyId(id);
    setError("");
    try {
      const response = await fetch(`/api/admin/sample-requests/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Could not delete sample request.");
      }
      setRequests((prev) => prev.filter((row) => row.id !== id));
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Could not delete sample request.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const exportCsv = () => {
    const header = ["Name", "Mobile", "Email", "Required Database", "Status", "Source", "Created At"];
    const lines = [
      header.map(escapeCsvCell).join(","),
      ...requests.map((row) =>
        [
          row.name,
          row.mobile,
          row.email,
          row.requiredDatabase,
          row.status,
          row.source,
          row.createdAt,
        ]
          .map(escapeCsvCell)
          .join(","),
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sample-requests-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <section className="lm-admin-section">
      <div className="lm-admin-overview-head">
        <div>
          <h3>Sample requests ({requests.length})</h3>
          <p>Free sample database leads submitted from the storefront modal.</p>
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void loadRequests()}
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
            disabled={requests.length === 0}
          >
            <Download size={14} />
            Export CSV
          </Button>
        </div>
      </div>

      {error && (
        <p className="lm-form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="lm-empty-orders">Loading sample requests…</p>
      ) : requests.length === 0 ? (
        <p className="lm-empty-orders">No sample database requests yet.</p>
      ) : (
        <div className="lm-admin-table-wrap">
          <table className="lm-admin-table">
            <thead>
              <tr>
                <th>Lead</th>
                <th>Mobile</th>
                <th>Required database</th>
                <th>Submitted</th>
                <th>Status</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {requests.map((row) => (
                <tr key={row.id}>
                  <td>
                    <strong>{row.name}</strong>
                    <div className="lm-muted" style={{ fontSize: "12px" }}>
                      {row.email}
                    </div>
                  </td>
                  <td>{row.mobile}</td>
                  <td>{row.requiredDatabase}</td>
                  <td>{new Date(row.createdAt).toLocaleString("en-IN")}</td>
                  <td>
                    <select
                      className="lm-sample-status-select"
                      aria-label={`Status for ${row.name}`}
                      value={row.status}
                      disabled={busyId === row.id}
                      onChange={(event) =>
                        void updateStatus(row.id, event.target.value as SampleRequestStatus)
                      }
                    >
                      {SAMPLE_REQUEST_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="lm-sample-delete-btn"
                      aria-label={`Delete request from ${row.name}`}
                      disabled={busyId === row.id}
                      onClick={() => void deleteRequest(row.id)}
                    >
                      <Trash2 size={15} />
                    </button>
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
