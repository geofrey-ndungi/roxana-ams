import { useState } from "react";
import Avatar from "../../../components/Avatar";
import CustomDropdown from "../../../components/CustomDropdown";
import SearchField from "../../../components/SearchField";
import Segments from "../../../components/Segments";
import { STATUSES } from "../attendance";

const ROWS_SHOWN = 12;
const FILTERS = [
  { value: "all", label: "All" },
  { value: "away", label: "Not present" },
];

const STATUS_OPTIONS = Object.entries(STATUSES).map(([value, { label }]) => ({
  value,
  label,
}));

function EditStatus({ student, change, onChange }) {
  const status = change?.status ?? student.status ?? "PRESENT";

  return (
    <>
      <CustomDropdown
        isSmall
        fits
        label={`Status of ${student.name}`}
        value={status}
        onChange={(value) => onChange({ status: value, reason: "" })}
        options={STATUS_OPTIONS}
      />
      {change?.status === "EXCUSED" && (
        <input
          type="text"
          className="ui-field is-small"
          aria-label={`Reason ${student.name} is excused`}
          placeholder="Reason"
          maxLength={255}
          value={change.reason}
          onChange={(event) => onChange({ status, reason: event.target.value })}
        />
      )}
    </>
  );
}

const isAway = (status) => Boolean(status) && status !== "PRESENT";

// changes: null when only viewing, or { enrollmentId: { status, reason } }.
function StudentList({ className, students, changes, hasSchool, onChange }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  const isEditing = changes !== null;
  const [wasEditing, setWasEditing] = useState(isEditing);
  if (wasEditing !== isEditing) {
    // Editing starts with the whole class
    setWasEditing(isEditing);
    if (isEditing) {
      setFilter("all");
      setQuery("");
    }
  }

  const text = query.trim().toLowerCase();
  const found = students.filter(
    ({ enrollment_id: id, name, status }) =>
      // Someone just changed to present stays, or they'd vanish under the mouse
      (filter === "all" || isAway(status) || isAway(changes?.[id]?.status)) &&
      name.toLowerCase().includes(text),
  );
  const isShort = !showAll && !isEditing && !text && found.length > ROWS_SHOWN;
  const rows = isShort ? found.slice(0, ROWS_SHOWN) : found;

  let empty = "Nobody";
  if (students.length === 0) empty = "No students are enrolled in this class yet";
  else if (text) empty = "No results";
  else if (students.every(({ status }) => status)) empty = "Everyone is present";

  return (
    <section>
      <div className="cd-students-head">
        <h2>Students</h2>
        <Segments
          label="Which students to show"
          options={FILTERS}
          value={filter}
          onChange={setFilter}
        />
        <SearchField
          label="Find a student in this class"
          placeholder={`Search ${className}`}
          value={query}
          onChange={setQuery}
        />
      </div>

      {rows.length === 0 ? (
        <p className="ui-soft cd-empty">{empty}</p>
      ) : (
        <ul className="cd-students">
          {rows.map((student) => {
            const { enrollment_id: id, name, photo, status } = student;
            return (
              <li key={id}>
                <Avatar name={name} photo={photo} />
                <b>{name}</b>
                {isEditing ? (
                  <EditStatus
                    student={student}
                    change={changes[id]}
                    onChange={(change) => onChange(id, change)}
                  />
                ) : (
                  <span className={status ? `is-${status.toLowerCase()}` : undefined}>
                    {STATUSES[status]?.label || (hasSchool && "Not marked")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {isShort && (
        <button type="button" className="ui-link cd-more" onClick={() => setShowAll(true)}>
          Show all {found.length}
        </button>
      )}
    </section>
  );
}

export default StudentList;
