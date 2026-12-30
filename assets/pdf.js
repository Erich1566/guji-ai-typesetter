// Minimal PDF 1.4 writer for opaque RGB JPEG pages. Each sheet contributes
// one Page, one drawing command stream and one Image XObject. No text input
// goes into the file syntax. Blob.size gives byte offsets for the xref table.
class SheetPdf {
  constructor() {
    this.objects = [null, '<< /Type /Catalog /Pages 2 0 R >>', null];
    this.pages = [];
  }

  addPage(image, pixelWidth, pixelHeight, width, height) {
    if (image.type !== 'image/jpeg' || !image.size) throw new Error('书叶图像编码失败');
    const page = this.objects.length;
    this.pages.push(`${page} 0 R`);
    const paint = `q ${width} 0 0 ${height} 0 0 cm /Sheet Do Q\n`;
    this.objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
      `/Resources << /XObject << /Sheet ${page + 2} 0 R >> >> /Contents ${page + 1} 0 R >>`,
      `<< /Length ${paint.length} >>\nstream\n${paint}endstream`,
      new Blob([
        `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} ` +
        `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>\nstream\n`,
        image, '\nendstream'
      ])
    );
  }

  toBlob() {
    const count = this.objects.length;
    this.objects[2] = `<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.join(' ')}] >>`;
    const chunks = [new Blob(['%PDF-1.4\n%', new Uint8Array([225, 226, 227, 228]), '\n'])];
    let offset = chunks[0].size;
    let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
    for (let i = 1; i < count; i++) {
      const object = new Blob([`${i} 0 obj\n`, this.objects[i], '\nendobj\n']);
      chunks.push(object);
      xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
      offset += object.size;
    }
    chunks.push(xref, `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${offset}\n%%EOF\n`);
    return new Blob(chunks, { type: 'application/pdf' });
  }
}
