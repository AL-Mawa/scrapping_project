"use client";

import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
  MapPin,
  Menu,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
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
type AuthMode = "signin" | "signup" | "reset-request" | "update-password" | "verify-email";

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
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [adminCategories, setAdminCategories] = useState<Category[]>([]);
  const [checkoutProduct, setCheckoutProduct] = useState<Product | null>(null);
  const [pendingPurchase, setPendingPurchase] = useState<Product | null>(null);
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
    if (initialPage !== "catalog") return;
    const categoryId = new URLSearchParams(window.location.search).get("category");
    if (categoryId && categories.some((category) => category.id === categoryId)) {
      setCategoryFilter(categoryId);
    }
  }, [categories, initialPage]);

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
    }
    if (resetToken || verificationToken) {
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
    setCheckoutError(customerWorkspaceError);
    if (!session) {
      setPendingPurchase(product);
      setAuthMode("signin");
      setAuthOpen(true);
      return;
    }
    setCheckoutProduct(product);
  };

  const handleAuthComplete = async () => {
    await refreshBuyerSession();
    setAuthOpen(false);
    setPasswordResetToken(null);
    setEmailVerificationToken(null);
    if (pendingPurchase) {
      setCheckoutProduct(pendingPurchase);
      setPendingPurchase(null);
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

  const downloadSample = async (product: Product) => {
    if (!product.sample_enabled) return;
    try {
      const response = await fetch(
        `/api/catalog/sample?productId=${encodeURIComponent(product.id)}`,
        { cache: "no-store" },
      );
      const result = (await response.json()) as { url?: string | null; error?: string };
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
              href="/dashboard"
              aria-current={initialPage === "dashboard" ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
            >
              Dashboard
            </Link>
            <Link
              href="/about"
              aria-current={initialPage === "about" ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
            >
              How it works
            </Link>
            <Link
              href="/contact"
              aria-current={initialPage === "contact" ? "page" : undefined}
              onClick={() => setMobileMenuOpen(false)}
            >
              Contact
            </Link>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                if (session) setAccountOpen(true);
                else setAuthOpen(true);
              }}
            >
              {session ? "My account" : "Sign in"}
            </button>
            {isAdmin && (
              <Link href="/admin" className="lm-nav-admin" onClick={() => setMobileMenuOpen(false)}>
                Admin workspace
              </Link>
            )}
          </nav>
          <Button className="lm-header-cta" asChild>
            <Link href="/catalog">
              Browse databases <ArrowRight size={16} />
            </Link>
          </Button>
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
              <h1>
                Better business
                <br />
                starts with <span>better data.</span>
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
              <div className="lm-visual-chart">
                <div className="lm-chart-y">
                  <span>25k</span>
                  <span>15k</span>
                  <span>5k</span>
                  <span>0</span>
                </div>
                <div className="lm-chart-bars" aria-hidden="true">
                  {[44, 64, 51, 79, 58, 91, 73, 100, 84, 68, 87, 62].map((height, index) => (
                    <span
                      className={index === 7 ? "lm-chart-bar lm-chart-bar-accent" : "lm-chart-bar"}
                      key={index}
                      style={{ height: `${height}%` }}
                    />
                  ))}
                </div>
                <div className="lm-chart-x">
                  <span>Industry</span>
                  <span>Coverage</span>
                  <span>Records</span>
                  <span>Updated</span>
                </div>
              </div>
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
              Listings are managed by the LeadMarket team. Sample CSVs contain column headers only,
              never real contact details.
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
          </div>
          <div className="lm-footer-links">
            <div>
              <strong>Explore</strong>
              <Link href="/catalog">All databases</Link>
              <Link href="/categories">Categories</Link>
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
        <div className="lm-footer-bottom">
          <span>© {new Date().getFullYear()} LeadMarket. All rights reserved.</span>
          <span>
            <LockKeyhole size={13} /> Private files. Transparent listings.
          </span>
        </div>
      </footer>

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
        error={checkoutError || customerWorkspaceError}
        alreadyPurchased={Boolean(
          checkoutProduct && purchasedProductIds.includes(checkoutProduct.id),
        )}
        busy={checkoutBusy}
        onClose={() => setCheckoutProduct(null)}
        onComplete={() => void completeWalletPurchase()}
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
        <h3>{product.name}</h3>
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
                <div className="lm-included-box">
                  <strong>About this database</strong>
                  <p>
                    This listing describes a complete business database, not individual leads.
                    Sample downloads contain column headers only; no real contact records are
                    included in demo samples.
                  </p>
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
}: {
  open: boolean;
  mode: AuthMode;
  passwordResetToken: string | null;
  emailVerificationToken: string | null;
  onModeChange: (mode: AuthMode) => void;
  onPasswordResetComplete: () => void;
  onClose: () => void;
  onComplete: () => void | Promise<void>;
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
        const result = (await response.json()) as { message?: string; error?: string };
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
        : mode === "reset-request"
          ? "Reset your password"
          : mode === "update-password"
            ? "Choose a new password"
            : "Verify your email";
  const description =
    mode === "reset-request"
      ? "Enter the email address linked to your account and we’ll send a reset link."
      : mode === "update-password"
        ? "Choose a new password with at least 12 characters."
        : mode === "verify-email"
          ? "Confirm your email address to activate your LeadMarket account."
          : "Save your account details and view your database orders.";

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="lm-dialog lm-auth-dialog">
        <DialogHeader className="lm-dialog-heading">
          <span className="lm-kicker">
            {mode === "signin"
              ? "WELCOME BACK"
              : mode === "signup"
                ? "GET STARTED"
                : mode === "reset-request"
                  ? "ACCOUNT RECOVERY"
                  : mode === "verify-email"
                    ? "VERIFY YOUR ACCOUNT"
                    : "SECURE YOUR ACCOUNT"}
          </span>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {(mode === "signin" || mode === "signup") && (
          <div className="lm-auth-tabs">
            <button
              type="button"
              className={mode === "signin" ? "active" : ""}
              onClick={() => onModeChange("signin")}
            >
              Sign in
            </button>
            <button
              type="button"
              className={mode === "signup" ? "active" : ""}
              onClick={() => onModeChange("signup")}
            >
              Create account
            </button>
          </div>
        )}
        <form className="lm-form" onSubmit={(event) => void submit(event)}>
          {mode === "signup" && (
            <>
              <label>
                Full name
                <Input name="fullName" autoComplete="name" required maxLength={120} />
              </label>
              <label>
                Company <span className="lm-optional">(optional)</span>
                <Input name="company" autoComplete="organization" maxLength={160} />
              </label>
            </>
          )}
          {(mode === "signin" || mode === "signup" || mode === "reset-request") && (
            <label>
              Work email
              <Input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
          )}
          {mode === "signin" && (
            <button
              className="lm-auth-link"
              type="button"
              onClick={() => onModeChange("reset-request")}
            >
              Forgot password?
            </button>
          )}
          {(mode === "signin" ||
            mode === "signup" ||
            (mode === "update-password" && !passwordResetCompleted)) && (
            <label>
              {mode === "update-password" ? "New password" : "Password"}
              <span className="lm-admin-password-entry">
                <Input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  minLength={mode === "signin" ? undefined : 12}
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
            <label>
              Confirm new password
              <span className="lm-admin-password-entry">
                <Input
                  name="confirmPassword"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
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
            <button className="lm-auth-link" type="button" onClick={() => onModeChange("signin")}>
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
            className="lm-primary-button lm-full-button"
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
                    : mode === "reset-request"
                      ? "Send reset link"
                      : mode === "update-password"
                        ? "Update password"
                        : "Verify email"}
          </Button>
          {(mode === "signin" || mode === "signup") && (
            <p className="lm-form-footnote">
              <ShieldCheck size={14} />
              Your account is managed securely by LeadMarket.
            </p>
          )}
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ContactPage() {
  const [notice, setNotice] = useState("");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const email = String(formData.get("email") ?? "").trim();
    const subject = String(formData.get("subject") ?? "").trim();
    const message = String(formData.get("message") ?? "").trim();
    const body = `Name: ${name}\nEmail: ${email}\n\n${message}`;
    window.location.href = `mailto:hello@leadmarket.in?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    setNotice("Your email app should open with your message ready to send.");
  };

  return (
    <section className="lm-contact section-pad">
      <div className="lm-contact-heading">
        <span className="lm-kicker">CONTACT LEADMARKET</span>
        <h1>How can we help?</h1>
        <p>
          Questions about a database, your account, or an order? Send our team a message and we’ll
          get back to you.
        </p>
      </div>
      <div className="lm-contact-layout">
        <aside className="lm-contact-card">
          <span className="lm-contact-icon">
            <Mail size={21} />
          </span>
          <h2>Talk to our team</h2>
          <p>For catalog, account, and order questions, email us directly.</p>
          <a href="mailto:hello@leadmarket.in">hello@leadmarket.in</a>
          <p className="lm-contact-privacy">
            Never send your password or full payment details by email.
          </p>
        </aside>
        <form className="lm-contact-form" onSubmit={submit}>
          <div className="lm-contact-form-heading">
            <h2>Send us a message</h2>
            <p>
              Your message will be prepared in your email app; it is not stored on this website.
            </p>
          </div>
          <div className="lm-contact-fields">
            <label>
              Your name
              <Input name="name" autoComplete="name" required maxLength={120} />
            </label>
            <label>
              Email address
              <Input name="email" type="email" autoComplete="email" required maxLength={254} />
            </label>
          </div>
          <label>
            Subject
            <Input name="subject" required maxLength={120} />
          </label>
          <label>
            Message
            <textarea name="message" rows={6} required maxLength={5000} />
          </label>
          {notice && (
            <p className="lm-form-success" role="status">
              {notice} If it doesn’t open, email{" "}
              <a href="mailto:hello@leadmarket.in">hello@leadmarket.in</a>.
            </p>
          )}
          <Button className="lm-primary-button" type="submit">
            Open email app <ArrowRight size={16} />
          </Button>
        </form>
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

function DemoAdminPreview({
  open,
  fullPage = false,
  products,
  categories,
  demoOrders,
  loading,
  error,
  onClose,
}: {
  open: boolean;
  fullPage?: boolean;
  products: Product[];
  categories: Category[];
  demoOrders: DemoOrder[];
  loading: boolean;
  error: string;
  onClose: () => void;
}) {
  type DemoTab =
    | "overview"
    | "products"
    | "categories"
    | "customers"
    | "orders"
    | "payments"
    | "files"
    | "coupons"
    | "reports"
    | "settings";
  type ProductDraft = {
    name: string;
    description: string;
    category: string;
    records: string;
    location: string;
    originalPrice: string;
    sellingPrice: string;
    published: boolean;
    fullFile: { name: string; size: number } | null;
    sampleFile: { name: string; size: number } | null;
    imageFile: string;
  };
  const nav: Array<[DemoTab, string, typeof LayoutDashboard]> = [
    ["overview", "Dashboard", LayoutDashboard],
    ["products", "Products", Database],
    ["categories", "Categories", FolderOpen],
    ["customers", "Customers", UsersRound],
    ["orders", "Orders", FileSpreadsheet],
    ["payments", "Payments", CreditCard],
    ["files", "Database files", Download],
    ["coupons", "Coupons & offers", Tag],
    ["reports", "Reports", BarChart3],
    ["settings", "Settings", Settings],
  ];
  const emptyDraft: ProductDraft = {
    name: "",
    description: "",
    category: "",
    records: "",
    location: "",
    originalPrice: "",
    sellingPrice: "",
    published: false,
    fullFile: null,
    sampleFile: null,
    imageFile: "",
  };
  const toDemoProduct = (product: Product): DemoWorkspaceProduct => ({
    id: product.id,
    name: product.name,
    description: product.description,
    category: product.category?.name ?? "Uncategorized",
    records: product.lead_count,
    location: product.location_coverage,
    originalPrice: product.original_price,
    sellingPrice: product.selling_price,
    updatedAt: product.updated_at,
    published: product.is_published,
    fullFile: null,
    sampleFile: null,
    imageFile: "",
  });

  const [tab, setTab] = useState<DemoTab>("overview");
  const [demoProducts, setDemoProducts] = useState(() => products.map(toDemoProduct));
  const [demoCategories, setDemoCategories] = useState(() => categories.map((item) => item.name));
  const [hasLocalEdits, setHasLocalEdits] = useState(false);
  const [search, setSearch] = useState("");
  const [productStatus, setProductStatus] = useState("all");
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [productDraft, setProductDraft] = useState<ProductDraft>(emptyDraft);
  const [previewProductId, setPreviewProductId] = useState<string | null>(null);
  const [productFileError, setProductFileError] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [categoryDraft, setCategoryDraft] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerEnabled, setCustomerEnabled] = useState<Record<string, boolean>>({});
  const [customerDetail, setCustomerDetail] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState("");
  const [orderSort, setOrderSort] = useState<"newest" | "oldest" | "amount">("newest");
  const [orderFrom, setOrderFrom] = useState("");
  const [orderTo, setOrderTo] = useState("");
  const [orders, setOrders] = useState<DemoWorkspaceOrder[]>([
    {
      id: "DEMO-ORD-001",
      customer: "Demo buyer 001",
      productId: products[0]?.id ?? "",
      amount: products[0]?.selling_price ?? 999,
      date: new Date().toISOString(),
      payment: "Pending verification",
      transactionId: "DEMO-TXN-PENDING",
      status: "Pending",
    },
    {
      id: "DEMO-ORD-002",
      customer: "Demo buyer 002",
      productId: products[1]?.id ?? products[0]?.id ?? "",
      amount: products[1]?.selling_price ?? 1499,
      date: new Date(Date.now() - 86400000).toISOString(),
      payment: "Failed",
      transactionId: "DEMO-TXN-FAILED",
      status: "Cancelled",
    },
  ]);
  useEffect(() => {
    if (!demoOrders.length) return;
    setOrders((current) => {
      const currentIds = new Set(current.map((order) => order.id));
      const newOrders = demoOrders
        .filter((order) => !currentIds.has(order.id))
        .map((order): DemoWorkspaceOrder => ({
          id: order.id,
          customer: "Demo checkout",
          productId: order.productId,
          amount: order.amount,
          date: order.createdAt,
          payment: order.outcome === "failed" ? "Failed" : "Pending verification",
          transactionId: order.outcome === "failed" ? "DEMO-FAILED" : "DEMO-NOT-PAID",
          status: order.outcome === "failed" ? "Cancelled" : "Pending",
        }));
      return [...newOrders, ...current];
    });
  }, [demoOrders]);
  const [downloads, setDownloads] = useState<
    Array<{ id: string; customer: string; product: string; date: string }>
  >([]);
  const [coupons, setCoupons] = useState<DemoWorkspaceCoupon[]>([
    {
      id: "demo-coupon-welcome",
      code: "WELCOME10",
      kind: "percent",
      value: 10,
      starts: "",
      expires: "",
      limit: 100,
      active: true,
    },
  ]);
  const [couponForm, setCouponForm] = useState({
    code: "",
    kind: "percent" as "percent" | "fixed",
    value: "",
    starts: "",
    expires: "",
    limit: "",
  });
  const [couponTest, setCouponTest] = useState("");
  const [couponResult, setCouponResult] = useState("");
  const [settings, setSettings] = useState({
    websiteName: "LeadMarket",
    contactEmail: "hello@leadmarket.in",
    contactPhone: "",
  });
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!hasLocalEdits) {
      setDemoProducts(products.map(toDemoProduct));
      setDemoCategories(categories.map((item) => item.name));
    }
  }, [categories, hasLocalEdits, products]);

  useEffect(() => {
    if (open) {
      setSearch("");
      setMessage("");
    }
  }, [open]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return demoProducts.filter((product) => {
      const matchesTerm =
        !term ||
        `${product.name} ${product.category} ${product.location}`.toLowerCase().includes(term);
      const matchesStatus =
        productStatus === "all" ||
        (productStatus === "published" && product.published) ||
        (productStatus === "draft" && !product.published);
      return matchesTerm && matchesStatus;
    });
  }, [demoProducts, productStatus, search]);

  const orderRows = useMemo(
    () =>
      orders
        .filter((order) => {
          const orderDate = order.date.slice(0, 10);
          const text =
            `${order.id} ${order.customer} ${order.transactionId} ${order.payment}`.toLowerCase();
          return (
            (!orderSearch || text.includes(orderSearch.trim().toLowerCase())) &&
            (!orderFrom || orderDate >= orderFrom) &&
            (!orderTo || orderDate <= orderTo)
          );
        })
        .sort((left, right) => {
          if (orderSort === "amount") return right.amount - left.amount;
          const difference = new Date(right.date).getTime() - new Date(left.date).getTime();
          return orderSort === "newest" ? difference : -difference;
        }),
    [orderFrom, orderSearch, orderSort, orderTo, orders],
  );
  const reportOrders = orders.filter((order) => {
    const date = order.date.slice(0, 10);
    return (!orderFrom || date >= orderFrom) && (!orderTo || date <= orderTo);
  });
  const customerNames = [...new Set(orders.map((order) => order.customer))].filter((name) =>
    name.toLowerCase().includes(customerSearch.trim().toLowerCase()),
  );
  const updateProduct = (id: string, patch: Partial<DemoWorkspaceProduct>) => {
    setHasLocalEdits(true);
    setDemoProducts((current) =>
      current.map((product) =>
        product.id === id ? { ...product, ...patch, updatedAt: new Date().toISOString() } : product,
      ),
    );
  };
  const openProductForm = (product?: DemoWorkspaceProduct) => {
    setEditingProductId(product?.id ?? null);
    setProductDraft(
      product
        ? {
            name: product.name,
            description: product.description,
            category: product.category,
            records: String(product.records),
            location: product.location,
            originalPrice: String(product.originalPrice),
            sellingPrice: String(product.sellingPrice),
            published: product.published,
            fullFile: product.fullFile,
            sampleFile: product.sampleFile,
            imageFile: product.imageFile,
          }
        : { ...emptyDraft, category: demoCategories[0] ?? "" },
    );
    setProductFileError("");
    setProductFormOpen(true);
    setTab("products");
  };
  const saveProduct = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const recordCountValue = Number(productDraft.records);
    const originalPriceValue = Number(productDraft.originalPrice);
    const sellingPriceValue = Number(productDraft.sellingPrice);
    if (
      !Number.isInteger(recordCountValue) ||
      recordCountValue < 0 ||
      !Number.isFinite(originalPriceValue) ||
      originalPriceValue < 0 ||
      !Number.isFinite(sellingPriceValue) ||
      sellingPriceValue < 0
    ) {
      setMessage("Enter valid non-negative record and price values.");
      return;
    }
    setHasLocalEdits(true);
    if (editingProductId) {
      setDemoProducts((current) =>
        current.map((product) =>
          product.id === editingProductId
            ? {
                ...product,
                name: productDraft.name.trim(),
                description: productDraft.description.trim(),
                category: productDraft.category,
                records: recordCountValue,
                location: productDraft.location.trim(),
                originalPrice: originalPriceValue,
                sellingPrice: sellingPriceValue,
                published: productDraft.published,
                fullFile: productDraft.fullFile,
                sampleFile: productDraft.sampleFile,
                imageFile: productDraft.imageFile,
                updatedAt: new Date().toISOString(),
              }
            : product,
        ),
      );
      setMessage("Demo product updated in this session only.");
    } else {
      setDemoProducts((current) => [
        {
          id: crypto.randomUUID(),
          name: productDraft.name.trim(),
          description: productDraft.description.trim(),
          category: productDraft.category,
          records: recordCountValue,
          location: productDraft.location.trim(),
          originalPrice: originalPriceValue,
          sellingPrice: sellingPriceValue,
          updatedAt: new Date().toISOString(),
          published: productDraft.published,
          fullFile: productDraft.fullFile,
          sampleFile: productDraft.sampleFile,
          imageFile: productDraft.imageFile,
        },
        ...current,
      ]);
      setMessage("Demo product added in this session only.");
    }
    setProductFormOpen(false);
  };
  const removeProduct = (product: DemoWorkspaceProduct) => {
    if (!window.confirm(`Remove "${product.name}" from this demo session?`)) return;
    setHasLocalEdits(true);
    setDemoProducts((current) => current.filter((item) => item.id !== product.id));
    setMessage("Demo product removed. No live catalog data was changed.");
  };
  const duplicateProduct = (product: DemoWorkspaceProduct) => {
    setHasLocalEdits(true);
    setDemoProducts((current) => [
      {
        ...product,
        id: crypto.randomUUID(),
        name: `${product.name} (Copy)`,
        published: false,
        updatedAt: new Date().toISOString(),
        fullFile: null,
        sampleFile: null,
        imageFile: "",
      },
      ...current,
    ]);
    setMessage("Unpublished product copy created in this demo session.");
  };
  const attachDemoFile = (
    event: React.ChangeEvent<HTMLInputElement>,
    productId: string | null,
    kind: "fullFile" | "sampleFile",
  ) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!/\.(xlsx|csv)$/i.test(file.name)) {
      setProductFileError("Choose an .xlsx or .csv file.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setProductFileError("Demo file metadata is limited to 50 MB.");
      return;
    }
    setProductFileError("");
    const fileInfo = { name: file.name, size: file.size };
    setProductDraft((current) => ({ ...current, [kind]: fileInfo }));
    if (productId) updateProduct(productId, { [kind]: fileInfo });
    setMessage("File name and size recorded for this demo session only; nothing was uploaded.");
  };
  const removeDemoFile = (kind: "fullFile" | "sampleFile" | "imageFile") => {
    setProductDraft((current) => ({
      ...current,
      [kind]: kind === "imageFile" ? "" : null,
    }));
    if (editingProductId) {
      updateProduct(editingProductId, kind === "imageFile" ? { imageFile: "" } : { [kind]: null });
    }
    setMessage("Demo file metadata removed from this session.");
  };
  const attachDemoImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
      setProductFileError("Choose an image file no larger than 5 MB.");
      return;
    }
    setProductFileError("");
    setProductDraft((current) => ({ ...current, imageFile: file.name }));
    if (editingProductId) updateProduct(editingProductId, { imageFile: file.name });
    setMessage("Image filename recorded for this demo session only; nothing was uploaded.");
  };
  const downloadSample = (product: DemoWorkspaceProduct) => {
    const csv = `${sampleHeaders.map(csvValue).join(",")}\r\n`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${slugify(product.name) || "leadmarket"}-sample.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloads((current) => [
      {
        id: crypto.randomUUID(),
        customer: "Demo admin",
        product: product.name,
        date: new Date().toISOString(),
      },
      ...current,
    ]);
    setMessage("Header-only sample downloaded; no contact data is included.");
  };
  const exportCsv = (filename: string, rows: Array<Array<string | number>>) => {
    const csv = rows.map((row) => row.map(csvValue).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent
        style={fullPage ? { translate: "none" } : undefined}
        className={`lm-dialog lm-demo-admin-dialog${fullPage ? " lm-admin-fullpage-dialog" : ""}`}
      >
        {fullPage && <AdminWorkspaceTopbar demo />}
        <div className="lm-admin-layout">
          <aside className="lm-admin-sidebar" aria-label="Demo admin sections">
            <span className="lm-admin-sidebar-label">WORKSPACE</span>
            {nav.map(([key, label, Icon]) => (
              <button
                type="button"
                key={key}
                aria-current={tab === key ? "page" : undefined}
                className={tab === key ? "active" : ""}
                onClick={() => {
                  setTab(key);
                  setMessage("");
                  setProductFormOpen(false);
                }}
              >
                <Icon size={16} />
                {label}
              </button>
            ))}
            <div className="lm-admin-sidebar-note">
              <LockKeyhole size={15} />
              Use the configured administrator account for live changes.
            </div>
          </aside>
          <div className="lm-admin-main">
            <DialogHeader className="lm-dialog-heading lm-admin-heading">
              <div>
                <span className="lm-kicker">SIMULATED ADMIN · DEMO MODE</span>
                <DialogTitle>LeadMarket admin workspace</DialogTitle>
                <DialogDescription>
                  Explore working management screens. Changes are temporary and do not reach
                  production records.
                </DialogDescription>
              </div>
              {!fullPage && (
                <span className="lm-admin-access">
                  <Sparkles size={15} /> Simulation
                </span>
              )}
            </DialogHeader>
            <div className="lm-demo-admin-notice">
              <ShieldCheck size={17} />
              Simulation only: product edits, uploads, customer/order records, coupon changes and
              settings exist in this browser session only. No payment is verified, no private file
              is downloaded, and nothing persists after refresh.
            </div>
            {message && (
              <p className="lm-form-success" role="status">
                {message}
              </p>
            )}
            {error && (
              <p className="lm-form-error" role="alert">
                Live catalog unavailable; the demo workspace still works with an empty catalog.
              </p>
            )}
            {loading ? (
              <p className="lm-inline-loading">
                <LoaderCircle className="lm-spinner" size={16} /> Loading catalog…
              </p>
            ) : null}
            {tab === "overview" && (
              <section className="lm-admin-section">
                <div className="lm-admin-overview-head">
                  <div>
                    <span className="lm-admin-breadcrumb">Workspace / Overview</span>
                    <h3>Dashboard</h3>
                    <p>Example metrics only; no real customer payments are represented.</p>
                  </div>
                  <div className="lm-admin-overview-actions">
                    <DateRangeFilter
                      from={orderFrom}
                      to={orderTo}
                      onFromChange={setOrderFrom}
                      onToChange={setOrderTo}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="lm-admin-export-button"
                      onClick={() =>
                        exportCsv("leadmarket-demo-orders.csv", [
                          ["Order ID", "Customer", "Product", "Amount INR", "Payment", "Date"],
                          ...reportOrders.map((order) => [
                            order.id,
                            order.customer,
                            demoProducts.find((product) => product.id === order.productId)?.name ??
                              "Business database",
                            order.amount,
                            order.payment,
                            order.date,
                          ]),
                        ])
                      }
                    >
                      <Download size={15} /> Export report
                    </Button>
                  </div>
                </div>
                <div className="lm-admin-stats lm-admin-stats-wide">
                  <StatCard icon={Database} label="Total products" value={demoProducts.length} />
                  <StatCard
                    icon={BadgeCheck}
                    label="Published products"
                    value={demoProducts.filter((p) => p.published).length}
                  />
                  <StatCard
                    icon={UsersRound}
                    label="Demo customers"
                    value={new Set(reportOrders.map((o) => o.customer)).size}
                  />
                  <StatCard
                    icon={FileSpreadsheet}
                    label="Demo orders"
                    value={reportOrders.length}
                  />
                  <StatCard
                    icon={CreditCard}
                    label="Verified payments"
                    value="0"
                    detail="No gateway is connected"
                  />
                  <StatCard
                    icon={Sparkles}
                    label="Pending payments"
                    value={reportOrders.filter((o) => o.payment === "Pending verification").length}
                  />
                  <StatCard
                    icon={BarChart3}
                    label="Verified revenue"
                    value={money(0)}
                    detail="No payments verified"
                  />
                  <StatCard icon={Download} label="Sample downloads" value={downloads.length} />
                </div>
                <section className="lm-admin-subpanel lm-admin-orders-panel">
                  <div className="lm-admin-subpanel-head">
                    <div>
                      <h4>Recent simulated orders</h4>
                      <span>Latest activity across your demo store</span>
                    </div>
                    <button type="button" onClick={() => setTab("orders")}>
                      View all <ArrowRight size={14} />
                    </button>
                  </div>
                  <div className="lm-admin-table-wrap">
                    <table className="lm-admin-table">
                      <thead>
                        <tr>
                          <th>Order</th>
                          <th>Demo customer</th>
                          <th>Amount</th>
                          <th>Payment</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportOrders.slice(0, 5).map((order) => (
                          <tr key={order.id}>
                            <td>{order.id}</td>
                            <td>{order.customer}</td>
                            <td>{money(order.amount)}</td>
                            <td>
                              <span
                                className={`lm-admin-payment-status ${
                                  order.payment === "Pending verification" ? "pending" : "failed"
                                }`}
                              >
                                {order.payment}
                              </span>
                            </td>
                            <td>{new Date(order.date).toLocaleDateString("en-IN")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </section>
            )}
            {tab === "products" && (
              <section className="lm-admin-section">
                <div className="lm-admin-list-head">
                  <h3>Manage products</h3>
                  <Button className="lm-primary-button" onClick={() => openProductForm()}>
                    <Plus size={15} /> Add product
                  </Button>
                </div>
                <div className="lm-admin-product-filters">
                  <label className="lm-admin-search">
                    <Search size={16} />
                    <span className="sr-only">Search demo products</span>
                    <Input
                      value={search}
                      placeholder="Search products or categories"
                      onChange={(event) => setSearch(event.target.value)}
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
                      <option value="draft">Draft</option>
                    </select>
                  </label>
                </div>
                {productFormOpen && (
                  <form className="lm-admin-form" onSubmit={saveProduct}>
                    <h4>{editingProductId ? "Edit demo product" : "Add demo product"}</h4>
                    <div className="lm-admin-form-grid">
                      <label>
                        Product name
                        <Input
                          required
                          maxLength={160}
                          value={productDraft.name}
                          onChange={(event) =>
                            setProductDraft({ ...productDraft, name: event.target.value })
                          }
                        />
                      </label>
                      <label>
                        Category
                        <select
                          required
                          value={productDraft.category}
                          onChange={(event) =>
                            setProductDraft({ ...productDraft, category: event.target.value })
                          }
                        >
                          <option value="">Select category</option>
                          {demoCategories.map((name) => (
                            <option key={name}>{name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="lm-admin-wide">
                        Description
                        <textarea
                          required
                          rows={3}
                          maxLength={4000}
                          value={productDraft.description}
                          onChange={(event) =>
                            setProductDraft({ ...productDraft, description: event.target.value })
                          }
                        />
                      </label>
                      <label>
                        Number of records
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          required
                          value={productDraft.records}
                          onChange={(event) =>
                            setProductDraft({ ...productDraft, records: event.target.value })
                          }
                        />
                      </label>
                      <label>
                        Coverage
                        <Input
                          required
                          value={productDraft.location}
                          onChange={(event) =>
                            setProductDraft({ ...productDraft, location: event.target.value })
                          }
                          placeholder="Country, state or city"
                        />
                      </label>
                      <label>
                        Original price (INR)
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          required
                          value={productDraft.originalPrice}
                          onChange={(event) =>
                            setProductDraft({ ...productDraft, originalPrice: event.target.value })
                          }
                        />
                      </label>
                      <label>
                        Selling price (INR)
                        <Input
                          type="number"
                          min="0"
                          step="1"
                          required
                          value={productDraft.sellingPrice}
                          onChange={(event) =>
                            setProductDraft({ ...productDraft, sellingPrice: event.target.value })
                          }
                        />
                      </label>
                      <label className="lm-file-field">
                        Full database (.xlsx/.csv)
                        <input
                          type="file"
                          accept=".xlsx,.csv"
                          onChange={(event) => attachDemoFile(event, editingProductId, "fullFile")}
                        />
                        <small>
                          Validated filename and size only; no file content is uploaded.
                        </small>
                      </label>
                      <label className="lm-file-field">
                        Sample file (.xlsx/.csv)
                        <input
                          type="file"
                          accept=".xlsx,.csv"
                          onChange={(event) =>
                            attachDemoFile(event, editingProductId, "sampleFile")
                          }
                        />
                        <small>
                          Validated filename and size only; no file content is uploaded.
                        </small>
                      </label>
                      <label className="lm-file-field">
                        Product image
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={attachDemoImage}
                        />
                        <small>Image filename only; no image is uploaded.</small>
                      </label>
                      <div className="lm-admin-wide lm-demo-file-list">
                        {productDraft.fullFile ? (
                          <p>
                            Full database: {productDraft.fullFile.name} (
                            {formatFileSize(productDraft.fullFile.size)}){" "}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => removeDemoFile("fullFile")}
                            >
                              Remove
                            </Button>
                          </p>
                        ) : (
                          <p>No full database file selected.</p>
                        )}
                        {productDraft.sampleFile ? (
                          <p>
                            Sample: {productDraft.sampleFile.name} (
                            {formatFileSize(productDraft.sampleFile.size)}){" "}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => removeDemoFile("sampleFile")}
                            >
                              Remove
                            </Button>
                          </p>
                        ) : (
                          <p>No sample file selected.</p>
                        )}
                        {productDraft.imageFile ? (
                          <p>
                            Image: {productDraft.imageFile}{" "}
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => removeDemoFile("imageFile")}
                            >
                              Remove
                            </Button>
                          </p>
                        ) : (
                          <p>No product image selected.</p>
                        )}
                      </div>
                      {productFileError && (
                        <p className="lm-form-error lm-admin-wide" role="alert">
                          {productFileError}
                        </p>
                      )}
                      <label className="lm-demo-checkbox lm-admin-wide">
                        <input
                          type="checkbox"
                          checked={productDraft.published}
                          onChange={(event) =>
                            setProductDraft({ ...productDraft, published: event.target.checked })
                          }
                        />{" "}
                        Publish in this demo session
                      </label>
                    </div>
                    <div className="lm-admin-form-actions">
                      <Button type="submit" className="lm-primary-button">
                        Save demo product
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setProductFormOpen(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                )}
                {filteredProducts.length ? (
                  <div className="lm-admin-table-wrap">
                    <table className="lm-admin-table">
                      <thead>
                        <tr>
                          <th>Product</th>
                          <th>Category</th>
                          <th>Records</th>
                          <th>Price</th>
                          <th>Discount</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredProducts.map((product) => (
                          <tr key={product.id}>
                            <td>{product.name}</td>
                            <td>{product.category}</td>
                            <td>{recordCount(product.records)}</td>
                            <td>{money(product.sellingPrice)}</td>
                            <td>
                              {product.originalPrice > product.sellingPrice
                                ? `${Math.round((1 - product.sellingPrice / product.originalPrice) * 100)}%`
                                : "—"}
                            </td>
                            <td>{product.published ? "Published" : "Draft"}</td>
                            <td>
                              <div className="lm-demo-row-actions">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setPreviewProductId(product.id)}
                                >
                                  <Eye size={13} /> Preview
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openProductForm(product)}
                                >
                                  <Pencil size={13} /> Edit
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    updateProduct(product.id, { published: !product.published })
                                  }
                                >
                                  {product.published ? "Unpublish" : "Publish"}
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => duplicateProduct(product)}
                                >
                                  <Copy size={13} /> Duplicate
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => removeProduct(product)}
                                >
                                  <Trash2 size={13} /> Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="lm-empty-orders">
                    {loading ? "Loading products…" : "No demo products. Add one to get started."}
                  </div>
                )}
                {previewProductId &&
                  (() => {
                    const product = demoProducts.find((item) => item.id === previewProductId);
                    return product ? (
                      <div className="lm-admin-subpanel">
                        <div className="lm-admin-subpanel-head">
                          <h4>Customer-facing preview · {product.name}</h4>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setPreviewProductId(null)}
                          >
                            Close preview
                          </Button>
                        </div>
                        <p>{product.description}</p>
                        <p>
                          {recordCount(product.records)} records · {product.location} ·{" "}
                          {money(product.sellingPrice)} ·{" "}
                          {product.published ? "Published in demo" : "Draft"}
                        </p>
                        <small>This preview does not publish to the real customer catalog.</small>
                      </div>
                    ) : null;
                  })()}
              </section>
            )}
            {tab === "categories" && (
              <section className="lm-admin-section">
                <div className="lm-admin-list-head">
                  <h3>Manage categories</h3>
                </div>
                <form
                  className="lm-category-add"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const name = newCategory.trim();
                    if (!name) return;
                    if (demoCategories.some((item) => item.toLowerCase() === name.toLowerCase())) {
                      setMessage("That category already exists.");
                      return;
                    }
                    setHasLocalEdits(true);
                    setDemoCategories((current) => [...current, name]);
                    setNewCategory("");
                    setMessage("Demo category added for this session.");
                  }}
                >
                  <Input
                    required
                    value={newCategory}
                    placeholder="New category name"
                    onChange={(event) => setNewCategory(event.target.value)}
                  />
                  <Button className="lm-primary-button" type="submit">
                    <Plus size={15} /> Add category
                  </Button>
                </form>
                <div className="lm-admin-table-wrap">
                  <table className="lm-admin-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Products</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {demoCategories.map((name) => (
                        <tr key={name}>
                          <td>
                            {editingCategory === name ? (
                              <Input
                                value={categoryDraft}
                                onChange={(event) => setCategoryDraft(event.target.value)}
                              />
                            ) : (
                              name
                            )}
                          </td>
                          <td>
                            {demoProducts.filter((product) => product.category === name).length}
                          </td>
                          <td>
                            <div className="lm-demo-row-actions">
                              {editingCategory === name ? (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="lm-primary-button"
                                    onClick={() => {
                                      const next = categoryDraft.trim();
                                      if (!next) return;
                                      setHasLocalEdits(true);
                                      setDemoCategories((current) =>
                                        current.map((item) => (item === name ? next : item)),
                                      );
                                      setDemoProducts((current) =>
                                        current.map((product) =>
                                          product.category === name
                                            ? { ...product, category: next }
                                            : product,
                                        ),
                                      );
                                      setEditingCategory(null);
                                      setMessage("Category updated for this session.");
                                    }}
                                  >
                                    Save
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setEditingCategory(null)}
                                  >
                                    Cancel
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      setEditingCategory(name);
                                      setCategoryDraft(name);
                                    }}
                                  >
                                    <Pencil size={13} /> Edit
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    disabled={demoProducts.some(
                                      (product) => product.category === name,
                                    )}
                                    onClick={() => {
                                      setHasLocalEdits(true);
                                      setDemoCategories((current) =>
                                        current.filter((item) => item !== name),
                                      );
                                      setMessage("Category removed from this session.");
                                    }}
                                  >
                                    <Trash2 size={13} /> Delete
                                  </Button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {tab === "customers" && (
              <section className="lm-admin-section">
                <h3>Customers</h3>
                <p>
                  Illustrative demo identities only. No real personal contact information is shown.
                </p>
                <label className="lm-admin-search">
                  <Search size={16} />
                  <span className="sr-only">Search demo customers</span>
                  <Input
                    value={customerSearch}
                    placeholder="Search demo customers"
                    onChange={(event) => setCustomerSearch(event.target.value)}
                  />
                </label>
                <div className="lm-admin-table-wrap">
                  <table className="lm-admin-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Orders</th>
                        <th>Purchased databases</th>
                        <th>Downloads</th>
                        <th>Account</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {customerNames.map((name) => {
                        const customerOrders = orders.filter((order) => order.customer === name);
                        const active = customerEnabled[name] !== false;
                        return (
                          <Fragment key={name}>
                            <tr>
                              <td>{name}</td>
                              <td>{customerOrders.length}</td>
                              <td>
                                {
                                  customerOrders.filter(
                                    (order) => order.payment === "Pending verification",
                                  ).length
                                }{" "}
                                pending · 0 verified
                              </td>
                              <td>{downloads.filter((item) => item.customer === name).length}</td>
                              <td>{active ? "Enabled (demo)" : "Disabled (demo)"}</td>
                              <td>
                                <div className="lm-demo-row-actions">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      setCustomerDetail((current) =>
                                        current === name ? null : name,
                                      )
                                    }
                                  >
                                    {customerDetail === name ? "Hide history" : "View history"}
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      setCustomerEnabled((current) => ({
                                        ...current,
                                        [name]: !active,
                                      }))
                                    }
                                  >
                                    {active ? "Disable" : "Enable"}
                                  </Button>
                                </div>
                              </td>
                            </tr>
                            {customerDetail === name && (
                              <tr>
                                <td colSpan={6}>
                                  <strong>{name} · simulated history</strong>
                                  <div className="lm-admin-recent-list">
                                    {customerOrders.map((order) => (
                                      <div className="lm-admin-recent-row" key={order.id}>
                                        <span>
                                          {demoProducts.find(
                                            (product) => product.id === order.productId,
                                          )?.name ?? "Demo database"}
                                        </span>
                                        <small>
                                          {order.id} · {order.payment} · {order.status}
                                        </small>
                                      </div>
                                    ))}
                                    {downloads
                                      .filter((item) => item.customer === name)
                                      .map((item) => (
                                        <div className="lm-admin-recent-row" key={item.id}>
                                          <span>{item.product}</span>
                                          <small>
                                            Header-only sample downloaded{" "}
                                            {new Date(item.date).toLocaleString("en-IN")}
                                          </small>
                                        </div>
                                      ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {tab === "orders" && (
              <section className="lm-admin-section">
                <div className="lm-admin-overview-head">
                  <div>
                    <h3>Orders</h3>
                    <p>Payment outcomes are illustrative and cannot unlock files.</p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      exportCsv("leadmarket-demo-orders.csv", [
                        [
                          "Order ID",
                          "Customer",
                          "Product",
                          "Date",
                          "Amount INR",
                          "Payment",
                          "Status",
                        ],
                        ...orderRows.map((order) => [
                          order.id,
                          order.customer,
                          demoProducts.find((product) => product.id === order.productId)?.name ??
                            "Demo database",
                          order.date,
                          order.amount,
                          order.payment,
                          order.status,
                        ]),
                      ])
                    }
                  >
                    <Download size={14} /> Export CSV
                  </Button>
                </div>
                <div className="lm-admin-product-filters">
                  <label className="lm-admin-search">
                    <Search size={16} />
                    <span className="sr-only">Search orders</span>
                    <Input
                      value={orderSearch}
                      placeholder="Search order or demo customer"
                      onChange={(event) => setOrderSearch(event.target.value)}
                    />
                  </label>
                  <label>
                    From{" "}
                    <Input
                      type="date"
                      value={orderFrom}
                      onChange={(event) => setOrderFrom(event.target.value)}
                    />
                  </label>
                  <label>
                    To{" "}
                    <Input
                      type="date"
                      value={orderTo}
                      onChange={(event) => setOrderTo(event.target.value)}
                    />
                  </label>
                  <label>
                    Sort{" "}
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
                </div>
                {orderRows.length ? (
                  <div className="lm-admin-table-wrap">
                    <table className="lm-admin-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Customer</th>
                          <th>Product</th>
                          <th>Date</th>
                          <th>Amount</th>
                          <th>Transaction</th>
                          <th>Payment</th>
                          <th>Order status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orderRows.map((order) => (
                          <tr key={order.id}>
                            <td>{order.id}</td>
                            <td>{order.customer}</td>
                            <td>
                              {demoProducts.find((product) => product.id === order.productId)
                                ?.name ?? "Demo database"}
                            </td>
                            <td>{new Date(order.date).toLocaleDateString("en-IN")}</td>
                            <td>{money(order.amount)}</td>
                            <td>{order.transactionId}</td>
                            <td>{order.payment}</td>
                            <td>
                              <select
                                value={order.status}
                                onChange={(event) =>
                                  setOrders((current) =>
                                    current.map((item) =>
                                      item.id === order.id
                                        ? {
                                            ...item,
                                            status: event.target
                                              .value as DemoWorkspaceOrder["status"],
                                          }
                                        : item,
                                    ),
                                  )
                                }
                              >
                                <option>Pending</option>
                                <option>Processing</option>
                                <option>Cancelled</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="lm-empty-orders">No simulated orders match these filters.</div>
                )}
              </section>
            )}
            {tab === "payments" && (
              <section className="lm-admin-section">
                <h3>Payments</h3>
                <div className="lm-demo-admin-notice">
                  <LockKeyhole size={16} /> No payment gateway is connected. Payment status cannot
                  be marked successful in demo mode.
                </div>
                <div className="lm-admin-table-wrap">
                  <table className="lm-admin-table">
                    <thead>
                      <tr>
                        <th>Transaction</th>
                        <th>Order</th>
                        <th>Amount</th>
                        <th>Method</th>
                        <th>Status</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map((order) => (
                        <tr key={order.id}>
                          <td>{order.transactionId}</td>
                          <td>{order.id}</td>
                          <td>{money(order.amount)}</td>
                          <td>Demo checkout</td>
                          <td>{order.payment}</td>
                          <td>{new Date(order.date).toLocaleDateString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p>Refund tracking is unavailable until a payment provider is configured.</p>
              </section>
            )}
            {tab === "files" && (
              <section className="lm-admin-section">
                <h3>Database files & downloads</h3>
                <div className="lm-demo-admin-notice">
                  <LockKeyhole size={16} /> Private full database files are not uploaded or made
                  downloadable in this demo.
                </div>
                <div className="lm-admin-table-wrap">
                  <table className="lm-admin-table">
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Full database metadata</th>
                        <th>Sample metadata</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {demoProducts.map((product) => (
                        <tr key={product.id}>
                          <td>{product.name}</td>
                          <td>
                            {product.fullFile
                              ? `${product.fullFile.name} · ${formatFileSize(product.fullFile.size)}`
                              : "Not attached"}
                          </td>
                          <td>
                            {product.sampleFile
                              ? `${product.sampleFile.name} · ${formatFileSize(product.sampleFile.size)}`
                              : "Header-only sample"}
                          </td>
                          <td>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openProductForm(product)}
                            >
                              <Pencil size={13} /> Manage
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => downloadSample(product)}
                            >
                              <Download size={13} /> Sample CSV
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <h4>Download history</h4>
                {downloads.length ? (
                  <div className="lm-admin-table-wrap">
                    <table className="lm-admin-table">
                      <thead>
                        <tr>
                          <th>Customer</th>
                          <th>Product</th>
                          <th>Download date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {downloads.map((item) => (
                          <tr key={item.id}>
                            <td>{item.customer}</td>
                            <td>{item.product}</td>
                            <td>{new Date(item.date).toLocaleString("en-IN")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="lm-empty-orders">
                    No demo sample downloads yet. Full database downloads are disabled.
                  </div>
                )}
              </section>
            )}
            {tab === "coupons" && (
              <section className="lm-admin-section">
                <h3>Coupons & offers</h3>
                <form
                  className="lm-admin-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const code = couponForm.code.trim().toUpperCase();
                    const value = Number(couponForm.value);
                    const limit = Number(couponForm.limit);
                    if (
                      !code ||
                      !Number.isFinite(value) ||
                      value <= 0 ||
                      !Number.isInteger(limit) ||
                      limit < 1 ||
                      (couponForm.kind === "percent" && value > 100)
                    ) {
                      setMessage("Enter a valid coupon, discount and usage limit.");
                      return;
                    }
                    setCoupons((current) => [
                      {
                        id: crypto.randomUUID(),
                        code,
                        kind: couponForm.kind,
                        value,
                        starts: couponForm.starts,
                        expires: couponForm.expires,
                        limit,
                        active: true,
                      },
                      ...current,
                    ]);
                    setCouponForm({
                      code: "",
                      kind: "percent",
                      value: "",
                      starts: "",
                      expires: "",
                      limit: "",
                    });
                    setMessage("Demo coupon added for this session.");
                  }}
                >
                  <h4>Create coupon</h4>
                  <div className="lm-admin-form-grid">
                    <label>
                      Coupon code
                      <Input
                        required
                        maxLength={32}
                        value={couponForm.code}
                        onChange={(event) =>
                          setCouponForm({ ...couponForm, code: event.target.value.toUpperCase() })
                        }
                      />
                    </label>
                    <label>
                      Discount type
                      <select
                        value={couponForm.kind}
                        onChange={(event) =>
                          setCouponForm({
                            ...couponForm,
                            kind: event.target.value as "percent" | "fixed",
                          })
                        }
                      >
                        <option value="percent">Percentage</option>
                        <option value="fixed">Fixed INR</option>
                      </select>
                    </label>
                    <label>
                      Discount value
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={couponForm.value}
                        onChange={(event) =>
                          setCouponForm({ ...couponForm, value: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      Usage limit
                      <Input
                        type="number"
                        min="1"
                        step="1"
                        required
                        value={couponForm.limit}
                        onChange={(event) =>
                          setCouponForm({ ...couponForm, limit: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      Start date
                      <Input
                        type="date"
                        value={couponForm.starts}
                        onChange={(event) =>
                          setCouponForm({ ...couponForm, starts: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      Expiry date
                      <Input
                        type="date"
                        value={couponForm.expires}
                        onChange={(event) =>
                          setCouponForm({ ...couponForm, expires: event.target.value })
                        }
                      />
                    </label>
                  </div>
                  <Button type="submit" className="lm-primary-button">
                    <Plus size={14} /> Create coupon
                  </Button>
                </form>
                <div className="lm-admin-table-wrap">
                  <table className="lm-admin-table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Discount</th>
                        <th>Starts</th>
                        <th>Expiry</th>
                        <th>Usage limit</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {coupons.map((coupon) => (
                        <tr key={coupon.id}>
                          <td>{coupon.code}</td>
                          <td>
                            {coupon.kind === "percent" ? `${coupon.value}%` : money(coupon.value)}
                          </td>
                          <td>{coupon.starts || "Immediately"}</td>
                          <td>{coupon.expires || "No expiry"}</td>
                          <td>{coupon.limit}</td>
                          <td>{coupon.active ? "Active" : "Inactive"}</td>
                          <td>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setCoupons((current) =>
                                  current.map((item) =>
                                    item.id === coupon.id
                                      ? { ...item, active: !item.active }
                                      : item,
                                  ),
                                )
                              }
                            >
                              {coupon.active ? "Deactivate" : "Activate"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setCoupons((current) =>
                                  current.filter((item) => item.id !== coupon.id),
                                )
                              }
                            >
                              <Trash2 size={13} /> Delete
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="lm-admin-form">
                  <h4>Test coupon</h4>
                  <div className="lm-inline-control">
                    <Input
                      value={couponTest}
                      placeholder="Enter coupon code"
                      onChange={(event) => setCouponTest(event.target.value)}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        const found = coupons.find(
                          (item) =>
                            item.active &&
                            item.code === couponTest.trim().toUpperCase() &&
                            (!item.starts ||
                              item.starts <= new Date().toISOString().slice(0, 10)) &&
                            (!item.expires ||
                              item.expires >= new Date().toISOString().slice(0, 10)),
                        );
                        setCouponResult(
                          found
                            ? `${found.code} is active for this demo; ${found.kind === "percent" ? `${found.value}% off` : `${money(found.value)} off`}.`
                            : "Coupon is invalid, inactive or expired.",
                        );
                      }}
                    >
                      Validate
                    </Button>
                  </div>
                  {couponResult && <p role="status">{couponResult}</p>}
                </div>
              </section>
            )}
            {tab === "reports" && (
              <section className="lm-admin-section lm-admin-report-section">
                <div className="lm-admin-report-head">
                  <div>
                    <span className="lm-admin-breadcrumb">Workspace / Reports</span>
                    <h3>Reports & analytics</h3>
                    <p>
                      Verified sales remain zero in this demo. Pending and failed transactions are
                      never counted as revenue.
                    </p>
                  </div>
                  <div className="lm-admin-report-controls">
                    <DateRangeFilter
                      from={orderFrom}
                      to={orderTo}
                      onFromChange={setOrderFrom}
                      onToChange={setOrderTo}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="lm-admin-export-button"
                      onClick={() =>
                        exportCsv("leadmarket-demo-report.csv", [
                          [
                            "Product",
                            "Category",
                            "Orders",
                            "Verified sales",
                            "Verified revenue INR",
                          ],
                          ...demoProducts.map((product) => [
                            product.name,
                            product.category,
                            orders.filter((order) => order.productId === product.id).length,
                            0,
                            0,
                          ]),
                        ])
                      }
                    >
                      <Download size={15} /> Export report
                    </Button>
                  </div>
                </div>
                <div className="lm-admin-stats lm-admin-stats-wide lm-admin-report-stats">
                  <StatCard icon={BarChart3} label="Daily verified sales" value={money(0)} />
                  <StatCard icon={BarChart3} label="Weekly verified sales" value={money(0)} />
                  <StatCard icon={BarChart3} label="Monthly verified sales" value={money(0)} />
                  <StatCard
                    icon={FileSpreadsheet}
                    label="Demo orders in range"
                    value={orderRows.length}
                  />
                </div>
                <section className="lm-admin-subpanel lm-admin-report-panel">
                  <div className="lm-admin-report-panel-heading">
                    <div>
                      <h4>Product-wise activity</h4>
                      <p>Illustrative order activity and verified sales by product</p>
                    </div>
                  </div>
                  {demoProducts.length ? (
                    <div className="lm-admin-report-list">
                      {demoProducts.map((product) => (
                        <div className="lm-admin-report-row" key={product.id}>
                          <strong>{product.name}</strong>
                          <span>
                            {orders.filter((order) => order.productId === product.id).length} demo
                            orders
                          </span>
                          <span className="lm-admin-report-sales">
                            <BadgeCheck size={14} /> 0 verified sales
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="lm-empty-orders">No products available for reporting.</div>
                  )}
                </section>
              </section>
            )}
            {tab === "settings" && (
              <section className="lm-admin-section">
                <h3>Admin settings</h3>
                <form
                  className="lm-admin-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    setSettingsSaved(true);
                    setMessage("Settings saved for this demo session only.");
                  }}
                >
                  <h4>Website details</h4>
                  <div className="lm-admin-form-grid">
                    <label>
                      Website name
                      <Input
                        required
                        value={settings.websiteName}
                        onChange={(event) => {
                          setSettingsSaved(false);
                          setSettings({ ...settings, websiteName: event.target.value });
                        }}
                      />
                    </label>
                    <label>
                      Contact email
                      <Input
                        type="email"
                        required
                        value={settings.contactEmail}
                        onChange={(event) => {
                          setSettingsSaved(false);
                          setSettings({ ...settings, contactEmail: event.target.value });
                        }}
                      />
                    </label>
                    <label>
                      Contact phone
                      <Input
                        value={settings.contactPhone}
                        onChange={(event) => {
                          setSettingsSaved(false);
                          setSettings({ ...settings, contactPhone: event.target.value });
                        }}
                      />
                    </label>
                    <label>
                      Currency
                      <Input value="INR" readOnly />
                    </label>
                  </div>
                  <Button type="submit" className="lm-primary-button">
                    <Check size={14} /> Save demo settings
                  </Button>
                  {settingsSaved && <p role="status">Saved temporarily in this session.</p>}
                </form>
                <div className="lm-demo-admin-notice">
                  <LockKeyhole size={16} /> Payment gateway credentials are not collected or stored
                  here. Configure a provider securely in your deployment environment.
                </div>
                <p>
                  Admin profile: Demo Administrator (simulated). Live administrator access is
                  configured on the server.
                </p>
              </section>
            )}
            {tab === "customers" && customerNames.length === 0 && (
              <div className="lm-empty-orders">No demo customers match this search.</div>
            )}
            {tab === "orders" && orders.length === 0 && (
              <div className="lm-empty-orders">No simulated orders are available.</div>
            )}
            {tab === "payments" && orders.length === 0 && (
              <div className="lm-empty-orders">No payment attempts are available.</div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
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
      setProfileMessage("Your account profile was updated.");
    } catch (error) {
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
        <DialogHeader className="lm-dialog-heading">
          <span className="lm-kicker">YOUR ACCOUNT</span>
          <DialogTitle>{session ? "Account & orders" : "Your account"}</DialogTitle>
          <DialogDescription>
            {session?.user.email ?? "Sign in to view your account."}
          </DialogDescription>
        </DialogHeader>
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
          <div className="lm-account-content">
            <section className="lm-account-section">
              <h3>Profile</h3>
              <form
                className="lm-form lm-profile-form"
                onSubmit={(event) => void saveProfile(event)}
              >
                <label>
                  Full name
                  <Input
                    name="fullName"
                    autoComplete="name"
                    maxLength={120}
                    defaultValue={String(session.user.user_metadata["full_name"] ?? "")}
                  />
                </label>
                <label>
                  Company
                  <Input
                    name="company"
                    autoComplete="organization"
                    maxLength={160}
                    defaultValue={String(session.user.user_metadata["company_name"] ?? "")}
                  />
                </label>
                {profileMessage && (
                  <p className="lm-form-success" role="status">
                    {profileMessage}
                  </p>
                )}
                <Button variant="outline" type="submit" disabled={savingProfile}>
                  {savingProfile ? "Saving…" : "Save profile"}
                </Button>
              </form>
            </section>
            <section className="lm-account-section">
              <div className="lm-account-section-head">
                <h3>My orders &amp; databases</h3>
                <span>{orders.length}</span>
              </div>
              <p className="lm-muted">
                Existing orders are listed here. New wallet purchases, downloads, and follow-ups are
                available in your customer dashboard.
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
                    orders.map((order) => (
                      <article className="lm-order-row" key={order.id}>
                        <span className="lm-order-icon">
                          <FileSpreadsheet size={18} />
                        </span>
                        <span className="lm-order-info">
                          <strong>{order.product?.name ?? "Business database"}</strong>
                          <small>
                            {new Date(order.created_at).toLocaleDateString("en-IN")} ·{" "}
                            {money(order.amount)}
                          </small>
                        </span>
                        <span
                          className={`lm-order-status${order.payment_mode === "demo" ? " lm-status-demo" : ""}`}
                        >
                          {order.payment_mode === "demo" ? "Demo · not paid" : order.payment_status}
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void downloadPurchasedDatabase(order)}
                          disabled={order.payment_mode === "demo"}
                        >
                          Download
                        </Button>
                      </article>
                    ))}
                </div>
              ) : (
                !ordersLoading && (
                  <div className="lm-empty-orders">
                    No existing orders found. Completed wallet purchases appear in your dashboard.
                  </div>
                )
              )}
              {downloadMessage && (
                <p className="lm-form-error" role="status">
                  {downloadMessage}
                </p>
              )}
            </section>
            <Button className="lm-signout" variant="outline" onClick={() => void onSignOut()}>
              <LogOut size={15} /> Sign out
            </Button>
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
  onClose,
  onComplete,
}: {
  product: Product | null;
  walletBalancePaise: number | null;
  error: string;
  alreadyPurchased: boolean;
  busy: boolean;
  onClose: () => void;
  onComplete: () => void;
}) {
  const pricePaise = product ? Math.round(product.selling_price * 100) : 0;
  return (
    <Dialog open={Boolean(product)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="lm-dialog lm-checkout-dialog">
        {product && (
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
                <strong>Pay using your approved wallet balance.</strong>
                <p>
                  Wallet funds are only available after Razorpay verification and administrator
                  approval. The purchase and wallet debit are recorded together.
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
              <span>Required for this checkout</span>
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
            {walletBalancePaise !== null && walletBalancePaise < pricePaise && (
              <p className="lm-dashboard-muted">
                Add funds from your dashboard. New top-ups require administrator approval before
                they can be spent.
              </p>
            )}
            <div className="lm-checkout-actions">
              <Button
                className="lm-primary-button lm-full-button"
                onClick={onComplete}
                disabled={
                  alreadyPurchased ||
                  walletBalancePaise === null ||
                  walletBalancePaise < pricePaise ||
                  busy
                }
              >
                {busy ? "Processing…" : "Pay from wallet"}
              </Button>
              <Button variant="ghost" className="lm-full-button" onClick={onClose}>
                Cancel
              </Button>
            </div>
          </>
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

type AdminTab = "overview" | "products" | "categories" | "customers" | "orders";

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
          `${order.id} ${order.user_id} ${order.product?.name ?? ""} ${order.payment_status}`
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
        "Customer ID",
        "Product",
        "Date",
        "Amount INR",
        "Payment method",
        "Payment status",
      ],
      ...filteredOrders.map((order) => [
        order.id,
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
                ["overview", "Overview", Layers3],
                ["products", "Products", Database],
                ["categories", "Categories", BriefcaseBusiness],
                ["customers", "Customers", UsersRound],
                ["orders", "Orders & reports", FileSpreadsheet],
              ] as const
            ).map(([item, label, Icon]) => (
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
                {label}
              </button>
            ))}
            <Link className="lm-admin-approval-link" href="/admin/wallet-topups">
              <CreditCard size={16} />
              Wallet approvals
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
                    value="Unavailable"
                    detail="Admin profile access not configured"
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
                                {new Date(order.created_at).toLocaleDateString("en-IN")}
                              </small>
                            </span>
                            <span className="lm-order-status lm-status-demo">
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
              <section className="lm-admin-section">
                <h3>Customer management</h3>
                <div className="lm-admin-capability-notice">
                  <LockKeyhole size={21} />
                  <div>
                    <strong>
                      Customer directory is not available in the current database policies.
                    </strong>
                    <p>
                      The current profiles table has no administrator read policy and contains no
                      phone or account-disable fields. Customer names and emails are intentionally
                      not queried or exposed here. Update the profile policies and fields through
                      Lovable before enabling customer management.
                    </p>
                  </div>
                </div>
              </section>
            )}
            {tab === "orders" && (
              <section className="lm-admin-section">
                <div className="lm-admin-order-notice">
                  <CircleHelp size={17} />
                  Demo-mode orders are never counted as successful payments. Status and transaction
                  references are read-only because no verified payment integration exists.
                </div>
                <div className="lm-admin-order-toolbar">
                  <label className="lm-admin-search">
                    <Search size={16} />
                    <span className="sr-only">Search orders</span>
                    <Input
                      value={orderSearch}
                      placeholder="Search order, customer ID, or product"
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
                            <td title={order.user_id}>{order.user_id.slice(0, 8)}</td>
                            <td>{order.product?.name ?? "Business database"}</td>
                            <td>{new Date(order.created_at).toLocaleDateString("en-IN")}</td>
                            <td>{money(order.amount)}</td>
                            <td>{order.payment_mode === "demo" ? "Demo" : order.payment_mode}</td>
                            <td>
                              <span className="lm-order-status lm-status-demo">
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
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
