"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownToLine,
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  CircleCheck,
  Clock3,
  Database,
  History,
  Search,
  WalletCards,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type {
  CustomerWorkspace,
  WorkspaceNotification,
  WorkspacePurchase,
  WorkspaceStatus,
} from "@/lib/customer-workspace";
import type { BuyerSession } from "@/lib/customer-auth";
import { emptyCustomerWorkspace } from "@/lib/customer-workspace";

type RazorpaySuccess = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayOptions = {
  key: string;
  amount: number;
  currency: "INR";
  name: string;
  description: string;
  order_id: string;
  prefill: { email: string };
  handler: (response: RazorpaySuccess) => void;
  modal: { ondismiss: () => void };
};

let razorpayCheckoutPromise: Promise<void> | undefined;

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void };
  }
}

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (!razorpayCheckoutPromise) {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.dataset["razorpayCheckout"] = "true";
    razorpayCheckoutPromise = new Promise<void>((resolve, reject) => {
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Razorpay Checkout could not be loaded."));
      document.body.appendChild(script);
    }).catch((error: unknown) => {
      razorpayCheckoutPromise = undefined;
      throw error;
    });
  }
  return razorpayCheckoutPromise;
}

const statuses: WorkspaceStatus[] = ["New", "Reviewing", "In use", "Follow-up", "Archived"];
const topupPresets = [500, 1000, 2500];

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const formatDateTime = (value: string) =>
  new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });

function toLocalDateTime(value: string) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 16);
}

async function readJson<T>(response: Response): Promise<T> {
  const result = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(result.error || "The request could not be completed.");
  return result;
}

