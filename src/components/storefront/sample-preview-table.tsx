"use client";

import { useEffect, useState } from "react";
import { LoaderCircle, LockKeyhole, Table2 } from "lucide-react";

type PreviewData = {
  headers: string[];
  rows: string[][];
  totalSampleRows: number;
  available: boolean;
  masked?: boolean;
  format?: string;
};

export function SamplePreviewTable({
  productId,
  initialData,
}: {
  productId: string;
  initialData?: PreviewData | null;
}) {
  const [data, setData] = useState<PreviewData | null>(initialData ?? null);
  const [loading, setLoading] = useState(!initialData);

  useEffect(() => {
    if (initialData) {
      setData(initialData);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    fetch(`/api/catalog/sample/preview?productId=${encodeURIComponent(productId)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: PreviewData | null) => {
        if (active) setData(payload);
      })
      .catch(() => {
        if (active) setData(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [productId, initialData]);

  if (loading) {
    return (
      <div className="lm-preview-box">
        <p className="lm-inline-loading" style={{ margin: 0 }}>
          <LoaderCircle className="lm-spinner" size={15} /> Loading live sample preview…
        </p>
      </div>
    );
  }

  if (!data?.available || data.headers.length === 0) return null;

  return (
    <div className="lm-preview-box">
      <div className="lm-preview-head">
        <strong>
          <Table2 size={15} /> Live sample preview ({data.rows.length} of{" "}
          {data.totalSampleRows} sample rows)
        </strong>
        {data.masked && (
          <span className="lm-preview-mask-note">
            <LockKeyhole size={12} /> Contact details masked
          </span>
        )}
      </div>
      <div className="lm-preview-scroll">
        <table className="lm-preview-table">
          <thead>
            <tr>
              {data.headers.map((header, idx) => (
                <th key={`${header}-${idx}`}>{header}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row, rowIdx) => (
              <tr key={rowIdx}>
                {row.map((cell, cellIdx) => (
                  <td key={cellIdx}>{cell || "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
