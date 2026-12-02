import SignaturePad from 'signature_pad';

/** Wraps signature_pad with HiDPI sizing and export of a tightly cropped PNG. */
export class SignatureField {
  private pad: SignaturePad;
  private resizeObserver: ResizeObserver;

  constructor(
    private canvas: HTMLCanvasElement,
    onChange: () => void,
  ) {
    this.pad = new SignaturePad(canvas, {
      penColor: 'rgb(10, 20, 90)',
      minWidth: 0.8,
      maxWidth: 2.6,
      backgroundColor: 'rgba(0,0,0,0)',
    });
    this.pad.addEventListener('endStroke', onChange);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
  }

  private resize(): void {
    const ratio = Math.max(window.devicePixelRatio || 1, 1);
    const { width, height } = this.canvas.getBoundingClientRect();
    if (!width || !height) return;
    const data = this.pad.toData();
    this.canvas.width = Math.round(width * ratio);
    this.canvas.height = Math.round(height * ratio);
    this.canvas.getContext('2d')!.scale(ratio, ratio);
    this.pad.clear();
    // Redraw existing strokes (they are stored in CSS pixels, so they survive a resize).
    if (data.length) this.pad.fromData(data);
  }

  isEmpty(): boolean {
    return this.pad.isEmpty();
  }

  clear(): void {
    this.pad.clear();
  }

  destroy(): void {
    this.resizeObserver.disconnect();
    this.pad.off();
    this.pad.clear();
  }

  /** PNG bytes cropped to the inked area, or null if nothing has been drawn. */
  async toPng(): Promise<Uint8Array | null> {
    if (this.pad.isEmpty()) return null;
    const src = this.canvas;
    const ctx = src.getContext('2d')!;
    const { width, height } = src;
    const pixels = ctx.getImageData(0, 0, width, height).data;
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (pixels[(y * width + x) * 4 + 3] > 0) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    const pad = 4;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(width - 1, maxX + pad);
    maxY = Math.min(height - 1, maxY + pad);
    const out = document.createElement('canvas');
    out.width = maxX - minX + 1;
    out.height = maxY - minY + 1;
    out.getContext('2d')!.drawImage(src, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  }
}
