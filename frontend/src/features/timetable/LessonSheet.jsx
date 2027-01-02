import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import Switch from "../../components/Switch";
import { timeLabel } from "./timetable";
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
  const { t } = useTranslation();
  const { day, period, lesson } = slot;
  const formId = useId();
  const [subjectId, setSubjectId] = useState(String(lesson?.subject ?? ""));
  const [teacherId, setTeacherId] = useState(String(lesson?.teacher ?? ""));
  const [room, setRoom] = useState(lesson?.room ?? "");
  const [isDouble, setIsDouble] = useState(Boolean(lesson?.is_double));
  const [working, setWorking] = useState(""); // "save", "clear" or ""
  const [error, setError] = useState("");

  const title = `${t(`dates.days.${day}`)}, ${period.name}`;
  const ends = isDouble && nextPeriod ? nextPeriod.end_time : period.end_time;
  const isSame =
    Boolean(lesson) &&
    subjectId === String(lesson.subject) &&
    teacherId === String(lesson.teacher) &&
    room.trim() === lesson.room &&
    isDouble === lesson.is_double;

  // "busy with Grade 4", or nothing for someone who is free
  const whyNot = (id) => {
    if (busy[id]) return t("timetable.busyWith", { class: busy[id] });
    if (isDouble && busyNext[id])
      return t("timetable.busyNext", { class: busyNext[id], period: nextPeriod.name });
    return "";
  };
  const teacher = teachers.find(({ id }) => String(id) === teacherId);
  const isNobodyFree = teachers.every(({ id }) => whyNot(id));
  let clash = "";
  if (teacher && whyNot(teacher.id))
    clash = t("timetable.clash", { name: teacher.name, why: whyNot(teacher.id) });
  else if (isNobodyFree) clash = t("timetable.nobodyFree");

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
      setError(requestError.response?.data?.detail || t("common.nothingChanged"));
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
            {t("common.cancel")}
          </button>
          <div>
            <h2>{title}</h2>
            <p>
              {t("timetable.slotLine", {
                class: className,
                start: timeLabel(period.start_time),
                end: timeLabel(ends),
              })}
            </p>
          </div>
          <button type="submit" className="ui-link" disabled={!canSave}>
            <Busy on={working === "save"} text={t("common.savingShort")}>
              {t("common.save")}
            </Busy>
          </button>
        </header>

        <div className="lesson-body">
          {error && (
            <p className="ui-error" role="alert">
              {error}
            </p>
          )}
          <section className="sheet-group" aria-label={t("timetable.lesson")}>
            <div className="sheet-row">
              <label htmlFor={`${formId}-subject`}>{t("teachers.subject")}</label>
              <CustomDropdown
                id={`${formId}-subject`}
                label={t("teachers.subject")}
                placeholder={t("common.choose")}
                value={subjectId}
                onChange={chooseSubject}
                options={subjects.map(({ id, name }) => ({ value: String(id), label: name }))}
              />
            </div>
            <div className="sheet-row">
              <label htmlFor={`${formId}-teacher`}>{t("common.teacher")}</label>
              <CustomDropdown
                id={`${formId}-teacher`}
                label={t("common.teacher")}
                placeholder={subjectId ? t("common.choose") : t("timetable.chooseSubjectFirst")}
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
              <label htmlFor={`${formId}-room`}>{t("timetable.room")}</label>
              <input
                id={`${formId}-room`}
                type="text"
                maxLength={50}
                autoComplete="off"
                placeholder={t("common.optional")}
                value={room}
                onChange={(event) => change(setRoom)(event.target.value)}
              />
            </div>
            {nextPeriod && (
              <div className="sheet-row is-switch">
                <span>
                  {t("timetable.double")}
                  {isNextTaken && (
                    <small>{t("timetable.alreadyTaken", { period: nextPeriod.name })}</small>
                  )}
                </span>
                <Switch
                  label={t("timetable.double")}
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
              <Busy on={working === "clear"} text={t("timetable.clearing")}>
                {t("timetable.clear")}
              </Busy>
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

export default LessonSheet;