function NotificationCenter({
  notifications,
  onMarkRead,
  onMarkAllRead,
  onDelete,
  onOpen,
}: {
  notifications: WorkspaceNotification[];
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onDelete: (id: string) => void;
  onOpen: (notification: WorkspaceNotification) => void;
}) {
  const [open, setOpen] = useState(false);
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  return (
    <>
      <Button
        variant="outline"
        className="lm-dashboard-notification-trigger"
        onClick={() => setOpen(true)}
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
      >
        {unreadCount ? <BellRing size={17} /> : <Bell size={17} />}
        <span>Notifications</span>
        {unreadCount > 0 && <span className="lm-notification-count">{unreadCount}</span>}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="lm-dialog lm-notifications-dialog">
          <DialogHeader className="lm-dialog-heading">
            <span className="lm-kicker">ACCOUNT ACTIVITY</span>
            <DialogTitle>Notifications</DialogTitle>
            <DialogDescription>
              Updates from your purchases, wallet, and reminders.
            </DialogDescription>
          </DialogHeader>
          {unreadCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="lm-notifications-mark-all"
              onClick={onMarkAllRead}
            >
              <CheckCheck size={15} /> Mark all as read
            </Button>
          )}
          {notifications.length ? (
            <div className="lm-notification-list">
              {notifications.map((notification) => (
                <article
                  className={`lm-notification-item${notification.read ? "" : " is-unread"}`}
                  key={notification.id}
                >
                  <button
                    className="lm-notification-open"
                    type="button"
                    onClick={() => {
                      onOpen(notification);
                      setOpen(false);
                    }}
                  >
                    <span className="lm-notification-icon">
                      {notification.type === "purchase" ? (
                        <Database size={16} />
                      ) : notification.type === "wallet" ? (
                        <WalletCards size={16} />
                      ) : (
                        <CalendarClock size={16} />
                      )}
                    </span>
                    <span className="lm-notification-copy">
                      <strong>{notification.title}</strong>
                      <span>{notification.message}</span>
                      <small>{formatDateTime(notification.createdAt)}</small>
                    </span>
                  </button>
                  <div className="lm-notification-actions">
                    {!notification.read && (
                      <button
                        type="button"
                        aria-label={`Mark ${notification.title} as read`}
                        title="Mark as read"
                        onClick={() => onMarkRead(notification.id)}
                      >
                        <CheckCheck size={15} />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Delete ${notification.title}`}
                      title="Delete notification"
                      onClick={() => onDelete(notification.id)}
                    >
                      <X size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="lm-dashboard-empty">
              <Bell size={21} />
              <strong>You’re all caught up</strong>
              <span>Account activity and reminders will appear here.</span>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function PurchaseCard({
  purchase,
  onUpdate,
  onDownload,
}: {
  purchase: WorkspacePurchase;
  onUpdate: (
    id: string,
    patch: { status?: WorkspaceStatus; notes?: string; reviewAt?: string },
  ) => Promise<void>;
  onDownload: (purchaseId: string) => Promise<void>;
}) {
  const [notesDraft, setNotesDraft] = useState(purchase.notes);
  const [reviewDraft, setReviewDraft] = useState(toLocalDateTime(purchase.reviewAt));
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const updateStatus = async (status: WorkspaceStatus) => {
    setError("");
    try {
      await onUpdate(purchase.id, { status });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this purchase.");
    }
  };

  const savePersonalDetails = async () => {
    setError("");
    try {
      await onUpdate(purchase.id, {
        notes: notesDraft,
        reviewAt: reviewDraft ? new Date(reviewDraft).toISOString() : "",
      });
      setSaved(true);
    } catch (reason) {
      setSaved(false);
      setError(reason instanceof Error ? reason.message : "Could not save your changes.");
    }
  };

  return (
    <article className="lm-dashboard-purchase">
      <div className="lm-dashboard-purchase-head">
        <span className="lm-dashboard-purchase-icon">
          <Database size={18} />
        </span>
        <div className="lm-dashboard-purchase-title">
          <strong>{purchase.productName}</strong>
          <small>
            {purchase.categoryName || "Business database"}
            {purchase.location ? ` · ${purchase.location}` : ""}
          </small>
        </div>
        <div className="lm-dashboard-purchase-actions">
          <span className="lm-demo-pill">Purchased</span>
          <Button variant="outline" size="sm" onClick={() => void onDownload(purchase.id)}>
            <ArrowDownToLine size={15} /> Download database
          </Button>
        </div>
      </div>
      <div className="lm-dashboard-purchase-meta">
        <span>Order {purchase.id.slice(0, 8)}</span>
        <span>Purchased {formatDate(purchase.createdAt)}</span>
        <span>{money(purchase.amountPaise)}</span>
      </div>
      <div className="lm-dashboard-crm-fields">
        <label>
          Workspace status
          <select
            value={purchase.status}
            onChange={(event) => {
              const status = statuses.find((item) => item === event.target.value);
              if (status) void updateStatus(status);
            }}
          >
            {statuses.map((status) => (
              <option value={status} key={status}>
                {status}
              </option>
            ))}
          </select>
        </label>
        <label>
          Review reminder
          <input
            type="datetime-local"
            value={reviewDraft}
            onChange={(event) => {
              setReviewDraft(event.target.value);
              setSaved(false);
            }}
          />
        </label>
        <label className="lm-dashboard-notes">
          Personal notes
          <textarea
            value={notesDraft}
            maxLength={1000}
            rows={2}
            placeholder="Add private notes about this purchase"
            onChange={(event) => {
              setNotesDraft(event.target.value);
              setSaved(false);
            }}
          />
        </label>
        <Button variant="outline" size="sm" onClick={() => void savePersonalDetails()}>
          {saved ? <CircleCheck size={15} /> : <History size={15} />}
          {saved ? "Saved" : "Save notes & reminder"}
        </Button>
      </div>
      {error && (
        <p className="lm-form-error" role="alert">
          {error}
        </p>
      )}
      {purchase.activity.length > 0 && (
        <details className="lm-dashboard-activity">
          <summary>Activity history ({purchase.activity.length})</summary>
          <ul>
            {purchase.activity
              .slice()
              .reverse()
              .map((activity) => (
                <li key={activity.id}>
                  <span>{activity.message}</span>
                  <time dateTime={activity.createdAt}>{formatDateTime(activity.createdAt)}</time>
                </li>
              ))}
          </ul>
        </details>
      )}
    </article>
  );
}

export function BuyerDashboard({
  session,
  onSignIn,
}: {
  session: BuyerSession | null;
  onSignIn: () => void;
}) {
  const [workspace, setWorkspace] = useState<CustomerWorkspace | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [topupAmount, setTopupAmount] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "reminder">("newest");

  const request = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetch(path, {
      ...init,
      credentials: "same-origin",
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
      cache: "no-store",
    });
    return readJson<T>(response);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError("");
    setWorkspace(null);
    try {
      const data = await request<CustomerWorkspace>("/api/customer/workspace");
      setWorkspace(data);
    } catch (reason) {
      setWorkspace(null);
      setError(reason instanceof Error ? reason.message : "Could not load your workspace.");
    } finally {
      setLoading(false);
    }
  }, [request, session]);

  useEffect(() => {
    if (session) void refreshWorkspace();
    else setWorkspace(null);
  }, [refreshWorkspace, session]);

  const activeWorkspace = workspace ?? emptyCustomerWorkspace;
  const completedPurchases = activeWorkspace.purchases;
  const categories = useMemo(
    () =>
      [
        ...new Set(completedPurchases.map((purchase) => purchase.categoryName).filter(Boolean)),
      ].sort(),
    [completedPurchases],
  );
  const reminders = useMemo(
    () =>
      completedPurchases
        .filter((purchase) => purchase.reviewAt)
        .slice()
        .sort((left, right) => left.reviewAt.localeCompare(right.reviewAt)),
    [completedPurchases],
  );
  const upcomingReminders = reminders.filter(
    (purchase) => new Date(purchase.reviewAt).getTime() >= Date.now(),
  );
  const overdueReminders = reminders.filter(
    (purchase) => new Date(purchase.reviewAt).getTime() < Date.now(),
  );
  const filteredPurchases = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    const normalizedLocation = locationFilter.trim().toLowerCase();
    return completedPurchases
      .filter((purchase) => {
        const searchMatches =
          !normalizedSearch ||
          `${purchase.productName} ${purchase.categoryName} ${purchase.location}`
            .toLowerCase()
            .includes(normalizedSearch);
        const locationMatches =
          !normalizedLocation || purchase.location.toLowerCase().includes(normalizedLocation);
        const categoryMatches =
          categoryFilter === "all" || purchase.categoryName === categoryFilter;
        const statusMatches = statusFilter === "all" || purchase.status === statusFilter;
        return searchMatches && locationMatches && categoryMatches && statusMatches;
      })
      .sort((left, right) =>
        sortOrder === "newest"
          ? right.createdAt.localeCompare(left.createdAt)
          : (left.reviewAt || "9999").localeCompare(right.reviewAt || "9999"),
      );
  }, [categoryFilter, completedPurchases, locationFilter, search, sortOrder, statusFilter]);

  const updatePurchase = async (
    id: string,
    patch: { status?: WorkspaceStatus; notes?: string; reviewAt?: string },
  ) => {
    await request("/api/customer/workspace", {
      method: "PATCH",
      body: JSON.stringify({ action: "updatePurchase", purchaseId: id, ...patch }),
    });
    await refreshWorkspace();
  };

  const updateNotification = async (action: string, notificationId?: string) => {
    setError("");
    try {
      await request("/api/customer/workspace", {
        method: "PATCH",
        body: JSON.stringify({ action, ...(notificationId ? { notificationId } : {}) }),
      });
      await refreshWorkspace();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update notifications.");
    }
  };

  const startTopup = async (rupees: number) => {
    setError("");
    setMessage("");
    if (!workspace) {
      setError("Your wallet could not be loaded. Refresh your workspace before adding funds.");
      return;
    }
    setTopupAmount(rupees);
    try {
      const order = await request<{
        topupId: string;
        orderId: string;
        keyId: string;
        amountPaise: number;
        currency: "INR";
        email: string;
      }>("/api/customer/topups", {
        method: "POST",
        body: JSON.stringify({ amountPaise: rupees * 100 }),
      });
      await loadRazorpayCheckout();
      if (!window.Razorpay) {
        throw new Error("Razorpay Checkout did not initialize. Please try again.");
      }
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "LeadMarket",
        description: `Wallet top-up · ₹${rupees.toLocaleString("en-IN")}`,
        order_id: order.orderId,
        prefill: { email: order.email },
        handler: (payment) => {
          void (async () => {
            try {
              await request("/api/customer/topups", {
                method: "PATCH",
                body: JSON.stringify({
                  topupId: order.topupId,
                  orderId: payment.razorpay_order_id,
                  paymentId: payment.razorpay_payment_id,
                  signature: payment.razorpay_signature,
                }),
              });
              setMessage(
                "Payment verified. Wallet funds will be added after administrator approval.",
              );
              await refreshWorkspace();
            } catch (reason) {
              setError(reason instanceof Error ? reason.message : "Payment verification failed.");
            } finally {
              setTopupAmount(null);
            }
          })();
        },
        modal: {
          ondismiss: () => {
            setTopupAmount(null);
            void refreshWorkspace();
          },
        },
      });
      checkout.open();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start wallet top-up.");
      setTopupAmount(null);
    }
  };

  const downloadPurchase = async (purchaseId: string) => {
    setError("");
    try {
      const result = await request<{ url: string }>(
        `/api/customer/purchases/${encodeURIComponent(purchaseId)}/download`,
      );
      window.location.assign(result.url);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not download this database.");
    }
  };

  if (!session) {
    return (
      <section className="lm-buyer-dashboard section-pad">
        <div className="lm-dashboard-auth-gate">
          <span className="lm-dashboard-purchase-icon">
            <Database size={22} />
          </span>
          <span className="lm-kicker">CUSTOMER WORKSPACE</span>
          <h2>Sign in to open your dashboard</h2>
          <p>
            Your purchases, wallet, CRM notes, reminders, and notifications are linked to your
            account.
          </p>
          <Button className="lm-primary-button" onClick={onSignIn}>
            Sign in
          </Button>
        </div>
      </section>
    );
  }

  const newCount = completedPurchases.filter((purchase) => purchase.status === "New").length;
  const reviewingCount = completedPurchases.filter(
    (purchase) => purchase.status === "Reviewing",
  ).length;
  const inUseCount = completedPurchases.filter((purchase) => purchase.status === "In use").length;

  return (
    <section className="lm-buyer-dashboard section-pad">
      <header className="lm-dashboard-heading">
        <div>
          <span className="lm-kicker">CUSTOMER WORKSPACE</span>
          <h2>Welcome to your dashboard.</h2>
          <p>{session.user.email} · Your workspace is stored securely with your account.</p>
        </div>
        {workspace && (
          <NotificationCenter
            notifications={workspace.notifications}
            onMarkRead={(id) => void updateNotification("markNotificationRead", id)}
            onMarkAllRead={() => void updateNotification("markAllNotificationsRead")}
            onDelete={(id) => void updateNotification("deleteNotification", id)}
            onOpen={(notification) => {
              if (!notification.read)
                void updateNotification("markNotificationRead", notification.id);
              document.getElementById("lm-my-databases")?.scrollIntoView({ behavior: "smooth" });
            }}
          />
        )}
      </header>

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
      {loading && (
        <p className="lm-dashboard-muted" role="status">
          Loading your workspace…
        </p>
      )}

      <div className="lm-dashboard-stats">
        <button type="button" className="lm-dashboard-stat" onClick={() => setStatusFilter("all")}>
          <Database size={18} />
          <strong>{workspace ? completedPurchases.length : "—"}</strong>
          <span>Purchased databases</span>
        </button>
        <button type="button" className="lm-dashboard-stat" onClick={() => setStatusFilter("New")}>
          <Clock3 size={18} />
          <strong>{workspace ? newCount : "—"}</strong>
          <span>New to review</span>
        </button>
        <button
          type="button"
          className="lm-dashboard-stat"
          onClick={() => setStatusFilter("Reviewing")}
        >
          <History size={18} />
          <strong>{workspace ? reviewingCount : "—"}</strong>
          <span>Reviewing</span>
        </button>
        <button
          type="button"
          className="lm-dashboard-stat"
          onClick={() => setStatusFilter("In use")}
        >
          <CircleCheck size={18} />
          <strong>{workspace ? inUseCount : "—"}</strong>
          <span>In use</span>
        </button>
        <article className="lm-dashboard-stat lm-dashboard-wallet-stat">
          <WalletCards size={18} />
          <strong>{workspace ? money(workspace.walletBalancePaise) : "Unavailable"}</strong>
          <span>Available balance</span>
        </article>
      </div>

      <div className="lm-dashboard-columns">
        <section className="lm-dashboard-panel lm-dashboard-main-panel" id="lm-my-databases">
          <div className="lm-dashboard-panel-heading">
            <div>
              <h3>My databases</h3>
              <p>Purchased files, private CRM notes, and review reminders.</p>
            </div>
            <span className="lm-dashboard-count">
              {workspace ? workspace.purchases.length : "—"}
            </span>
          </div>
          <div className="lm-dashboard-filters">
            <label className="lm-dashboard-search">
              <Search size={16} />
              <span className="sr-only">Search purchases</span>
              <input
                type="search"
                placeholder="Search name or category"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <input
              type="search"
              aria-label="Filter by location"
              placeholder="Location"
              value={locationFilter}
              onChange={(event) => setLocationFilter(event.target.value)}
            />
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by workspace status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="all">All statuses</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort purchases"
              value={sortOrder}
              onChange={(event) =>
                setSortOrder(event.target.value === "reminder" ? "reminder" : "newest")
              }
            >
              <option value="newest">Newest first</option>
              <option value="reminder">Review reminder</option>
            </select>
          </div>
          {!workspace ? (
            <div className="lm-dashboard-empty">
              <Database size={22} />
              <strong>{loading ? "Loading purchases…" : "Workspace unavailable"}</strong>
              <span>
                {loading
                  ? "Your saved purchases are loading."
                  : "Your purchase history could not be loaded. Check the error above and retry."}
              </span>
              {!loading && (
                <Button variant="outline" onClick={() => void refreshWorkspace()}>
                  Retry
                </Button>
              )}
            </div>
          ) : filteredPurchases.length ? (
            <div className="lm-dashboard-purchase-list">
              {filteredPurchases.map((purchase) => (
                <PurchaseCard
                  key={purchase.id}
                  purchase={purchase}
                  onUpdate={updatePurchase}
                  onDownload={downloadPurchase}
                />
              ))}
            </div>
          ) : (
            <div className="lm-dashboard-empty">
              <Database size={22} />
              <strong>
                {activeWorkspace.purchases.length
                  ? "No purchases match those filters"
                  : "No purchases yet"}
              </strong>
              <span>
                {activeWorkspace.purchases.length
                  ? "Adjust the search or filters to see your purchases."
                  : "Completed wallet purchases will appear here."}
              </span>
            </div>
          )}
        </section>

        <aside className="lm-dashboard-side">
          <section className="lm-dashboard-panel lm-demo-wallet">
            <div className="lm-dashboard-panel-heading">
              <div>
                <h3>Wallet</h3>
                <p>Funds become available only after payment verification and admin approval.</p>
              </div>
              <WalletCards size={20} />
            </div>
            <strong className="lm-demo-wallet-balance">
              {workspace ? money(workspace.walletBalancePaise) : "Unavailable"}
            </strong>
            <div className="lm-wallet-topup-presets">
              {topupPresets.map((amount) => (
                <Button
                  key={amount}
                  variant="outline"
                  disabled={!workspace || topupAmount !== null}
                  onClick={() => void startTopup(amount)}
                >
                  {topupAmount === amount ? "Opening…" : `Add ₹${amount.toLocaleString("en-IN")}`}
                </Button>
              ))}
            </div>
            <p className="lm-dashboard-disclaimer">
              Razorpay test mode · Top-ups require administrator approval.
            </p>
            {workspace?.pendingTopups.length ? (
              <div className="lm-dashboard-pending-topups">
                <h4>Pending top-ups</h4>
                {workspace.pendingTopups.map((topup) => (
                  <p key={topup.id}>
                    <span>{money(topup.amountPaise)}</span>
                    <small>
                      {topup.status === "pending_payment"
                        ? "Awaiting payment"
                        : "Awaiting admin approval"}
                    </small>
                  </p>
                ))}
              </div>
            ) : null}
            <div className="lm-dashboard-transaction-list">
              <h4>Recent wallet activity</h4>
              {workspace?.transactions.length ? (
                workspace.transactions.slice(0, 6).map((transaction) => {
                  const credit = transaction.type === "topup";
                  return (
                    <div className="lm-dashboard-transaction" key={transaction.id}>
                      <span>
                        <strong>{transaction.description}</strong>
                        <small>{formatDateTime(transaction.createdAt)}</small>
                      </span>
                      <span className={credit ? "is-credit" : "is-debit"}>
                        {credit ? "+" : "−"}
                        {money(transaction.amountPaise)}
                      </span>
                    </div>
                  );
                })
              ) : workspace ? (
                <p className="lm-dashboard-muted">No wallet transactions recorded.</p>
              ) : (
                <p className="lm-dashboard-muted">Wallet history unavailable.</p>
              )}
            </div>
          </section>

          <section className="lm-dashboard-panel lm-dashboard-reminders">
            <div className="lm-dashboard-panel-heading">
              <div>
                <h3>Review reminders</h3>
                <p>Follow-up dates saved to your workspace.</p>
              </div>
              <CalendarClock size={19} />
            </div>
            <div className="lm-dashboard-reminder-counts">
              <span>
                <strong>{workspace ? upcomingReminders.length : "—"}</strong> upcoming
              </span>
              <span className={overdueReminders.length ? "is-overdue" : ""}>
                <strong>{workspace ? overdueReminders.length : "—"}</strong> overdue
              </span>
            </div>
            {workspace && reminders.length ? (
              <ul>
                {reminders.slice(0, 5).map((purchase) => {
                  const overdue = new Date(purchase.reviewAt).getTime() < Date.now();
                  return (
                    <li key={purchase.id}>
                      <span className={overdue ? "is-overdue" : ""}>
                        {overdue ? "Overdue" : formatDateTime(purchase.reviewAt)}
                      </span>
                      <strong>{purchase.productName}</strong>
                    </li>
                  );
                })}
              </ul>
            ) : workspace ? (
              <div className="lm-dashboard-empty lm-dashboard-empty-compact">
                <CalendarClock size={18} />
                <span>No review reminders scheduled.</span>
              </div>
            ) : (
              <p className="lm-dashboard-muted">Reminders unavailable.</p>
            )}
          </section>

          <section className="lm-dashboard-panel lm-dashboard-recent-activity">
            <div className="lm-dashboard-panel-heading">
              <div>
                <h3>Recent activity</h3>
                <p>Updates saved to your account.</p>
              </div>
              <History size={19} />
            </div>
            {workspace?.notifications.length ? (
              <ul>
                {workspace.notifications.slice(0, 5).map((notification) => (
                  <li key={notification.id}>
                    <span>{notification.title}</span>
                    <small>{formatDateTime(notification.createdAt)}</small>
                  </li>
                ))}
              </ul>
            ) : workspace ? (
              <p className="lm-dashboard-muted">Your activity will appear here.</p>
            ) : (
              <p className="lm-dashboard-muted">Account activity unavailable.</p>
            )}
          </section>
        </aside>
      </div>
    </section>
  );
}
