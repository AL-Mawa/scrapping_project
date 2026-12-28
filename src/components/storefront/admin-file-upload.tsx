"use client";

import { useRef, useState, type DragEvent, type FormEvent } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  LoaderCircle,
  Upload,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseCsvPreview, titleFromFilename } from "@/lib/csv-utils";
import type { CatalogCategory } from "@/lib/catalog-types";

type UploadResult = {
  id: string;
  slug: string;
  title: string;
  leadCount: number;
  published: boolean;
  detectedRows: number;
  detectedColumns: string[];
  autoSampleCreated: boolean;
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminFileUpload({
  categories,
  onUploaded,
}: {
  categories: CatalogCategory[];
  onUploaded: () => Promise<void>;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sampleInputRef = useRef<HTMLInputElement>(null);

  const [dragging, setDragging] = useState(false);
  const [dataFile, setDataFile] = useState<File | null>(null);
  const [sampleFile, setSampleFile] = useState<File | null>(null);
  const [detectedHeaders, setDetectedHeaders] = useState<string[]>([]);
  const [detectedRows, setDetectedRows] = useState<number | null>(null);

  const [title, setTitle] = useState("");
  const [categoryMode, setCategoryMode] = useState<"existing" | "new">(
    categories.length > 0 ? "existing" : "new",
  );
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [locationCoverage, setLocationCoverage] = useState("Pan India");
  const [recordCount, setRecordCount] = useState("");
  const [originalPrice, setOriginalPrice] = useState("1999");
  const [sellingPrice, setSellingPrice] = useState("999");
  const [description, setDescription] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const [autoSample, setAutoSample] = useState(true);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<UploadResult | null>(null);

  const handleSelectedFile = async (file: File | null) => {
    setError("");
    setResult(null);
    if (!file) {
      setDataFile(null);
      setDetectedHeaders([]);
      setDetectedRows(null);
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!["csv", "xlsx"].includes(ext)) {
      setError("Only CSV (.csv) and Excel (.xlsx) files are supported.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError("File must be 50 MB or smaller.");
      return;
    }

    setDataFile(file);
    if (!title.trim()) setTitle(titleFromFilename(file.name));

    if (ext === "csv") {
      try {
        const preview = parseCsvPreview(await file.text(), 10);
        setDetectedHeaders(preview.headers);
        setDetectedRows(preview.rowCount);
        setRecordCount(String(preview.rowCount));
      } catch {
        setDetectedHeaders([]);
        setDetectedRows(null);
      }
    } else {
      setDetectedHeaders([]);
      setDetectedRows(null);
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0] ?? null;
    void handleSelectedFile(file);
  };

  const resetForm = () => {
    setDataFile(null);
    setSampleFile(null);
    setDetectedHeaders([]);
    setDetectedRows(null);
    setTitle("");
    setNewCategoryName("");
    setRecordCount("");
    setDescription("");
    setError("");
    setResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (sampleInputRef.current) sampleInputRef.current.value = "";
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setResult(null);

    if (!dataFile) {
      setError("Please select or drop a CSV or Excel (.xlsx) file.");
      return;
    }
    if (categoryMode === "new" && !newCategoryName.trim()) {
      setError("Enter a category name or switch to an existing category.");
      return;
    }
    if (categoryMode === "existing" && categories.length > 0 && !categoryId) {
      setError("Choose a category for this database.");
      return;
    }
    if (Number(sellingPrice || 0) > Number(originalPrice || 0)) {
      setError("Selling price must be less than or equal to the original price.");
      return;
    }

    setBusy(true);
    try {
      const formData = new FormData();
      formData.set("file", dataFile);
      if (sampleFile) formData.set("sampleFile", sampleFile);
      if (title.trim()) formData.set("title", title.trim());
      if (categoryMode === "new") {
        formData.set("newCategoryName", newCategoryName.trim());
      } else if (categoryId) {
        formData.set("categoryId", categoryId);
      }
      formData.set("locationCoverage", locationCoverage.trim() || "Pan India");
      if (recordCount.trim()) formData.set("recordCount", recordCount.trim());
      formData.set("originalPrice", originalPrice.trim() || "0");
      formData.set("sellingPrice", sellingPrice.trim() || "0");
      if (description.trim()) formData.set("description", description.trim());
      formData.set("publishNow", String(publishNow));
      formData.set("autoSample", String(autoSample));

      const response = await fetch("/api/admin/upload-database", {
        method: "POST",
        credentials: "same-origin",
        body: formData,
      });
      const payload = (await response.json()) as UploadResult & { ok?: boolean; error?: string };
      if (!response.ok) {
        throw new Error(payload.error || "Upload failed. Please try again.");
      }

      setResult(payload);
      await onUploaded();
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const isCsv = dataFile?.name.toLowerCase().endsWith(".csv") ?? false;

  return (
    <section className="lm-admin-section">
      <div className="lm-admin-overview-head">
        <div>
          <h3>Upload data files</h3>
          <p>
            Upload a CSV or Excel (.xlsx) database file directly to MongoDB GridFS and display it in
            the public <strong>Databases</strong> section.
          </p>
        </div>
      </div>

      {result && (
        <div className="lm-upload-success-card" role="status">
          <div className="lm-upload-success-head">
            <CheckCircle2 size={22} />
            <div>
              <strong>{result.title} uploaded!</strong>
              <p>
                {result.leadCount.toLocaleString("en-IN")} records
                {result.autoSampleCreated ? " · 10-row sample CSV auto-created" : ""}
                {result.published ? " · Live on Databases page" : " · Saved as draft (unpublished)"}
              </p>
            </div>
          </div>
          <div className="lm-upload-success-actions">
            {result.published && (
              <Button className="lm-primary-button" size="sm" asChild>
                <Link href="/catalog">
                  View in Databases <ExternalLink size={14} />
                </Link>
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={resetForm}>
              Upload another file
            </Button>
          </div>
        </div>
      )}

      <form className="lm-upload-form" onSubmit={(event) => void submit(event)}>
        <div
          className={`lm-upload-dropzone${dragging ? " is-dragging" : ""}${dataFile ? " has-file" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => !dataFile && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if ((event.key === "Enter" || event.key === " ") && !dataFile) {
              event.preventDefault();
              fileInputRef.current?.click();
            }
          }}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx"
            hidden
            onChange={(event) => void handleSelectedFile(event.target.files?.[0] ?? null)}
          />

          {dataFile ? (
            <div className="lm-upload-file-summary">
              <span className="lm-upload-file-icon">
                <FileSpreadsheet size={24} />
              </span>
              <div className="lm-upload-file-meta">
                <strong>{dataFile.name}</strong>
                <span>
                  {formatBytes(dataFile.size)}
                  {detectedRows !== null
                    ? ` · ${detectedRows.toLocaleString("en-IN")} rows detected`
                    : ""}
                </span>
                {detectedHeaders.length > 0 && (
                  <div className="lm-upload-column-pills">
                    {detectedHeaders.slice(0, 8).map((col) => (
                      <span key={col}>{col}</span>
                    ))}
                    {detectedHeaders.length > 8 && (
                      <span>+{detectedHeaders.length - 8} more</span>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                className="lm-upload-remove-btn"
                aria-label="Remove selected file"
                onClick={(event) => {
                  event.stopPropagation();
                  void handleSelectedFile(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              >
                <X size={16} />
              </button>
            </div>
          ) : (
            <div className="lm-upload-empty">
              <span className="lm-upload-icon-circle">
                <Upload size={22} />
              </span>
              <strong>Drag &amp; drop your .csv or .xlsx file here</strong>
              <span>or click to browse from your computer · Max 50 MB</span>
            </div>
          )}
        </div>

        <div className="lm-admin-form-grid">
          <label>
            Database title
            <Input
              value={title}
              maxLength={160}
              placeholder="e.g. Mumbai SaaS Founders 2026"
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>

          <label>
            <span className="lm-upload-label-split">
              <span>Category</span>
              {categories.length > 0 && (
                <button
                  type="button"
                  className="lm-upload-toggle-link"
                  onClick={() =>
                    setCategoryMode((current) => (current === "existing" ? "new" : "existing"))
                  }
                >
                  {categoryMode === "existing" ? "+ Create new" : "Choose existing"}
                </button>
              )}
            </span>
            {categoryMode === "new" || categories.length === 0 ? (
              <Input
                value={newCategoryName}
                maxLength={100}
                placeholder="e.g. B2B Companies"
                required
                onChange={(event) => setNewCategoryName(event.target.value)}
              />
            ) : (
              <select
                value={categoryId}
                required
                onChange={(event) => setCategoryId(event.target.value)}
              >
                <option value="">Choose category</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            )}
          </label>

          <label>
            Record count
            <Input
              type="number"
              min="0"
              step="1"
              value={recordCount}
              placeholder={isCsv ? "Auto-detected from CSV" : "e.g. 5000"}
              onChange={(event) => setRecordCount(event.target.value)}
            />
          </label>

          <label>
            Location coverage
            <Input
              value={locationCoverage}
              maxLength={300}
              placeholder="e.g. Pan India, Mumbai, Bengaluru"
              onChange={(event) => setLocationCoverage(event.target.value)}
            />
          </label>

          <label>
            Original price (₹)
            <Input
              type="number"
              min="0"
              step="1"
              value={originalPrice}
              onChange={(event) => setOriginalPrice(event.target.value)}
            />
          </label>

          <label>
            Selling price (₹)
            <Input
              type="number"
              min="0"
              step="1"
              value={sellingPrice}
              onChange={(event) => setSellingPrice(event.target.value)}
            />
          </label>

          <label className="lm-admin-wide">
            Description <span className="lm-optional">(optional — auto-filled if blank)</span>
            <textarea
              rows={2}
              maxLength={4000}
              value={description}
              placeholder="Describe the fields, industry coverage, and ideal buyers for this database…"
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          <label className="lm-admin-wide lm-file-field">
            Custom sample preview file (.csv or .xlsx){" "}
            <span className="lm-optional">(optional)</span>
            <input
              ref={sampleInputRef}
              type="file"
              accept=".csv,.xlsx"
              onChange={(event) => setSampleFile(event.target.files?.[0] ?? null)}
            />
            <small>
              {isCsv
                ? "Leave empty to automatically generate a 10-row sample CSV preview from your file."
                : "Upload a small redacted preview file so buyers can sample before purchasing."}
            </small>
          </label>
        </div>

        <div className="lm-admin-checks">
          <label>
            <input
              type="checkbox"
              checked={publishNow}
              onChange={(event) => setPublishNow(event.target.checked)}
            />
            Publish immediately on the Databases section
          </label>
          {isCsv && !sampleFile && (
            <label>
              <input
                type="checkbox"
                checked={autoSample}
                onChange={(event) => setAutoSample(event.target.checked)}
              />
              Auto-generate 10-row public sample CSV preview
            </label>
          )}
        </div>

        {error && (
          <p className="lm-form-error" role="alert">
            {error}
          </p>
        )}

        <div className="lm-upload-submit-row">
          <Button type="submit" className="lm-primary-button" disabled={busy || !dataFile}>
            {busy ? <LoaderCircle className="lm-spinner" size={16} /> : <Upload size={16} />}
            {busy ? "Uploading to database…" : "Upload & display in Databases"}
          </Button>
          {dataFile && (
            <Button type="button" variant="outline" onClick={resetForm} disabled={busy}>
              Clear
            </Button>
          )}
        </div>
      </form>
    </section>
  );
}
