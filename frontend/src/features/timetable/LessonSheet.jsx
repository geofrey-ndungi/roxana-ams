import { useId, useState } from "react";
import api from "../../api/axios";
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import Switch from "../../components/Switch";
import { DAYS, timeLabel } from "./timetable";
import "./LessonSheet.css";

// Adds a lesson to an empty box of the timetable, or changes the one in it.
// busy, busyNext: the teachers with another class in this period and in the next
// one, { teacherId: "Grade 6" }. nextPeriod: the one a double lesson runs into.
// teacherOf(subjectId): who teaches that subject in this class, filled in by itself.
function LessonSheet({
  slot,
  className,
  termId,
  classId,
  subjects,
  teachers,
  teacherOf,
  busy,
  nextPeriod,
  isNextTaken,
  busyNext,
  onClose,
  onSaved,
  onCleared,
}) {
  const { day, period, lesson } = slot;
  const formId = useId();
  const [subjectId, setSubjectId] = useState(String(lesson?.subject ?? ""));
  const [teacherId, setTeacherId] = useState(String(lesson?.teacher ?? ""));
  const [room, setRoom] = useState(lesson?.room ?? "");
  const [isDouble, setIsDouble] = useState(Boolean(lesson?.is_double));
  const [working, setWorking] = useState(""); // "save", "clear" or ""
  const [error, setError] = useState("");

  const title = `${DAYS.find(({ value }) => value === day).label}, ${period.name}`;
  const ends = isDouble && nextPeriod ? nextPeriod.end_time : period.end_time;
  const isSame =
    Boolean(lesson) &&
    subjectId === String(lesson.subject) &&
    teacherId === String(lesson.teacher) &&
    room.trim() === lesson.room &&
    isDouble === lesson.is_double;

  // "busy with Grade 4", or nothing for someone who is free
  const whyNot = (id) => {
    if (busy[id]) return `busy with ${busy[id]}`;
    if (isDouble && busyNext[id]) return `busy with ${busyNext[id]} in ${nextPeriod.name}`;
    return "";
  };
  const teacher = teachers.find(({ id }) => String(id) === teacherId);
  const isNobodyFree = teachers.every(({ id }) => whyNot(id));
  let clash = "";
  if (teacher && whyNot(teacher.id)) clash = `${teacher.name} is ${whyNot(teacher.id)}`;
  else if (isNobodyFree) clash = "No free teacher";

  const canSave = Boolean(subjectId && teacherId) && !clash && !isSame && !working;

  // Any change takes the last error away
  const change = (set) => (value) => {
    set(value);
    setError("");
  };

  const chooseSubject = (value) => {
    setSubjectId(value);
    setError("");
    const usual = teacherOf(Number(value));
    if (usual && value !== subjectId) setTeacherId(String(usual));
  };

  const send = async (name, request, done) => {
    setWorking(name);
    setError("");
    try {
      done(await request());
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail ||
          "Nothing was changed. Check your connection and try again",
      );
      setWorking("");
    }
  };

  const save = (event) => {
    event.preventDefault();
    if (!canSave) return;
    send(
      "save",
      () =>
        api.post("/lessons/save-cell/", {
          term: termId,
          school_class: classId,
          day,
          period: period.id,
          subject: Number(subjectId),
          teacher: Number(teacherId),
          room: room.trim(),
          is_double: isDouble,
        }),
      ({ data }) => onSaved(data),
    );
  };

  const clear = () =>
    send("clear", () => api.delete(`/lessons/${lesson.id}/`), () => onCleared(lesson.id));

  return (
    <Dialog
      bare
      size="sheet"
      className="lesson-sheet"
      title={title}
      canClose={!working}
      closeOnBackdrop={false}
      onClose={onClose}
    >
      <form noValidate aria-busy={Boolean(working)} onSubmit={save}>
        <header className="sheet-head">
          <button type="button" className="ui-link" disabled={Boolean(working)} onClick={onClose}>
            Cancel
          </button>
          <div>
            <h2>{title}</h2>
            <p>
              {className}, {timeLabel(period.start_time)} to {timeLabel(ends)}
            </p>
          </div>
          <button type="submit" className="ui-link" disabled={!canSave}>
            {working === "save" ? "Saving" : "Save"}
          </button>
        </header>

        <div className="lesson-body">
          {error && (
            <p className="ui-error" role="alert">
              {error}
            </p>
          )}
          <section className="sheet-group" aria-label="Lesson">
            <div className="sheet-row">
              <label htmlFor={`${formId}-subject`}>Subject</label>
              <CustomDropdown
                id={`${formId}-subject`}
                label="Subject"
                placeholder="Choose"
                value={subjectId}
                onChange={chooseSubject}
                options={subjects.map(({ id, name }) => ({ value: String(id), label: name }))}
              />
            </div>
            <div className="sheet-row">
              <label htmlFor={`${formId}-teacher`}>Teacher</label>
              <CustomDropdown
                id={`${formId}-teacher`}
                label="Teacher"
                placeholder={subjectId ? "Choose" : "Choose a subject first"}
                disabled={!subjectId}
                value={teacherId}
                onChange={change(setTeacherId)}
                options={teachers.map(({ id, name }) => {
                  const why = whyNot(id);
                  const isChosen = String(id) === teacherId;
                  return {
                    value: String(id),
                    disabled: Boolean(why),
                    label: why && !isChosen ? `${name}, ${why}` : name,
                  };
                })}
              />
            </div>
            {/* Always here, so a screen reader hears it when it changes */}
            <p className="lesson-no" role="status">
              {subjectId && clash}
            </p>
            <div className="sheet-row">
              <label htmlFor={`${formId}-room`}>Room</label>
              <input
                id={`${formId}-room`}
                type="text"
                maxLength={50}
                autoComplete="off"
                placeholder="Optional"
                value={room}
                onChange={(event) => change(setRoom)(event.target.value)}
              />
            </div>
            {nextPeriod && (
              <div className="sheet-row is-switch">
                <span>
                  Double lesson
                  {isNextTaken && <small>{nextPeriod.name} already has a lesson</small>}
                </span>
                <Switch
                  label="Double lesson"
                  checked={isDouble}
                  disabled={isNextTaken && !isDouble}
                  onChange={change(setIsDouble)}
                />
              </div>
            )}
          </section>
          {lesson && (
            <button
              type="button"
              className="sheet-delete"
              disabled={Boolean(working)}
              onClick={clear}
            >
              {working === "clear" ? "Clearing" : "Clear lesson"}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

export default LessonSheet;
