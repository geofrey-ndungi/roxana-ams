import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronsUpDown, Share } from "lucide-react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useOutletContext,
  useParams,
} from "react-router-dom";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import LoadProblem from "../../components/LoadProblem";
import PageSkeleton from "../../components/PageSkeleton";
import SearchField from "../../components/SearchField";
import Segments from "../../components/Segments";
import { downloadCsv, formatDate } from "../../utils/format";
import { retryPause } from "../../utils/retry";
import AttendanceBars from "./AttendanceBars";
import EditClassDialog from "./EditClassDialog";
import { withWords } from "../../i18n/words";
import "./ClassProfile.css";

// Below this, a student's attendance is shown in red.
const LOW_ATTENDANCE = 75;

// How many students and days to show at first
const FIRST_STUDENTS = 10;
const DAYS_SHOWN = 5;

const GENDERS = [
  { value: "all", label: "common.all" },
  { value: "boys", label: "analytics.boys" },
  { value: "girls", label: "analytics.girls" },
];

const hasClassTeacher = (schoolClass) =>
  schoolClass.class_teacher !== null && schoolClass.class_teacher !== undefined;

// Works whether the API sends "name" or "first_name" and "last_name".
const studentName = (student) =>
  student.name ||
  [student.first_name, student.last_name].filter(Boolean).join(" ") ||
  i18next.t("classes.unnamed");

const genderOf = (student) => {
  const value = String(student.gender || "")
    .trim()
    .toLowerCase();
  if (value === "male" || value === "m") return "boy";
  if (value === "female" || value === "f") return "girl";
  return "";
};

const genderLabel = (student) =>
  genderOf(student) && i18next.t(`students.${genderOf(student)}`);

// Pressing the heading goes: lowest first, highest first, back to by name
const NEXT_ORDER = { none: "ascending", ascending: "descending", descending: "none" };
const ORDER_ICONS = { none: ChevronsUpDown, ascending: ArrowUp, descending: ArrowDown };

// Students without any attendance yet stay at the end either way
const sortByRate = (students, order) => {
  if (order === "none") return students;
  const direction = order === "ascending" ? 1 : -1;
  const hasRate = (student) => typeof student.attendance_rate === "number";
  return [
    ...students
      .filter(hasRate)
      .sort((a, b) => (a.attendance_rate - b.attendance_rate) * direction),
    ...students.filter((student) => !hasRate(student)),
  ];
};

function AttendanceRate({ rate }) {
  if (typeof rate !== "number") return <span className="ui-soft">–</span>;
  return (
    <span className={`cp-rate ${rate < LOW_ATTENDANCE ? "is-low" : ""}`}>
      <span className="cp-rate-track" aria-hidden="true">
        <span style={{ width: `${rate}%` }} />
      </span>
      <b>{Math.round(rate)}%</b>
    </span>
  );
}

