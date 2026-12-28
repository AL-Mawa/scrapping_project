"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HeroSnapshotChart } from "@/components/storefront/hero-snapshot-chart";
import { HomeInsightsSections } from "@/components/storefront/home-insights-sections";
import { PurchaseStepsTimeline } from "@/components/storefront/purchase-steps-timeline";
import { InitialLoader } from "@/components/storefront/initial-loader";
import { FaqSection } from "@/components/storefront/faq-section";
import { ReviewsSection } from "@/components/storefront/reviews-section";
import { ScrollProgressBar } from "@/components/storefront/scroll-progress-bar";
import { ScrollMotionEngine } from "@/components/storefront/scroll-motion-engine";
import { SampleRequestModal } from "@/components/storefront/sample-request-modal";
import { AdminSampleRequests } from "@/components/storefront/admin-sample-requests";
import { AdminFileUpload } from "@/components/storefront/admin-file-upload";
import { AdminCustomers } from "@/components/storefront/admin-customers";
import { AdminContactMessages } from "@/components/storefront/admin-contact-messages";
import { SamplePreviewTable } from "@/components/storefront/sample-preview-table";
import { loadRazorpayCheckout } from "@/lib/razorpay-client";
import {
  ArrowDownToLine,
  ArrowRight,
  BadgeCheck,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  Check,
  ChevronDown,
  CircleHelp,
  CreditCard,
  Database,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Factory,
  Filter,
  FolderOpen,
  Globe2,
  HardHat,
  HeartPulse,
  Layers3,
  LoaderCircle,
  LayoutDashboard,
  LockKeyhole,
  LogOut,
  Mail,
  User,
  MapPin,
  Menu,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UsersRound,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { BuyerDashboard } from "@/components/storefront/buyer-dashboard";
import { AdminWalletTopups } from "@/components/storefront/admin-wallet-topups";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { CatalogCategory, CatalogOrder, CatalogProduct } from "@/lib/catalog-types";
import type { BuyerSession } from "@/lib/customer-auth";

type Category = CatalogCategory;
type Product = CatalogProduct & {
  category: Pick<Category, "name" | "slug"> | null;
};
type Order = CatalogOrder & {
  product: Pick<Product, "name" | "slug"> | null;
  customer?: { fullName: string; email: string } | null;
};
type DemoOrder = {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  amount: number;
  createdAt: string;
  outcome: "completed" | "failed";
};

export type StorePage =
  | "home"
  | "catalog"
  | "categories"
  | "about"
  | "contact"
  | "dashboard"
  | "admin"
  | "admin-login"
  | "admin-topups";
type AuthMode = "signin" | "signup" | "admin" | "reset-request" | "update-password" | "verify-email";

const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);

const moneyPaise = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount / 100);

const recordCount = (count: number) => new Intl.NumberFormat("en-IN").format(count);

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const discountPercent = (product: Product) =>
  product.original_price > product.selling_price
    ? Math.round(((product.original_price - product.selling_price) / product.original_price) * 100)
    : 0;

const getErrorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Something went wrong. Please try again.";

const categoryIcon = (name: string) => {
  const normalized = name.toLowerCase();
  if (/director|ceo|hr|human|it head|manager|procurement/.test(normalized)) return UsersRound;
  if (/school|education/.test(normalized)) return Layers3;
  if (/hospital|health/.test(normalized)) return HeartPulse;
  if (/construction/.test(normalized)) return HardHat;
  if (/manufactur/.test(normalized)) return Factory;
  if (/real estate|property/.test(normalized)) return Building2;
  if (/market|agency|wholesale/.test(normalized)) return BriefcaseBusiness;
  return Building2;
};

const categoryDisplayPreview = [
  "Directors",
  "CEOs",
  "HR Managers",
  "IT Managers",
  "Construction Companies",
  "Real Estate",
  "Schools",
  "Hospitals",
  "Manufacturing",
  "Procurement",
  "Digital Marketing",
  "Wholesale",
];

const sampleHeaders = ["Company", "Role", "City", "Website", "Phone", "Email"];

async function adminRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    cache: "no-store",
    headers,
  });
  let result: { error?: string } & T;
  try {
    result = (await response.json()) as { error?: string } & T;
  } catch {
    throw new Error("The admin request returned an invalid response.");
  }
  if (!response.ok) throw new Error(result.error || "The admin request could not be completed.");
  return result;
}

function Index() {
  return <LeadMarketApp initialPage="home" />;
}

