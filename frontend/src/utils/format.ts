export function fmtMAD(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  const num = Number(value || 0);
  return `${new Intl.NumberFormat('fr-MA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)} MAD`;
}

export function fmtNumber(value: string | number | null | undefined, decimals = 0): string {
  if (value === null || value === undefined) return '—';
  const num = Number(value || 0);
  return new Intl.NumberFormat('fr-MA', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Génère le prochain code séquentiel sans collision après suppressions
 * (prend max(suffixe numérique existant) + 1 au lieu de array.length + 1).
 */
export function nextSequentialCode(
  prefix: string,
  existingCodes: string[],
  padLength = 3,
): string {
  let maxNum = 0;
  for (const code of existingCodes) {
    if (code.toUpperCase().startsWith(prefix.toUpperCase())) {
      const rest = code.slice(prefix.length);
      const parsed = Number.parseInt(rest, 10);
      if (Number.isFinite(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  return `${prefix}${String(maxNum + 1).padStart(padLength, '0')}`;
}
