import { esc } from '../ui/fields';

export function row(label: string, value: string | undefined): string {
  const v = value?.trim() ? esc(value).replace(/\n/g, '<br>') : '<span class="muted">Not given</span>';
  return `<div class="summary-row"><dt>${esc(label)}</dt><dd>${v}</dd></div>`;
}

export async function fetchBytes(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url.split('/').pop()} (HTTP ${res.status})`);
  return res.arrayBuffer();
}

export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load ${url.split('/').pop()} (HTTP ${res.status})`);
  return res.json() as Promise<T>;
}

/** Make a value safe for a file name. */
export function safeName(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 40);
}
