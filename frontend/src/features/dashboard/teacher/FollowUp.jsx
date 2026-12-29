import { useState } from "react";
import { STATUSES } from "./attendance";

const KEY = "roxana-followed-up";

// Kept in this browser, for today only: { date, ids: [enrollmentId] }
const readDone = (today) => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    return saved?.date === today && Array.isArray(saved.ids) ? saved.ids : [];
  } catch {
    return [];
  }
};

// Absent and late students, with a tick for each one the teacher has dealt with.
function FollowUp({ students, today }) {
  const [done, setDone] = useState(() => readDone(today));
  const rows = [
    ...students.filter((student) => student.status === "ABSENT"),
    ...students.filter((student) => student.status === "LATE"),
  ];

  const toggle = (id) => {
    const ids = done.includes(id)
      ? done.filter((item) => item !== id)
      : [...done, id];
    localStorage.setItem(KEY, JSON.stringify({ date: today, ids }));
    setDone(ids);
  };

  return (
    <section className="ui-card has-rows">
      <h2 className="ui-heading">Follow up</h2>
      {rows.length === 0 ? (
        <p className="ui-empty">Nobody today</p>
      ) : (
        <ul className="ui-list cd-follow">
          {rows.map((student) => {
            const isDone = done.includes(student.enrollment_id);
            return (
              <li key={student.enrollment_id} className={isDone ? "is-done" : undefined}>
                <button
                  type="button"
                  aria-label={`Mark ${student.name} as followed up`}
                  aria-pressed={isDone}
                  onClick={() => toggle(student.enrollment_id)}
                >
                  <span />
                </button>
                <div className="ui-list-line">
                  <p>
                    {student.name}
                    <small>{STATUSES[student.status].label}</small>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default FollowUp;
