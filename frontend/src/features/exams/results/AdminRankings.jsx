import { useState } from "react";
import ExamDropdown from "./ExamDropdown";

const OVERALL = "overall";

// Rankings for the whole class, or for one subject at a time.
function AdminRankings({ rankings, subjects }) {
  const [chosen, setChosen] = useState(OVERALL);
  const rowsFor = (value) =>
    rankings.filter((row) =>
      value === OVERALL
        ? row.type === "CLASS"
        : row.type === "SUBJECT" && String(row.subject) === value
    );
  const options = [
    { value: OVERALL, label: "Overall class" },
    ...subjects.map((subject) => ({
      value: String(subject.subject),
      label: subject.subject_name,
    })),
  ].filter((option) => rowsFor(option.value).length > 0);

  if (options.length === 0) return null;

  // There is no overall ranking when nobody has a mark in every subject.
  const active = options.some((option) => option.value === chosen)
    ? chosen
    : options[0].value;

  return (
    <div className="ex-rankings">
      <div className="ex-admin-rankings-heading">
        <h3>Rankings</h3>
        <ExamDropdown
          className="ex-select-control"
          label="Choose ranking"
          value={active}
          options={options}
          onChange={setChosen}
        />
      </div>
      <div className="ex-admin-table-wrap">
        <table className="ex-admin-table">
          <thead>
            <tr>
              <th>Rank</th>
              <th>Student</th>
              <th>{active === OVERALL ? "Average" : "Score"}</th>
            </tr>
          </thead>
          <tbody>
            {rowsFor(active).map((row) => (
              <tr key={row.student_id}>
                <td>{row.rank}</td>
                <td>{row.student_name}</td>
                <td>{row.percentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default AdminRankings;
