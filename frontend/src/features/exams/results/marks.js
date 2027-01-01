import api from "../../../api/axios";

// The server takes 78 and 78.25. "78." is someone still typing.
export const isBad = (score, max) =>
  score !== "" && !(/^\d{1,3}(\.\d{0,2})?$/.test(score) && Number(score) <= max);

// A mark or an absence for each. A mark that is wrong doesn't count yet.
export const countDone = ({ students, max }) =>
  students.filter(({ score, absent }) => absent || (score !== "" && !isBad(score, max)))
    .length;

export const levelOf = (score, { max, levels }) =>
  score === "" || isBad(score, max)
    ? ""
    : (levels.find(({ minimum }) => (Number(score) / max) * 100 >= minimum)?.grade ?? "");

export const toSheet = (data) => ({
  max: Number(data.max_score),
  levels: data.levels,
  // Released marks can never change, so they are always only to read
  submitted: data.submitted || data.released,
  students: data.students
    .map(({ enrollment, student_name: name, score, absent }) => ({
      enrollment,
      name,
      absent,
      score: score === "" ? "" : String(Number(score)), // "49.00" is shown as "49"
    }))
    .sort((a, b) => a.name.localeCompare(b.name)),
});

// changes: a Map whose values are { paper, enrollment, score, absent }
export const sendMarks = async (changes) => {
  const papers = Map.groupBy(changes.values(), ({ paper }) => paper);
  for (const [paper, rows] of papers) {
    await api.put(`/examination-subjects/${paper}/marks/`, {
      marks: rows.map(({ enrollment, score, absent }) =>
        absent ? { enrollment, absent } : { enrollment, score },
      ),
    });
  }
};
