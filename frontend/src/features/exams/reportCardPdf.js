import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import logo from "../../assets/logo.png";
import regular from "../../assets/fonts/Inter-Regular.ttf?url";
import semiBold from "../../assets/fonts/Inter-SemiBold.ttf?url";
import { absentSubjects, examName, mark as formatMark, summarise } from "./examAnalytics";

// The same card as ReportCardPaper.jsx, as a file to download. Its sizes are in the
// pixels of that page, and A4 is 793.7 of them wide.
const PX = 25.4 / 96; // in mm
const POINT = 0.75; // of a pixel, for the size of text
const PAGE_WIDTH = 210 / PX;
const PAGE_HEIGHT = 297 / PX;
const MARGIN = 16 / PX;
const RIGHT = PAGE_WIDTH - MARGIN;
const WIDTH = RIGHT - MARGIN;
const GAP = 32; // between the two columns
const HALF = (WIDTH - GAP) / 2;
const LINE_HEIGHT = 20;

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

/**
 * Builds one student's report card.
 * result is the /examination-results/ response, marks only this student's rows.
 */
export async function createReportCard({ name, result, marks }) {
  const { examination: exam, levels = [] } = result;
  const extra = result.report_cards?.[marks[0]?.enrollment];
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

  const setFont = (size, bold) => {
    pdf.setFont("Inter", bold ? "bold" : "normal");
    pdf.setFontSize(size * POINT);
  };
  // Writes from y down, and gives how tall it became
  const write = (text, x, y, { size = 14, bold, width, height = LINE_HEIGHT, align } = {}) => {
    setFont(size, bold);
    const lines = width ? pdf.splitTextToSize(text, width * PX) : [text];
    lines.forEach((line, index) => {
      pdf.text(line, x * PX, (y + height * (index + 0.5)) * PX, {
        align,
        baseline: "middle",
      });
    });
    return lines.length * height;
  };
  const textWidth = (text) => {
    setFont(14);
    return pdf.getTextWidth(text) / PX;
  };

  // School
  const center = PAGE_WIDTH / 2;
  let y = MARGIN;
  pdf.addImage(logoImage, "PNG", (center - 36) * PX, y * PX, 72 * PX, 72 * PX);
  y += 78;
  write("Roxana School", center, y, { size: 20, bold: true, height: 26, align: "center" });
  y += 26;
  y += write(`Report card, ${examName(exam.title, exam.term_label)}`, center, y, {
    width: WIDTH,
    align: "center",
  });

  // Student, with the numbers on the right
  const numbers = Object.fromEntries(summarise(marks, levels).map(([value, label]) => [label, value]));
  const attendance = extra?.attendance ?? null;
  y += 22;
  [
    ["Name", name, "Mean marks"],
    ["Class", exam.class_name, "Level"],
    ["Attendance", attendance === null ? "–" : `${attendance}%`, "Total points"],
  ].forEach(([label, value, number]) => {
    write(label, MARGIN, y);
    write(number, MARGIN + HALF + GAP, y);
    write(numbers[number] ?? "–", RIGHT, y, { bold: true, align: "right" });
    // A long name goes on below
    const height = write(value, MARGIN + HALF, y, {
      bold: true,
      align: "right",
      width: HALF - textWidth(label) - 12,
    });
    y += height + 4;
  });

  // Marks
  const padding = ((34 - 14 * 1.15) / 2) * PX;
  autoTable(pdf, {
    startY: (y - 4 + 20) * PX,
    margin: { left: MARGIN * PX, right: MARGIN * PX, top: MARGIN * PX, bottom: MARGIN * PX },
    head: [["Learning area", "Mark", "Level", "Points"]],
    body: [
      ...marks.map((mark) => [
        mark.subject_name,
        `${formatMark(mark.percentage)}%`,
        mark.grade ?? "–",
        mark.points ?? "–",
      ]),
      ...absentSubjects(exam, marks).map((subject) => [
        subject.subject_name,
        "Absent",
        "–",
        "–",
      ]),
    ].sort(([a], [b]) => a.localeCompare(b)),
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
    columnStyles: {
      0: { halign: "left", cellWidth: WIDTH * 0.46 * PX },
      1: { cellWidth: WIDTH * 0.18 * PX },
      2: { cellWidth: WIDTH * 0.18 * PX },
      3: { cellWidth: WIDTH * 0.18 * PX },
    },
    didParseCell: ({ cell, column, section }) => {
      if (section === "head" && column.index === 0) cell.styles.halign = "left";
    },
  });
  y = pdf.lastAutoTable.finalY / PX;

  // The comment and the signatures stay together, on a new page if they don't fit
  const comment = extra?.comment ?? "";
  setFont(14);
  const commentHeight = Math.max(
    40,
    pdf.splitTextToSize(comment, WIDTH * PX).length * LINE_HEIGHT,
  );
  if (y + 46 + commentHeight + 44 + 27 > PAGE_HEIGHT - MARGIN) {
    pdf.addPage();
    y = MARGIN - 22;
  }
  y += 22;
  write("Class teacher’s comment", MARGIN, y, { bold: true });
  y += 24;
  if (comment) write(comment, MARGIN, y, { width: WIDTH });
  y += commentHeight + 44;

  pdf.setDrawColor(...INK);
  pdf.setLineWidth(PX);
  [
    [result.class_teacher ? `${result.class_teacher}, class teacher` : "Class teacher", MARGIN],
    ["Head teacher", MARGIN + HALF + GAP],
  ].forEach(([label, x]) => {
    pdf.line(x * PX, y * PX, (x + HALF) * PX, y * PX);
    write(label, x, y + 8, { width: HALF });
  });

  const fileName = `${name} ${exam.title}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "");
  pdf.setProperties({ title: `${name}, ${exam.title}` });
  return { pdf, fileName: `${fileName || "report-card"}.pdf` };
}
