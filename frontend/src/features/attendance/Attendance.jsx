import { useState, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import i18next from "i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import Avatar from "../../components/Avatar";
import DatePicker from "../../components/DatePicker";
import Segments from "../../components/Segments";
import useLeaveQuestion from "../../components/useLeaveQuestion";
import { statusOptions } from "../dashboard/attendance";
import { formatDay, lastSchoolDay, stepDay } from "./schoolDay";
import "./Attendance.css";

function Attendance() {
  const { t } = useTranslation();
  const [schoolClass, setSchoolClass] = useState(null);
  const [students, setStudents] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [date, setDate] = useState(lastSchoolDay);
  const [records, setRecords] = useState({});
  const [unchanged, setUnchanged] = useState({}); // the records as they were loaded or saved
  const [savedCount, setSavedCount] = useState(0); // how many already saved for this date
  const [loadingDay, setLoadingDay] = useState(false);
  const [dayError, setDayError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saveFailed, setSaveFailed] = useState(false);
  const messageTimer = useRef(null);

  const hasChanges =
    !loadingDay &&
    !dayError &&
    Object.entries(records).some(([id, { status, reason }]) => {
      const before = unchanged[id];
      return (
        status !== before.status || (status === "EXCUSED" && reason !== before.reason)
      );
    });
  const [question, leave] = useLeaveQuestion(hasChanges);

  const last = lastSchoolDay(); // today, or Friday in the weekend

  // 1. Load the teacher's class (once)
  useEffect(() => {
    const loadClass = async () => {
      try {
        const { data } = await api.get("/school-classes/?mine=true");
        if (data.length > 0) {
          setSchoolClass(data[0]); // the page opens once its students are here
          return;
        }
        setError(i18next.t("attendance.notClassTeacher"));
      } catch (err) {
        setError(i18next.t("attendance.classFailed"));
        console.error(err);
      }
      setLoaded(true);
    };

    loadClass();
  }, []);

  // 2. Every time the date changes, load the students of that school year and
  // what was already saved for that day
  useEffect(() => {
    if (!schoolClass) return undefined;

    // If the teacher clicks through dates quickly, an older answer can arrive
    // after a newer one. "cancelled" makes the older answer get ignored.
    let cancelled = false;

    const loadDay = async () => {
      setLoadingDay(true);
      setDayError("");

      try {
        const params = { date, school_class: schoolClass.id };
        const [enrollments, attendance] = await Promise.all([
          api.get("/enrollments/", { params }),
          api.get("/attendance/", { params }),
        ]);
        if (cancelled) return;

        // Everyone starts as Present, with the saved records on top.
        // The teacher changes the exceptions.
        const next = {};
        enrollments.data.forEach((enrollment) => {
          next[enrollment.id] = { status: "PRESENT", reason: "" };
        });

        let found = 0;
        attendance.data.forEach((record) => {
          if (next[record.enrollment]) {
            next[record.enrollment] = {
              status: record.status,
              reason: record.reason || "",
            };
            found += 1;
          }
        });

        setStudents(enrollments.data);
        setRecords(next);
        setUnchanged(next);
        setSavedCount(found);
      } catch (err) {
        if (cancelled) return;
        setDayError(i18next.t("attendance.dayFailed"));
        console.error(err);
      } finally {
        if (!cancelled) {
          setLoadingDay(false);
          setLoaded(true);
        }
      }
    };

    loadDay();

    // React runs this when the date changes again, before the next load
    return () => {
      cancelled = true;
    };
  }, [date, schoolClass]);

  const updateRecord = (enrollmentId, field, value) => {
    setRecords((prev) => ({
      ...prev,
      [enrollmentId]: {
        ...prev[enrollmentId],
        [field]: value,
      },
    }));
  };

  // "Saved" goes away by itself. A failure stays until the next try.
  const showMessage = (message, failed) => {
    clearTimeout(messageTimer.current);
    setSaveMessage(message);
    setSaveFailed(failed);
    if (!failed) {
      messageTimer.current = setTimeout(() => setSaveMessage(""), 2800);
    }
  };

  useEffect(() => () => clearTimeout(messageTimer.current), []);

  const handleSave = async () => {
    setSaving(true);

    try {
      // One request for the whole day. The server creates new records
      // and updates the ones that already exist.
      await api.post("/attendance/bulk/", {
        date,
        records: students.map((enrollment) => {
          const record = records[enrollment.id];
          return {
            enrollment: enrollment.id,
            status: record.status,
            reason: record.status === "EXCUSED" ? record.reason : "",
          };
        }),
      });

      setUnchanged(records);
      setSavedCount(students.length);
      showMessage(t("attendance.didSave"), false);
    } catch (err) {
      // Show the server's own message when it sent one
      const detail = err.response?.data?.detail;
      showMessage(detail || t("attendance.saveFailedTry"), true);
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  // "2026-10-16" becomes "Fri 16 Oct 2026"
  const prettyDate = formatDay(date);

  // "34 present, 3 absent"
  const summary = statusOptions()
    .map(({ value, label }) => {
      const count = students.filter((s) => records[s.id]?.status === value).length;
      return count > 0 && t("attendance.countOf", { count, status: label.toLowerCase() });
    })
    .filter(Boolean)
    .join(", ");

  if (!loaded) {
    return (
      <div className="ui-page" role="status" aria-label={t("attendance.loadingAll")}>
        <div className="ui-header">
          <span className="ui-bone is-title" />
        </div>
        <span className="ui-bone is-card" style={{ "--height": "620px" }} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <header className="ui-header">
          <h1 className="ui-title">{t("nav.attendance")}</h1>
        </header>
        <div className="ui-message" role="alert">
          <h2>{error}</h2>
        </div>
      </div>
    );
  }

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{t("nav.attendance")}</h1>
          <p className="ui-sub">
            {schoolClass.name}, {t("common.studentCountIn", { count: students.length })}
          </p>
        </div>

        <div className="at-date">
          <button
            type="button"
            className="ui-icon-button"
            onClick={() => leave(() => setDate(stepDay(date, -1)))}
            aria-label={t("attendance.previousDay")}
          >
            <ChevronLeft size={20} aria-hidden="true" />
          </button>
          <DatePicker
            weekdaysOnly
            value={date}
            max={last}
            today={last}
            onChange={(day) => leave(() => setDate(day))}
            label={t("attendance.anotherDay", { day: prettyDate })}
          >
            {prettyDate}
          </DatePicker>
          {/* You can't go past today: attendance can't be recorded in advance */}
          <button
            type="button"
            className="ui-icon-button"
            disabled={date >= last}
            onClick={() => leave(() => setDate(stepDay(date, 1)))}
            aria-label={t("attendance.nextDay")}
          >
            <ChevronRight size={20} aria-hidden="true" />
          </button>
        </div>
      </header>

      {dayError && (
        <p className="ui-error at-error" role="alert">
          {dayError}
        </p>
      )}

      {students.length === 0 ? (
        !dayError && (
          <div className="ui-message">
            <h2>{t("attendance.noStudentsEnrolled")}</h2>
          </div>
        )
      ) : (
        <>
          <section className="ui-card has-rows" aria-label={t("attendance.register")}>
            <ul className={`ui-list at-rows ${loadingDay ? "is-loading" : ""}`}>
              {students.map((enrollment) => {
                const record = records[enrollment.id] || { status: "PRESENT", reason: "" };

                return (
                  <li key={enrollment.id}>
                    <Avatar name={enrollment.student_name} photo={enrollment.photo} />
                    <div className="ui-list-line">
                      <span className="at-name">{enrollment.student_name}</span>
                      {/* The school wants a reason for excused absences */}
                      {record.status === "EXCUSED" && (
                        <input
                          type="text"
                          className="ui-field is-small at-reason"
                          placeholder={t("attendance.reason")}
                          aria-label={t("attendance.reasonExcused", {
                            name: enrollment.student_name,
                          })}
                          maxLength={255}
                          value={record.reason}
                          onChange={(e) =>
                            updateRecord(enrollment.id, "reason", e.target.value)
                          }
                        />
                      )}
                      <Segments
                        label={t("attendance.attendanceFor", { name: enrollment.student_name })}
                        options={statusOptions()}
                        value={record.status}
                        onChange={(status) => updateRecord(enrollment.id, "status", status)}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="at-bar">
            <p role="status">
              {saveMessage ? (
                <span className={saveFailed ? "ui-error" : "at-saved"}>{saveMessage}</span>
              ) : (
                summary
              )}
            </p>
            <button
              type="button"
              className="ui-button is-primary"
              onClick={handleSave}
              disabled={saving || loadingDay || Boolean(dayError)}
              aria-busy={saving}
            >
              <Busy on={saving} text={t("common.saving")}>
                {t(savedCount > 0 ? "common.update" : "common.save")}
              </Busy>
            </button>
          </div>
        </>
      )}
      {question}
    </div>
  );
}

export default Attendance;
