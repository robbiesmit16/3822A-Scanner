import { PDFArray, PDFDict, PDFDocument, PDFFont, PDFImage, PDFName, PDFPage } from 'pdf-lib';
import { INK, Rect, drawFitted } from './text';

/** One widget (visible box) of a form field on an official template PDF. */
export interface Widget {
  name: string;
  /** Page index within the template. */
  page: number;
  rect: Rect;
  multiline: boolean;
}

/**
 * An official fillable PDF used as a template. Field positions are read, then all form
 * fields are removed so the output is flat (nothing left to edit) and values are drawn
 * directly onto the page.
 *
 * Some official forms reuse one field name for several boxes (e.g. the 3822H "sought advice"
 * boxes for condition 1 and condition 2). Widgets are therefore addressed by name plus an
 * index, ordered top-to-bottom through the document.
 */
export class Template {
  private constructor(
    readonly doc: PDFDocument,
    readonly widgets: Map<string, Widget[]>,
  ) {}

  static async load(bytes: ArrayBuffer | Uint8Array): Promise<Template> {
    const doc = await PDFDocument.load(bytes);
    const pageIndex = new Map(doc.getPages().map((p, i) => [p.ref.toString(), i]));
    const widgets = new Map<string, Widget[]>();
    const form = doc.getForm();
    for (const field of form.getFields()) {
      const name = field.getName();
      const multiline = (field.acroField.getFlags() & (1 << 12)) !== 0;
      const list: Widget[] = [];
      for (const w of field.acroField.getWidgets()) {
        const pageRef = w.P();
        let page = pageRef ? pageIndex.get(pageRef.toString()) : undefined;
        if (page === undefined) {
          // Fall back to searching each page's annotations for this widget.
          page = doc.getPages().findIndex((p) => p.node.Annots()?.asArray().some((a) => a === w.dict || doc.context.lookup(a) === w.dict));
        }
        list.push({ name, page: Math.max(page, 0), rect: w.getRectangle(), multiline });
      }
      list.sort((a, b) => a.page - b.page || b.rect.y - a.rect.y || a.rect.x - b.rect.x);
      widgets.set(name, list);
    }
    stripForm(doc);
    return new Template(doc, widgets);
  }

  /** Load a form prepared at build time (fields already stripped, positions in JSON). */
  static async fromPrepared(pdf: ArrayBuffer | Uint8Array, fields: Record<string, Widget[]>): Promise<Template> {
    return new Template(await PDFDocument.load(pdf), new Map(Object.entries(fields)));
  }

  /** Field positions as plain JSON, for preparing a form at build time. */
  fieldsJson(): Record<string, Widget[]> {
    return Object.fromEntries(this.widgets);
  }

  /** A small, flat copy of the form's pages (drops the form's embedded font resources). */
  async preparedPdf(): Promise<Uint8Array> {
    const out = await PDFDocument.create();
    (await out.copyPages(this.doc, this.doc.getPageIndices())).forEach((p) => out.addPage(p));
    return out.save();
  }

  names(): string[] {
    return [...this.widgets.keys()];
  }
}

/** Draws values onto a copy of a template's pages inside an output document. */
export class TemplateWriter {
  constructor(
    private readonly template: Template,
    /** Output pages, one per template page, in order. */
    private readonly pages: PDFPage[],
    private readonly fonts: { regular: PDFFont },
  ) {}

  widget(name: string, index = 0): Widget {
    const w = this.template.widgets.get(name)?.[index];
    if (!w) throw new Error(`Template is missing field "${name}"${index ? ` (#${index})` : ''} — has the form changed?`);
    return w;
  }

  page(w: Widget): PDFPage {
    return this.pages[w.page];
  }

  text(name: string, value: string | undefined, opts: { index?: number; center?: boolean; maxSize?: number; multiline?: boolean } = {}): void {
    if (!value) return;
    const w = this.widget(name, opts.index);
    drawFitted(this.page(w), value, w.rect, this.fonts.regular, {
      multiline: opts.multiline ?? w.multiline,
      align: opts.center ? 'center' : 'left',
      maxSize: opts.maxSize ?? 9,
      padding: opts.center ? 0 : 1.5,
    });
  }

  /** Draw text in an area that has no field on the official form. */
  textAt(pageIndex: number, value: string | undefined, rect: Rect, opts: { multiline?: boolean; maxSize?: number } = {}): void {
    if (!value) return;
    drawFitted(this.pages[pageIndex], value, rect, this.fonts.regular, { maxSize: opts.maxSize ?? 9, multiline: opts.multiline });
  }

  /** Tick a checkbox (drawn as a pen-style tick, centred in the box). */
  tick(name: string, on = true, index = 0): void {
    if (!on) return;
    const w = this.widget(name, index);
    const page = this.page(w);
    const s = Math.min(w.rect.width, w.rect.height, 12) * 0.8;
    const cx = w.rect.x + w.rect.width / 2;
    const cy = w.rect.y + w.rect.height / 2;
    const thickness = Math.max(1, s / 7);
    const a = { x: cx - s * 0.42, y: cy + s * 0.02 };
    const b = { x: cx - s * 0.12, y: cy - s * 0.32 };
    const c = { x: cx + s * 0.45, y: cy + s * 0.4 };
    page.drawLine({ start: a, end: b, thickness, color: INK });
    page.drawLine({ start: b, end: c, thickness, color: INK });
  }

  /** Tick the box matching a yes/no answer. */
  yesNo(yesName: string, noName: string, value: 'yes' | 'no' | '' | undefined, index = 0): void {
    if (value === 'yes') this.tick(yesName, true, index);
    if (value === 'no') this.tick(noName, true, index);
  }

  /** Draw an image (signature) scaled into a field's box, sitting on its bottom edge. */
  image(name: string, img: PDFImage | null, index = 0): void {
    if (!img) return;
    const w = this.widget(name, index);
    const box = w.rect;
    const scale = Math.min(box.width / img.width, (box.height + 4) / img.height);
    this.page(w).drawImage(img, { x: box.x + 2, y: box.y, width: img.width * scale, height: img.height * scale });
  }
}

/** Copy all pages of a template into the output document and return a writer for them. */
export async function appendTemplate(out: PDFDocument, template: Template, fonts: { regular: PDFFont }): Promise<TemplateWriter> {
  const copied = await out.copyPages(template.doc, template.doc.getPageIndices());
  copied.forEach((p) => out.addPage(p));
  return new TemplateWriter(template, copied, fonts);
}

/**
 * Remove every form widget from the pages and drop the AcroForm, leaving a flat document.
 * (pdf-lib's removeField() fails on some widgets in the official forms, so this works on
 * the raw structure instead.)
 */
function stripForm(doc: PDFDocument): void {
  for (const page of doc.getPages()) {
    const annots = page.node.Annots();
    if (!annots) continue;
    const keep = PDFArray.withContext(doc.context);
    for (const entry of annots.asArray()) {
      const dict = doc.context.lookup(entry);
      const isWidget = dict instanceof PDFDict && dict.get(PDFName.of('Subtype')) === PDFName.of('Widget');
      if (!isWidget) keep.push(entry);
    }
    page.node.set(PDFName.of('Annots'), keep);
  }
  doc.catalog.delete(PDFName.of('AcroForm'));
}
