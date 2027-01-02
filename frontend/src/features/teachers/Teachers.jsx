import { useEffect, useMemo, useState } from "react";
import { ChevronRight, LayoutGrid, List, Plus } from "lucide-react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import PageSkeleton from "../../components/PageSkeleton";
import SearchField from "../../components/SearchField";
import Segments from "../../components/Segments";
import { withWords } from "../../i18n/words";
import "./Teachers.css";

const VIEWS = [
  { value: "list", label: "common.listView", Icon: List },
  { value: "cards", label: "common.cardView", Icon: LayoutGrid },
];

// "grade 5" -> "Grade 5", so every class name looks the same.
const formatClass = (name) => name.charAt(0).toUpperCase() + name.slice(1);

const classesOf = (teacher) =>
  (teacher.class_teacher_classes || []).map(formatClass).join(", ");

function TeacherTable({ teachers }) {
  const { t } = useTranslation();
  return (
    <div className="ui-table-wrap">
      <table className="ui-table tc-table has-links">
        <thead>
          <tr>
            <th scope="col">{t("common.name")}</th>
            <th scope="col">{t("teachers.classTeacherOf")}</th>
            <th scope="col">{t("profile.email")}</th>
            <th scope="col">{t("profile.phone")}</th>
            <th scope="col">
              <span className="ui-hidden">{t("common.open")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {teachers.map((teacher) => (
            <tr key={teacher.id}>
              <th scope="row">
                <span className="ui-person">
                  <Avatar name={teacher.name} photo={teacher.photo} />
                  <Link className="ui-open" to={`/teachers/${teacher.id}`}>
                    {teacher.name}
                  </Link>
                </span>
              </th>
              <td>{classesOf(teacher) || "–"}</td>
              <td>{teacher.email || "–"}</td>
              <td>{teacher.phone_number || "–"}</td>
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

function TeacherCards({ teachers }) {
  const { t } = useTranslation();
  return (
    <div className="ui-tiles">
      {teachers.map((teacher) => (
        <Link className="ui-card tc-card" key={teacher.id} to={`/teachers/${teacher.id}`}>
          <Avatar name={teacher.name} photo={teacher.photo} size="large" />
          <h2>{teacher.name}</h2>
          {classesOf(teacher) && (
            <p>{t("profile.classTeacher", { classes: classesOf(teacher) })}</p>
          )}
          <p>{teacher.phone_number || teacher.email}</p>
        </Link>
      ))}
    </div>
  );
}

function Teachers() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";
  const [teachers, setTeachers] = useState([]);
  const [query, setQuery] = useState("");
  const [view, setView] = useState("list");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;

    api
      .get("/teachers/")
      .then(({ data }) => {
        if (!active) return;
        if (!Array.isArray(data)) {
          setError(i18next.t("teachers.unexpected"));
          return;
        }
        setTeachers(data);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(
          requestError.response?.data?.detail || i18next.t("password.checkConnection"),
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, retryKey]);

  const visibleTeachers = useMemo(() => {
    const searchTerm = query.trim().toLocaleLowerCase();
    if (!searchTerm) return teachers;
    return teachers.filter((teacher) =>
      [
        teacher.name,
        teacher.email,
        teacher.phone_number,
        ...(teacher.class_teacher_classes || []),
      ]
        .filter(Boolean)
        .some((value) => value.toLocaleLowerCase().includes(searchTerm)),
    );
  }, [query, teachers]);

  const retryLoading = () => {
    setError("");
    setLoading(true);
    setRetryKey((current) => current + 1);
  };

  if (!isAdmin) return <Navigate to="/" replace />;

  if (loading) {
    return (
      <div className="ui-page">
        <PageSkeleton label={t("teachers.loading")} cards={[420]} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{t("teachers.failed")}</h2>
          <p>{error}</p>
          <button type="button" className="ui-button" onClick={retryLoading}>
            {t("common.tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  const classTeacherCount = teachers.filter(
    (teacher) => teacher.is_class_teacher,
  ).length;

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{t("nav.teachers")}</h1>
          <p className="ui-sub">
            {t("common.teacherCount", { count: teachers.length })},{" "}
            {t("common.classTeacherCountIn", { count: classTeacherCount })}
          </p>
        </div>
        <Link className="ui-button is-primary is-new" to="/teachers/new">
          <Plus size={17} strokeWidth={2} aria-hidden="true" />
          {t("teachers.new")}
        </Link>
      </header>

      {teachers.length === 0 ? (
        <div className="ui-message">
          <h2>{t("printing.noTeachers")}</h2>
        </div>
      ) : (
        <>
          <div className="ui-toolbar">
            <SearchField
              label={t("teachers.search")}
              placeholder={t("teachers.searchHint")}
              value={query}
              onChange={setQuery}
            />
            <Segments
              label={t("common.view")}
              options={withWords(VIEWS)}
              value={view}
              onChange={setView}
            />
          </div>

          {visibleTeachers.length === 0 ? (
            <div className="ui-message" role="status">
              <h2>{t("teachers.noneFound")}</h2>
              <button type="button" className="ui-button" onClick={() => setQuery("")}>
                {t("search.clear")}
              </button>
            </div>
          ) : view === "list" ? (
            <section className="ui-card has-rows" aria-label={t("nav.teachers")}>
              <TeacherTable teachers={visibleTeachers} />
            </section>
          ) : (
            <TeacherCards teachers={visibleTeachers} />
          )}
        </>
      )}
    </div>
  );
}

export default Teachers;
