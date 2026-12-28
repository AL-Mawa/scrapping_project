import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BadgeCheck, Database, LockKeyhole, MapPin, UsersRound } from "lucide-react";
import { SamplePreviewTable } from "@/components/storefront/sample-preview-table";
import { maskPreviewCell, parseCsvPreviewRows } from "@/lib/csv-utils";
import { getCatalog, getProductFile } from "@/lib/server/catalog";
import { openStoredProductFile } from "@/lib/server/file-storage";

export const dynamic = "force-dynamic";

async function findPublishedProductBySlug(slug: string) {
  const catalog = await getCatalog({ publishedOnly: true, activeOnly: false });
  return {
    product: catalog.products.find((p) => p.slug === slug) ?? null,
    related: catalog.products.filter((p) => p.slug !== slug).slice(0, 3),
  };
}

async function readStreamPrefix(stream: NodeJS.ReadableStream, maxBytes: number) {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buf =
      Buffer.isBuffer(chunk)
        ? chunk
        : typeof chunk === "string"
          ? Buffer.from(chunk, "utf8")
          : Buffer.from(chunk);
    if (total + buf.length > maxBytes) {
      chunks.push(buf.subarray(0, maxBytes - total));
      break;
    }
    chunks.push(buf);
    total += buf.length;
  }
  return Buffer.concat(chunks).toString("utf8");
}

function money(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const { product } = await findPublishedProductBySlug(slug);
    if (!product) return { title: "Database not found — LeadMarket" };
    return {
      title: `${product.name} — LeadMarket`,
      description: product.description.slice(0, 155),
      openGraph: {
        title: product.name,
        description: product.description.slice(0, 155),
        type: "website",
      },
    };
  } catch {
    return { title: "Business Database — LeadMarket" };
  }
}

export default async function DatabaseDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { product, related } = await findPublishedProductBySlug(slug);
  if (!product) notFound();

  let previewData: {
    headers: string[];
    rows: string[][];
    totalSampleRows: number;
    available: boolean;
    masked: boolean;
    format: string;
  } | null = null;

  if (product.sample_enabled) {
    try {
      const fileRecord = await getProductFile(product.id);
      const sampleFileId = fileRecord?.sample_object_path;
      if (sampleFileId) {
        const storedFile = await openStoredProductFile(sampleFileId, product.id, "sample");
        if (storedFile) {
          const fileName = storedFile.file.metadata?.originalName ?? storedFile.file.filename ?? "";
          if (fileName.toLowerCase().endsWith(".csv")) {
            const text = await readStreamPrefix(storedFile.stream, 512 * 1024);
            const table = parseCsvPreviewRows(text, 6, 8);
            previewData = {
              headers: table.headers,
              rows: table.rows.map((row) =>
                row.map((cell, idx) => maskPreviewCell(table.headers[idx] ?? "", cell)),
              ),
              totalSampleRows: table.totalSampleRows,
              available: table.headers.length > 0,
              masked: true,
              format: "csv",
            };
          } else {
            storedFile.stream.destroy();
          }
        }
      }
    } catch {
      previewData = null;
    }
  }

  const discount =
    product.original_price > product.selling_price && product.original_price > 0
      ? Math.round(((product.original_price - product.selling_price) / product.original_price) * 100)
      : 0;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    category: product.category?.name ?? "Business database",
    offers: {
      "@type": "Offer",
      priceCurrency: "INR",
      price: product.selling_price,
      availability: "https://schema.org/InStock",
    },
  };

  return (
    <div className="lm-app lm-db-detail-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <header className="lm-header">
        <div className="lm-header-inner">
          <Link className="lm-brand" href="/">
            <span className="lm-brand-mark">
              <Database size={22} strokeWidth={2.5} />
            </span>
            <span>
              <strong>leadmarket</strong>
              <small>BUSINESS DATA, BETTER DECISIONS</small>
            </span>
          </Link>
          <nav className="lm-nav" aria-label="Primary navigation">
            <Link href="/">Home</Link>
            <Link href="/catalog" className="active">
              Databases
            </Link>
            <Link href="/categories">Categories</Link>
            <Link href="/contact">Contact</Link>
          </nav>
        </div>
      </header>

      <main className="lm-db-detail-container">
        <Link href="/catalog" className="lm-db-back-link">
          <ArrowLeft size={16} /> Back to all databases
        </Link>

        <div className="lm-db-detail-grid">
          <section className="lm-db-detail-main">
            <span className="lm-kicker">{product.category?.name ?? "BUSINESS DATABASE"}</span>
            <h1>{product.name}</h1>
            <p className="lm-db-detail-desc">{product.description}</p>

            <div className="lm-detail-stats">
              <div>
                <UsersRound size={18} />
                <strong>{product.lead_count.toLocaleString("en-IN")}</strong>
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

            {previewData?.available && (
              <SamplePreviewTable productId={product.id} initialData={previewData} />
            )}

            {related.length > 0 && (
              <div className="lm-related" style={{ marginTop: "28px" }}>
                <strong>More databases</strong>
                {related.map((item) => (
                  <Link key={item.id} href={`/catalog/${item.slug}`} className="lm-related-item">
                    <span>{item.name}</span>
                    <span>
                      {money(item.selling_price)} <ArrowRight size={14} />
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <aside className="lm-detail-sidebar lm-db-detail-aside">
            <div className="lm-detail-price">
              <span>Database price</span>
              <strong>{money(product.selling_price)}</strong>
              {product.original_price > product.selling_price && (
                <del>{money(product.original_price)}</del>
              )}
              {discount > 0 && <span className="lm-detail-discount">Save {discount}%</span>}
            </div>
            <Link
              href={`/catalog?product=${encodeURIComponent(product.id)}`}
              className="lm-primary-button lm-full-button"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                textDecoration: "none",
              }}
            >
              Buy or download sample <ArrowRight size={16} />
            </Link>
            <p className="lm-private-note">
              <LockKeyhole size={14} />
              Sign in required to download sample files or purchase the complete database.
            </p>
          </aside>
        </div>
      </main>
    </div>
  );
}