export function LeadMarketApp({
  initialPage,
  demoAdminAccess,
}: {
  initialPage: StorePage;
  demoAdminAccess?: { username: string; password: string } | null;
}) {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Kept intentionally lightweight; continuous scroll motion is handled by ScrollMotionEngine
  }, [initialPage, loading]);

  useEffect(() => {
    const hero = document.querySelector<HTMLElement>(".lm-hero");
    const parallaxSections = Array.from(
      document.querySelectorAll<HTMLElement>(".lm-catalog, .lm-categories, .lm-contact-hero"),
    );
    const header = document.querySelector<HTMLElement>(".lm-header");
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    const handleScroll = () => {
      if (!prefersReduced) {
        if (hero) {
          hero.style.backgroundPositionY = `calc(50% + ${Math.round(window.scrollY * 0.25)}px)`;
        }
        for (const section of parallaxSections) {
          section.style.backgroundPositionY = `calc(50% + ${Math.round(window.scrollY * 0.18)}px)`;
        }
      }
      if (header) {
        header.classList.toggle("is-scrolled", window.scrollY > 10);
      }
    };

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, [initialPage]);
  const [catalogError, setCatalogError] = useState("");
  const [adminCatalogError, setAdminCatalogError] = useState("");
  const [session, setSession] = useState<BuyerSession | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminSessionLoaded, setAdminSessionLoaded] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("signin");
  const [passwordResetToken, setPasswordResetToken] = useState<string | null>(null);
  const [emailVerificationToken, setEmailVerificationToken] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [sampleModalOpen, setSampleModalOpen] = useState(false);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [adminCategories, setAdminCategories] = useState<Category[]>([]);
  const [checkoutProduct, setCheckoutProduct] = useState<Product | null>(null);
  const [pendingPurchase, setPendingPurchase] = useState<Product | null>(null);
  const [pendingSample, setPendingSample] = useState<Product | null>(null);
  const [walletBalancePaise, setWalletBalancePaise] = useState<number | null>(null);
  const [purchasedProductIds, setPurchasedProductIds] = useState<string[]>([]);
  const [customerWorkspaceError, setCustomerWorkspaceError] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutError, setCheckoutError] = useState("");
  const [query, setQuery] = useState("");
  const [locationQuery, setLocationQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [priceLimit, setPriceLimit] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const refreshBuyerSession = useCallback(async () => {
    const response = await fetch("/api/auth/session", {
      credentials: "same-origin",
      cache: "no-store",
    });
    const result = (await response.json()) as {
      user?: BuyerSession["user"] | null;
      error?: string;
    };
    if (!response.ok) throw new Error(result.error || "Could not verify your account session.");
    setSession(result.user ? { user: result.user } : null);
  }, []);

  useEffect(() => {
    window.sessionStorage.removeItem("leadmarket-demo-customer-v1");
    window.sessionStorage.removeItem("leadmarket-demo-orders");
  }, []);

  useEffect(() => {
    if (initialPage !== "home") return;
    if (window.sessionStorage.getItem("lm_sample_modal_seen") === "1") return;
    const params = new URLSearchParams(window.location.search);
    if (params.has("reset_token") || params.has("verify_token") || params.has("login")) return;

    const timer = window.setTimeout(() => {
      if (window.sessionStorage.getItem("lm_sample_modal_seen") === "1") return;
      window.sessionStorage.setItem("lm_sample_modal_seen", "1");
      setSampleModalOpen(true);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [initialPage]);

  const handledDeepLinkProductRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialPage !== "catalog") return;
    const categoryId = new URLSearchParams(window.location.search).get("category");
    if (categoryId && categories.some((category) => category.id === categoryId)) {
      setCategoryFilter(categoryId);
    }
  }, [categories, initialPage]);

  useEffect(() => {
    if (initialPage !== "catalog" || products.length === 0) return;
    const productId = new URLSearchParams(window.location.search).get("product");
    if (!productId || handledDeepLinkProductRef.current === productId) return;
    const matched = products.find((p) => p.id === productId || p.slug === productId);
    if (matched) {
      handledDeepLinkProductRef.current = productId;
      setSelectedProduct(matched);
    }
  }, [initialPage, products]);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setCatalogError("");
    try {
      const response = await fetch("/api/catalog", { cache: "no-store" });
      const result = (await response.json()) as {
        products?: Product[];
        categories?: Category[];
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || "Could not load the catalog.");
      if (!Array.isArray(result.products) || !Array.isArray(result.categories)) {
        throw new Error("The catalog response is invalid.");
      }
      setProducts(result.products);
      setCategories(result.categories);
    } catch (error) {
      setCatalogError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAdminCatalog = useCallback(async () => {
    if (!isAdmin) return;
    setAdminCatalogError("");
    try {
      const result = await adminRequest<{ products: Product[]; categories: Category[] }>(
        "/api/admin/catalog",
      );
      setAdminProducts(result.products);
      setAdminCategories(result.categories);
    } catch (error) {
      setAdminCatalogError(getErrorMessage(error));
    }
  }, [isAdmin]);

  const refreshCatalog = useCallback(async () => {
    await Promise.all([loadCatalog(), loadAdminCatalog()]);
  }, [loadAdminCatalog, loadCatalog]);

  const refreshAdminSession = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/session", {
        credentials: "same-origin",
        cache: "no-store",
      });
      setIsAdmin(response.ok);
    } catch (error) {
      setIsAdmin(false);
      setAdminCatalogError(getErrorMessage(error));
    } finally {
      setAdminSessionLoaded(true);
    }
  }, []);

  const completeAdminLogin = useCallback(async () => {
    setIsAdmin(true);
    setAdminSessionLoaded(true);
    router.push("/admin");
  }, [router]);

  const logoutAdmin = useCallback(async () => {
    await adminRequest<{ ok: boolean }>("/api/admin/session", { method: "DELETE" });
    setIsAdmin(false);
    setAdminCategories([]);
    setAdminProducts([]);
    router.push("/admin/login");
  }, [router]);

  useEffect(() => {
    void loadCatalog();
    void refreshBuyerSession().catch((error: unknown) => setCatalogError(getErrorMessage(error)));
    const url = new URL(window.location.href);
    const resetToken = url.searchParams.get("reset_token");
    const verificationToken = url.searchParams.get("verify_token");
    const openLogin = url.searchParams.get("login");
    if (resetToken) {
      setPasswordResetToken(resetToken);
      setAuthMode("update-password");
      setAuthOpen(true);
      url.searchParams.delete("reset_token");
    } else if (verificationToken) {
      setEmailVerificationToken(verificationToken);
      setAuthMode("verify-email");
      setAuthOpen(true);
      url.searchParams.delete("verify_token");
    } else if (openLogin === "1") {
      setAuthMode("signin");
      setAuthOpen(true);
      url.searchParams.delete("login");
    }
    if (resetToken || verificationToken || openLogin === "1") {
      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );
    }
  }, [loadCatalog, refreshBuyerSession]);

  useEffect(() => {
    void refreshAdminSession();
  }, [refreshAdminSession]);

  useEffect(() => {
    if (initialPage === "admin-login" && adminSessionLoaded && isAdmin) {
      router.push("/admin");
    }
  }, [adminSessionLoaded, initialPage, isAdmin, router]);

  useEffect(() => {
    if (isAdmin) void loadAdminCatalog();
    else setAdminProducts([]);
  }, [isAdmin, loadAdminCatalog]);

  const visibleProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const normalizedLocation = locationQuery.trim().toLowerCase();
    const limit = priceLimit.trim() === "" ? Number.POSITIVE_INFINITY : Number(priceLimit);
    return products.filter((product) => {
      const matchesQuery =
        !normalizedQuery ||
        `${product.name} ${product.description} ${product.category?.name ?? ""}`
          .toLowerCase()
          .includes(normalizedQuery);
      const matchesLocation =
        !normalizedLocation || product.location_coverage.toLowerCase().includes(normalizedLocation);
      const matchesCategory = categoryFilter === "all" || product.category_id === categoryFilter;
      return matchesQuery && matchesLocation && matchesCategory && product.selling_price <= limit;
    });
  }, [products, query, locationQuery, categoryFilter, priceLimit]);

  const loadCustomerWorkspace = useCallback(async (userId?: string) => {
    if (!userId) {
      setWalletBalancePaise(null);
      setPurchasedProductIds([]);
      setCustomerWorkspaceError("");
      return;
    }
    setWalletBalancePaise(null);
    setPurchasedProductIds([]);
    setCustomerWorkspaceError("");
    try {
      const response = await fetch("/api/customer/workspace", {
        credentials: "same-origin",
        cache: "no-store",
      });
      const result = (await response.json()) as {
        walletBalancePaise?: number;
        purchases?: { productId: string }[];
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || "Could not load your account workspace.");
      if (typeof result.walletBalancePaise !== "number" || !Array.isArray(result.purchases)) {
        throw new Error("The account workspace response is invalid.");
      }
      setWalletBalancePaise(result.walletBalancePaise);
      setPurchasedProductIds((result.purchases ?? []).map((purchase) => purchase.productId));
    } catch (error) {
      setWalletBalancePaise(null);
      setPurchasedProductIds([]);
      setCustomerWorkspaceError(getErrorMessage(error));
    }
  }, []);

  useEffect(() => {
    if (initialPage !== "catalog") {
      setWalletBalancePaise(null);
      setPurchasedProductIds([]);
      setCustomerWorkspaceError("");
      return;
    }
    void loadCustomerWorkspace(session?.user.id);
  }, [initialPage, loadCustomerWorkspace, session?.user.id]);

  const beginPurchase = (product: Product) => {
    setSelectedProduct(null);
    setPendingSample(null);
    setCheckoutError(isAdmin && !session ? "" : customerWorkspaceError);
    if (!session && !isAdmin) {
      setPendingPurchase(product);
      setAuthMode("signin");
      setAuthOpen(true);
      return;
    }
    setCheckoutProduct(product);
  };

  const performSampleDownload = async (product: Product) => {
    const response = await fetch(
      `/api/catalog/sample?productId=${encodeURIComponent(product.id)}`,
      { cache: "no-store", credentials: "same-origin" },
    );
    const result = (await response.json()) as { url?: string | null; error?: string };
    if (response.status === 401) {
      setSession(null);
      setSelectedProduct(null);
      setPendingPurchase(null);
      setPendingSample(product);
      setAuthMode("signin");
      setAuthOpen(true);
      return;
    }
    if (!response.ok) {
      throw new Error(result.error || "Could not create a sample download link.");
    }
    if (result.url) {
      window.location.assign(result.url);
      return;
    }
    const csv = `${sampleHeaders.join(",")}\r\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${product.slug}-sample-headers-only.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleAuthComplete = async () => {
    await refreshBuyerSession();
    setAuthOpen(false);
    setPasswordResetToken(null);
    setEmailVerificationToken(null);
    if (pendingPurchase) {
      setCheckoutProduct(pendingPurchase);
      setPendingPurchase(null);
      return;
    }
    if (pendingSample) {
      const productToDownload = pendingSample;
      setPendingSample(null);
      try {
        await performSampleDownload(productToDownload);
      } catch (error) {
        window.alert(`Sample download failed: ${getErrorMessage(error)}`);
      }
    }
  };

  const completeWalletPurchase = async () => {
    if (!checkoutProduct || !session) return;
    setCheckoutBusy(true);
    setCheckoutError("");
    try {
      const response = await fetch("/api/customer/purchases", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "same-origin",
        body: JSON.stringify({ productId: checkoutProduct.id }),
      });
      const result = (await response.json()) as { error?: string; balanceAfterPaise?: number };
      if (!response.ok) throw new Error(result.error || "Purchase could not be completed.");
      if (typeof result.balanceAfterPaise === "number")
        setWalletBalancePaise(result.balanceAfterPaise);
      setPurchasedProductIds((current) =>
        current.includes(checkoutProduct.id) ? current : [...current, checkoutProduct.id],
      );
      await loadCustomerWorkspace(session.user.id);
      setCheckoutProduct(null);
      if (initialPage !== "dashboard") router.push("/dashboard");
    } catch (error) {
      setCheckoutError(getErrorMessage(error));
    } finally {
      setCheckoutBusy(false);
    }
  };

  const completeRazorpayPurchase = async () => {
    if (!checkoutProduct || !session) return;
    setCheckoutBusy(true);
    setCheckoutError("");
    try {
      const response = await fetch("/api/customer/purchases/razorpay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ productId: checkoutProduct.id }),
      });
      const order = (await response.json()) as {
        localOrderId: string;
        orderId: string;
        keyId: string;
        amountPaise: number;
        currency: "INR";
        productName: string;
        email: string;
        dummyMode?: boolean;
        dummyPayment?: { paymentId: string; signature: string };
        error?: string;
      };
      if (!response.ok) {
        throw new Error(order.error || "Could not start Razorpay checkout.");
      }

      const verifyAndFinish = async (payment: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        const verifyRes = await fetch("/api/customer/purchases/razorpay", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            localOrderId: order.localOrderId,
            orderId: payment.razorpay_order_id,
            paymentId: payment.razorpay_payment_id,
            signature: payment.razorpay_signature,
          }),
        });
        const verifyBody = (await verifyRes.json()) as { error?: string };
        if (!verifyRes.ok) {
          throw new Error(verifyBody.error || "Payment verification failed.");
        }
        setPurchasedProductIds((current) =>
          current.includes(checkoutProduct.id) ? current : [...current, checkoutProduct.id],
        );
        await loadCustomerWorkspace(session.user.id);
        setCheckoutProduct(null);
        router.push("/dashboard#lm-my-databases");
      };

      if (order.dummyMode && order.dummyPayment) {
        const ok = window.confirm(
          `Razorpay dummy test mode: Pay ${moneyPaise(order.amountPaise)} for ${order.productName}?`,
        );
        if (!ok) {
          setCheckoutBusy(false);
          return;
        }
        await verifyAndFinish({
          razorpay_order_id: order.orderId,
          razorpay_payment_id: order.dummyPayment.paymentId,
          razorpay_signature: order.dummyPayment.signature,
        });
        return;
      }

      await loadRazorpayCheckout();
      if (!window.Razorpay) {
        throw new Error("Razorpay Checkout could not be initialized. Please try again.");
      }
      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "LeadMarket",
        description: `${order.productName} · ${moneyPaise(order.amountPaise)}`,
        order_id: order.orderId,
        prefill: { email: order.email },
        handler: (payment) => {
          void verifyAndFinish(payment)
            .catch((err) => setCheckoutError(getErrorMessage(err)))
            .finally(() => setCheckoutBusy(false));
        },
        modal: {
          ondismiss: () => {
            setCheckoutBusy(false);
          },
        },
      });
      checkout.open();
    } catch (error) {
      setCheckoutError(getErrorMessage(error));
      setCheckoutBusy(false);
    }
  };

  const downloadSample = async (product: Product) => {
    if (!product.sample_enabled) return;
    if (!session && !isAdmin) {
      setSelectedProduct(null);
      setPendingPurchase(null);
      setPendingSample(product);
      setAuthMode("signin");
      setAuthOpen(true);
      return;
    }
    try {
      await performSampleDownload(product);
    } catch (error) {
      window.alert(`Sample download failed: ${getErrorMessage(error)}`);
    }
  };

  if (initialPage === "admin-login") {
    return <AdminLoginPage onAuthorized={completeAdminLogin} demoAdminAccess={demoAdminAccess} />;
  }

  if (initialPage === "admin") {
    if (!adminSessionLoaded) {
      return (
        <main className="lm-app lm-admin-route">
          <p role="status">Verifying administrator session…</p>
        </main>
      );
    }
    if (!isAdmin)
      return <AdminLoginPage onAuthorized={completeAdminLogin} demoAdminAccess={demoAdminAccess} />;
    return (
      <main className="lm-app lm-admin-route">
        <div className="lm-admin-route-content">
          <AdminDialog
            open
            fullPage
            categories={adminCategories}
            products={adminProducts}
            catalogError={adminCatalogError}
            onClose={() => router.push("/")}
            onCatalogChange={refreshCatalog}
            onLogout={logoutAdmin}
            onPreview={(product) => {
              router.push("/");
              setSelectedProduct(product);
            }}
          />
        </div>
      </main>
    );
  }

  if (initialPage === "admin-topups") {
    if (!adminSessionLoaded) {
      return (
        <main className="lm-app lm-admin-route">
          <p role="status">Verifying administrator session…</p>
        </main>
      );
    }
    if (!isAdmin)
      return <AdminLoginPage onAuthorized={completeAdminLogin} demoAdminAccess={demoAdminAccess} />;
    return (
      <main className="lm-app lm-admin-route">
        <div className="lm-admin-route-content">
          <AdminWalletTopups onLogout={logoutAdmin} />
        </div>
      </main>
    );
  }

  return (
    <main className="lm-app">
      <InitialLoader />
      <ScrollProgressBar />
      <ScrollMotionEngine pageKey={`${initialPage}-${loading}-${products.length}-${categories.length}`} />
      <header className="lm-header">
        <div className="lm-header-inner">
          <Link className="lm-brand" href="/" aria-label="LeadMarket home">
            <span className="lm-brand-mark">
              <Database size={22} strokeWidth={2.5} />
            </span>
            <span>
              <strong>leadmarket</strong>
              <small>BUSINESS DATA, BETTER DECISIONS</small>
            </span>
          </Link>
          <button
            type="button"
            className="lm-mobile-menu"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <nav className={`lm-nav${mobileMenuOpen ? " lm-nav-open" : ""}`}>
            <Link
              href="/"
              aria-current={initialPage === "home" ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
            >
              Home
            </Link>
            <Link
              href="/catalog"
              aria-current={initialPage === "catalog" ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
            >
              Databases
            </Link>
            <Link
              href="/categories"
              aria-current={initialPage === "categories" ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
            >
              Categories
            </Link>
            <Link
              href="/contact"
              aria-current={initialPage === "contact" ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
            >
              Contact
            </Link>
            {session && !isAdmin && (
              <Link
                href="/dashboard"
                className="lm-nav-dashboard"
                aria-current={initialPage === "dashboard" ? "page" : undefined}
                onClick={() => setMobileMenuOpen(false)}
              >
                Dashboard
              </Link>
            )}
          </nav>
          <div className="lm-header-right-actions">
            {isAdmin ? (
              <div className="lm-header-admin-group">
                <Link
                  href="/admin"
                  className="lm-header-admin-pill"
                  aria-label="Open admin workspace"
                  title="Admin workspace"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <ShieldCheck size={17} />
                  <span>Admin</span>
                </Link>
                <button
                  type="button"
                  className="lm-header-admin-logout"
                  aria-label="Sign out admin"
                  title="Sign out admin"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logoutAdmin();
                  }}
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : session ? (
              <Button
                type="button"
                className="lm-header-cta"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAccountOpen(true);
                }}
              >
                My account
              </Button>
            ) : (
              <>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthMode("signin");
                    setAuthOpen(true);
                  }}
                >
                  Sign in
                </Button>
                <Button
                  type="button"
                  className="lm-header-cta"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setAuthMode("signup");
                    setAuthOpen(true);
                  }}
                >
                  Register
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {initialPage === "home" && (
        <section className="lm-hero" id="top">
          <div className="lm-hero-pattern" aria-hidden="true" />
          <div className="lm-hero-inner">
            <div className="lm-hero-copy">
              <span className="lm-eyebrow">
                <Sparkles size={14} /> A smarter way to build your pipeline
              </span>
              <h1 className="lm-hero-headline">
                <span className="lm-headline-line">
                  <span className="lm-headline-word" style={{ animationDelay: "0.02s" }}>
                    Better
                  </span>{" "}
                  <span className="lm-headline-word" style={{ animationDelay: "0.08s" }}>
                    business
                  </span>
                </span>{" "}
                <span className="lm-headline-line">
                  <span className="lm-headline-word" style={{ animationDelay: "0.15s" }}>
                    starts
                  </span>{" "}
                  <span className="lm-headline-word" style={{ animationDelay: "0.21s" }}>
                    with
                  </span>{" "}
                  <span className="lm-headline-accent">
                    <span
                      className="lm-headline-word lm-headline-accent-word"
                      style={{ "--lm-word-delay": "0.27s" } as React.CSSProperties}
                    >
                      better
                    </span>{" "}
                    <span
                      className="lm-headline-word lm-headline-accent-word"
                      style={{ "--lm-word-delay": "0.33s" } as React.CSSProperties}
                    >
                      data.
                    </span>
                  </span>
                </span>
              </h1>
              <p>
                Find curated business databases built for teams that want to reach the right
                industries, in the right markets, with confidence.
              </p>
              <div className="lm-hero-actions">
                <Button className="lm-primary-button" asChild>
                  <Link href="/catalog">
                    Explore the catalog <ArrowRight size={16} />
                  </Link>
                </Button>
                <button
                  type="button"
                  className="lm-sample-cta-btn"
                  onClick={() => setSampleModalOpen(true)}
                >
                  <FileSpreadsheet size={16} />
                  Get free sample
                </button>
                <Link className="lm-text-link" href="/about">
                  How it works <span aria-hidden="true">→</span>
                </Link>
              </div>
              <div className="lm-hero-proof">
                <span>
                  <ShieldCheck size={17} /> Secure file access
                </span>
                <span>
                  <BadgeCheck size={17} /> Transparent listings
                </span>
              </div>
            </div>
            <div className="lm-hero-visual" aria-label="Business data dashboard illustration">
              <div className="lm-visual-topline">
                <div>
                  <span className="lm-visual-label">DATABASE SNAPSHOT</span>
                  <strong>Built for your next move</strong>
                </div>
                <span className="lm-live-dot" aria-label="Catalog preview" />
              </div>
              <HeroSnapshotChart />
              <div className="lm-visual-footer">
                <div className="lm-visual-orbit">
                  <div className="lm-orbit-ring" />
                  <UsersRound size={23} />
                </div>
                <p>
                  <strong>One clear view</strong>
                  <span>Coverage, pricing &amp; file details up front</span>
                </p>
                <ArrowRight size={17} className="lm-visual-arrow" />
              </div>
              <div className="lm-floating-note">
                <div className="lm-floating-icon">
                  <FileSpreadsheet size={16} />
                </div>
                <span>
                  <strong>Ready when you are</strong>
                  <small>Browse sample file formats</small>
                </span>
                <Check size={15} />
              </div>
            </div>
          </div>
          <div className="lm-hero-bottom">
            <div className="lm-hero-bottom-inner">
              <span>Find the right data for your team</span>
              <div>
                <span>
                  <Building2 size={17} /> Companies
                </span>
                <span>
                  <UsersRound size={17} /> Decision makers
                </span>
                <span>
                  <Globe2 size={17} /> Industry coverage
                </span>
                <span>
                  <FileSpreadsheet size={17} /> Downloadable files
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {initialPage === "home" && (
        <section className="lm-featured section-pad">
          <div className="lm-section-heading">
            <div>
              <span className="lm-kicker">FEATURED DATABASES</span>
              <h2>Explore trusted business data.</h2>
              <p>Browse transparent listings, coverage, record counts and sample files.</p>
            </div>
            <Link className="lm-text-link" href="/catalog">
              View all databases <ArrowRight size={15} />
            </Link>
          </div>
          {loading ? (
            <div className="lm-loading" role="status">
              <LoaderCircle className="lm-spinner" size={23} /> Loading featured databases…
            </div>
          ) : catalogError ? (
            <div className="lm-state lm-error-state" role="alert">
              <CircleHelp size={24} />
              <h3>We couldn’t load the catalog</h3>
              <p>{catalogError}</p>
            </div>
          ) : (
            <div className="lm-product-grid">
              {products.slice(0, 3).map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onDetails={() => setSelectedProduct(product)}
                  onBuy={() => beginPurchase(product)}
                  onSample={() => void downloadSample(product)}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {initialPage === "catalog" && (
        <section className="lm-catalog section-pad" id="catalog">
          <div className="lm-section-heading">
            <div>
              <span className="lm-kicker">THE CATALOG</span>
              <h2>Discover your next opportunity.</h2>
              <p>Explore business database listings by sector, location and budget.</p>
            </div>
            <div className="lm-catalog-count">
              <span>{loading ? "…" : recordCount(visibleProducts.length)}</span>
              <small>listings shown</small>
            </div>
          </div>
          <div className="lm-search-panel">
            <label className="lm-search-input">
              <Search size={19} />
              <span className="sr-only">Search by industry or database</span>
              <input
                type="search"
                placeholder="Try “HR managers” or “schools”"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <label className="lm-search-input lm-location-input">
              <MapPin size={18} />
              <span className="sr-only">Filter by location</span>
              <input
                type="search"
                placeholder="Location"
                value={locationQuery}
                onChange={(event) => setLocationQuery(event.target.value)}
              />
            </label>
            <label className="lm-search-price">
              <span>Max price</span>
              <span className="lm-price-entry">
                <span>₹</span>
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  placeholder="Any"
                  value={priceLimit}
                  onChange={(event) => setPriceLimit(event.target.value)}
                  aria-label="Maximum price in rupees"
                />
              </span>
            </label>
            <Button
              variant="outline"
              className="lm-filter-reset"
              onClick={() => {
                setQuery("");
                setLocationQuery("");
                setCategoryFilter("all");
                setPriceLimit("");
              }}
            >
              <SlidersHorizontal size={16} /> Reset
            </Button>
          </div>
          <div className="lm-filter-label">
            <span>
              <Filter size={15} /> Filter by category
            </span>
            <label className="lm-category-select">
              <span className="sr-only">Category</span>
              <select
                aria-label="Filter products by category"
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </label>
          </div>

          {catalogError ? (
            <div className="lm-state lm-error-state" role="alert">
              <CircleHelp size={24} />
              <h3>We couldn’t load the catalog</h3>
              <p>{catalogError}</p>
              <Button variant="outline" onClick={() => void loadCatalog()}>
                Try again
              </Button>
            </div>
          ) : loading ? (
            <div className="lm-loading" role="status">
              <LoaderCircle className="lm-spinner" size={23} /> Loading the catalog…
            </div>
          ) : visibleProducts.length ? (
            <div className="lm-product-grid">
              {visibleProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  onDetails={() => setSelectedProduct(product)}
                  onBuy={() => beginPurchase(product)}
                  onSample={() => void downloadSample(product)}
                />
              ))}
            </div>
          ) : (
            <div className="lm-state">
              <Search size={25} />
              <h3>No matching databases</h3>
              <p>Try a different search or clear one of the filters above.</p>
              <Button
                variant="outline"
                onClick={() => {
                  setQuery("");
                  setLocationQuery("");
                  setCategoryFilter("all");
                  setPriceLimit("");
                }}
              >
                Clear filters
              </Button>
            </div>
          )}
          {!loading && !catalogError && (
            <div className="lm-catalog-note">
              <ShieldCheck size={17} />
              Listings are managed by the LeadMarket team. Preview rows mask contact details; sign
              in to download sample CSVs or purchase full access.
            </div>
          )}
        </section>
      )}

      {initialPage === "categories" && (
        <section className="lm-categories section-pad" id="categories">
          <div className="lm-section-heading lm-category-heading">
            <div>
              <span className="lm-kicker">BROWSE BY INDUSTRY</span>
              <h2>Find the right audience.</h2>
              <p>Start with a sector, then narrow down by geography and price.</p>
            </div>
            <Link className="lm-text-link" href="/catalog">
              View all listings <ArrowRight size={15} />
            </Link>
          </div>
          {loading ? (
            <div className="lm-category-loading" role="status">
              <LoaderCircle className="lm-spinner" size={20} />
              Loading industry categories…
            </div>
          ) : catalogError ? (
            <div className="lm-category-empty lm-category-error" role="alert">
              <span>{catalogError}</span>
              <Button variant="outline" onClick={() => void loadCatalog()}>
                Try again
              </Button>
            </div>
          ) : categories.length ? (
            <div className="lm-category-grid">
              {categories.map((category, index) => {
                const Icon = categoryIcon(category.name);
                const count = products.filter((item) => item.category_id === category.id).length;
                return (
                  <button
                    type="button"
                    className="lm-category-card"
                    key={category.id}
                    style={{ animationDelay: `${Math.min(index, 9) * 55}ms` }}
                    aria-label={`Browse ${category.name}: ${count} ${count === 1 ? "database" : "databases"}`}
                    onClick={() => {
                      router.push(`/catalog?category=${encodeURIComponent(category.id)}`);
                    }}
                  >
                    <span className="lm-category-icon">
                      <Icon size={20} />
                    </span>
                    <span className="lm-category-name">{category.name}</span>
                    <span className="lm-category-count">
                      {count} {count === 1 ? "database" : "databases"}
                    </span>
                    <ArrowRight className="lm-category-arrow" size={16} />
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="lm-category-grid" role="list" aria-label="Category layout preview">
              {categoryDisplayPreview.map((name, index) => {
                const Icon = categoryIcon(name);
                return (
                  <article
                    className="lm-category-card lm-category-card--preview"
                    key={name}
                    role="listitem"
                    style={{ animationDelay: `${Math.min(index, 9) * 55}ms` }}
                  >
                    <span className="lm-category-icon">
                      <Icon size={20} />
                    </span>
                    <span className="lm-category-name">{name}</span>
                    <span className="lm-category-count">0 databases</span>
                    <ArrowRight className="lm-category-arrow" size={16} aria-hidden="true" />
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {initialPage === "dashboard" && (
        <BuyerDashboard
          session={session}
          onSignIn={() => {
            setAuthMode("signin");
            setAuthOpen(true);
          }}
        />
      )}

      {initialPage === "about" && (
        <section className="lm-trust section-pad" id="about">
          <div className="lm-trust-copy">
            <span className="lm-kicker">BUILT FOR BUSINESS</span>
            <h2>More clarity. Less guesswork.</h2>
            <p>
              Know what you’re browsing before you commit. Every product listing puts its coverage,
              record count and price in one straightforward view.
            </p>
            <Link className="lm-text-link" href="/catalog">
              Find a database <ArrowRight size={15} />
            </Link>
          </div>
          <div className="lm-trust-grid">
            <article className="lm-trust-card">
              <span className="lm-trust-icon lm-trust-icon-green">
                <ShieldCheck size={22} />
              </span>
              <h3>Secure by design</h3>
              <p>Full database files stay private and are never exposed in public listings.</p>
            </article>
            <article className="lm-trust-card">
              <span className="lm-trust-icon lm-trust-icon-blue">
                <BadgeCheck size={22} />
              </span>
              <h3>Clear before you buy</h3>
              <p>See record counts, location coverage, update dates and pricing up front.</p>
            </article>
            <article className="lm-trust-card">
              <span className="lm-trust-icon lm-trust-icon-gold">
                <FileSpreadsheet size={22} />
              </span>
              <h3>Honest sample files</h3>
              <p>Preview a listing’s file format with a headers-only CSV sample.</p>
            </article>
            <article className="lm-trust-card">
              <span className="lm-trust-icon lm-trust-icon-violet">
                <Globe2 size={22} />
              </span>
              <h3>Industry-led search</h3>
              <p>Browse by the business audience that matters to your next campaign.</p>
            </article>
          </div>
        </section>
      )}

      {initialPage === "contact" && <ContactPage />}

      {initialPage === "home" && (
        <section className="lm-industry-strip" aria-label="Industries served">
          <div className="lm-industry-strip-inner">
            <span className="lm-industry-strip-label">BUILT FOR TEAMS IN</span>
            <div className="lm-industry-chips">
              <span>SaaS &amp; Tech</span>
              <span>Manufacturing</span>
              <span>Healthcare</span>
              <span>Real Estate</span>
              <span>Finance &amp; CA</span>
              <span>Retail &amp; D2C</span>
            </div>
          </div>
        </section>
      )}
      {initialPage === "home" && <PurchaseStepsTimeline />}
      {initialPage === "home" && <HomeInsightsSections />}
      {initialPage === "home" && <ReviewsSection />}
      {initialPage === "home" && <FaqSection />}

      {initialPage === "home" && (
        <section className="lm-cta">
          <div className="lm-cta-inner">
            <div>
              <span className="lm-kicker">START EXPLORING</span>
              <h2>Find your next growth opportunity.</h2>
              <p>Search the catalog for business databases that fit your market and budget.</p>
            </div>
            <Button className="lm-primary-button" asChild>
              <Link href="/catalog">
                Browse the catalog <ArrowRight size={16} />
              </Link>
            </Button>
          </div>
        </section>
      )}

      <footer className="lm-footer">
        <div className="lm-footer-main">
          <div className="lm-footer-brand">
            <Link className="lm-brand" href="/">
              <span className="lm-brand-mark">
                <Database size={22} strokeWidth={2.5} />
              </span>
              <span>
                <strong>leadmarket</strong>
                <small>BUSINESS DATA, BETTER DECISIONS</small>
              </span>
            </Link>
            <p>Curated business database listings for teams ready to grow.</p>
            <div className="lm-footer-company-meta">
              <span>Support: <a href="mailto:hello@leadmarket.in">hello@leadmarket.in</a></span>
              <span>Hours: Mon–Sat, 10:00 AM – 7:00 PM IST</span>
            </div>
          </div>
          <div className="lm-footer-links">
            <div>
              <strong>Explore</strong>
              <Link href="/catalog">All databases</Link>
              <Link href="/categories">Categories</Link>
              <button type="button" onClick={() => setSampleModalOpen(true)}>
                Get free sample
              </button>
              <Link href="/about">How it works</Link>
            </div>
            <div>
              <strong>Account</strong>
              <button onClick={() => (session ? setAccountOpen(true) : setAuthOpen(true))}>
                {session ? "My account" : "Sign in"}
              </button>
              <Link className="lm-footer-admin-link" href={isAdmin ? "/admin" : "/admin/login"}>
                Admin panel
              </Link>
              <Link href="/contact">Contact us</Link>
            </div>
          </div>
        </div>
        <div className="lm-footer-trust">
          <span className="lm-footer-trust-label">
            <ShieldCheck size={14} /> Secured payments powered by
          </span>
          <div className="lm-payment-badges" aria-label="Accepted payment methods">
            <span className="lm-pay-badge lm-pay-razorpay">Razorpay</span>
            <span className="lm-pay-badge">UPI</span>
            <span className="lm-pay-badge">Visa</span>
            <span className="lm-pay-badge">Mastercard</span>
            <span className="lm-pay-badge">RuPay</span>
            <span className="lm-pay-badge">Netbanking</span>
          </div>
        </div>
        <div className="lm-footer-bottom">
          <span>© {new Date().getFullYear()} LeadMarket. All rights reserved.</span>
          <span>
            <LockKeyhole size={13} /> Private files. Transparent listings.
          </span>
        </div>
      </footer>

      <SampleRequestModal
        open={sampleModalOpen && !authOpen && !accountOpen && !selectedProduct && !checkoutProduct}
        onClose={() => setSampleModalOpen(false)}
        categories={categories.map((category) => category.name)}
        defaultEmail={session?.user.email}
        defaultName={session?.user.user_metadata.full_name}
        source="modal"
      />
      <ProductDetails
        product={selectedProduct}
        related={products
          .filter(
            (product) =>
              product.id !== selectedProduct?.id &&
              product.category_id === selectedProduct?.category_id,
          )
          .slice(0, 3)}
        onClose={() => setSelectedProduct(null)}
        onSample={() => selectedProduct && void downloadSample(selectedProduct)}
        onBuy={() => selectedProduct && beginPurchase(selectedProduct)}
        onSelect={(product) => setSelectedProduct(product)}
      />
      <AuthDialog
        open={authOpen}
        mode={authMode}
        passwordResetToken={passwordResetToken}
        emailVerificationToken={emailVerificationToken}
        onModeChange={setAuthMode}
        onPasswordResetComplete={() => setPasswordResetToken(null)}
        onClose={() => setAuthOpen(false)}
        onComplete={handleAuthComplete}
        onAdminComplete={async () => {
          setAuthOpen(false);
          await completeAdminLogin();
        }}
      />
      <AccountDialog
        open={accountOpen}
        session={session}
        onClose={() => setAccountOpen(false)}
        onSignOut={async () => {
          const response = await fetch("/api/auth/session", {
            method: "DELETE",
            credentials: "same-origin",
            cache: "no-store",
          });
          const result = (await response.json()) as { error?: string };
          if (!response.ok) {
            window.alert(`Sign out failed: ${result.error || "Please try again."}`);
            return;
          }
          setSession(null);
          setAccountOpen(false);
        }}
        onProfileUpdated={(user) => setSession({ user })}
        onSignIn={() => {
          setAccountOpen(false);
          setAuthOpen(true);
        }}
      />
      <CheckoutDialog
        product={checkoutProduct}
        walletBalancePaise={walletBalancePaise}
        error={isAdmin && !session ? checkoutError : checkoutError || customerWorkspaceError}
        alreadyPurchased={Boolean(
          checkoutProduct && purchasedProductIds.includes(checkoutProduct.id),
        )}
        busy={checkoutBusy}
        isAdmin={isAdmin}
        hasBuyerSession={Boolean(session)}
        onClose={() => setCheckoutProduct(null)}
        onComplete={() => void completeWalletPurchase()}
        onPayWithRazorpay={() => void completeRazorpayPurchase()}
        onSample={() => checkoutProduct && void downloadSample(checkoutProduct)}
      />
    </main>
  );
}

function ProductCard({
  product,
  onDetails,
  onBuy,
  onSample,
}: {
  product: Product;
  onDetails: () => void;
  onBuy: () => void;
  onSample: () => void;
}) {
  const Icon = categoryIcon(product.category?.name ?? "");
  const discount = discountPercent(product);
  return (
    <article className="lm-product-card">
      <div className="lm-product-card-top">
        <span className="lm-product-icon">
          <Icon size={21} />
        </span>
        <span className={`lm-product-badge${product.is_demo ? " lm-demo-badge" : ""}`}>
          {product.is_demo ? "Demo listing" : "Database"}
        </span>
        {discount > 0 && <span className="lm-discount-badge">{discount}% off</span>}
      </div>
      <div className="lm-product-body">
        <span className="lm-product-category">{product.category?.name ?? "Business database"}</span>
        <h3>
          <Link href={`/catalog/${encodeURIComponent(product.slug)}`} className="lm-product-title-link">
            {product.name}
          </Link>
        </h3>
        <p className="lm-product-description">{product.description}</p>
        <div className="lm-product-facts">
          <span>
            <UsersRound size={15} />
            {recordCount(product.lead_count)} records
          </span>
          <span>
            <MapPin size={15} />
            {product.location_coverage || "Coverage not specified"}
          </span>
          <span>
            <BadgeCheck size={15} />
            Updated{" "}
            {new Date(product.updated_at).toLocaleDateString("en-IN", {
              month: "short",
              year: "numeric",
            })}
          </span>
        </div>
        <div className="lm-product-price">
          <strong>{money(product.selling_price)}</strong>
          {product.original_price > product.selling_price && (
            <del>{money(product.original_price)}</del>
          )}
        </div>
      </div>
      <div className="lm-product-actions">
        <Button className="lm-card-primary" onClick={onDetails}>
          View details <ArrowRight size={14} />
        </Button>
        <Button className="lm-card-secondary" variant="outline" onClick={onBuy}>
          Buy now
        </Button>
        <button
          type="button"
          className="lm-sample-link"
          disabled={!product.sample_enabled}
          onClick={onSample}
        >
          <ArrowDownToLine size={14} />
          {product.sample_enabled ? "Download sample CSV" : "Sample unavailable"}
        </button>
      </div>
    </article>
  );
}

function ProductDetails({
  product,
  related,
  onClose,
  onSample,
  onBuy,
  onSelect,
}: {
  product: Product | null;
  related: Product[];
  onClose: () => void;
  onSample: () => void;
  onBuy: () => void;
  onSelect: (product: Product) => void;
}) {
  return (
    <Dialog open={Boolean(product)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="lm-dialog lm-product-dialog">
        {product && (
          <>
            <DialogHeader className="lm-dialog-heading">
              <span className="lm-kicker">DATABASE DETAILS</span>
              <DialogTitle>{product.name}</DialogTitle>
              <DialogDescription>
                {product.category?.name ?? "Business database"} ·{" "}
                {product.is_demo ? "Clearly labelled demo listing" : "Business database listing"}
              </DialogDescription>
            </DialogHeader>
            <div className="lm-detail-layout">
              <div className="lm-detail-main">
                <p className="lm-detail-description">{product.description}</p>
                <div className="lm-detail-stats">
                  <div>
                    <UsersRound size={18} />
                    <strong>{recordCount(product.lead_count)}</strong>
                    <span>records listed</span>
                  </div>
                  <div>
                    <MapPin size={18} />
                    <strong>{product.location_coverage || "Not specified"}</strong>
                    <span>coverage</span>
                  </div>
                  <div>
                    <BadgeCheck size={18} />
                    <strong>
                      {new Date(product.updated_at).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </strong>
                    <span>last updated</span>
                  </div>
                </div>
                {product.sample_enabled && <SamplePreviewTable productId={product.id} />}
                <div className="lm-included-box">
                  <strong>About this database</strong>
                  <p>
                    This listing describes a complete business database, not individual leads.
                    Preview rows mask contact details until you sign in and purchase the full file.
                  </p>
                  <Link
                    href={`/catalog/${encodeURIComponent(product.slug)}`}
                    className="lm-detail-page-link"
                  >
                    Open shareable database page <ArrowRight size={14} />
                  </Link>
                </div>
                {related.length > 0 && (
                  <div className="lm-related">
                    <strong>Related databases</strong>
                    {related.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelect(item)}
                        className="lm-related-item"
                      >
                        <span>{item.name}</span>
                        <span>
                          {money(item.selling_price)} <ArrowRight size={14} />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <aside className="lm-detail-sidebar">
                <div className="lm-detail-price">
                  <span>Database price</span>
                  <strong>{money(product.selling_price)}</strong>
                  {product.original_price > product.selling_price && (
                    <del>{money(product.original_price)}</del>
                  )}
                  {discountPercent(product) > 0 && (
                    <span className="lm-detail-discount">Save {discountPercent(product)}%</span>
                  )}
                </div>
                <Button className="lm-primary-button lm-full-button" onClick={onBuy}>
                  Buy this database <ArrowRight size={16} />
                </Button>
                <Button
                  className="lm-sample-button"
                  variant="outline"
                  onClick={onSample}
                  disabled={!product.sample_enabled}
                >
                  <ArrowDownToLine size={15} /> Download sample CSV
                </Button>
                <p className="lm-private-note">
                  <LockKeyhole size={14} />
                  Full database access requires verified payment.
                </p>
              </aside>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function AuthDialog({
  open,
  mode,
  passwordResetToken,
  emailVerificationToken,
  onModeChange,
  onPasswordResetComplete,
  onClose,
  onComplete,
  onAdminComplete,
}: {
  open: boolean;
  mode: AuthMode;
  passwordResetToken: string | null;
  emailVerificationToken: string | null;
  onModeChange: (mode: AuthMode) => void;
  onPasswordResetComplete: () => void;
  onClose: () => void;
  onComplete: () => void | Promise<void>;
  onAdminComplete?: (() => void | Promise<void>) | undefined;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordResetCompleted, setPasswordResetCompleted] = useState(false);

  useEffect(() => {
    setError("");
    setMessage("");
    setShowPassword(false);
    setPasswordResetCompleted(false);
  }, [mode, open]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const formData = new FormData(event.currentTarget);
    const submittedEmail = String(formData.get("email") ?? email).trim();
    const password = String(formData.get("password") ?? "");
    try {
      const requestAuth = async (path: string, payload: Record<string, string>) => {
        const response = await fetch(path, {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const result = (await response.json()) as {
          message?: string;
          error?: string;
          autoSignedIn?: boolean;
        };
        if (!response.ok) throw new Error(result.error || "Authentication request failed.");
        return result;
      };

      if (mode === "reset-request") {
        if (!submittedEmail) throw new Error("Enter the email address for your account.");
        const result = await requestAuth("/api/auth/password-reset", { email: submittedEmail });
        setMessage(
          result.message || "If the account is eligible, a password reset link will be sent.",
        );
        return;
      }

      if (mode === "update-password") {
        const confirmPassword = String(formData.get("confirmPassword") ?? "");
        if (!passwordResetToken) throw new Error("The password reset link is invalid or expired.");
        if (password.length < 12)
          throw new Error("Your password must contain at least 12 characters.");
        if (password !== confirmPassword) throw new Error("The passwords do not match.");
        const result = await requestAuth("/api/auth/password-reset/confirm", {
          token: passwordResetToken,
          password,
        });
        setMessage(result.message || "Password updated. You can now sign in.");
        setPasswordResetCompleted(true);
        onPasswordResetComplete();
        return;
      }

      if (mode === "verify-email") {
        if (!emailVerificationToken)
          throw new Error("The verification link is invalid or expired.");
        await requestAuth("/api/auth/verify-email", { token: emailVerificationToken });
        await onComplete();
        return;
      }

      if (mode === "admin") {
        if (!submittedEmail || !password) {
          throw new Error("Enter your admin username/email and password.");
        }
        await adminRequest<{ ok: boolean }>("/api/admin/session", {
          method: "POST",
          body: JSON.stringify({ email: submittedEmail, password }),
        });
        await onAdminComplete?.();
        return;
      }

      if (mode === "signup") {
        const fullName = String(formData.get("fullName") ?? "").trim();
        const company = String(formData.get("company") ?? "").trim();
        if (!fullName) throw new Error("Enter your full name.");
        if (password.length < 12)
          throw new Error("Your password must contain at least 12 characters.");
        const result = await requestAuth("/api/auth/signup", {
          email: submittedEmail,
          password,
          fullName,
          companyName: company,
        });
        if (result.autoSignedIn) {
          await onComplete();
          return;
        }
        setMessage(result.message || "Check your email for a verification link.");
        return;
      } else {
        await requestAuth("/api/auth/login", {
          email: submittedEmail,
          password,
        });
      }
      await onComplete();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };

  const heading =
    mode === "signin"
      ? "Sign in to your account"
      : mode === "signup"
        ? "Create your account"
        : mode === "admin"
          ? "Administrator sign in"
          : mode === "reset-request"
            ? "Reset your password"
            : mode === "update-password"
              ? "Choose a new password"
              : "Verify your email";
  const description =
    mode === "admin"
      ? "Sign in with your administrator credentials to manage the catalog."
      : mode === "reset-request"
        ? "Enter the email address linked to your account and we’ll send a reset link."
        : mode === "update-password"
          ? "Choose a new password with at least 12 characters."
          : mode === "verify-email"
            ? "Confirm your email address to activate your LeadMarket account."
            : "Save your account details and view your database orders.";

  const brandHeading =
    mode === "signin"
      ? "Access your business databases in seconds"
      : mode === "signup"
        ? "Build your pipeline with verified B2B data"
        : mode === "admin"
          ? "Manage your LeadMarket control center"
          : "Secure account access";
  const authBenefits =
    mode === "admin"
      ? [
          "Upload & publish .csv / .xlsx database files",
          "Manage customers, orders & wallet approvals",
          "Review sample requests & contact messages",
          "Protected HttpOnly admin session security",
        ]
      : [
          "Instant Excel & CSV downloads",
          "Preview samples before buying",
          "Secure wallet & order history",
          "Protected account & session security",
        ];

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="lm-dialog lm-auth-dialog">
        <div className="lm-auth-split">
          <div className="lm-auth-brand-panel">
            <span className="lm-auth-brand-kicker">LEADMARKET</span>
            <h2>{brandHeading}</h2>
            <ul className="lm-auth-benefits">
              {authBenefits.map((item) => (
                <li key={item}>
                  <span className="lm-auth-benefit-check" aria-hidden="true">
                    <Check size={13} strokeWidth={2.75} />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
            <p className="lm-auth-brand-foot">
              <ShieldCheck size={14} /> Private files · Transparent pricing
            </p>
          </div>

          <div className="lm-auth-form-panel">
            <DialogHeader className="lm-dialog-heading lm-auth-heading">
              <span className="lm-kicker">
                {mode === "signin"
                  ? "WELCOME BACK"
                  : mode === "signup"
                    ? "GET STARTED"
                    : mode === "admin"
                      ? "ADMINISTRATOR ACCESS"
                      : mode === "reset-request"
                        ? "ACCOUNT RECOVERY"
                        : mode === "verify-email"
                          ? "VERIFY YOUR ACCOUNT"
                          : "SECURE YOUR ACCOUNT"}
              </span>
              <DialogTitle>{heading}</DialogTitle>
              <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {(mode === "signin" || mode === "signup" || mode === "admin") && (
              <div className="lm-auth-tabs lm-auth-tabs-3" role="tablist" aria-label="Authentication mode">
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signin"}
                  className={mode === "signin" ? "active" : ""}
                  onClick={() => onModeChange("signin")}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "signup"}
                  className={mode === "signup" ? "active" : ""}
                  onClick={() => onModeChange("signup")}
                >
                  Create account
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "admin"}
                  className={mode === "admin" ? "active" : ""}
                  onClick={() => onModeChange("admin")}
                >
                  Admin
                </button>
              </div>
            )}
            <form key={mode} className="lm-form lm-auth-form" onSubmit={(event) => void submit(event)}>
              {mode === "signup" && (
                <div className="lm-auth-row-2">
                  <label className="lm-auth-field">
                    <span className="lm-auth-label-row">
                      <span>Full name</span>
                    </span>
                    <div className="lm-input-icon-wrap">
                      <User size={16} />
                      <Input
                        name="fullName"
                        autoComplete="name"
                        placeholder="Your full name"
                        required
                        maxLength={120}
                      />
                    </div>
                  </label>
                  <label className="lm-auth-field">
                    <span className="lm-auth-label-row">
                      <span>
                        Company <span className="lm-optional">(optional)</span>
                      </span>
                    </span>
                    <div className="lm-input-icon-wrap">
                      <Building2 size={16} />
                      <Input
                        name="company"
                        autoComplete="organization"
                        placeholder="Company name"
                        maxLength={160}
                      />
                    </div>
                  </label>
                </div>
              )}
              {(mode === "signin" || mode === "signup" || mode === "reset-request" || mode === "admin") && (
                <label className="lm-auth-field">
                  <span className="lm-auth-label-row">
                    <span>{mode === "admin" ? "Username or admin email" : "Work email"}</span>
                  </span>
                  <div className="lm-input-icon-wrap">
                    {mode === "admin" ? <ShieldCheck size={16} /> : <Mail size={16} />}
                    <Input
                      name="email"
                      type={mode === "admin" ? "text" : "email"}
                      autoComplete={mode === "admin" ? "username" : "email"}
                      placeholder={mode === "admin" ? "admin@yourdomain.com" : "you@company.com"}
                      required
                      maxLength={254}
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                    />
                  </div>
                </label>
              )}
              {(mode === "signin" ||
                mode === "signup" ||
                mode === "admin" ||
                (mode === "update-password" && !passwordResetCompleted)) && (
                <label className="lm-auth-field">
                  <span className="lm-auth-label-row">
                    <span>{mode === "update-password" ? "New password" : "Password"}</span>
                    {mode === "signin" && (
                      <button
                        className="lm-auth-link"
                        type="button"
                        onClick={() => onModeChange("reset-request")}
                      >
                        Forgot password?
                      </button>
                    )}
                    {mode === "signup" && (
                      <span className="lm-auth-hint">Min. 12 characters</span>
                    )}
                  </span>
                  <span className="lm-input-icon-wrap lm-admin-password-entry">
                    <LockKeyhole size={16} />
                    <Input
                      name="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete={
                        mode === "signin" || mode === "admin" ? "current-password" : "new-password"
                      }
                      placeholder={
                        mode === "signin" || mode === "admin"
                          ? "Enter your password"
                          : "Create a strong password"
                      }
                      minLength={mode === "signin" || mode === "admin" ? undefined : 12}
                      required
                    />
                    <button
                      className="lm-password-toggle"
                      type="button"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                </label>
              )}
              {mode === "update-password" && !passwordResetCompleted && (
                <label className="lm-auth-field">
                  <span className="lm-auth-label-row">
                    <span>Confirm new password</span>
                  </span>
                  <span className="lm-input-icon-wrap lm-admin-password-entry">
                    <LockKeyhole size={16} />
                    <Input
                      name="confirmPassword"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Re-enter your new password"
                      minLength={12}
                      required
                    />
                    <button
                      className="lm-password-toggle"
                      type="button"
                      aria-label={showPassword ? "Hide passwords" : "Show passwords"}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </span>
                </label>
              )}
              {mode === "reset-request" && (
                <button
                  className="lm-auth-link lm-auth-back-link"
                  type="button"
                  onClick={() => onModeChange("signin")}
                >
                  Back to sign in
                </button>
              )}
              {mode === "verify-email" && (
                <p className="lm-muted">This one-time verification link expires after 24 hours.</p>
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
              <Button
                className="lm-primary-button lm-full-button lm-auth-submit"
                type={mode === "update-password" && passwordResetCompleted ? "button" : "submit"}
                disabled={busy}
                onClick={
                  mode === "update-password" && passwordResetCompleted
                    ? () => onModeChange("signin")
                    : undefined
                }
              >
                {busy ? <LoaderCircle className="lm-spinner" size={16} /> : null}
                {busy
                  ? "Please wait…"
                  : mode === "update-password" && passwordResetCompleted
                    ? "Back to sign in"
                    : mode === "signin"
                      ? "Sign in"
                      : mode === "signup"
                        ? "Create account"
                        : mode === "admin"
                          ? "Sign in to admin"
                          : mode === "reset-request"
                            ? "Send reset link"
                            : mode === "update-password"
                              ? "Update password"
                              : "Verify email"}
              </Button>
              {(mode === "signin" || mode === "signup" || mode === "admin") && (
                <p className="lm-form-footnote">
                  <ShieldCheck size={14} />
                  {mode === "admin"
                    ? "Role-protected administrator session backed by MongoDB."
                    : "Your account is managed securely by LeadMarket."}
                </p>
              )}
            </form>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const CONTACT_TOPICS = [
  "Custom list request",
  "Sample CSV question",
  "Billing / Receipt",
  "Bulk / Enterprise pack",
] as const;

function ContactPage() {
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [subject, setSubject] = useState("");
  const [messageLength, setMessageLength] = useState(0);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const formEl = event.currentTarget;
    const formData = new FormData(formEl);
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const trimmedSubject = subject.trim();
    const message = String(formData.get("message") ?? "").trim();

    setError("");
    setNotice("");
    setBusy(true);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, subject: trimmedSubject, message }),
      });
      const result = (await response.json()) as { message?: string; error?: string };
      if (!response.ok) {
        throw new Error(result.error || "Could not send your message. Please try again.");
      }
      setNotice(result.message || "Message sent! Our team will get back to you shortly.");
      formEl.reset();
      setSubject("");
      setMessageLength(0);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not send your message. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="lm-contact-hero">
      <div className="lm-contact-hero-inner">
        <div className="lm-contact-hero-copy">
          <span className="lm-eyebrow">
            <Sparkles size={14} /> Contact LeadMarket
          </span>
          <h1>
            Let&apos;s find the right{" "}
            <span className="lm-contact-highlight">data for you.</span>
          </h1>
          <p>
            Have a question about a database, custom industry filters, sample previews, or an order
            receipt? Send a message and our team will reply quickly.
          </p>

          <div className="lm-contact-hero-points">
            <div>
              <span className="lm-contact-point-icon">
                <Mail size={16} />
              </span>
              <span>
                <strong>hello@leadmarket.in</strong>
                <small>Direct support inbox</small>
              </span>
            </div>
            <div>
              <span className="lm-contact-point-icon">
                <BadgeCheck size={16} />
              </span>
              <span>
                <strong>2–4 business hours</strong>
                <small>Mon–Sat · 10 AM – 7 PM IST</small>
              </span>
            </div>
            <div>
              <span className="lm-contact-point-icon">
                <ShieldCheck size={16} />
              </span>
              <span>
                <strong>Private &amp; secure</strong>
                <small>Never send passwords or full card details</small>
              </span>
            </div>
          </div>
        </div>

        <div className="lm-contact-glass-card">
          {notice ? (
            <div className="lm-contact-v2-success" role="status">
              <span className="lm-contact-v2-success-icon">
                <Check size={28} strokeWidth={2.6} />
              </span>
              <h2>Message received!</h2>
              <p>{notice}</p>
              <Button
                type="button"
                className="lm-primary-button lm-contact-bento-submit"
                onClick={() => setNotice("")}
              >
                Send another message
              </Button>
            </div>
          ) : (
            <form className="lm-contact-v2-form" onSubmit={(event) => void submit(event)}>
              <div className="lm-contact-glass-head">
                <span className="lm-kicker">SEND A MESSAGE</span>
                <h2>Tell us how we can help</h2>
              </div>

              <div className="lm-contact-v2-topics" role="group" aria-label="Quick topics">
                {CONTACT_TOPICS.map((topic) => (
                  <button
                    key={topic}
                    type="button"
                    className={`lm-contact-topic-chip${subject === topic ? " active" : ""}`}
                    onClick={() => setSubject(topic)}
                  >
                    {topic}
                  </button>
                ))}
              </div>

              <div className="lm-contact-v2-row">
                <label className="lm-contact-v2-field">
                  <span>
                    Your name <em>*</em>
                  </span>
                  <div className="lm-input-icon-wrap">
                    <User size={16} />
                    <Input
                      name="name"
                      autoComplete="name"
                      placeholder="Rohan Mehta"
                      required
                      maxLength={120}
                    />
                  </div>
                </label>

                <label className="lm-contact-v2-field">
                  <span>
                    Work email <em>*</em>
                  </span>
                  <div className="lm-input-icon-wrap">
                    <Mail size={16} />
                    <Input
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="you@company.com"
                      required
                      maxLength={254}
                    />
                  </div>
                </label>
              </div>

              <label className="lm-contact-v2-field">
                <span>
                  Subject <em>*</em>
                </span>
                <div className="lm-input-icon-wrap">
                  <MessageSquare size={16} />
                  <Input
                    name="subject"
                    placeholder="What can we help you with?"
                    required
                    maxLength={140}
                    value={subject}
                    onChange={(event) => setSubject(event.target.value)}
                  />
                </div>
              </label>

              <label className="lm-contact-v2-field">
                <span className="lm-contact-v2-label-split">
                  <span>
                    Message <em>*</em>
                  </span>
                  <small>{messageLength}/5000</small>
                </span>
                <textarea
                  name="message"
                  rows={4}
                  placeholder="Share the industry, city, lead count, or order details…"
                  required
                  maxLength={5000}
                  onChange={(event) => setMessageLength(event.target.value.length)}
                />
              </label>

              {error && (
                <p className="lm-form-error" role="alert">
                  {error}
                </p>
              )}

              <Button
                className="lm-primary-button lm-contact-hero-submit"
                type="submit"
                disabled={busy}
              >
                {busy ? <LoaderCircle className="lm-spinner" size={16} /> : null}
                {busy ? "Sending message…" : "Send message"} {!busy && <ArrowRight size={16} />}
              </Button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}

function AdminLoginPage({
  onAuthorized,
  demoAdminAccess,
}: {
  onAuthorized: () => Promise<void>;
  demoAdminAccess?: { username: string; password: string } | null | undefined;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    try {
      await adminRequest<{ ok: boolean }>("/api/admin/session", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      await onAuthorized();
    } catch (submitError) {
      setError(getErrorMessage(submitError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="lm-app lm-admin-login-page">
      <header className="lm-admin-login-header">
        <Link className="lm-brand" href="/" aria-label="LeadMarket home">
          <span className="lm-brand-mark">
            <Database size={22} strokeWidth={2.5} />
          </span>
          <span>
            <strong>leadmarket</strong>
            <small>BUSINESS DATA, BETTER DECISIONS</small>
          </span>
        </Link>
        <Link href="/">Back to storefront</Link>
      </header>
      <div className="lm-admin-login-layout">
        <section className="lm-admin-login-intro">
          <span className="lm-kicker">LEADMARKET CONTROL CENTER</span>
          <h1>Everything you need to run your catalog.</h1>
          <p>
            Manage products, orders, and business data from one secure workspace built for your
            team.
          </p>
          <span className="lm-admin-login-security">
            <ShieldCheck size={18} /> Protected administrator access
          </span>
        </section>
        <section className="lm-admin-login-card">
          <span className="lm-kicker">ADMINISTRATOR ACCESS</span>
          <h2>Welcome back</h2>
          <p>Sign in with an administrator account to continue.</p>
          {demoAdminAccess && (
            <aside className="lm-admin-demo-credentials">
              <h3>Local demo access</h3>
              <div className="lm-demo-credential-row">
                <span>Username</span>
                <code>{demoAdminAccess.username}</code>
              </div>
              <div className="lm-demo-credential-row">
                <span>Password</span>
                <code>{demoAdminAccess.password}</code>
              </div>
              <p className="lm-admin-demo-note">
                Development only. These credentials are not suitable for a production store.
              </p>
            </aside>
          )}
          <form className="lm-form" onSubmit={(event) => void submit(event)}>
            <label>
              Username or admin email
              <Input
                name="email"
                type="text"
                autoComplete="username"
                required
                maxLength={254}
                placeholder="Enter your username"
              />
            </label>
            <label>
              Password
              <span className="lm-admin-password-entry">
                <Input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="lm-password-toggle"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>
            {error && (
              <p className="lm-form-error" role="alert">
                {error}
              </p>
            )}
            <Button className="lm-primary-button lm-full-button" type="submit" disabled={busy}>
              {busy ? <LoaderCircle className="lm-spinner" size={16} /> : null}
              {busy ? "Verifying access…" : "Sign in to admin"}
            </Button>
          </form>
        </section>
      </div>
    </main>
  );
}

type DemoWorkspaceProduct = {
  id: string;
  name: string;
  description: string;
  category: string;
  records: number;
  location: string;
  originalPrice: number;
  sellingPrice: number;
  updatedAt: string;
  published: boolean;
  fullFile: { name: string; size: number } | null;
  sampleFile: { name: string; size: number } | null;
  imageFile: string;
};

type DemoWorkspaceOrder = {
  id: string;
  customer: string;
  productId: string;
  amount: number;
  date: string;
  payment: "Pending verification" | "Failed";
  transactionId: string;
  status: "Pending" | "Processing" | "Cancelled";
};

type DemoWorkspaceCoupon = {
  id: string;
  code: string;
  kind: "percent" | "fixed";
  value: number;
  starts: string;
  expires: string;
  limit: number;
  active: boolean;
};

function AdminWorkspaceTopbar({
  demo = false,
  onLogout,
}: {
  demo?: boolean;
  onLogout?: () => Promise<void>;
}) {
  const [logoutError, setLogoutError] = useState("");

  const logout = async () => {
    if (!onLogout) return;
    setLogoutError("");
    try {
      await onLogout();
    } catch (error) {
      setLogoutError(getErrorMessage(error));
    }
  };

  return (
    <div className="lm-admin-fullpage-topbar">
      <Link className="lm-brand" href="/" aria-label="LeadMarket home">
        <span className="lm-brand-mark">
          <Database size={22} strokeWidth={2.5} />
        </span>
        <span>
          <strong>leadmarket</strong>
          <small>BUSINESS DATA, BETTER DECISIONS</small>
        </span>
      </Link>
      <div className="lm-admin-route-meta">
        <span className="lm-admin-route-status">
          <span /> {demo ? "Demo workspace" : "Secure admin session"}
        </span>
        {!demo && onLogout && (
          <button type="button" onClick={() => void logout()}>
            <LogOut size={14} /> Sign out
          </button>
        )}
        <Link href="/">Back to storefront</Link>
      </div>
      {logoutError && (
        <p className="lm-form-error" role="alert">
          {logoutError}
        </p>
      )}
    </div>
  );
}

function AccountDialog({
  open,
  session,
  onClose,
  onSignOut,
  onProfileUpdated,
  onSignIn,
}: {
  open: boolean;
  session: BuyerSession | null;
  onClose: () => void;
  onSignOut: () => Promise<void>;
  onProfileUpdated: (user: BuyerSession["user"]) => void;
  onSignIn: () => void;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [ordersError, setOrdersError] = useState("");
  const [downloadMessage, setDownloadMessage] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState("");
  const [profileIsError, setProfileIsError] = useState(false);

  const displayName = String(
    session?.user.user_metadata["full_name"] || session?.user.email?.split("@")[0] || "Account",
  ).trim();
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "LM";
  const paidOrdersCount = orders.filter(
    (order) => order.payment_mode !== "demo" && order.payment_status === "paid",
  ).length;

  useEffect(() => {
    if (!open || !session) return;
    let active = true;
    setOrdersLoading(true);
    setOrdersError("");
    void fetch("/api/customer/orders", {
      credentials: "same-origin",
      cache: "no-store",
    })
      .then(async (response) => {
        const result = (await response.json()) as { orders?: Order[]; error?: string };
        if (!response.ok) throw new Error(result.error || "Could not load your orders.");
        if (!Array.isArray(result.orders)) throw new Error("The orders response is invalid.");
        if (active) setOrders(result.orders);
      })
      .catch((error: unknown) => {
        if (active) setOrdersError(getErrorMessage(error));
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, session]);

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingProfile(true);
    setProfileMessage("");
    setProfileIsError(false);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/session", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: String(form.get("fullName") ?? "").trim(),
          companyName: String(form.get("company") ?? "").trim(),
        }),
      });
      const result = (await response.json()) as { user?: BuyerSession["user"]; error?: string };
      if (!response.ok || !result.user) {
        throw new Error(result.error || "Your profile could not be updated.");
      }
      onProfileUpdated(result.user);
      setProfileIsError(false);
      setProfileMessage("Your account profile was updated.");
    } catch (error) {
      setProfileIsError(true);
      setProfileMessage(getErrorMessage(error));
    } finally {
      setSavingProfile(false);
    }
  };

  const downloadPurchasedDatabase = async (order: Order) => {
    setDownloadMessage("");
    if (order.payment_mode === "demo") {
      setDownloadMessage(
        "This demo order has not been paid. Full database downloads remain locked until a payment provider verifies the purchase.",
      );
      return;
    }
    try {
      const response = await fetch(
        `/api/customer/orders/${encodeURIComponent(order.id)}/download`,
        { credentials: "same-origin", cache: "no-store" },
      );
      const result = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !result.url) {
        throw new Error(result.error || "No database file is available for this order.");
      }
      window.location.assign(result.url);
    } catch (error) {
      setDownloadMessage(getErrorMessage(error));
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="lm-dialog lm-account-dialog">
        {session ? (
          <div className="lm-account-hero">
            <div className="lm-account-hero-left">
              <div className="lm-account-avatar" aria-hidden="true">
                {initials}
              </div>
              <div className="lm-account-hero-copy">
                <span className="lm-account-kicker">YOUR ACCOUNT</span>
                <DialogTitle className="lm-account-hero-title">Account &amp; orders</DialogTitle>
                <DialogDescription className="lm-account-hero-email">
                  {session.user.email}
                </DialogDescription>
              </div>
            </div>
            <div className="lm-account-hero-stats">
              <div>
                <strong>{orders.length}</strong>
                <small>Orders</small>
              </div>
              <div>
                <strong>{paidOrdersCount}</strong>
                <small>Paid</small>
              </div>
            </div>
          </div>
        ) : (
          <DialogHeader className="lm-dialog-heading lm-account-locked-head">
            <span className="lm-kicker">YOUR ACCOUNT</span>
            <DialogTitle>Your account</DialogTitle>
            <DialogDescription>Sign in to view your account.</DialogDescription>
          </DialogHeader>
        )}

        {!session ? (
          <div className="lm-state lm-account-locked">
            <LockKeyhole size={24} />
            <h3>Sign in to continue</h3>
            <p>Your account, orders and download access are available after sign in.</p>
            <Button className="lm-primary-button" onClick={onSignIn}>
              Sign in
            </Button>
          </div>
        ) : (
          <div className="lm-account-body">
            <div className="lm-account-content">
              <section className="lm-account-section">
                <div className="lm-account-section-head">
                  <h3>Profile details</h3>
                  <small className="lm-account-section-hint">Shown on receipts &amp; reviews</small>
                </div>
                <form
                  className="lm-form lm-profile-form"
                  onSubmit={(event) => void saveProfile(event)}
                >
                  <label className="lm-account-field">
                    <span>Full name</span>
                    <div className="lm-account-input-wrap">
                      <User size={15} aria-hidden="true" />
                      <Input
                        name="fullName"
                        autoComplete="name"
                        maxLength={120}
                        placeholder="Your full name"
                        defaultValue={String(session.user.user_metadata["full_name"] ?? "")}
                      />
                    </div>
                  </label>
                  <label className="lm-account-field">
                    <span>Company</span>
                    <div className="lm-account-input-wrap">
                      <Building2 size={15} aria-hidden="true" />
                      <Input
                        name="company"
                        autoComplete="organization"
                        maxLength={160}
                        placeholder="Company name"
                        defaultValue={String(session.user.user_metadata["company_name"] ?? "")}
                      />
                    </div>
                  </label>
                  {profileMessage && (
                    <p
                      className={profileIsError ? "lm-form-error" : "lm-form-success"}
                      role="status"
                    >
                      {profileMessage}
                    </p>
                  )}
                  <div className="lm-profile-actions">
                    <Button
                      className="lm-primary-button lm-account-save-btn"
                      type="submit"
                      disabled={savingProfile}
                    >
                      {savingProfile ? (
                        <>
                          <LoaderCircle className="lm-spinner" size={14} /> Saving…
                        </>
                      ) : (
                        <>
                          <Check size={14} /> Save profile
                        </>
                      )}
                    </Button>
                  </div>
                </form>
              </section>

              <section className="lm-account-section">
                <div className="lm-account-section-head">
                  <h3>My orders &amp; databases</h3>
                  <span className="lm-account-count-pill">{orders.length}</span>
                </div>
                <p className="lm-muted">
                  Existing orders are listed below. For CRM notes, receipts, reviews, and wallet
                  purchases, open your full dashboard.
                </p>
                {ordersLoading && (
                  <p className="lm-inline-loading">
                    <LoaderCircle className="lm-spinner" size={16} /> Loading your orders…
                  </p>
                )}
                {ordersError && (
                  <p className="lm-form-error" role="alert">
                    Could not load orders: {ordersError}
                  </p>
                )}
                {orders.length ? (
                  <div className="lm-order-list">
                    {!ordersLoading &&
                      !ordersError &&
                      orders.map((order) => {
                        const isDemo = order.payment_mode === "demo";
                        const isPaid = !isDemo && order.payment_status === "paid";
                        const statusClass = isDemo
                          ? "lm-status-demo"
                          : isPaid
                            ? "lm-status-paid"
                            : "lm-status-pending";
                        return (
                          <article className="lm-order-row" key={order.id}>
                            <span
                              className={`lm-order-icon${isPaid ? " is-paid" : " is-pending"}`}
                            >
                              <FileSpreadsheet size={18} />
                            </span>
                            <span className="lm-order-info">
                              <strong title={order.product?.name ?? "Business database"}>
                                {order.product?.name ?? "Business database"}
                              </strong>
                              <small>
                                {new Date(order.created_at).toLocaleDateString("en-IN", {
                                  day: "2-digit",
                                  month: "short",
                                  year: "numeric",
                                })}{" "}
                                · {money(order.amount)}
                              </small>
                            </span>
                            <span className={`lm-order-status ${statusClass}`}>
                              {isDemo ? "Demo" : order.payment_status}
                            </span>
                            <Button
                              variant="outline"
                              size="sm"
                              className={`lm-order-download-btn${isPaid ? " is-ready" : ""}`}
                              onClick={() => void downloadPurchasedDatabase(order)}
                              disabled={isDemo || !isPaid}
                            >
                              <Download size={13} />
                              {isPaid ? "Download" : "Locked"}
                            </Button>
                          </article>
                        );
                      })}
                  </div>
                ) : (
                  !ordersLoading && (
                    <div className="lm-empty-orders">
                      No existing orders found. Completed purchases appear here and in your
                      dashboard.
                    </div>
                  )
                )}
                {downloadMessage && (
                  <p className="lm-form-error" role="status">
                    {downloadMessage}
                  </p>
                )}
              </section>
            </div>

            <footer className="lm-account-footer">
              <Button className="lm-signout" variant="outline" onClick={() => void onSignOut()}>
                <LogOut size={14} /> Sign out
              </Button>
              <Link
                href="/dashboard"
                className="lm-account-dashboard-link"
                onClick={onClose}
              >
                <LayoutDashboard size={14} /> Open dashboard
                <ArrowRight size={14} />
              </Link>
            </footer>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CheckoutDialog({
  product,
  walletBalancePaise,
  error,
  alreadyPurchased,
  busy,
  isAdmin = false,
  hasBuyerSession = false,
  onClose,
  onComplete,
  onPayWithRazorpay,
  onSample,
}: {
  product: Product | null;
  walletBalancePaise: number | null;
  error: string;
  alreadyPurchased: boolean;
  busy: boolean;
  isAdmin?: boolean;
  hasBuyerSession?: boolean;
  onClose: () => void;
  onComplete: () => void;
  onPayWithRazorpay: () => void;
  onSample?: () => void;
}) {
  const pricePaise = product ? Math.round(product.selling_price * 100) : 0;
  const adminDirectMode = isAdmin && !hasBuyerSession;
  return (
    <Dialog open={Boolean(product)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="lm-dialog lm-checkout-dialog">
        {product && adminDirectMode ? (
          <>
            <DialogHeader className="lm-dialog-heading">
              <span className="lm-kicker">ADMIN ACCESS</span>
              <DialogTitle>{product.name}</DialogTitle>
              <DialogDescription>
                Signed in as administrator — no customer login or checkout required.
              </DialogDescription>
            </DialogHeader>
            <div className="lm-checkout-summary">
              <span>Listing price</span>
              <strong>{money(product.selling_price)}</strong>
            </div>
            <div className="lm-checkout-actions">
              {product.database_available && (
                <Button
                  className="lm-primary-button lm-full-button"
                  onClick={() => {
                    window.location.assign(
                      `/api/admin/product-files/download?productId=${encodeURIComponent(product.id)}`,
                    );
                  }}
                >
                  <Download size={16} />
                  Download full database
                </Button>
              )}
              {product.sample_enabled && onSample && (
                <Button variant="outline" className="lm-full-button" onClick={onSample}>
                  <ArrowDownToLine size={16} />
                  Download sample CSV
                </Button>
              )}
              <Button variant="outline" className="lm-full-button" asChild>
                <Link href="/admin" onClick={onClose}>
                  <ShieldCheck size={16} />
                  Manage in Admin workspace
                </Link>
              </Button>
              <Button variant="ghost" className="lm-full-button" onClick={onClose}>
                Close
              </Button>
            </div>
          </>
        ) : (
          product && (
          <>
            <DialogHeader className="lm-dialog-heading">
              <span className="lm-kicker">SECURE CHECKOUT</span>
              <DialogTitle>Complete your purchase</DialogTitle>
              <DialogDescription>
                {product.name} · {money(product.selling_price)}
              </DialogDescription>
            </DialogHeader>
            <div className="lm-checkout-notice" role="status">
              <span className="lm-checkout-notice-icon">
                <LockKeyhole size={21} />
              </span>
              <div>
                <strong>Pay the exact listing price directly with Razorpay.</strong>
                <p>
                  Checkout charges exactly {money(product.selling_price)} (verified server-side) and
                  unlocks instant download access in your dashboard right after payment.
                </p>
              </div>
            </div>
            <div className="lm-checkout-summary">
              <span>{product.name}</span>
              <strong>{money(product.selling_price)}</strong>
            </div>
            <div className="lm-checkout-wallet">
              <span>Available wallet balance</span>
              <strong>
                {walletBalancePaise === null ? "Unavailable" : moneyPaise(walletBalancePaise)}
              </strong>
              <span>Amount to pay</span>
              <strong>{money(product.selling_price)}</strong>
            </div>
            {alreadyPurchased && (
              <p className="lm-form-error" role="status">
                This database is already in your purchases.
              </p>
            )}
            {error && (
              <p className="lm-form-error" role="alert">
                {error}
              </p>
            )}
            <div className="lm-checkout-actions">
              <Button
                className="lm-primary-button lm-full-button"
                onClick={onPayWithRazorpay}
                disabled={alreadyPurchased || busy || pricePaise <= 0}
              >
                <CreditCard size={16} />
                {busy
                  ? "Processing…"
                  : `Pay ${money(product.selling_price)} with Razorpay`}
              </Button>
              <Button
                variant="outline"
                className="lm-full-button"
                onClick={onComplete}
                disabled={
                  alreadyPurchased ||
                  walletBalancePaise === null ||
                  walletBalancePaise < pricePaise ||
                  busy
                }
              >
                Pay from wallet
              </Button>
              <Button variant="ghost" className="lm-full-button" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}

type AdminProductForm = {
  name: string;
  categoryId: string;
  description: string;
  recordCount: string;
  location: string;
  originalPrice: string;
  sellingPrice: string;
  isDemo: boolean;
  isPublished: boolean;
  sampleEnabled: boolean;
};

type AdminTab =
  | "overview"
  | "upload"
  | "products"
  | "categories"
  | "customers"
  | "orders"
  | "sample-requests"
  | "messages";

type ManagedFile = {
  path: string;
  name: string;
  kind: "database" | "sample";
  size: number | null;
  uploadedAt: string | null;
};

const formatFileSize = (size: number | null) => {
  if (size === null || !Number.isFinite(size)) return "Size unavailable";
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

const csvValue = (value: string | number) => `"${String(value).replaceAll('"', '""')}"`;

const emptyProductForm: AdminProductForm = {
  name: "",
  categoryId: "",
  description: "",
  recordCount: "",
  location: "",
  originalPrice: "",
  sellingPrice: "",
  isDemo: true,
  isPublished: false,
  sampleEnabled: true,
};

function StatCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: string | number;
  detail?: string;
  icon?: typeof Database;
}) {
  return (
    <div className={Icon ? "lm-stat-card lm-stat-card-icon" : "lm-stat-card"}>
      {Icon && (
        <div className="lm-stat-icon">
          <Icon size={18} />
        </div>
      )}
      <span>{value}</span>
      <small>{label}</small>
      {detail && <small className="lm-stat-detail">{detail}</small>}
    </div>
  );
}

