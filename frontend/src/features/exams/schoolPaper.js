import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import logo from "../../assets/logo.png";
import regular from "../../assets/fonts/Inter-Regular.ttf?url";
import semiBold from "../../assets/fonts/Inter-SemiBold.ttf?url";

// An A4 page with the school's name on it, for the report card and the transcript.
// Sizes are in the pixels of a web page, and A4 is 793.7 of them wide.
const PX = 25.4 / 96; // in mm
const POINT = 0.75; // of a pixel, for the size of text
const LINE_HEIGHT = 20;

const PAGE_WIDTH = 210 / PX;
const PAGE_HEIGHT = 297 / PX;
export const MARGIN = 16 / PX;
export const RIGHT = PAGE_WIDTH - MARGIN;
export const BOTTOM = PAGE_HEIGHT - MARGIN;
export const WIDTH = RIGHT - MARGIN;
const GAP = 32; // between two columns
export const HALF = (WIDTH - GAP) / 2;
export const SECOND = MARGIN + HALF + GAP; // where the second column starts

const INK = [29, 29, 31];
const LINE = [213, 213, 220];

const readBase64 = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Couldn't load ${url}`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
};

export async function openPaper() {
  const [regularFont, boldFont, logoImage] = await Promise.all([
    readBase64(regular),
    readBase64(semiBold),
    readBase64(logo),
  ]);

  const pdf = new jsPDF({ compress: true });
  pdf.addFileToVFS("Inter-Regular.ttf", regularFont);
  pdf.addFont("Inter-Regular.ttf", "Inter", "normal");
  pdf.addFileToVFS("Inter-SemiBold.ttf", boldFont);
  pdf.addFont("Inter-SemiBold.ttf", "Inter", "bold");
  pdf.setTextColor(...INK);
  pdf.setDrawColor(...INK);
  pdf.setLineWidth(PX);

  const setFont = (size, bold) => {
    pdf.setFont("Inter", bold ? "bold" : "normal");
    pdf.setFontSize(size * POINT);
  };
  const split = (text, width, size = 14, bold = false) => {
    setFont(size, bold);
    return pdf.splitTextToSize(text, width * PX);
  };
  const textWidth = (text) => {
    setFont(14);
    return pdf.getTextWidth(text) / PX;
  };
  const textHeight = (text, width) => split(text, width).length * LINE_HEIGHT;

  // Writes from y down, and gives how tall it became
  const write = (text, x, y, { size = 14, bold, width, height = LINE_HEIGHT, align } = {}) => {
    const lines = width ? split(text, width, size, bold) : [text];
    setFont(size, bold);
    lines.forEach((line, index) => {
      pdf.text(line, x * PX, (y + height * (index + 0.5)) * PX, {
        align,
        baseline: "middle",
      });
    });
    return lines.length * height;
  };

  // The logo, the name of the school and what this is. Gives where it ends.
  const writeSchool = (title) => {
    const center = PAGE_WIDTH / 2;
    let y = MARGIN;
    pdf.addImage(logoImage, "PNG", (center - 36) * PX, y * PX, 72 * PX, 72 * PX);
    y += 78;
    write("Roxana School", center, y, { size: 20, bold: true, height: 26, align: "center" });
    y += 26;
    return y + write(title, center, y, { width: WIDTH, align: "center" });
  };

  // A name on the left of the column and its value on the right, which can be long
  const writeFact = (label, value, x, y) => {
    write(label, x, y);
    return write(value, x + HALF, y, {
      bold: true,
      align: "right",
      width: HALF - textWidth(label) - 12,
    });
  };

  // columns: how wide each is, as a part of the whole. Gives where the table ends.
  const writeTable = ({ y, head, body, foot, columns, rowHeight = 34, bottom = BOTTOM }) => {
    const padding = ((rowHeight - 14 * 1.15) / 2) * PX;
    autoTable(pdf, {
      startY: y * PX,
      margin: {
        left: MARGIN * PX,
        right: MARGIN * PX,
        top: MARGIN * PX,
        bottom: (PAGE_HEIGHT - bottom) * PX,
      },
      head: [head],
      body,
      foot: foot && [foot],
      showFoot: "lastPage",
      theme: "plain",
      rowPageBreak: "avoid",
      styles: {
        font: "Inter",
        fontSize: 14 * POINT,
        textColor: INK,
        halign: "center",
        valign: "middle",
        cellPadding: { top: padding, bottom: padding, left: 0, right: 0 },
        lineColor: LINE,
        lineWidth: { bottom: PX },
      },
      headStyles: { fontStyle: "bold", lineColor: INK },
      footStyles: { fontStyle: "bold" },
      columnStyles: Object.fromEntries(
        columns.map((part, index) => [index, { cellWidth: WIDTH * part * PX }]),
      ),
      didParseCell: ({ cell, column }) => {
        if (column.index === 0) cell.styles.halign = "left";
      },
    });
    return pdf.lastAutoTable.finalY / PX;
  };

  // A line to sign on
  const writeSignature = (label, x, y) => {
    pdf.line(x * PX, y * PX, (x + HALF) * PX, y * PX);
    write(label, x, y + 8, { width: HALF });
  };

  return {
    pdf,
    write,
    writeSchool,
    writeFact,
    writeTable,
    writeSignature,
    textHeight,
  };
}

// "Zoë Ann Final" becomes "Zoe-Ann-Final.pdf"
export const pdfName = (text, otherwise) => {
  const name = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "");
  return `${name || otherwise}.pdf`;
};
