import { COLORS, DAYS, timeLabel } from "./timetable";

// Works out where everything goes on a printed timetable. The preview and the
// PDF both draw this same list, so what is on the screen is what gets printed.
// Distances are in mm, and the sizes of letters in points.

// Width and height, standing up
const PAPERS = {
  a4: [210, 297],
  a3: [297, 420],
  letter: [215.9, 279.4],
};

const MARGIN = 10;
const LOGO = 14;
const TIME_WIDTH = 28;
const HEAD_HEIGHT = 7; // the row with the names of the days
const BAND_HEIGHT = 6; // break, lunch, assembly and games
const MAX_LESSON_HEIGHT = 16;
const LINE = 1.3; // the height of a line, for letters of size 1

export const MM_PER_POINT = 0.3528;

const INK = "#1b2740";
const MUTED = "#667085";
const WHITE = "#ffffff";
const LINES = "#d0d5dd";

// The PDF uses Helvetica. These all have letters of the same width.
export const SHEET_FONT = 'Helvetica, Arial, "Liberation Sans", sans-serif';

let context;
const widthOf = (text, size, bold = false) => {
  context ??= document.createElement("canvas").getContext("2d");
  context.font = `${bold ? "bold" : "normal"} 100px ${SHEET_FONT}`;
  return (context.measureText(text).width / 100) * size * MM_PER_POINT;
};

// Cuts a text that is too long: "Physical Educa…"
const fit = (text, size, bold, width) => {
  if (widthOf(text, size, bold) <= width) return text;
  let end = text.length;
  while (end > 1 && widthOf(`${text.slice(0, end)}…`, size, bold) > width) end -= 1;
  return `${text.slice(0, end).trimEnd()}…`;
};

const wrap = (text, size, bold, width, maxLines) => {
  const lines = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    const isLast = lines.length === maxLines;
    if (lines.length && (isLast || widthOf(longer, size, bold) <= width)) {
      lines[lines.length - 1] = longer;
    } else {
      lines.push(word);
    }
  }
  return lines.map((line) => fit(line, size, bold, width));
};

const isSameLesson = (a, b) =>
  a.subject === b.subject &&
  a.teacher === b.teacher &&
  a.school_class === b.school_class &&
  a.room === b.room;

// One day's lessons as boxes: which row each starts in and how many it covers
const boxesOf = (day, periods, lessons, joins) => {
  const follows = (row) =>
    periods[row]?.is_lesson && periods[row].start_time === periods[row - 1].end_time;

  const inRow = periods.map((period) =>
    period.is_lesson
      ? lessons.find((item) => item.day === day && item.period === period.id)
      : undefined
  );
  // A double lesson is saved once, but takes the next period too.
  const filled = inRow.map(
    (lesson, row) =>
      lesson ?? (inRow[row - 1]?.is_double && follows(row) ? inRow[row - 1] : undefined)
  );

  const boxes = [];
  filled.forEach((lesson, row) => {
    if (!lesson) return;
    const last = boxes.at(-1);
    const continues =
      joins &&
      last &&
      last.row + last.span === row &&
      follows(row) &&
      isSameLesson(last.lesson, lesson);
    if (continues) last.span += 1;
    else boxes.push({ lesson, row, span: 1 });
  });
  return boxes;
};

// The words in a lesson's box, from the top down
const partsOf = (lesson, view, options) => {
  const main = options.colour ? WHITE : "#000000";
  const soft = options.colour ? WHITE : "#464646";
  // A class's timetable names the teacher, a teacher's names the class.
  const person =
    view === "teacher" ? lesson.class_name : options.showTeacher && lesson.teacher_name;

  return [
    { text: lesson.subject_name, size: 8.5, bold: true, color: main, maxLines: 2 },
    { text: person, size: 7.5, color: soft, maxLines: 1 },
    { text: options.showRoom && lesson.room, size: 7, color: soft, maxLines: 1 },
  ].filter((part) => part.text);
};

