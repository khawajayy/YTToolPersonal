export function formatCompactNumber(num: number | null | undefined): string {
  if (num === null || num === undefined || Number.isNaN(num)) return "—";
  if (Math.abs(num) >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2)}B`;
  if (Math.abs(num) >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (Math.abs(num) >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
  return num.toLocaleString();
}

export function formatCurrency(num: number | null | undefined, compact = false): string {
  if (num === null || num === undefined || Number.isNaN(num)) return "—";
  if (compact) {
    if (Math.abs(num) >= 1_000_000) return `$${(num / 1_000_000).toFixed(2)}M`;
    if (Math.abs(num) >= 1_000) return `$${(num / 1_000).toFixed(1)}K`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: num >= 100 ? 0 : 2,
  }).format(num);
}

export function formatDate(isoOrYmd: string | null | undefined): string {
  if (!isoOrYmd) return "—";
  try {
    let dt: Date;
    if (/^\d{8}$/.test(isoOrYmd)) {
      dt = new Date(
        `${isoOrYmd.slice(0, 4)}-${isoOrYmd.slice(4, 6)}-${isoOrYmd.slice(6, 8)}T00:00:00Z`
      );
    } else {
      dt = new Date(isoOrYmd);
    }
    if (Number.isNaN(dt.getTime())) return isoOrYmd;
    return dt.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return isoOrYmd;
  }
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
