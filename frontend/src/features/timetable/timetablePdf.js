import { jsPDF } from "jspdf";
import { footerText, layoutSheet } from "./timetableSheet";

// Reads an image file and returns it as a data URL, which jsPDF can embed.
// Returns null when anything goes wrong, so a bad logo never stops the PDF.
const loadLogo = async (url) => {
  try {
    const response = await fetch(url);
    const blob = await response.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
};

const ALIGN = { middle: "center", end: "right" };

const drawSheet = (doc, items, logo) => {
  doc.setLineWidth(0.2);
  items.forEach((item) => {
    if (item.type === "rect") {
      doc.setFillColor(item.fill);
      doc.setDrawColor(item.stroke);
      doc.rect(item.x, item.y, item.width, item.height, "FD");
    } else if (item.type === "logo") {
      if (logo) {
        doc.addImage(logo, "PNG", item.x, item.y, item.size, item.size, "logo");
      }
    } else {
      doc.setFont("helvetica", item.bold ? "bold" : "normal");
      doc.setFontSize(item.size);
      doc.setTextColor(item.color);
      doc.text(item.text, item.x, item.y, { align: ALIGN[item.anchor] ?? "left" });
    }
  });
};

// Builds the whole PDF, one timetable to a page, and returns it as a Blob.
// For the pages and options see layoutSheet.
export async function buildTimetablePdf({ periods, pages, options, logoUrl }) {
  const doc = new jsPDF({
    orientation: options.orientation,
    unit: "mm",
    format: options.paper,
  });
  const logo = options.showLogo ? await loadLogo(logoUrl) : null;

  pages.forEach((page, index) => {
    if (index > 0) doc.addPage();
    const footer = footerText(options, index + 1, pages.length);
    drawSheet(doc, layoutSheet({ page, periods, options, footer }).items, logo);
  });

  return doc.output("blob");
}
