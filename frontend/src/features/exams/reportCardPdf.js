import { absentSubjects, examName, mark as formatMark, summarise } from "./examAnalytics";
import { BOTTOM, MARGIN, RIGHT, SECOND, WIDTH, openPaper, pdfName } from "./schoolPaper";

/**
 * Builds one student's report card, the same one as ReportCardPaper.jsx.
 * result is the /examination-results/ response, marks only this student's rows.
 */
export async function createReportCard({ name, result, marks }) {
  const { examination: exam, levels = [] } = result;
  const extra = result.report_cards?.[marks[0]?.enrollment];
  const paper = await openPaper();
  const { pdf, write } = paper;

  let y = paper.writeSchool(`Report card, ${examName(exam.title, exam.term_label)}`);

  // Student, with the numbers on the right
  const numbers = Object.fromEntries(
    summarise(marks, levels).map(([value, key]) => [key, value]),
  );
  const attendance = extra?.attendance ?? null;
  y += 22;
  [
    ["Name", name, "Mean marks", "mean"],
    ["Class", exam.class_name, "Level", "level"],
    ["Attendance", attendance === null ? "–" : `${attendance}%`, "Total points", "totalPoints"],
  ].forEach(([label, value, number, key]) => {
    write(number, SECOND, y);
    write(numbers[key] ?? "–", RIGHT, y, { bold: true, align: "right" });
    y += paper.writeFact(label, value, MARGIN, y) + 4;
  });

  // Marks
  y = paper.writeTable({
    y: y - 4 + 20,
    head: ["Learning area", "Mark", "Level", "Points"],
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
    columns: [0.46, 0.18, 0.18, 0.18],
  });

  // The comment and the signatures stay together, on a new page if they don't fit
  const comment = extra?.comment ?? "";
  const commentHeight = Math.max(40, paper.textHeight(comment, WIDTH));
  if (y + 46 + commentHeight + 44 + 27 > BOTTOM) {
    pdf.addPage();
    y = MARGIN - 22;
  }
  y += 22;
  write("Class teacher’s comment", MARGIN, y, { bold: true });
  y += 24;
  if (comment) write(comment, MARGIN, y, { width: WIDTH });
  y += commentHeight + 44;

  const { class_teacher: teacher } = result;
  paper.writeSignature(teacher ? `${teacher}, class teacher` : "Class teacher", MARGIN, y);
  paper.writeSignature("Head teacher", SECOND, y);

  pdf.setProperties({ title: `${name}, ${exam.title}` });
  return { pdf, fileName: pdfName(`${name} ${exam.title}`, "report-card") };
}
