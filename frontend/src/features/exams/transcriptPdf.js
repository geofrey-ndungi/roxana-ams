import { LEVEL_NAMES, levelGroup, mark as formatMark, withoutTerm } from "./examAnalytics";
import { BOTTOM, MARGIN, RIGHT, SECOND, WIDTH, openPaper, pdfName } from "./schoolPaper";

const ROW = 28;
const EXAMS_BESIDE = 4; // more in one term go in a second table
const END = BOTTOM - 32; // above the line with the page number
const CLOSING = 132; // what the levels mean and the two signatures

// The paper is in English, whatever language the app is in
const withYear = (iso) =>
  new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

// "62% ME". Not in every exam a student has a mark for every learning area.
const resultText = (result) => {
  if (result === "absent") return "Absent";
  if (!result) return "–";
  return [`${formatMark(result.percentage)}%`, result.grade].filter(Boolean).join(" ");
};

/** Builds a transcript from the /students/<id>/transcript/ response. */
export async function createTranscript({
  name,
  admission_number: admission,
  date_of_birth: birth,
  gender,
  terms,
}) {
  const paper = await openPaper();
  const { pdf, write } = paper;

  let y = paper.writeSchool("Academic transcript") + 22;
  [
    [["Name", name], ["Admission number", admission || "–"]],
    [["Date of birth", birth ? withYear(birth) : "–"], ["Gender", gender || "–"]],
  ].forEach(([left, right]) => {
    y += Math.max(paper.writeFact(...left, MARGIN, y), paper.writeFact(...right, SECOND, y)) + 4;
  });

  let heading = "";
  terms.forEach((term) => {
    const newHeading = `${term.class_name}, ${term.year}`;
    for (let from = 0; from < term.exams.length; from += EXAMS_BESIDE) {
      const beside = (list) => list.slice(from, from + EXAMS_BESIDE);
      const exams = beside(term.exams);

      // A term isn't split over two pages, unless it is longer than a page. Every page
      // says which class and year it is about.
      const space = heading === newHeading ? 16 : 56;
      if (y + space + (term.subjects.length + 2) * ROW > END) {
        pdf.addPage();
        y = MARGIN - 28;
        heading = "";
      }
      if (heading !== newHeading) {
        y += 28;
        y += write(newHeading, MARGIN, y, { size: 16, bold: true, width: WIDTH, height: 22 });
        y += 6;
        heading = newHeading;
      } else {
        y += 16;
      }

      // Every term has the same columns, so they stand under each other
      const column = exams.length > 3 ? 0.7 / EXAMS_BESIDE : 0.18;
      y = paper.writeTable({
        y,
        head: [
          term.name,
          ...exams.map((title) => withoutTerm(title, `${term.name} ${term.year}`)),
        ],
        body: term.subjects.map((subject) => [
          subject.name,
          ...beside(subject.results).map(resultText),
        ]),
        foot: ["Mean", ...beside(term.means).map(resultText)],
        columns: [1 - column * exams.length, ...exams.map(() => column)],
        rowHeight: ROW,
        bottom: END,
      });
    }
  });

  if (y + CLOSING > END) {
    pdf.addPage();
    y = MARGIN - 20;
  }
  const used = new Set(
    terms.flatMap((term) =>
      [...term.subjects.flatMap((subject) => subject.results), ...term.means]
        .filter((result) => result?.grade)
        .map((result) => levelGroup(result.grade)),
    ),
  );
  const meanings = Object.entries(LEVEL_NAMES)
    .filter(([level]) => used.has(level))
    .map(([level, meaning]) => `${level} ${meaning.toLowerCase()} expectations`);
  y += 20;
  if (meanings.length) y += write(meanings.join(", "), MARGIN, y, { size: 12, width: WIDTH });
  y += 56;
  paper.writeSignature("Head teacher", MARGIN, y);
  paper.writeSignature("School stamp and date", SECOND, y);

  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    pdf.setPage(page);
    const who = [name, admission].filter(Boolean).join(", ");
    write(who, MARGIN, BOTTOM - 16, { size: 12, height: 16 });
    write(`Page ${page} of ${pages}`, RIGHT, BOTTOM - 16, {
      size: 12,
      height: 16,
      align: "right",
    });
  }

  pdf.setProperties({ title: `${name}, academic transcript` });
  return { pdf, fileName: pdfName(`${name} transcript`, "transcript") };
}