function DateRangeFilter({
  from,
  to,
  onFromChange,
  onToChange,
}: {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
}) {
  return (
    <div className="lm-date-range">
      <label>
        <span>From</span>
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(event) => onFromChange(event.target.value)}
        />
      </label>
      <label>
        <span>To</span>
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(event) => onToChange(event.target.value)}
        />
      </label>
    </div>
  );
}

function AdminDialog({
  open,
  fullPage = false,
  categories,
  products,
  catalogError,
  onClose,
  onCatalogChange,
  onLogout,
  onPreview,
}: {
  open: boolean;
  fullPage?: boolean;
  categories: Category[];
  products: Product[];
  catalogError: string;
  onClose: () => void;
  onCatalogChange: () => Promise<void>;
  onLogout: () => Promise<void>;
  onPreview: (product: Product) => void;
}) {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [formMode, setFormMode] = useState<"closed" | "new" | "edit">("closed");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<AdminProductForm>(emptyProductForm);
  const [databaseFile, setDatabaseFile] = useState<File | null>(null);
  const [sampleFile, setSampleFile] = useState<File | null>(null);
  const [unpublishOthers, setUnpublishOthers] = useState(false);
  const [managedFiles, setManagedFiles] = useState<ManagedFile[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [fileError, setFileError] = useState("");
  const [fileBusy, setFileBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [adminError, setAdminError] = useState("");
  const [adminMessage, setAdminMessage] = useState("");
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersError, setOrdersError] = useState("");
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [adminSummary, setAdminSummary] = useState<{
    customers: number | null;
    newSampleRequests: number;
    unreadMessages: number;
    pendingTopups: number;
  }>({
    customers: null,
    newSampleRequests: 0,
    unreadMessages: 0,
    pendingTopups: 0,
  });
  const [newCategory, setNewCategory] = useState("");
  const [categoryBusy, setCategoryBusy] = useState(false);
  const [categoryError, setCategoryError] = useState("");
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [productStatus, setProductStatus] = useState("all");
  const [orderSearch, setOrderSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [orderSort, setOrderSort] = useState<"newest" | "oldest" | "amount">("newest");

  useEffect(() => {
    if (!open) return;
    let active = true;
    setOrdersLoading(true);
    setOrdersError("");
    void (async () => {
      try {
        const allOrders: Order[] = [];
        const result = await adminRequest<{ orders: Order[] }>("/api/admin/orders");
        allOrders.push(...result.orders);
        if (active) setOrders(allOrders);
      } catch (error) {
        if (active) setOrdersError(getErrorMessage(error));
      } finally {
        if (active) setOrdersLoading(false);
      }
    })();
    void (async () => {
      try {
        const summary = await adminRequest<{
          customers: number;
          newSampleRequests: number;
          unreadMessages: number;
          pendingTopups: number;
        }>("/api/admin/summary");
        if (active) setAdminSummary(summary);
      } catch {
        // Leave default summary counts if unavailable
      }
    })();
    return () => {
      active = false;
    };
  }, [open]);

  const filteredProducts = useMemo(() => {
    const search = productSearch.trim().toLowerCase();
    return products.filter((product) => {
      const matchesSearch =
        !search ||
        `${product.name} ${product.description} ${product.category?.name ?? ""}`
          .toLowerCase()
          .includes(search);
      const matchesStatus =
        productStatus === "all" ||
        (productStatus === "published" && product.is_published) ||
        (productStatus === "unpublished" && !product.is_published) ||
        (productStatus === "demo" && product.is_demo);
      return matchesSearch && matchesStatus;
    });
  }, [products, productSearch, productStatus]);

  const filteredOrders = useMemo(() => {
    const search = orderSearch.trim().toLowerCase();
    return orders
      .filter((order) => {
        const orderDate = order.created_at.slice(0, 10);
        const matchesDate =
          (!dateFrom || orderDate >= dateFrom) && (!dateTo || orderDate <= dateTo);
        const matchesSearch =
          !search ||
          `${order.id} ${order.user_id} ${order.customer?.fullName ?? ""} ${order.customer?.email ?? ""} ${order.product?.name ?? ""} ${order.payment_status}`
            .toLowerCase()
            .includes(search);
        return matchesDate && matchesSearch;
      })
      .sort((left, right) => {
        if (orderSort === "amount") return right.amount - left.amount;
        const difference =
          new Date(right.created_at).getTime() - new Date(left.created_at).getTime();
        return orderSort === "newest" ? difference : -difference;
      });
  }, [orders, orderSearch, dateFrom, dateTo, orderSort]);

  const reportOrders = useMemo(
    () =>
      orders.filter((order) => {
        const orderDate = order.created_at.slice(0, 10);
        return (!dateFrom || orderDate >= dateFrom) && (!dateTo || orderDate <= dateTo);
      }),
    [orders, dateFrom, dateTo],
  );

  const loadProductFiles = async (productId: string) => {
    setFilesLoading(true);
    setFileError("");
    setManagedFiles([]);
    try {
      const result = await adminRequest<{ files: ManagedFile[] }>(
        `/api/admin/product-files?productId=${encodeURIComponent(productId)}`,
      );
      setManagedFiles(result.files);
    } catch (error) {
      setFileError(getErrorMessage(error));
    } finally {
      setFilesLoading(false);
    }
  };

  const startNewProduct = () => {
    setEditingProduct(null);
    setForm(emptyProductForm);
    setDatabaseFile(null);
    setSampleFile(null);
    setUnpublishOthers(false);
    setManagedFiles([]);
    setFileError("");
    setAdminError("");
    setAdminMessage("");
    setFormMode("new");
  };

  const startDirectorsProduct = () => {
    const directorsCategory = categories.find(
      (category) =>
        category.slug.toLowerCase() === "directors" ||
        category.name.trim().toLowerCase() === "directors",
    );
    setEditingProduct(null);
    setForm({
      name: "Directors India Database",
      categoryId: directorsCategory?.id ?? "",
      description: "India-wide database of 10,000 director records.",
      recordCount: "10000",
      location: "India",
      originalPrice: "999",
      sellingPrice: "999",
      isDemo: false,
      isPublished: true,
      sampleEnabled: false,
    });
    setDatabaseFile(null);
    setSampleFile(null);
    setUnpublishOthers(true);
    setManagedFiles([]);
    setFileError("");
    setAdminError(
      directorsCategory ? "" : "Create or activate a Directors category before publishing.",
    );
    setAdminMessage("");
    setFormMode("new");
  };

  const startEditProduct = (product: Product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      categoryId: product.category_id ?? "",
      description: product.description,
      recordCount: String(product.lead_count),
      location: product.location_coverage,
      originalPrice: String(product.original_price),
      sellingPrice: String(product.selling_price),
      isDemo: product.is_demo,
      isPublished: product.is_published,
      sampleEnabled: product.sample_enabled,
    });
    setDatabaseFile(null);
    setSampleFile(null);
    setUnpublishOthers(false);
    void loadProductFiles(product.id);
    setAdminError("");
    setAdminMessage("");
    setFormMode("edit");
  };

  const saveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setAdminError("");
    setAdminMessage("");
    try {
      const name = form.name.trim();
      const recordTotal = Number(form.recordCount);
      const originalPrice = Number(form.originalPrice);
      const sellingPrice = Number(form.sellingPrice);
      if (!name || !form.categoryId || !form.description.trim() || !form.location.trim()) {
        throw new Error("Complete all required product details.");
      }
      if (
        !Number.isSafeInteger(recordTotal) ||
        recordTotal < 0 ||
        !Number.isFinite(originalPrice) ||
        originalPrice < 0 ||
        !Number.isFinite(sellingPrice) ||
        sellingPrice < 0
      ) {
        throw new Error("Enter valid non-negative record and price values.");
      }
      if (sellingPrice > originalPrice) {
        throw new Error("Selling price must be less than or equal to the original price.");
      }
      const payload = {
        name,
        slug: `${slugify(name)}-${editingProduct?.id.slice(0, 8) ?? crypto.randomUUID().slice(0, 8)}`,
        category_id: form.categoryId,
        description: form.description.trim(),
        lead_count: recordTotal,
        location_coverage: form.location.trim(),
        original_price: originalPrice,
        selling_price: sellingPrice,
        is_demo: databaseFile ? false : form.isDemo,
        is_published: form.isPublished,
        sample_enabled: form.sampleEnabled,
      };
      const formData = new FormData();
      formData.set("payload", JSON.stringify(payload));
      if (editingProduct) formData.set("productId", editingProduct.id);
      if (databaseFile) formData.set("databaseFile", databaseFile);
      if (sampleFile) formData.set("sampleFile", sampleFile);
      formData.set("unpublishOthers", String(unpublishOthers));
      const { id: productId } = await adminRequest<{ id: string }>("/api/admin/products", {
        method: "POST",
        body: formData,
      });
      if (!productId) throw new Error("Could not determine the saved product.");
      setAdminMessage(
        form.isPublished
          ? unpublishOthers
            ? "Product published; other products were unpublished."
            : "Product published in the catalog."
          : "Product saved as unpublished.",
      );
      setFormMode("closed");
      await onCatalogChange();
    } catch (error) {
      setAdminError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const updatePublishedStatus = async (product: Product) => {
    setAdminError("");
    try {
      await adminRequest("/api/admin/products", {
        method: "PATCH",
        body: JSON.stringify({ id: product.id, is_published: !product.is_published }),
      });
      setAdminMessage(product.is_published ? "Product unpublished." : "Product published.");
      await onCatalogChange();
    } catch (error) {
      setAdminError(getErrorMessage(error));
    }
  };

  const duplicateProduct = async (product: Product) => {
    const name = `${product.name} (Copy)`.slice(0, 160);
    setAdminError("");
    try {
      await adminRequest("/api/admin/products", {
        method: "POST",
        body: JSON.stringify({
          payload: {
            name,
            slug: `${slugify(name)}-${crypto.randomUUID().slice(0, 8)}`,
            category_id: product.category_id,
            description: product.description,
            lead_count: product.lead_count,
            location_coverage: product.location_coverage,
            original_price: product.original_price,
            selling_price: product.selling_price,
            is_demo: true,
            is_published: false,
            sample_enabled: true,
          },
        }),
      });
      setAdminMessage("Draft copy created. Upload files and review it before publishing.");
      await onCatalogChange();
    } catch (error) {
      setAdminError(getErrorMessage(error));
    }
  };

  const removeProductFile = async (file: ManagedFile) => {
    if (!editingProduct) return;
    if (
      !window.confirm(
        `Remove ${file.kind === "database" ? "the full database" : "the sample file"}?`,
      )
    ) {
      return;
    }
    setFileBusy(true);
    setFileError("");
    try {
      await adminRequest("/api/admin/product-files", {
        method: "DELETE",
        body: JSON.stringify({ productId: editingProduct.id, kind: file.kind }),
      });
      setAdminMessage(`${file.kind === "database" ? "Full database" : "Sample file"} removed.`);
      await loadProductFiles(editingProduct.id);
      await onCatalogChange();
    } catch (error) {
      setFileError(getErrorMessage(error));
    } finally {
      setFileBusy(false);
    }
  };

  const deleteProduct = async (product: Product) => {
    if (!window.confirm(`Delete “${product.name}”? This cannot be undone.`)) return;
    setAdminError("");
    try {
      await adminRequest("/api/admin/products", {
        method: "DELETE",
        body: JSON.stringify({ id: product.id }),
      });
      await onCatalogChange();
    } catch (error) {
      setAdminError(getErrorMessage(error));
    }
  };

  const createCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = newCategory.trim();
    if (!name) return;
    setCategoryBusy(true);
    setCategoryError("");
    try {
      const slug = slugify(name);
      if (!slug) throw new Error("Enter a category name containing letters or numbers.");
      await adminRequest("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({ name, slug }),
      });
      setNewCategory("");
      await onCatalogChange();
    } catch (error) {
      setCategoryError(getErrorMessage(error));
    } finally {
      setCategoryBusy(false);
    }
  };

  const saveCategory = async (category: Category) => {
    const name = categoryDraft.trim();
    if (!name) {
      setCategoryError("Category name cannot be empty.");
      return;
    }
    setCategoryBusy(true);
    setCategoryError("");
    try {
      const slug = slugify(name);
      if (!slug) throw new Error("Enter a category name containing letters or numbers.");
      await adminRequest("/api/admin/categories", {
        method: "PATCH",
        body: JSON.stringify({ id: category.id, name, slug }),
      });
      setEditingCategory(null);
      await onCatalogChange();
    } catch (error) {
      setCategoryError(getErrorMessage(error));
    } finally {
      setCategoryBusy(false);
    }
  };

  const deleteCategory = async (category: Category) => {
    if (!window.confirm(`Delete the “${category.name}” category?`)) return;
    setCategoryBusy(true);
    setCategoryError("");
    try {
      await adminRequest("/api/admin/categories", {
        method: "DELETE",
        body: JSON.stringify({ id: category.id }),
      });
      await onCatalogChange();
    } catch (error) {
      setCategoryError(getErrorMessage(error));
    } finally {
      setCategoryBusy(false);
    }
  };

  const paidOrders = reportOrders.filter(
    (order) => order.payment_status === "paid" && order.payment_mode !== "demo",
  );
  const pendingOrders = reportOrders.filter(
    (order) => order.payment_status === "pending" && order.payment_mode !== "demo",
  );
  const verifiedRevenue = paidOrders.reduce((total, order) => total + order.amount, 0);
  const bestSelling = products
    .map((product) => ({
      product,
      count: paidOrders.filter((order) => order.product_id === product.id).length,
    }))
    .filter((entry) => entry.count > 0)
    .sort((left, right) => right.count - left.count)
    .slice(0, 5);

  const exportOrders = () => {
    const rows = [
      [
        "Order ID",
        "Customer Name",
        "Customer Email",
        "Customer ID",
        "Product",
        "Date",
        "Amount INR",
        "Payment method",
        "Payment status",
      ],
      ...filteredOrders.map((order) => [
        order.id,
        order.customer?.fullName ?? "",
        order.customer?.email ?? "",
        order.user_id,
        order.product?.name ?? "Business database",
        order.created_at,
        order.amount,
        order.payment_mode,
        order.payment_mode === "demo" ? "demo_not_paid" : order.payment_status,
      ]),
    ];
    const csv = rows.map((row) => row.map(csvValue).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `leadmarket-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent
        style={fullPage ? { translate: "none" } : undefined}
        className={`lm-dialog lm-admin-dialog${fullPage ? " lm-admin-fullpage-dialog" : ""}`}
      >
        {fullPage && <AdminWorkspaceTopbar onLogout={onLogout} />}
        <div className="lm-admin-layout">
          <aside className="lm-admin-sidebar" aria-label="Admin sections">
            {(
              [
                ["overview", "Overview", Layers3, 0],
                ["upload", "Upload data", Upload, 0],
                ["products", "Products", Database, 0],
                ["categories", "Categories", BriefcaseBusiness, 0],
                ["customers", "Customers", UsersRound, 0],
                ["sample-requests", "Sample requests", FileSpreadsheet, adminSummary.newSampleRequests],
                ["messages", "Messages", MessageSquare, adminSummary.unreadMessages],
                ["orders", "Orders & reports", CreditCard, 0],
              ] as const
            ).map(([item, label, Icon, badgeCount]) => (
              <button
                type="button"
                key={item}
                aria-current={tab === item ? "page" : undefined}
                className={tab === item ? "active" : ""}
                onClick={() => {
                  setTab(item);
                  setFormMode("closed");
                  setAdminError("");
                  setAdminMessage("");
                }}
              >
                <Icon size={16} />
                <span>{label}</span>
                {badgeCount > 0 && <span className="lm-admin-nav-badge">{badgeCount}</span>}
              </button>
            ))}
            <Link className="lm-admin-approval-link" href="/admin/wallet-topups">
              <CreditCard size={16} />
              <span>Wallet approvals</span>
              {adminSummary.pendingTopups > 0 && (
                <span className="lm-admin-nav-badge">{adminSummary.pendingTopups}</span>
              )}
            </Link>
            <div className="lm-admin-sidebar-note">
              <LockKeyhole size={15} />
              Admin actions are authenticated and stored in MongoDB.
            </div>
          </aside>
          <div className="lm-admin-main">
            <DialogHeader className="lm-dialog-heading lm-admin-heading">
              <div>
                <span className="lm-kicker">LEADMARKET ADMIN</span>
                <DialogTitle>Admin workspace</DialogTitle>
                <DialogDescription>Role-protected MongoDB catalog management</DialogDescription>
              </div>
              {!fullPage && (
                <span className="lm-admin-access">
                  <ShieldCheck size={15} /> Admin access verified
                </span>
              )}
            </DialogHeader>
            {adminError && (
              <p className="lm-form-error" role="alert">
                {adminError}
              </p>
            )}
            {catalogError && (
              <p className="lm-form-error" role="alert">
                Could not load the complete product list: {catalogError}
              </p>
            )}
            {adminMessage && (
              <p className="lm-form-success" role="status">
                {adminMessage}
              </p>
            )}
            {tab === "overview" && (
              <section className="lm-admin-section">
                <div className="lm-admin-overview-head">
                  <div>
                    <h3>Dashboard</h3>
                    <p>Live totals from the current MongoDB catalog and order records.</p>
                  </div>
                  <DateRangeFilter
                    from={dateFrom}
                    to={dateTo}
                    onFromChange={setDateFrom}
                    onToChange={setDateTo}
                  />
                </div>
                <div className="lm-admin-stats lm-admin-stats-wide">
                  <StatCard label="Total products" value={products.length} />
                  <StatCard
                    label="Published products"
                    value={products.filter((product) => product.is_published).length}
                  />
                  <StatCard
                    label="Total customers"
                    value={adminSummary.customers === null ? "…" : adminSummary.customers}
                  />
                  <StatCard
                    label="New sample requests"
                    value={adminSummary.newSampleRequests}
                  />
                  <StatCard
                    label="Unread messages"
                    value={adminSummary.unreadMessages}
                  />
                  <StatCard
                    label="Total orders"
                    value={ordersLoading ? "…" : reportOrders.length}
                  />
                  <StatCard label="Verified payments" value={paidOrders.length} />
                  <StatCard label="Pending payments" value={pendingOrders.length} />
                  <StatCard label="Verified revenue" value={money(verifiedRevenue)} />
                  <StatCard
                    label="Demo-only orders"
                    value={reportOrders.filter((order) => order.payment_mode === "demo").length}
                    detail="Not counted as paid"
                  />
                </div>
                {ordersError && (
                  <p className="lm-form-error" role="alert">
                    Could not load order statistics: {ordersError}
                  </p>
                )}
                <div className="lm-admin-overview-grid">
                  <section className="lm-admin-subpanel">
                    <div className="lm-admin-subpanel-head">
                      <h4>Recent orders</h4>
                      <button type="button" onClick={() => setTab("orders")}>
                        All orders <ArrowRight size={13} />
                      </button>
                    </div>
                    {ordersLoading ? (
                      <p className="lm-inline-loading">
                        <LoaderCircle className="lm-spinner" size={15} /> Loading orders…
                      </p>
                    ) : reportOrders.length ? (
                      <div className="lm-admin-recent-list">
                        {reportOrders.slice(0, 5).map((order) => (
                          <div key={order.id} className="lm-admin-recent-row">
                            <span className="lm-admin-product-icon">
                              <FileSpreadsheet size={16} />
                            </span>
                            <span>
                              <strong>{order.product?.name ?? "Business database"}</strong>
                              <small>
                                {order.customer?.fullName || order.customer?.email || order.user_id.slice(0, 8)} ·{" "}
                                {new Date(order.created_at).toLocaleDateString("en-IN")}
                              </small>
                            </span>
                            <span
                              className={`lm-order-status ${
                                order.payment_status === "paid"
                                  ? "lm-status-paid"
                                  : "lm-status-demo"
                              }`}
                            >
                              {order.payment_mode === "demo"
                                ? "Demo · not paid"
                                : order.payment_status}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="lm-empty-orders">No orders in this date range.</p>
                    )}
                  </section>
                  <section className="lm-admin-subpanel">
                    <div className="lm-admin-subpanel-head">
                      <h4>Top-selling databases</h4>
                      <span>Verified payments only</span>
                    </div>
                    {bestSelling.length ? (
                      <div className="lm-admin-recent-list">
                        {bestSelling.map(({ product, count }) => (
                          <div key={product.id} className="lm-admin-recent-row">
                            <span className="lm-admin-product-icon">
                              <Database size={16} />
                            </span>
                            <span>
                              <strong>{product.name}</strong>
                              <small>{product.category?.name ?? "Uncategorized"}</small>
                            </span>
                            <strong className="lm-admin-sale-count">{count} sold</strong>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="lm-empty-orders">No verified sales in this date range.</p>
                    )}
                  </section>
                </div>
              </section>
            )}
            {tab === "products" && (
              <section className="lm-admin-section">
                <div className="lm-admin-list-head">
                  <h3>Manage products</h3>
                  <div className="lm-admin-list-actions">
                    <Button type="button" variant="outline" onClick={startDirectorsProduct}>
                      Set up Directors database
                    </Button>
                    <Button type="button" className="lm-primary-button" onClick={startNewProduct}>
                      Add product
                    </Button>
                  </div>
                </div>
                <div className="lm-admin-product-filters">
                  <label className="lm-admin-search">
                    <Search size={16} />
                    <span className="sr-only">Search admin products</span>
                    <Input
                      value={productSearch}
                      placeholder="Search products or categories"
                      onChange={(event) => setProductSearch(event.target.value)}
                    />
                  </label>
                  <label>
                    <span className="sr-only">Filter product status</span>
                    <select
                      value={productStatus}
                      onChange={(event) => setProductStatus(event.target.value)}
                    >
                      <option value="all">All statuses</option>
                      <option value="published">Published</option>
                      <option value="unpublished">Unpublished</option>
                      <option value="demo">Demo listings</option>
                    </select>
                  </label>
                </div>
                {formMode !== "closed" && (
                  <form className="lm-admin-form" onSubmit={(event) => void saveProduct(event)}>
                    <h4>{formMode === "new" ? "New product" : "Edit product"}</h4>
                    <div className="lm-admin-form-grid">
                      <label>
                        Product title
                        <Input
                          value={form.name}
                          maxLength={160}
                          onChange={(event) => setForm({ ...form, name: event.target.value })}
                          required
                        />
                      </label>
                      <label>
                        Category
                        <select
                          value={form.categoryId}
                          onChange={(event) => setForm({ ...form, categoryId: event.target.value })}
                          required
                        >
                          <option value="">Choose category</option>
                          {categories.map((category) => (
                            <option value={category.id} key={category.id}>
                              {category.name}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="lm-admin-wide">
                        Description
                        <textarea
                          value={form.description}
                          maxLength={4000}
                          rows={3}
                          onChange={(event) =>
                            setForm({ ...form, description: event.target.value })
                          }
                          required
                        />
                      </label>
                      <label>
                        Number of records
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={form.recordCount}
                          onChange={(event) =>
                            setForm({ ...form, recordCount: event.target.value })
                          }
                          required
                        />
                      </label>
                      <label>
                        Location coverage
                        <Input
                          value={form.location}
                          maxLength={300}
                          onChange={(event) => setForm({ ...form, location: event.target.value })}
                          required
                        />
                      </label>
                      <label>
                        Original price (₹)
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={form.originalPrice}
                          onChange={(event) =>
                            setForm({ ...form, originalPrice: event.target.value })
                          }
                          required
                        />
                      </label>
                      <label>
                        Selling price (₹)
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          value={form.sellingPrice}
                          onChange={(event) =>
                            setForm({ ...form, sellingPrice: event.target.value })
                          }
                          required
                        />
                      </label>
                      <div className="lm-admin-discount">
                        Automatic discount:{" "}
                        <strong>
                          {Number(form.originalPrice) > Number(form.sellingPrice) &&
                          Number(form.originalPrice) > 0
                            ? Math.round(
                                ((Number(form.originalPrice) - Number(form.sellingPrice)) /
                                  Number(form.originalPrice)) *
                                  100,
                              )
                            : 0}
                          %
                        </strong>
                      </div>
                      <label className="lm-admin-wide lm-file-field">
                        Private full database (.xlsx or .csv)
                        <input
                          type="file"
                          accept=".xlsx,.csv"
                          onChange={(event) => {
                            const file = event.target.files?.[0] ?? null;
                            if (file && file.size > 50 * 1024 * 1024) {
                              setAdminError("Database files must be 50 MB or smaller.");
                              event.target.value = "";
                              return;
                            }
                            setAdminError("");
                            setDatabaseFile(file);
                            if (file) setForm((current) => ({ ...current, isDemo: false }));
                          }}
                        />
                        <small>
                          Stored privately and downloadable only after verified payment. Maximum
                          file size: 50 MB.
                        </small>
                      </label>
                      {databaseFile && (
                        <div className="lm-admin-wide lm-demo-file-list">
                          <p>
                            Full database: {databaseFile.name} ({formatFileSize(databaseFile.size)}){" "}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setDatabaseFile(null)}
                            >
                              Remove
                            </Button>
                          </p>
                        </div>
                      )}
                      <label className="lm-admin-wide lm-file-field">
                        Sample file (.xlsx or .csv){" "}
                        <span className="lm-optional">(public preview)</span>
                        <input
                          type="file"
                          accept=".xlsx,.csv"
                          onChange={(event) => setSampleFile(event.target.files?.[0] ?? null)}
                        />
                      </label>
                    </div>
                    {formMode === "edit" && (
                      <div className="lm-admin-files">
                        <strong>Linked files</strong>
                        {filesLoading ? (
                          <p className="lm-inline-loading">
                            <LoaderCircle className="lm-spinner" size={15} /> Checking storage…
                          </p>
                        ) : managedFiles.length ? (
                          managedFiles.map((file) => (
                            <div className="lm-admin-file-row" key={file.path}>
                              <FileSpreadsheet size={16} />
                              <span>
                                <strong>{file.name}</strong>
                                <small>
                                  {file.kind === "database" ? "Private database" : "Sample file"} ·{" "}
                                  {formatFileSize(file.size)} ·{" "}
                                  {file.uploadedAt
                                    ? new Date(file.uploadedAt).toLocaleDateString("en-IN")
                                    : "Upload date unavailable"}
                                </small>
                              </span>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={fileBusy}
                                onClick={() => void removeProductFile(file)}
                              >
                                Remove
                              </Button>
                            </div>
                          ))
                        ) : (
                          <p className="lm-muted">No files are linked to this product.</p>
                        )}
                        {fileError && (
                          <p className="lm-form-error" role="alert">
                            File management error: {fileError}
                          </p>
                        )}
                      </div>
                    )}
                    <div className="lm-admin-checks">
                      <label>
                        <input
                          type="checkbox"
                          checked={form.isDemo}
                          onChange={(event) => setForm({ ...form, isDemo: event.target.checked })}
                        />
                        Demo listing (no real database file)
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={form.sampleEnabled}
                          onChange={(event) =>
                            setForm({ ...form, sampleEnabled: event.target.checked })
                          }
                        />
                        Enable sample download
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={form.isPublished}
                          onChange={(event) =>
                            setForm({ ...form, isPublished: event.target.checked })
                          }
                        />
                        Publish product
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={unpublishOthers}
                          onChange={(event) => setUnpublishOthers(event.target.checked)}
                        />
                        Show only this product on the website
                      </label>
                    </div>
                    <div className="lm-admin-form-actions">
                      <Button type="button" variant="outline" onClick={() => setFormMode("closed")}>
                        Cancel
                      </Button>
                      <Button type="submit" className="lm-primary-button" disabled={saving}>
                        {saving ? "Saving…" : form.isPublished ? "Save & publish" : "Save product"}
                      </Button>
                    </div>
                  </form>
                )}
                <div className="lm-admin-product-list">
                  {filteredProducts.map((product) => (
                    <article className="lm-admin-product" key={product.id}>
                      <span className="lm-admin-product-icon">
                        <FileSpreadsheet size={18} />
                      </span>
                      <span className="lm-admin-product-name">
                        <strong>{product.name}</strong>
                        <small>
                          {product.category?.name ?? "Uncategorized"} ·{" "}
                          {product.is_published ? "Published" : "Unpublished"} ·{" "}
                          {product.is_demo ? "Demo" : "Database"} · Updated{" "}
                          {new Date(product.updated_at).toLocaleDateString("en-IN")}
                        </small>
                      </span>
                      <strong className="lm-admin-product-price">
                        {money(product.selling_price)}
                      </strong>
                      <Button variant="outline" size="sm" onClick={() => onPreview(product)}>
                        Preview
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void duplicateProduct(product)}
                      >
                        Duplicate
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void updatePublishedStatus(product)}
                      >
                        {product.is_published ? "Unpublish" : "Publish"}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => startEditProduct(product)}>
                        Edit
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void deleteProduct(product)}
                      >
                        Delete
                      </Button>
                    </article>
                  ))}
                  {!filteredProducts.length && (
                    <p className="lm-muted">
                      {products.length
                        ? "No products match these filters."
                        : "No products in the catalog yet."}
                    </p>
                  )}
                </div>
              </section>
            )}
            {tab === "categories" && (
              <section className="lm-admin-section">
                <h3>Manage categories</h3>
                <form className="lm-category-add" onSubmit={(event) => void createCategory(event)}>
                  <Input
                    value={newCategory}
                    maxLength={120}
                    placeholder="New category name"
                    onChange={(event) => setNewCategory(event.target.value)}
                    required
                  />
                  <Button className="lm-primary-button" type="submit" disabled={categoryBusy}>
                    Add category
                  </Button>
                </form>
                {categoryError && (
                  <p className="lm-form-error" role="alert">
                    {categoryError}
                  </p>
                )}
                <div className="lm-admin-product-list">
                  {categories.map((category) => (
                    <article className="lm-admin-product" key={category.id}>
                      {editingCategory === category.id ? (
                        <>
                          <Input
                            value={categoryDraft}
                            maxLength={120}
                            onChange={(event) => setCategoryDraft(event.target.value)}
                            aria-label="Category name"
                          />
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={categoryBusy}
                            onClick={() => void saveCategory(category)}
                          >
                            Save
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEditingCategory(null)}
                          >
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <>
                          <span className="lm-admin-product-name">
                            <strong>{category.name}</strong>
                            <small>
                              {products.filter((item) => item.category_id === category.id).length}{" "}
                              listings
                            </small>
                          </span>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEditingCategory(category.id);
                              setCategoryDraft(category.name);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={categoryBusy}
                            onClick={() => void deleteCategory(category)}
                          >
                            Delete
                          </Button>
                        </>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            )}
            {tab === "customers" && (
              <AdminCustomers
                onCountChange={(count) =>
                  setAdminSummary((current) =>
                    current.customers === count ? current : { ...current, customers: count },
                  )
                }
              />
            )}
            {tab === "messages" && (
              <AdminContactMessages
                onUnreadChange={(count) =>
                  setAdminSummary((current) =>
                    current.unreadMessages === count
                      ? current
                      : { ...current, unreadMessages: count },
                  )
                }
              />
            )}
            {tab === "orders" && (
              <section className="lm-admin-section">
                <div className="lm-admin-order-notice">
                  <CircleHelp size={17} />
                  Verified Razorpay payments are recorded automatically and included in revenue
                  totals. Demo-mode orders are never counted as paid.
                </div>
                <div className="lm-admin-order-toolbar">
                  <label className="lm-admin-search">
                    <Search size={16} />
                    <span className="sr-only">Search orders</span>
                    <Input
                      value={orderSearch}
                      placeholder="Search order, customer name, email, or product"
                      onChange={(event) => setOrderSearch(event.target.value)}
                    />
                  </label>
                  <DateRangeFilter
                    from={dateFrom}
                    to={dateTo}
                    onFromChange={setDateFrom}
                    onToChange={setDateTo}
                  />
                  <label className="lm-admin-sort">
                    <span className="sr-only">Sort orders</span>
                    <select
                      value={orderSort}
                      onChange={(event) =>
                        setOrderSort(event.target.value as "newest" | "oldest" | "amount")
                      }
                    >
                      <option value="newest">Newest first</option>
                      <option value="oldest">Oldest first</option>
                      <option value="amount">Highest amount</option>
                    </select>
                  </label>
                  <Button
                    variant="outline"
                    onClick={exportOrders}
                    disabled={!filteredOrders.length}
                  >
                    <ArrowDownToLine size={14} /> Export CSV
                  </Button>
                </div>
                <div className="lm-admin-stats lm-admin-stats-wide">
                  <StatCard
                    label="Orders in range"
                    value={ordersLoading ? "…" : reportOrders.length}
                  />
                  <StatCard label="Verified payments" value={paidOrders.length} />
                  <StatCard label="Pending payments" value={pendingOrders.length} />
                  <StatCard label="Verified revenue" value={money(verifiedRevenue)} />
                </div>
                {ordersLoading ? (
                  <p className="lm-inline-loading">
                    <LoaderCircle className="lm-spinner" size={16} /> Loading orders…
                  </p>
                ) : ordersError ? (
                  <p className="lm-form-error" role="alert">
                    Could not load orders: {ordersError}
                  </p>
                ) : filteredOrders.length ? (
                  <div className="lm-admin-table-wrap">
                    <table className="lm-admin-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Customer</th>
                          <th>Product</th>
                          <th>Order date</th>
                          <th>Amount</th>
                          <th>Payment method</th>
                          <th>Payment status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredOrders.map((order) => (
                          <tr key={order.id}>
                            <td title={order.id}>{order.id.slice(0, 8)}</td>
                            <td title={order.user_id}>
                              <strong>
                                {order.customer?.fullName ||
                                  order.customer?.email ||
                                  order.user_id.slice(0, 8)}
                              </strong>
                              {order.customer?.fullName && order.customer?.email && (
                                <div className="lm-muted" style={{ fontSize: "11.5px" }}>
                                  {order.customer.email}
                                </div>
                              )}
                            </td>
                            <td>{order.product?.name ?? "Business database"}</td>
                            <td>{new Date(order.created_at).toLocaleDateString("en-IN")}</td>
                            <td>{money(order.amount)}</td>
                            <td>{order.payment_mode === "demo" ? "Demo" : order.payment_mode}</td>
                            <td>
                              <span
                                className={`lm-order-status ${
                                  order.payment_status === "paid"
                                    ? "lm-status-paid"
                                    : "lm-status-demo"
                                }`}
                              >
                                {order.payment_mode === "demo"
                                  ? "Demo · not paid"
                                  : order.payment_status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="lm-empty-orders">
                    {orders.length
                      ? "No orders match the selected filters."
                      : "No orders have been recorded."}
                  </div>
                )}
              </section>
            )}
            {tab === "upload" && (
              <AdminFileUpload categories={categories} onUploaded={onCatalogChange} />
            )}
            {tab === "sample-requests" && <AdminSampleRequests />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
