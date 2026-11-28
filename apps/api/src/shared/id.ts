export function generateId(): string {
  return crypto.randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function currentYearMonth(isoDate?: string): string {
  const date = isoDate ? new Date(isoDate) : new Date();
  return date.toISOString().slice(0, 7);
}

export function currentYear(isoDate?: string): string {
  const date = isoDate ? new Date(isoDate) : new Date();
  return date.toISOString().slice(0, 4);
}
