import type { BriefSection } from './brief';

export async function downloadBrief(sections: BriefSection[]) {
  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF();
  const margin = 14;
  const width = 182;
  let y = 16;
  const safe = (text: string) =>
    text
      .replace(/[−–—]/g, '-')
      .replace(/[→]/g, ' to ')
      .replace(/≥/g, '>=')
      .replace(/≤/g, '<=')
      .replace(/μ/g, 'µ');
  const linesAt = (text: string, maxWidth: number, maxLines: number) => {
    const lines = pdf.splitTextToSize(safe(text), maxWidth) as string[];
    if (lines.length <= maxLines) return lines;
    const shown = lines.slice(0, maxLines);
    shown[maxLines - 1] = shown[maxLines - 1].slice(0, -3) + '…';
    return shown;
  };
  function paragraph(text: string, size: number, bold = false, maxLines = 2) {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    for (const line of linesAt(text, width, maxLines)) {
      pdf.text(line, margin, y);
      y += size * 0.41;
    }
  }
  paragraph('LabLens | Doctor Prep Brief', 20, true);
  y += 3;
  for (const section of sections) {
    if (!section.lines.length && !section.table) continue;
    pdf.setTextColor(44, 44, 107);
    paragraph(section.title, 12, true, 1);
    pdf.setTextColor(28, 29, 39);
    for (const line of section.lines) paragraph(line, 9.5);
    if (section.table) {
      const { headers, rows } = section.table;
      const column = width / headers.length;
      y += 2;
      for (const [index, row] of [headers, ...rows].entries()) {
        pdf.setFont('helvetica', index === 0 ? 'bold' : 'normal');
        pdf.setFontSize(8.5);
        pdf.setDrawColor(224, 225, 234);
        pdf.line(margin, y + 1, margin + width, y + 1);
        row.forEach((cell, i) =>
          pdf.text(
            linesAt(cell, column - 4, 2),
            margin + i * column + 2,
            y + 5,
            { lineHeightFactor: 1 },
          ),
        );
        y += 10;
      }
      y += 2;
    }
    y += 4;
  }
  pdf.save('LabLens-appointment-brief.pdf');
}
