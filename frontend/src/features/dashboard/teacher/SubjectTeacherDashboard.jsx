import { Link } from "react-router-dom";
import { formatDayFull } from "../../../utils/format";
import { examName } from "../../exams/examAnalytics";
import { News } from "../Overview";
import LessonsToday from "./LessonsToday";

function ClassesTable({ rows }) {
  return (
    <section className="ov-classes">
      <h2>Classes</h2>
      <table className="ov-table cd-classes">
        <thead>
          <tr>
            <th scope="col">Class</th>
            <th scope="col">Learning area</th>
            <th scope="col">Students</th>
            <th scope="col">Lessons a week</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={`${row.class_id}-${row.subject_id}`}>
              <th scope="row">{row.class_name}</th>
              <td>{row.subject_name}</td>
              <td>{row.students}</td>
              <td>{row.lessons || <span className="ui-soft">None yet</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function MarksToEnter({ items }) {
  return (
    <section className="cd-marks">
      <h2>Marks to enter</h2>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <p>
              <b>
                {item.class_name}, {item.subject_name}
              </b>
              <small>{examName(item.title, item.term_label)}</small>
            </p>
            <Link
              className="ui-link"
              to={`/examinations/results/${item.exam}`}
              state={{ subject: String(item.id) }}
              aria-label={`Enter marks for ${item.class_name}, ${item.subject_name}`}
            >
              Enter marks
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// For someone who teaches subjects without being a class teacher, and for
// someone new who has no lessons yet.
function SubjectTeacherDashboard({ data, onReload }) {
  const { teaches, marks_to_enter: marks } = data;
  const isNew = teaches.length === 0 && marks.length === 0;

  return (
    <div className="ui-panes ov-page is-loaded">
      <div className="ov-main">
        {isNew ? (
          <div className="ui-message ov-message">
            <h2>No classes yet</h2>
            <p>They show here once the school office gives you a subject.</p>
            <button type="button" className="ui-button is-small" onClick={onReload}>
              Check again
            </button>
          </div>
        ) : (
          <>
            <header className="ov-head">
              <div>
                <h1>{data.full_name}</h1>
                <p className="ui-soft">{formatDayFull(data.today)}</p>
              </div>
            </header>
            {marks.length > 0 && <MarksToEnter items={marks} />}
            {teaches.length > 0 && <ClassesTable rows={teaches} />}
          </>
        )}
      </div>
      <aside className="ov-side" aria-label="Today">
        {data.news && <News items={data.news} />}
        <LessonsToday />
      </aside>
    </div>
  );
}

export default SubjectTeacherDashboard;
