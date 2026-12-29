import { useState } from "react";
import Avatar from "../../../components/Avatar";
import CustomDropdown from "../../../components/CustomDropdown";
import SearchField from "../../../components/SearchField";
import Segments from "../../../components/Segments";
import { STATUSES } from "./attendance";

const ROWS_SHOWN = 8;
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
    <span className="cd-edit">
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
      <CustomDropdown
        isSmall
        fits
        label={`Status of ${student.name}`}
        value={status}
        onChange={(value) => onChange({ status: value, reason: "" })}
        options={STATUS_OPTIONS}
      />
    </span>
  );
}

// changes: null when only viewing, or { enrollmentId: { status, reason } }.
function StudentList({ students, changes, onChange }) {
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);

  const isEditing = changes !== null;
  const text = query.trim().toLowerCase();
  const found = students.filter(
    (student) =>
      (isEditing || filter === "all" || student.status !== "PRESENT") &&
      student.name.toLowerCase().includes(text)
  );
  const isShort = !showAll && !isEditing && !text && found.length > ROWS_SHOWN;
  const rows = isShort ? found.slice(0, ROWS_SHOWN) : found;

  return (
    <section className="ui-card has-rows cd-students">
      <div className="ui-card-head">
        <h2 className="ui-heading">Students</h2>
        {!isEditing && (
          <Segments
            label="Which students to show"
            options={FILTERS}
            value={filter}
            onChange={setFilter}
          />
        )}
        <SearchField
          label="Find a student in this class"
          value={query}
          onChange={setQuery}
        />
      </div>

      <ul className="ui-list">
        {rows.map((student) => (
          <li key={student.enrollment_id}>
            <Avatar name={student.name} photo={student.photo} />
            <div className="ui-list-line">
              <span className="cd-name">{student.name}</span>
              {isEditing ? (
                <EditStatus
                  student={student}
                  change={changes[student.enrollment_id]}
                  onChange={(change) => onChange(student.enrollment_id, change)}
                />
              ) : (
                <span className={`ui-status ${STATUSES[student.status]?.tone || ""}`}>
                  {STATUSES[student.status]?.label || "Not marked"}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>

      {rows.length === 0 && (
        <p className="ui-empty">
          {students.length === 0
            ? "No students are enrolled in this class yet"
            : text
              ? "No results"
              : "Everyone is present"}
        </p>
      )}
      {isShort && (
        <button
          type="button"
          className="ui-link cd-more"
          onClick={() => setShowAll(true)}
        >
          Show all {found.length}
        </button>
      )}
    </section>
  );
}

export default StudentList;
