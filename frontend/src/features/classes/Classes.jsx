import { useEffect, useMemo, useState } from "react";
import { ChevronRight, LayoutGrid, List } from "lucide-react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import CustomDropdown from "../../components/CustomDropdown";
import PageSkeleton from "../../components/PageSkeleton";
import SearchField from "../../components/SearchField";
import Segments from "../../components/Segments";
import { withWords } from "../../i18n/words";
import "./Classes.css";

const VIEWS = [
  { value: "list", label: "common.listView", Icon: List },
  { value: "cards", label: "common.cardView", Icon: LayoutGrid },
];

const classOrder = (left, right) =>
  left.name.localeCompare(right.name, undefined, {
    numeric: true,
    sensitivity: "base",
  });

const gradeOf = (className) => {
  const match = className.match(/^grade\s*(\d+)/i);
  return match ? `Grade ${Number(match[1])}` : "Other";
};

const emptyCounts = () => ({ students: 0, boys: 0, girls: 0 });
const hasClassTeacher = (schoolClass) =>
  schoolClass.class_teacher !== null && schoolClass.class_teacher !== undefined;

const classPath = (schoolClass) => `/classes/${schoolClass.id}`;

function TeacherName({ name }) {
  const { t } = useTranslation();
  return name || <span className="ui-status is-orange">{t("analytics.noClassTeacher")}</span>;
}

