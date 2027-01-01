import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import logo from "../../assets/logo.png";
import regular from "../../assets/fonts/Archivo-Regular.ttf?url";
import semiBold from "../../assets/fonts/Archivo-SemiBold.ttf?url";
import {
  absentSubjects,
  LEVEL_NAMES,
  levelGroup,
  levelRange,
  mark as formatMark,
  summarise,
} from "./examAnalytics";

// A4 in mm
const LEFT = 18;
const RIGHT = 192;
const WIDTH = RIGHT - LEFT;
const PAGE_BOTTOM = 279;

const INK = [18, 26, 46];
const SLATE = [36, 43, 63];
const MUTED = [82, 93, 117];
const LINE = [221, 226, 236];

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
  const [regularFont, boldFont, logoImage] = await Promise.all([
    readBase64(regular),
    readBase64(semiBold),
    readBase64(logo),
  ]);

  const pdf = new jsPDF({ compress: true });
  pdf.addFileToVFS("Archivo-Regular.ttf", regularFont);
  pdf.addFont("Archivo-Regular.ttf", "Archivo", "normal");
  pdf.addFileToVFS("Archivo-SemiBold.ttf", boldFont);
  pdf.addFont("Archivo-SemiBold.ttf", "Archivo", "bold");

  const write = (text, x, y, { size = 10, bold, color = INK, ...options } = {}) => {
    pdf.setFont("Archivo", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    pdf.text(text, x, y, options);
  };
  const wrap = (text, width, size, bold) => {
    pdf.setFont("Archivo", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    return pdf.splitTextToSize(text, width);
  };
  const rule = (y, { from = LEFT, to = RIGHT, color = LINE, weight = 0.2 } = {}) => {
    pdf.setDrawColor(...color);
    pdf.setLineWidth(weight);
    pdf.line(from, y, to, y);
  };

  // School
  pdf.addImage(logoImage, "PNG", LEFT, 14, 20, 20);
  write("Roxana School", LEFT + 25, 23.5, { size: 17, bold: true });
  write("Report card", LEFT + 25, 30, { size: 11, color: MUTED });
  write(exam.term_label, RIGHT, 23.5, { size: 11, bold: true, align: "right" });
  rule(39, { color: SLATE, weight: 0.6 });

  // Student
  const nameLines = wrap(name, WIDTH, 20, true);
  write(nameLines, LEFT, 51, { size: 20, bold: true });
  let y = 51 + (nameLines.length - 1) * 8.2 + 9;
  let detailsBottom = y;
  [
    ["Class", exam.class_name, LEFT, 32],
    ["Admission number", marks[0]?.admission_number || "–", LEFT + 36, 42],
    ["Exam", exam.title, LEFT + 82, WIDTH - 82],
  ].forEach(([label, value, x, width]) => {
    write(label, x, y, { size: 9, color: MUTED });
    const lines = wrap(value, width, 11, true);
    write(lines, x, y + 5.5, { size: 11, bold: true });
    detailsBottom = Math.max(detailsBottom, y + 5.5 + (lines.length - 1) * 4.6);
  });

  // Headline numbers
  y = detailsBottom + 17;
  summarise(marks, levels).forEach(([value, label], index) => {
    const x = LEFT + index * (WIDTH / 4);
    write(value, x, y, { size: 24, bold: true, color: SLATE });
    write(label, x, y + 6, { size: 9.5, color: MUTED });
  });

  // Marks. Long lists get tighter rows so the card stays on one page.
  const rowPadding = exam.subjects.length > 9 ? 1.2 : 2.2;
  autoTable(pdf, {
    startY: y + 14,
    margin: { left: LEFT, right: 210 - RIGHT, top: 20, bottom: 18 },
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
    ],
    theme: "plain",
    rowPageBreak: "avoid",
    styles: {
      font: "Archivo",
      fontSize: 10.5,
      textColor: INK,
      halign: "center",
      valign: "middle",
      cellPadding: { top: rowPadding, bottom: rowPadding, left: 0, right: 0 },
      lineColor: LINE,
      lineWidth: { bottom: 0.2 },
    },
    headStyles: {
      fontSize: 9.5,
      fontStyle: "bold",
      textColor: SLATE,
      lineColor: SLATE,
      lineWidth: { bottom: 0.5 },
    },
    columnStyles: {
      0: { halign: "left", cellWidth: WIDTH * 0.46 },
      1: { fontStyle: "bold" },
    },
    didParseCell: ({ cell, column, section }) => {
      if (section === "head" && column.index === 0) cell.styles.halign = "left";
      if (cell.raw === "Absent") {
        cell.styles.fontStyle = "normal";
        cell.styles.textColor = MUTED;
      }
    },
  });
  y = pdf.lastAutoTable.finalY;

  // Moves to a new page when the next part doesn't fit
  const makeRoom = (height) => {
    if (y + height <= PAGE_BOTTOM) return;
    pdf.addPage();
    y = 12;
  };

  if (levels.length) {
    const rows = Math.ceil(levels.length / 4);
    makeRoom(10 + rows * 11);
    y += 10;
    levels.forEach((level, index) => {
      const x = LEFT + (index % 4) * (WIDTH / 4);
      const top = y + Math.floor(index / 4) * 11;
      write(`${level.grade} ${LEVEL_NAMES[levelGroup(level.grade)]}`, x, top, {
        size: 9,
        bold: true,
      });
      write(`${levelRange(levels, index)}%`, x, top + 4.4, {
        size: 9,
        color: MUTED,
      });
    });
    y += (rows - 1) * 11 + 4.4;
  }

  const comment = result.comments?.[marks[0]?.enrollment];
  const commentLines = comment ? wrap(comment, WIDTH, 10.5) : [];
  const commentHeight = Math.max(19, commentLines.length * 5.2 + 2);
  makeRoom(37 + commentHeight);
  y += 13;
  write("Class teacher's comment", LEFT, y, { size: 11, bold: true });
  if (comment) {
    write(commentLines, LEFT, y + 7, { size: 10.5, lineHeightFactor: 1.4 });
  } else {
    // Filled in by hand
    rule(y + 10);
    rule(y + 19);
  }
  y += 17 + commentHeight;
  [
    ["Class teacher's signature", LEFT, 62],
    ["Head teacher's signature", LEFT + 70, 62],
    ["Date", LEFT + 140, WIDTH - 140],
  ].forEach(([label, x, width]) => {
    rule(y, { from: x, to: x + width, color: MUTED });
    write(label, x, y + 5, { size: 9, color: MUTED });
  });

  const fileName = `${name} ${exam.title}`
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "");
  pdf.setProperties({ title: `${name}, ${exam.title}` });
  return { pdf, fileName: `${fileName || "report-card"}.pdf` };
}