// page: { view: "class" | "teacher", title, subtitle, lessons }
// footer: what goes at the bottom right
// Gives { width, height, items }. A text's y is the line it stands on.
export function layoutSheet({ page, periods, options, footer = "" }) {
  const paper = PAPERS[options.paper] ?? PAPERS.a4;
  const [width, height] =
    options.orientation === "landscape" ? [paper[1], paper[0]] : paper;

  const items = [];
  const text = (value, x, y, size, more) =>
    items.push({ type: "text", text: value, x, y, size, color: INK, ...more });
  const cell = (x, y, cellWidth, cellHeight, fill) =>
    items.push({
      type: "rect",
      x,
      y,
      width: cellWidth,
      height: cellHeight,
      fill,
      stroke: LINES,
    });
  // Letters in the middle of a cell, from top to bottom
  const middle = (y, cellHeight, size) =>
    y + cellHeight / 2 + size * MM_PER_POINT * 0.275;

  // The heading
  const headingX = MARGIN + (options.showLogo ? LOGO + 4 : 0);
  const headingWidth = width - MARGIN - headingX;
  if (options.showLogo) items.push({ type: "logo", x: MARGIN, y: MARGIN, size: LOGO });
  const school = options.schoolName.trim();
  if (school) {
    text(fit(school, 15, true, headingWidth), headingX, MARGIN + 5, 15, { bold: true });
  }
  text(fit(page.title, 11, false, headingWidth), headingX, MARGIN + 10.5, 11);
  text(fit(page.subtitle, 9, false, headingWidth), headingX, MARGIN + 15, 9, {
    color: MUTED,
  });

  // The names of the days
  const tableTop = MARGIN + 20;
  const dayWidth = (width - MARGIN * 2 - TIME_WIDTH) / DAYS.length;
  const dayX = (index) => MARGIN + TIME_WIDTH + index * dayWidth;
  const headFill = options.colour ? "#1e2d4d" : "#f0f0f0";
  const headCell = (label, x, cellWidth) => {
    cell(x, tableTop, cellWidth, HEAD_HEIGHT, headFill);
    text(label, x + cellWidth / 2, middle(tableTop, HEAD_HEIGHT, 8), 8, {
      bold: true,
      anchor: "middle",
      color: options.colour ? WHITE : INK,
    });
  };
  headCell("Time", MARGIN, TIME_WIDTH);
  DAYS.forEach((day, index) => headCell(day.label, dayX(index), dayWidth));

  // The rows. The lessons share what the breaks leave, so it fits on one page.
  const bands = periods.filter((period) => !period.is_lesson).length;
  const available =
    height - tableTop - (MARGIN + 6) - HEAD_HEIGHT - bands * BAND_HEIGHT;
  const lessonHeight = Math.min(
    MAX_LESSON_HEIGHT,
    available / Math.max(1, periods.length - bands)
  );

  let next = tableTop + HEAD_HEIGHT;
  const rows = periods.map((period) => {
    const row = { y: next, height: period.is_lesson ? lessonHeight : BAND_HEIGHT };
    next += row.height;
    return row;
  });

  periods.forEach((period, index) => {
    const row = rows[index];
    const times = `${timeLabel(period.start_time)} - ${timeLabel(period.end_time)}`;
    cell(MARGIN, row.y, TIME_WIDTH, row.height, period.is_lesson ? "#f9fafb" : WHITE);
    text(times, MARGIN + (period.is_lesson ? 2 : 1.2), middle(row.y, row.height, 7), 7, {
      color: MUTED,
    });

    if (period.is_lesson) {
      DAYS.forEach((day, dayIndex) =>
        cell(dayX(dayIndex), row.y, dayWidth, row.height, WHITE)
      );
      return;
    }
    const bandWidth = dayWidth * DAYS.length;
    cell(dayX(0), row.y, bandWidth, row.height, options.colour ? "#f2f4f7" : "#ebebeb");
    text(
      period.name.toUpperCase(),
      dayX(0) + bandWidth / 2,
      middle(row.y, row.height, 7.5),
      7.5,
      { bold: true, anchor: "middle", color: MUTED }
    );
  });

  // The lessons
  DAYS.forEach((day, dayIndex) => {
    const x = dayX(dayIndex);
    boxesOf(day.value, periods, page.lessons, options.merge).forEach((box) => {
      const { lesson, row, span } = box;
      const { y } = rows[row];
      const boxHeight = lessonHeight * span;
      cell(
        x,
        y,
        dayWidth,
        boxHeight,
        options.colour ? COLORS[lesson.subject % COLORS.length] : WHITE
      );

      const lines = partsOf(lesson, page.view, options).flatMap((part) =>
        wrap(part.text, part.size, part.bold, dayWidth - 4, part.maxLines).map(
          (line) => ({ ...part, line, height: part.size * MM_PER_POINT * LINE })
        )
      );
      const total = lines.reduce((sum, line) => sum + line.height, 0);
      let top = y + (boxHeight - total) / 2;
      lines.forEach(({ line, size, bold, color, height: lineHeight }) => {
        text(line, x + 2, top + lineHeight * 0.78, size, { bold, color });
        top += lineHeight;
      });
    });
  });

  // The last line
  const note = options.note.trim();
  if (note) {
    text(fit(note, 8, false, width * 0.6), MARGIN, height - 7, 8, { color: MUTED });
  }
  if (footer) {
    text(footer, width - MARGIN, height - 7, 8, { color: MUTED, anchor: "end" });
  }

  return { width, height, items };
}

// "Printed 30 Dec 2026   |   Page 1 of 9"
export const footerText = (options, number, count) => {
  const today = new Date().toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return [
    options.showDate && `Printed ${today}`,
    count > 1 && `Page ${number} of ${count}`,
  ]
    .filter(Boolean)
    .join("   |   ");
};