function ClassTable({ classes }) {
  const { t } = useTranslation();
  return (
    <div className="ui-table-wrap">
      <table className="ui-table cl-table has-links">
        <thead>
          <tr>
            <th scope="col">{t("common.class")}</th>
            <th scope="col">{t("account.classTeacherPlain")}</th>
            <th scope="col" className="is-number">
              {t("nav.students")}
            </th>
            <th scope="col" className="is-number">
              {t("analytics.boys")}
            </th>
            <th scope="col" className="is-number">
              {t("analytics.girls")}
            </th>
            <th scope="col">
              <span className="ui-hidden">{t("common.open")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {classes.map((schoolClass) => (
            <tr key={schoolClass.id}>
              <th scope="row">
                <Link className="ui-open" to={classPath(schoolClass)}>
                  {schoolClass.name}
                </Link>
              </th>
              <td>
                <TeacherName name={schoolClass.teacherName} />
              </td>
              <td className="is-number">{schoolClass.counts.students}</td>
              <td className="is-number">{schoolClass.counts.boys}</td>
              <td className="is-number">{schoolClass.counts.girls}</td>
              <td className="is-arrow">
                <ChevronRight size={16} aria-hidden="true" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ClassCards({ classes }) {
  const { t } = useTranslation();
  return (
    <div className="ui-tiles">
      {classes.map((schoolClass) => (
        <Link className="ui-card cl-card" key={schoolClass.id} to={classPath(schoolClass)}>
          <h2>{schoolClass.name}</h2>
          <p>
            <TeacherName name={schoolClass.teacherName} />
          </p>
          <p className="ui-soft">
            {t("common.studentCount", { count: schoolClass.counts.students })}
          </p>
        </Link>
      ))}
    </div>
  );
}

function Classes() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";
  const [classes, setClasses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [query, setQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [teacherFilter, setTeacherFilter] = useState("all");
  const [view, setView] = useState("list");

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;

    const loadClasses = async () => {
      setLoading(true);
      setError("");

      try {
        const [classResponse, studentResponse, teacherResponse] =
          await Promise.all([
            api.get("/school-classes/"),
            api.get("/students/"),
            api.get("/teachers/"),
          ]);

        if (
          !Array.isArray(classResponse.data) ||
          !Array.isArray(studentResponse.data?.students) ||
          !Array.isArray(teacherResponse.data)
        ) {
          throw new Error(i18next.t("classes.unexpected"));
        }

        if (active) {
          setClasses(classResponse.data);
          setStudents(studentResponse.data.students);
          setTeachers(teacherResponse.data);
        }
      } catch (requestError) {
        if (active) {
          const responseMessage = requestError.response?.data?.detail;
          setError(
            (typeof responseMessage === "string" && responseMessage) ||
              i18next.t("password.checkConnection"),
          );
          console.error(requestError);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadClasses();
    return () => {
      active = false;
    };
  }, [isAdmin, retryKey]);

  const studentsByClass = useMemo(() => {
    const grouped = new Map();

    students.forEach((student) => {
      if (!student.class_name) return;
      const counts = grouped.get(student.class_name) || emptyCounts();
      counts.students += 1;
      const gender = String(student.gender || "").toLowerCase();
      if (gender === "male") counts.boys += 1;
      if (gender === "female") counts.girls += 1;
      grouped.set(student.class_name, counts);
    });

    return grouped;
  }, [students]);

  const teacherById = useMemo(
    () => new Map(teachers.map((teacher) => [String(teacher.id), teacher.name])),
    [teachers],
  );

  const classRows = useMemo(
    () =>
      classes
        .map((schoolClass) => ({
          ...schoolClass,
          teacherName: !hasClassTeacher(schoolClass)
            ? ""
            : teacherById.get(String(schoolClass.class_teacher)) ||
              i18next.t("classes.teacherUnavailable"),
          counts: studentsByClass.get(schoolClass.name) || emptyCounts(),
        }))
        .sort(classOrder),
    [classes, studentsByClass, teacherById],
  );

  const grades = useMemo(
    () =>
      [...new Set(classRows.map((schoolClass) => gradeOf(schoolClass.name)))].sort(
        (left, right) =>
          left === "Other"
            ? 1
            : right === "Other"
              ? -1
              : left.localeCompare(right, undefined, { numeric: true }),
      ),
    [classRows],
  );

  const searchTerm = query.trim().toLocaleLowerCase();
  const visibleClasses = classRows.filter((schoolClass) => {
    const matchesSearch =
      !searchTerm ||
      [schoolClass.name, schoolClass.teacherName, schoolClass.room]
        .filter(Boolean)
        .some((value) =>
          String(value).toLocaleLowerCase().includes(searchTerm),
        );
    const matchesGrade =
      gradeFilter === "all" || gradeOf(schoolClass.name) === gradeFilter;
    const matchesTeacher =
      teacherFilter === "all" ||
      hasClassTeacher(schoolClass) === (teacherFilter === "assigned");

    return matchesSearch && matchesGrade && matchesTeacher;
  });

  if (!isAdmin) return <Navigate to="/" replace />;

  if (loading) {
    return (
      <div className="ui-page">
        <PageSkeleton label={t("classes.loading")} cards={[420]} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{t("classes.failed")}</h2>
          <p>{error}</p>
          <button
            type="button"
            className="ui-button"
            onClick={() => setRetryKey((current) => current + 1)}
          >
            {t("common.tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  const enrolledStudents = classRows.reduce(
    (total, schoolClass) => total + schoolClass.counts.students,
    0,
  );

  const clearFilters = () => {
    setQuery("");
    setGradeFilter("all");
    setTeacherFilter("all");
  };

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{t("nav.classes")}</h1>
          <p className="ui-sub">
            {t("common.classCount", { count: classRows.length })},{" "}
            {t("common.studentCountIn", { count: enrolledStudents })}
          </p>
        </div>
      </header>

      {classRows.length === 0 ? (
        <div className="ui-message">
          <h2>{t("printing.noClasses")}</h2>
        </div>
      ) : (
        <>
          <div className="ui-toolbar">
            <SearchField
              label={t("common.searchClasses")}
              placeholder={t("classes.searchHint")}
              value={query}
              onChange={setQuery}
            />
            <CustomDropdown
              fits
              label={t("classes.grade")}
              value={gradeFilter}
              onChange={setGradeFilter}
              options={[
                { value: "all", label: t("classes.allGrades") },
                ...grades.map((grade) => ({
                  value: grade,
                  label: grade === "Other" ? t("attendance.reasons.Other") : grade,
                })),
              ]}
            />
            <CustomDropdown
              fits
              label={t("account.classTeacherPlain")}
              value={teacherFilter}
              onChange={setTeacherFilter}
              options={[
                { value: "all", label: t("classes.anyTeacher") },
                { value: "assigned", label: t("classes.hasTeacher") },
                { value: "unassigned", label: t("analytics.noClassTeacher") },
              ]}
            />
            <Segments
              label={t("common.view")}
              options={withWords(VIEWS)}
              value={view}
              onChange={setView}
            />
          </div>

          {visibleClasses.length === 0 ? (
            <div className="ui-message" role="status">
              <h2>{t("classes.noneFound")}</h2>
              <button type="button" className="ui-button" onClick={clearFilters}>
                {t("search.clear")}
              </button>
            </div>
          ) : view === "list" ? (
            <section className="ui-card has-rows" aria-label={t("nav.classes")}>
              <ClassTable classes={visibleClasses} />
            </section>
          ) : (
            <ClassCards classes={visibleClasses} />
          )}
        </>
      )}
    </div>
  );
}

export default Classes;