function StudentTable({ students, hasAttendance, order, onSort }) {
  const { t } = useTranslation();
  const OrderIcon = ORDER_ICONS[order];
  return (
    <table className="ui-table has-links cp-table">
      <thead>
        <tr>
          <th scope="col">{t("common.name")}</th>
          <th scope="col">{t("profile.gender")}</th>
          {hasAttendance && (
            <th scope="col" aria-sort={order}>
              <button type="button" className="cp-sort" onClick={onSort}>
                {t("classes.hereThisTerm")}
                <OrderIcon size={14} aria-hidden="true" />
              </button>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {students.map((student) => (
          <tr key={student.id}>
            <th scope="row">
              <span className="ui-person">
                <Avatar name={studentName(student)} photo={student.photo} />
                <Link className="ui-open" to={`/students/${student.id}`}>
                  {studentName(student)}
                </Link>
              </span>
            </th>
            <td className="ui-soft">{genderLabel(student) || "–"}</td>
            {hasAttendance && (
              <td>
                <AttendanceRate rate={student.attendance_rate} />
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ClassProfile() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const { id } = useParams();
  const isAdmin = user?.role === "ADMIN";

  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [retrying, setRetrying] = useState(false);
  // The extra numbers from /school-classes/<id>/profile/ (attendance, subjects)
  const [extras, setExtras] = useState(null);

  const [query, setQuery] = useState("");
  const [genderFilter, setGenderFilter] = useState("all");
  const [order, setOrder] = useState("none");
  const [showAll, setShowAll] = useState(false);
  // "Add class teacher" on the school overview opens the form right away
  const location = useLocation();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(location.state?.edit === true);

  // Loads the same three lists as the Classes page, then picks this class.
  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;

    const load = async () => {
      const pause = retryPause(retryKey);
      setLoading(true);
      try {
        const [classResponse, studentResponse, teacherResponse, extrasResponse] =
          await Promise.all([
            api.get("/school-classes/"),
            api.get("/students/"),
            api.get("/teachers/"),
            // These numbers are extra: if this call fails, the page still opens.
            api.get(`/school-classes/${id}/profile/`).catch(() => null),
          ]);

        if (
          !Array.isArray(classResponse.data) ||
          !Array.isArray(studentResponse.data?.students) ||
          !Array.isArray(teacherResponse.data)
        ) {
          throw new Error(i18next.t("classes.pageUnexpected"));
        }

        if (active) {
          setClasses(classResponse.data);
          setStudents(studentResponse.data.students);
          setTeachers(teacherResponse.data);
          setExtras(extrasResponse?.data || null);
          setFailed(false);
        }
      } catch (requestError) {
        console.error(requestError);
        await pause;
        if (active) setFailed(true);
      } finally {
        if (active) {
          setLoading(false);
          setRetrying(false);
        }
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [isAdmin, id, retryKey]);

  const schoolClass = classes.find((item) => String(item.id) === String(id));

  const classTeacher =
    schoolClass && hasClassTeacher(schoolClass)
      ? teachers.find((teacher) => String(teacher.id) === String(schoolClass.class_teacher))
      : null;

  const classStudents = useMemo(() => {
    if (!schoolClass) return [];

    // Add each student's attendance_rate from the profile call
    const stats = new Map(
      (extras?.student_stats || []).map((item) => [String(item.id), item]),
    );

    return students
      .filter((student) => student.class_name === schoolClass.name)
      .map((student) => ({ ...student, ...(stats.get(String(student.id)) || {}) }))
      .sort((a, b) => studentName(a).localeCompare(studentName(b)));
  }, [students, schoolClass, extras]);

  const boys = classStudents.filter((s) => genderOf(s) === "boy").length;
  const girls = classStudents.filter((s) => genderOf(s) === "girl").length;

  const visibleStudents = useMemo(() => {
    const term = query.trim().toLocaleLowerCase();
    const found = classStudents.filter((student) => {
      const matchesName = !term || studentName(student).toLocaleLowerCase().includes(term);
      const matchesGender =
        genderFilter === "all" ||
        genderOf(student) === (genderFilter === "boys" ? "boy" : "girl");
      return matchesName && matchesGender;
    });
    return sortByRate(found, order);
  }, [classStudents, query, genderFilter, order]);

  if (!isAdmin) return <Navigate to="/" replace />;

  const backLink = (
    <Link className="ui-link ui-back" to="/classes">
      <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
      {t("nav.classes")}
    </Link>
  );

  // While it tries again, the message with the button stays
  if (loading && !retrying) {
    return (
      <div className="ui-page is-compact">
        {backLink}
        <PageSkeleton label={t("attendance.loadingClass")} cards={[260, [640, 420]]} />
      </div>
    );
  }

  if (failed || !schoolClass) {
    return (
      <div className="ui-page is-compact is-message">
        {backLink}
        <LoadProblem
          problem={failed ? "offline" : "missing"}
          name="class"
          listPath="/classes"
          icon="door"
          retrying={retrying}
          onRetry={() => {
            setRetrying(true);
            setRetryKey((current) => current + 1);
          }}
        />
      </div>
    );
  }

  // ----- Extra numbers from /school-classes/<id>/profile/ -----
  // attendance_week: [{ date: "2026-12-18", rate: 91.9 }, ...]  (last 7 days with attendance)
  // subjects:        [{ name: "Mathematics", teacher: "Ian Mwangi" }, ...]
  const week = (extras?.attendance_week || []).slice(-DAYS_SHOWN);
  const subjects = extras?.subjects || [];

  const shownStudents = showAll
    ? visibleStudents
    : visibleStudents.slice(0, FIRST_STUDENTS);

  const exportList = () => {
    downloadCsv(`${schoolClass.name}-students.csv`, [
      [t("common.student"), t("profile.gender")],
      ...classStudents.map((student) => [studentName(student), genderLabel(student)]),
    ]);
  };

  const closeEdit = () => {
    setEditing(false);
    // So it doesn't open again when the page is reloaded
    if (location.state?.edit) navigate(location.pathname, { replace: true });
  };

  const handleSaved = (saved) => {
    // Students are matched to their class by its name, so rename it there too
    setStudents((current) =>
      current.map((student) =>
        student.class_name === schoolClass.name
          ? { ...student, class_name: saved.name }
          : student,
      ),
    );
    setClasses((current) =>
      current.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)),
    );
    closeEdit();
  };

  return (
    <div className="ui-page is-compact ui-enter">
      {backLink}
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{schoolClass.name}</h1>
          <p className="ui-sub">
            {[
              t("common.studentCount", { count: classStudents.length }),
              t("common.boyCount", { count: boys }),
              t("common.girlCount", { count: girls }),
            ].join(", ")}
          </p>
        </div>
        <div className="ui-actions">
          <button type="button" className="ui-button is-white" onClick={exportList}>
            <Share size={20} strokeWidth={1.8} aria-hidden="true" />
            {t("classes.exportList")}
          </button>
          <button
            type="button"
            className="ui-button is-primary"
            onClick={() => setEditing(true)}
          >
            {t("classes.edit")}
          </button>
        </div>
      </header>

      <div className="ui-row cp-columns">
        <section className="ui-card has-rows cp-students">
          <div className="cp-tools">
            <h2 className="ui-heading">{t("nav.students")}</h2>
            <SearchField
              label={t("classes.searchThis")}
              value={query}
              onChange={setQuery}
            />
            <Segments
              label={t("reportCards.studentsToShow")}
              options={withWords(GENDERS)}
              value={genderFilter}
              onChange={setGenderFilter}
            />
          </div>

          {visibleStudents.length === 0 ? (
            <p className="ui-empty" role="status">
              {classStudents.length
                ? t("students.noneFoundStop")
                : t("results.noStudentsYet")}
            </p>
          ) : (
            <StudentTable
              students={shownStudents}
              hasAttendance={extras !== null}
              order={order}
              onSort={() => setOrder(NEXT_ORDER[order])}
            />
          )}
          {shownStudents.length < visibleStudents.length && (
            <button
              type="button"
              className="ui-link cp-more"
              onClick={() => setShowAll(true)}
            >
              {t("common.showAll", { count: visibleStudents.length })}
            </button>
          )}
        </section>

        <div className="ui-stack cp-side">
          <section className="ui-card">
            <h2 className="ui-heading">{t("account.classTeacherPlain")}</h2>
            <div className="cp-teacher">
              {classTeacher ? (
                <>
                  <Avatar name={classTeacher.name} photo={classTeacher.photo} />
                  <Link className="ui-open" to={`/teachers/${classTeacher.id}`}>
                    {classTeacher.name}
                  </Link>
                </>
              ) : (
                <span className="ui-soft">{t("analytics.noClassTeacher")}</span>
              )}
              <button type="button" className="ui-link" onClick={() => setEditing(true)}>
                {classTeacher ? t("profile.change") : t("common.choose")}
              </button>
            </div>
          </section>

          <section className="ui-card">
            <h2 className="ui-heading">{t("nav.attendance")}</h2>
            {week.length > 0 ? (
              <>
                <p className="cp-marked">
                  {t("classes.lastMarked", { date: formatDate(week.at(-1).date) })}
                </p>
                <AttendanceBars days={week} />
              </>
            ) : (
              <p className="cp-none">{t("classes.noAttendance")}</p>
            )}
          </section>

          <section className={`ui-card ${subjects.length > 0 ? "has-rows" : ""}`}>
            <h2 className="ui-heading">{t("nav.subjects")}</h2>
            {subjects.length > 0 ? (
              <dl className="ui-facts cp-subjects">
                {subjects.map((subject) => (
                  <div key={subject.name}>
                    <dt>{subject.name}</dt>
                    <dd>{subject.teacher || t("attendance.noTeacher")}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="cp-none">{t("classes.noSubjects")}</p>
            )}
          </section>
        </div>
      </div>

      {editing && (
        <EditClassDialog
          schoolClass={schoolClass}
          classes={classes}
          teachers={teachers}
          onSaved={handleSaved}
          onClose={closeEdit}
        />
      )}
    </div>
  );
}

export default ClassProfile;
