"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CONTACT_MESSAGE_STATUSES,
  type ContactMessageRecord,
  type ContactMessageStatus,
} from "@/lib/contact-messages";

const STATUS_LABELS: Record<ContactMessageStatus, string> = {
  new: "New",
  replied: "Replied",
  closed: "Closed",
};

export function AdminContactMessages({ onUnreadChange }: { onUnreadChange?: (count: number) => void }) {
  const [messages, setMessages] = useState<ContactMessageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const onUnreadChangeRef = useRef(onUnreadChange);

  useEffect(() => {
    onUnreadChangeRef.current = onUnreadChange;
  }, [onUnreadChange]);

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/contact-messages", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = (await response.json()) as {
        messages?: ContactMessageRecord[];
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.error || "Could not load messages.");
      }
      const list = result.messages ?? [];
      setMessages(list);
      onUnreadChangeRef.current?.(list.filter((m) => m.status === "new").length);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load messages.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  const updateStatus = async (id: string, status: ContactMessageStatus) => {
    setBusyId(id);
    setError("");
    try {
      const response = await fetch(`/api/admin/contact-messages/${encodeURIComponent(id)}`, {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const result = (await response.json()) as {
        message?: ContactMessageRecord;
        error?: string;
      };
      if (!response.ok || !result.message) {
        throw new Error(result.error || "Could not update status.");
      }
      setMessages((prev) => {
        const next = prev.map((row) => (row.id === id ? result.message! : row));
        onUnreadChange?.(next.filter((m) => m.status === "new").length);
        return next;
      });
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Could not update status.");
    } finally {
      setBusyId(null);
    }
  };

  const deleteMessage = async (id: string) => {
    setBusyId(id);
    setError("");
    try {
      const response = await fetch(`/api/admin/contact-messages/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(result.error || "Could not delete message.");
      setMessages((prev) => {
        const next = prev.filter((row) => row.id !== id);
        onUnreadChange?.(next.filter((m) => m.status === "new").length);
        return next;
      });
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete message.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="lm-admin-section">
      <div className="lm-admin-overview-head">
        <div>
          <h3>Contact messages ({messages.length})</h3>
          <p>Inquiries submitted from the public Contact page.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void loadMessages()}
          disabled={loading}
        >
          {loading ? <LoaderCircle className="lm-spinner" size={14} /> : <RefreshCw size={14} />}
          Refresh
        </Button>
      </div>

      {error && (
        <p className="lm-form-error" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="lm-empty-orders">Loading messages…</p>
      ) : messages.length === 0 ? (
        <p className="lm-empty-orders">No contact messages yet.</p>
      ) : (
        <div className="lm-message-list">
          {messages.map((item) => (
            <article key={item.id} className="lm-message-card">
              <div className="lm-message-card-head">
                <div>
                  <strong>{item.subject}</strong>
                  <span className="lm-muted">
                    {item.name} · <a href={`mailto:${item.email}`}>{item.email}</a> ·{" "}
                    {new Date(item.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="lm-message-card-actions">
                  <select
                    className="lm-sample-status-select"
                    aria-label={`Status for message from ${item.name}`}
                    value={item.status}
                    disabled={busyId === item.id}
                    onChange={(event) =>
                      void updateStatus(item.id, event.target.value as ContactMessageStatus)
                    }
                  >
                    {CONTACT_MESSAGE_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {STATUS_LABELS[status]}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="lm-sample-delete-btn"
                    aria-label={`Delete message from ${item.name}`}
                    disabled={busyId === item.id}
                    onClick={() => void deleteMessage(item.id)}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <p className="lm-message-body">{item.message}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
