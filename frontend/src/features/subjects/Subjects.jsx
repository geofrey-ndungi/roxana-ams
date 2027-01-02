import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { Navigate, useLocation, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import AlertDialog from "../../components/AlertDialog";
import CustomDropdown from "../../components/CustomDropdown";
import SearchField from "../../components/SearchField";
import Toast from "../../components/Toast";
import { retryPause } from "../../utils/retry";
import { fromServer } from "../../i18n/server";
import { byName } from "../announcements/announcement";
import useNarrow from "../announcements/useNarrow";
import SubjectSheet from "./SubjectSheet";
import { gapOf, problemOf, sortSubjects, summaryOf } from "./subject";
import "../announcements/Announcements.css";
import "./Subjects.css";

function IconButton({ icon: Icon, label, isDanger = false, onClick }) {
  return (
    <button
      type="button"
      className={`ui-icon-button ${isDanger ? "is-danger" : ""}`}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      <Icon size={21} strokeWidth={1.7} aria-hidden="true" />
    </button>
  );
}

function Row({ subject, isOpen, isFresh, onOpen }) {
  const gap = gapOf(subject);
  return (
    <button
      type="button"
      className={`an-row ${isFresh ? "is-fresh" : ""}`}
      aria-current={isOpen || undefined}
      onClick={onOpen}
    >
      <span className="an-title">
        <span>{subject.name}</span>
      </span>
      <span className="an-line">{summaryOf(subject)}</span>
      {gap && <span className="an-line is-small sj-gap">{gap}</span>}
    </button>
  );
}

// One class of the subject: who teaches it there, and how often
function ClassRow({ row, teachers, disabled, onChoose }) {
  const { t } = useTranslation();
  const options = teachers.map(({ id, name }) => ({ value: String(id), label: name }));
  // Lessons in the timetable always need a teacher
  if (row.teacher && !row.in_timetable)
    options.unshift({ value: "", label: t("attendance.noTeacher") });
  return (
    <tr>
      <th scope="row">{row.name}</th>
      <td>
        <CustomDropdown
          isSmall
          className={`sj-teacher ${row.teacher ? "" : "is-missing"}`}
          label={t("subjects.teacherFor", { name: row.name })}
          placeholder={t("attendance.noTeacher")}
          value={row.teacher ?? "none"}
          options={options}
          disabled={disabled}
          onChange={(value) => onChoose(value ? Number(value) : null)}
        />
        {row.also.length > 0 && (
          <span className="sj-also">{t("subjects.someWith", { names: row.also.join(", ") })}</span>
        )}
      </td>
      <td className={`is-end ${row.lessons ? "" : "sj-none"}`}>
        {row.lessons || t("home.noneYet")}
      </td>
    </tr>
  );
}

function Reader({ subject, teachers, busy, onBack, onEdit, onDelete, onChoose }) {
  const { t } = useTranslation();
  const headingRef = useRef(null);

  // On a phone the list is gone now, so the focus comes along
  useEffect(() => {
    if (onBack) headingRef.current.focus({ preventScroll: true });
  }, [onBack, subject.id]);

  return (
    <article className="an-reader sj-reader">
      <header className="an-head">
        {onBack && (
          <button type="button" className="ui-link an-back" onClick={onBack}>
            <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
            {t("common.all")}
          </button>
        )}
        <div className="an-actions">
          <IconButton icon={Pencil} label={t("common.edit")} onClick={onEdit} />
          <IconButton icon={Trash2} label={t("common.delete")} isDanger onClick={onDelete} />
        </div>
      </header>
      {/* The key makes another one start at the top again */}
      <div className="an-scroll" key={subject.id}>
        <div className="an-body-text">
          <h2 ref={headingRef} tabIndex={-1}>
            {subject.name}
          </h2>
          <p className="sj-summary">{summaryOf(subject)}</p>
          {subject.classes.length > 0 && (
            <table className="ui-table sj-table">
              <thead>
                <tr>
                  <th scope="col">{t("common.class")}</th>
                  <th scope="col">{t("common.teacher")}</th>
                  <th scope="col" className="is-end">
                    {t("home.lessonsAWeek")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {subject.classes.map((row) => (
                  <ClassRow
                    key={row.id}
                    row={row}
                    teachers={teachers}
                    disabled={busy}
                    onChoose={(teacherId) => onChoose(row, teacherId)}
                  />
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </article>
  );
}

function Empty() {
  const { t } = useTranslation();
  return (
    <div className="an-none">
      {/* The open book from the drawing, in thin lines */}
      <svg
        width="72"
        height="72"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 6c-2-1.5-5-2-9-2v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14" />
      </svg>
      <h2>{t("subjects.none")}</h2>
    </div>
  );
}

function Skeleton({ isNarrow, showsList }) {
  const { t } = useTranslation();
  return (
    <div className="ui-panes an-page" role="status" aria-label={t("subjects.loading")}>
      {showsList && (
        <div className="an-list">
          <div className="an-head">
            <span className="ui-bone" style={{ width: 96, height: 22 }} />
          </div>
          <div className="an-scroll">
            <span className="ui-bone" style={{ height: 40, marginBottom: 10 }} />
            {[38, 52, 34, 46, 58, 42].map((width) => (
              <div className="an-row-bones" key={width}>
                <span className="ui-bone" style={{ width: `${width}%` }} />
                <span className="ui-bone" style={{ width: "62%" }} />
              </div>
            ))}
          </div>
        </div>
      )}
      {(!isNarrow || !showsList) && (
        <div className="an-reader">
          <div className="an-head" />
          <div className="an-scroll">
            <div className="an-body-text">
              <span className="ui-bone" style={{ width: 180, height: 26 }} />
              <span className="ui-bone" style={{ width: 130, height: 14, margin: "12px 0 40px" }} />
              {[1, 2, 3, 4, 5].map((row) => (
                <span
                  className="ui-bone"
                  key={row}
                  style={{ height: 14, marginBottom: 34, maxWidth: 820 }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// The school's subjects, the classes that take them, and who teaches them there
function SubjectsPage() {
  const { t } = useTranslation();
  const { subjectId: idInAddress } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const isNarrow = useNarrow();

  const [subjects, setSubjects] = useState(null);
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0); // goes up to try again
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // a subject, "new" or null
  const [deleting, setDeleting] = useState(false);
  const [changing, setChanging] = useState(null); // { row, teacher } that also changes lessons
  const [refused, setRefused] = useState(null); // { title, text }
  const [freshId, setFreshId] = useState(null); // added just now, so it slides in
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null); // { text, key }

  const say = (text) => setToast({ text, key: Date.now() });

  useEffect(() => {
    let isCurrent = true;
    Promise.all([
      api.get("/subjects/"),
      api.get("/teachers/"),
      api.get("/school-classes/"),
      retryPause(asked),
    ])
      .then(([found, staff, grades]) => {
        if (!isCurrent) return;
        setSubjects(sortSubjects(found.data));
        setTeachers(staff.data);
        setClasses([...grades.data].sort(byName));
      })
      .catch(() => isCurrent && setFailed(true));
    return () => {
      isCurrent = false;
    };
  }, [asked]);

  const back = useCallback(() => {
    if (location.state?.fromList) navigate(-1);
    else navigate("/subjects", { replace: true });
  }, [location.state, navigate]);

  const inAddress = subjects?.find(({ id }) => String(id) === idInAddress);
  // A wide screen always has one open
  const open = inAddress ?? (isNarrow ? undefined : subjects?.[0]);
  const showsList = !isNarrow || !idInAddress || (subjects && !inAddress);

  const go = (id) => {
    navigate(`/subjects/${id}`, {
      // On a phone the back button goes to the list
      replace: !isNarrow,
      state: isNarrow ? { fromList: true } : undefined,
    });
  };

  if (failed) {
    return (
      <div className="ui-panes an-page">
        <div className="an-none" role="alert">
          <h2>{t("subjects.failed")}</h2>
          <button
            type="button"
            className="ui-button is-small"
            onClick={() => {
              setFailed(false);
              setAsked(asked + 1);
            }}
          >
            {t("common.tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  if (!subjects) return <Skeleton isNarrow={isNarrow} showsList={showsList} />;

  const put = (subject) =>
    setSubjects((current) =>
      sortSubjects([...current.filter(({ id }) => id !== subject.id), subject]),
    );

  const saved = (subject) => {
    put(subject);
    setEditing(null);
    if (editing === "new") {
      setFreshId(subject.id);
      setSearch("");
      go(subject.id);
      say(t("subjects.added", { name: subject.name }));
    } else {
      say(t("common.saved"));
    }
  };

  const giveTo = async (row, teacher) => {
    setBusy(true);
    try {
      const { data } = await api.post(`/subjects/${open.id}/teacher/`, {
        school_class: row.id,
        teacher: teacher?.id ?? null,
      });
      put(data);
      say(
        teacher
          ? t("subjects.nowTeaches", { teacher: teacher.name, class: row.name })
          : t("subjects.nowWithout", { class: row.name }),
      );
    } catch (error) {
      setRefused({ title: t("subjects.teacherNotChanged"), text: problemOf(error) });
    }
    setChanging(null);
    setBusy(false);
  };

  const choose = (row, teacherId) => {
    if (teacherId === row.teacher && !row.also.length) return;
    const teacher = teachers.find(({ id }) => id === teacherId);
    if (row.in_timetable) setChanging({ row, teacher });
    else giveTo(row, teacher);
  };

  const askDelete = () =>
    open.kept_by
      ? setRefused({
          title: t("subjects.cantDelete", { name: open.name }),
          text: fromServer(open.kept_by),
        })
      : setDeleting(true);

  const remove = async () => {
    setBusy(true);
    try {
      await api.delete(`/subjects/${open.id}/`);
      setSubjects(subjects.filter(({ id }) => id !== open.id));
      say(t("common.deleted"));
      if (idInAddress) back();
    } catch (error) {
      setRefused({ title: t("subjects.notDeleted", { name: open.name }), text: problemOf(error) });
    }
    setDeleting(false);
    setBusy(false);
  };

  const query = search.trim().toLowerCase();
  const rows = subjects.filter(({ name, classes: taught }) =>
    [name, ...taught.map((row) => row.teacher_name)].join("\n").toLowerCase().includes(query),
  );
  const isEmpty = !subjects.length;

  return (
    <div className="ui-panes an-page is-loaded">
      {showsList && (
        <section className="an-list is-office" aria-label={t("subjects.all")}>
          <header className="an-head">
            <h1>{t("nav.subjects")}</h1>
            <IconButton icon={Plus} label={t("subjects.new")} onClick={() => setEditing("new")} />
          </header>
          {!isEmpty && (
            <div className="an-scroll">
              <SearchField
                className="an-search"
                label={t("subjects.search")}
                value={search}
                onChange={setSearch}
              />
              {rows.map((subject) => (
                <Row
                  key={subject.id}
                  subject={subject}
                  isOpen={subject === open}
                  isFresh={subject.id === freshId}
                  onOpen={() => go(subject.id)}
                />
              ))}
              <div role="status">
                {!rows.length && <p className="an-no-results">{t("search.none")}</p>}
              </div>
            </div>
          )}
        </section>
      )}
      {open && (
        <Reader
          subject={open}
          teachers={teachers}
          busy={busy}
          onBack={isNarrow ? back : null}
          onEdit={() => setEditing(open)}
          onDelete={askDelete}
          onChoose={choose}
        />
      )}
      {isEmpty && (
        <div className="an-reader">
          {!isNarrow && <div className="an-head" />}
          <Empty />
        </div>
      )}

      {editing && (
        <SubjectSheet
          subject={editing === "new" ? null : editing}
          subjects={subjects}
          classes={classes}
          onClose={() => setEditing(null)}
          onSaved={saved}
        />
      )}
      {changing && (
        <AlertDialog
          title={t("subjects.askGive", {
            class: changing.row.name,
            teacher: changing.teacher.name,
          })}
          text={t("subjects.lessonsChange")}
          left={{ label: t("common.cancel"), onClick: () => setChanging(null) }}
          right={{
            label: (
              <Busy on={busy} text={t("password.changing")}>
                {t("profile.change")}
              </Busy>
            ),
            onClick: () => giveTo(changing.row, changing.teacher),
          }}
          busy={busy}
          onClose={() => setChanging(null)}
        />
      )}
      {deleting && (
        <AlertDialog
          title={t("common.askDelete", { name: open.name })}
          text={
            open.classes.length
              ? t("subjects.willBeRemoved", { count: open.classes.length })
              : undefined
          }
          left={{ label: t("common.cancel"), onClick: () => setDeleting(false) }}
          right={{
            label: (
              <Busy on={busy} text={t("common.deleting")}>
                {t("common.delete")}
              </Busy>
            ),
            onClick: remove,
            isDanger: true,
          }}
          busy={busy}
          onClose={() => setDeleting(false)}
        />
      )}
      {refused && (
        <AlertDialog
          title={refused.title}
          text={refused.text}
          left={{ label: "OK", onClick: () => setRefused(null) }}
          onClose={() => setRefused(null)}
        />
      )}
      <div role="status">
        {toast && (
          <Toast key={toast.key} onDone={() => setToast(null)}>
            {toast.text}
          </Toast>
        )}
      </div>
    </div>
  );
}

function Subjects() {
  const { user } = useOutletContext();
  if (user?.role !== "ADMIN") return <Navigate to="/" replace />;
  return <SubjectsPage />;
}

export default Subjects;
