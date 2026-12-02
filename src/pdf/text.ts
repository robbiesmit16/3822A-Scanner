import { PDFFont, PDFPage, rgb } from 'pdf-lib';

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const INK = rgb(0, 0, 0.45); // dark blue "pen" colour for entered values
export const BLACK = rgb(0, 0, 0);

/** Replace characters the embedded font cannot encode, and normalise whitespace. */
export function clean(text: string, font: PDFFont, multiline = false): string {
  const charset = font.getCharacterSet();
  const supported = new Set(charset);
  let out = '';
  for (const ch of text.replace(/\r\n?/g, '\n')) {
    if (ch === '\n') {
      out += multiline ? '\n' : ', ';
      continue;
    }
    if (ch === '\t') {
      out += ' ';
      continue;
    }
    const cp = ch.codePointAt(0)!;
    out += supported.has(cp) ? ch : '?';
  }
  return multiline ? out.replace(/[ ]+/g, ' ').trim() : out.replace(/\s+/g, ' ').replace(/(, )+/g, ', ').trim();
}

/** Word-wrap text to a width. Respects explicit newlines. Breaks over-long words. */
export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(' ').filter((w) => w.length > 0);
    let line = '';
    for (let word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // Break a single word that is wider than the box.
      while (font.widthOfTextAtSize(word, size) > width && word.length > 1) {
        let i = word.length - 1;
        while (i > 1 && font.widthOfTextAtSize(word.slice(0, i), size) > width) i--;
        lines.push(word.slice(0, i));
        word = word.slice(i);
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

export interface FitOptions {
  maxSize?: number;
  minSize?: number;
  multiline?: boolean;
  align?: 'left' | 'center';
  padding?: number;
  color?: ReturnType<typeof rgb>;
}

/**
 * Draw text inside a rectangle, shrinking the font until it fits.
 * Returns false if the text could not fit even at the minimum size (it is then truncated).
 */
export function drawFitted(page: PDFPage, rawText: string, rect: Rect, font: PDFFont, opts: FitOptions = {}): boolean {
  const { maxSize = 10, minSize = 5.5, multiline = false, align = 'left', padding = 1.5, color = INK } = opts;
  const text = clean(rawText, font, multiline);
  if (!text) return true;
  const innerW = rect.width - padding * 2;
  const innerH = rect.height - padding * 2;

  for (let size = maxSize; size >= minSize; size -= 0.25) {
    const leading = size * 1.15;
    const lines = multiline ? wrap(text, font, size, innerW) : [text];
    const fitsWidth = lines.every((l) => font.widthOfTextAtSize(l, size) <= innerW);
    // Single-line values may overhang their (often undersized) field box vertically; only width matters.
    const fitsHeight = !multiline || lines.length * leading - (leading - size) <= innerH + 0.01;
    if (fitsWidth && fitsHeight) {
      drawLines(page, lines, rect, font, size, leading, padding, align, color, multiline);
      return true;
    }
  }

  // Could not fit — draw at minimum size and truncate.
  const size = minSize;
  const leading = size * 1.15;
  let lines = multiline ? wrap(text, font, size, innerW) : [text];
  const maxLines = Math.max(1, Math.floor((innerH + (leading - size)) / leading));
  lines = lines.slice(0, maxLines).map((l) => truncate(l, font, size, innerW));
  drawLines(page, lines, rect, font, size, leading, padding, align, color, multiline);
  return false;
}

function truncate(line: string, font: PDFFont, size: number, width: number): string {
  if (font.widthOfTextAtSize(line, size) <= width) return line;
  let s = line;
  while (s.length > 1 && font.widthOfTextAtSize(`${s}…`, size) > width) s = s.slice(0, -1);
  return `${s}…`;
}

function drawLines(
  page: PDFPage,
  lines: string[],
  rect: Rect,
  font: PDFFont,
  size: number,
  leading: number,
  padding: number,
  align: 'left' | 'center',
  color: ReturnType<typeof rgb>,
  multiline: boolean,
): void {
  // Single-line values are vertically centred; multi-line values start at the top.
  const descent = size * 0.22;
  let y = multiline ? rect.y + rect.height - padding - size + descent : rect.y + (rect.height - size) / 2 + descent;
  for (const line of lines) {
    const w = font.widthOfTextAtSize(line, size);
    const x = align === 'center' ? rect.x + (rect.width - w) / 2 : rect.x + padding;
    page.drawText(line, { x, y, size, font, color });
    y -= leading;
  }
}
