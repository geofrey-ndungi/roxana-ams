import { Check } from "lucide-react";
import { useState } from "react";
import { STATUSES } from "../attendance";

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
    <section className="cd-block">
      <header>
        <h2>Follow up</h2>
      </header>
      {rows.length === 0 ? (
        <p className="ui-soft">Nobody today</p>
      ) : (
        <ul>
          {rows.map(({ enrollment_id: id, name, status }) => (
            <li key={id}>
              <button
                type="button"
                className="cd-tick"
                aria-label={`Mark ${name} as followed up`}
                aria-pressed={done.includes(id)}
                onClick={() => toggle(id)}
              >
                <span>
                  <Check size={13} strokeWidth={3.2} aria-hidden="true" />
                </span>
              </button>
              <b>{name}</b>
              <span className={`is-${status.toLowerCase()}`}>{STATUSES[status].label}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default FollowUp;
