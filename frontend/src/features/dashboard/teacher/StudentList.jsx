import { useState } from "react";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/Avatar";
import CustomDropdown from "../../../components/CustomDropdown";
import SearchField from "../../../components/SearchField";
import Segments from "../../../components/Segments";
import { STATUSES, statusOptions } from "../attendance";
import { withWords } from "../../../i18n/words";

const ROWS_SHOWN = 12;
const FILTERS = [
  { value: "all", label: "common.all" },
  { value: "away", label: "attendance.notPresent" },
];

function EditStatus({ student, change, onChange }) {
  const { t } = useTranslation();
  const status = change?.status ?? student.status ?? "PRESENT";

  return (
    <>
      <CustomDropdown
        isSmall
        fits
        label={t("attendance.statusOf", { name: student.name })}
        value={status}
        onChange={(value) => onChange({ status: value, reason: "" })}
        options={statusOptions()}
      />
      {change?.status === "EXCUSED" && (
        <input
          type="text"
          className="ui-field is-small"
          aria-label={t("attendance.reasonExcused", { name: student.name })}
          placeholder={t("attendance.reason")}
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
  const { t } = useTranslation();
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

  let empty = t("common.nobody");
  if (students.length === 0) empty = t("attendance.noStudentsEnrolled");
  else if (text) empty = t("search.none");
  else if (students.every(({ status }) => status)) empty = t("attendance.everyonePresent");

  return (
    <section>
      <div className="cd-students-head">
        <h2>{t("nav.students")}</h2>
        <Segments
          label={t("home.whichStudents")}
          options={withWords(FILTERS)}
          value={filter}
          onChange={setFilter}
        />
        <SearchField
          label={t("home.findStudent")}
          placeholder={t("common.searchIn", { name: className })}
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
                    {status ? t(STATUSES[status].label) : hasSchool && t("attendance.NONE")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {isShort && (
        <button type="button" className="ui-link cd-more" onClick={() => setShowAll(true)}>
          {t("common.showAll", { count: found.length })}
        </button>
      )}
    </section>
  );
}

export default StudentList;
