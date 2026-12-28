export function slugifyText(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function titleFromFilename(filename: string) {
  const withoutExt = filename.replace(/\.[^.]+$/, "");
  const cleaned = withoutExt.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return "Business Database";
  return cleaned.replace(/\b[a-z]/g, (ch) => ch.toUpperCase()).slice(0, 160);
}

function splitCsvLogicalRows(input: string): string[] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '""';
        i += 1;
      } else {
        inQuotes = !inQuotes;
        current += ch;
      }
      continue;
    }
    if ((ch === "\n" || ch === "\r") && !inQuotes) {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      if (current.trim().length > 0) rows.push(current);
      current = "";
      continue;
    }
    current += ch;
  }

  if (current.trim().length > 0) rows.push(current);
  return rows;
}

function parseCsvFields(row: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < row.length; i += 1) {
    const ch = row[i]!;
    if (ch === '"') {
      if (inQuotes && row[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  fields.push(current.trim());
  return fields;
}

export type CsvPreview = {
  headers: string[];
  rowCount: number;
  sampleCsv: string;
};

export function parseCsvPreview(text: string, maxSampleRows = 10): CsvPreview {
  const rows = splitCsvLogicalRows(text);
  if (rows.length === 0) {
    return { headers: [], rowCount: 0, sampleCsv: "" };
  }
  const headerLine = rows[0]!;
  const headers = parseCsvFields(headerLine).filter((h) => h.length > 0);
  const dataRows = rows.slice(1);
  const sampleLines = [headerLine, ...dataRows.slice(0, maxSampleRows)];
  return {
    headers,
    rowCount: dataRows.length,
    sampleCsv: sampleLines.join("\r\n"),
  };
}

export type CsvPreviewTable = {
  headers: string[];
  rows: string[][];
  totalSampleRows: number;
};

export function parseCsvPreviewRows(text: string, maxRows = 6, maxCols = 8): CsvPreviewTable {
  const lines = splitCsvLogicalRows(text);
  if (lines.length === 0) return { headers: [], rows: [], totalSampleRows: 0 };
  const allHeaders = parseCsvFields(lines[0]!);
  const headers = allHeaders.slice(0, maxCols);
  const dataLines = lines.slice(1);
  const rows = dataLines.slice(0, maxRows).map((line) => {
    const parsed = parseCsvFields(line);
    return headers.map((_, idx) => (parsed[idx] ?? "").slice(0, 120));
  });
  return { headers, rows, totalSampleRows: dataLines.length };
}

export function maskPreviewCell(header: string, value: string): string {
  const clean = value.trim();
  if (!clean) return "";
  const lower = header.toLowerCase();

  // Mask email addresses
  if (lower.includes("email") || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    const at = clean.indexOf("@");
    if (at > 0) {
      const local = clean.slice(0, at);
      const domain = clean.slice(at + 1);
      return `${local.slice(0, 1)}***@${domain}`;
    }
    return "***@***";
  }

  // Mask phone/mobile numbers
  const digits = clean.replace(/\D/g, "");
  if (
    lower.includes("phone") ||
    lower.includes("mobile") ||
    lower.includes("contact") ||
    (digits.length >= 8 && digits.length <= 15 && /^[+\d\s()-]+$/.test(clean))
  ) {
    if (digits.length >= 4) {
      return `${"•".repeat(Math.min(6, Math.max(4, digits.length - 4)))}${digits.slice(-4)}`;
    }
    return "••••";
  }

  return clean;
}
