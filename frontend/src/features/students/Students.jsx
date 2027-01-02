import { useEffect, useMemo, useState } from "react";
import { ChevronRight, LayoutGrid, List, Plus } from "lucide-react";
import { Link, useOutletContext } from "react-router-dom";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import PageSkeleton from "../../components/PageSkeleton";
import Pager from "../../components/Pager";
import SearchField from "../../components/SearchField";
import Segments from "../../components/Segments";
import { genderWord } from "../../utils/person";
import { withWords } from "../../i18n/words";
import "./Students.css";

const PAGE_SIZE = 12;

const VIEWS = [
  { value: "list", label: "common.listView", Icon: List },
  { value: "cards", label: "common.cardView", Icon: LayoutGrid },
];

const countGender = (students, gender) =>
  students.filter((student) => student.gender?.toLowerCase() === gender).length;

function StudentTable({ students, canOpen }) {
  const { t } = useTranslation();
  return (
    <div className="ui-table-wrap">
      <table className={`ui-table st-table ${canOpen ? "has-links" : ""}`}>
        <thead>
          <tr>
            <th scope="col">{t("common.name")}</th>
            <th scope="col">{t("profile.admissionNumber")}</th>
            <th scope="col">{t("common.class")}</th>
            <th scope="col">{t("profile.gender")}</th>
            <th scope="col">{t("profile.phone")}</th>
            {canOpen && (
              <th scope="col">
                <span className="ui-hidden">{t("common.open")}</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <th scope="row">
                <span className="ui-person">
                  <Avatar name={student.name} photo={student.photo} />
                  {canOpen ? (
                    <Link className="ui-open" to={`/students/${student.id}`}>
                      {student.name}
                    </Link>
                  ) : (
                    student.name
                  )}
                </span>
              </th>
              <td>{student.admission_number || "–"}</td>
              <td>
                {student.class_name || <span className="ui-soft">{t("search.noClass")}</span>}
              </td>
              <td>{genderWord(student.gender) || "–"}</td>
              <td>{student.phone_number || "–"}</td>
              {canOpen && (
                <td className="is-arrow">
                  <ChevronRight size={16} aria-hidden="true" />
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StudentCards({ students, canOpen }) {
  const { t } = useTranslation();
  return (
    <div className="ui-tiles">
      {students.map((student) => {
        const Card = canOpen ? Link : "div";
        return (
          <Card
            className="ui-card st-card"
            key={student.id}
            to={canOpen ? `/students/${student.id}` : undefined}
          >
            <Avatar name={student.name} photo={student.photo} size="large" />
            <h2>{student.name}</h2>
            <p>{student.class_name || t("search.noClass")}</p>
            <p>{student.admission_number}</p>
          </Card>
        );
      })}
    </div>
  );
}

function Students() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [view, setView] = useState("list");
  const [page, setPage] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get("/students/")
      .then(({ data }) => {
        if (!active) return;
        if (!Array.isArray(data.students)) {
          setError(i18next.t("students.unexpected"));
          return;
        }
        setStudents(data.students);
      })
      .catch((requestError) => {
        if (!active) return;
        setError(requestError.response?.data?.detail || i18next.t("students.failedTry"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryKey]);

  const classes = useMemo(
    () =>
      [...new Set(students.map((student) => student.class_name).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, undefined, { numeric: true }),
      ),
    [students],
  );

  const filteredStudents = useMemo(() => {
    const searchTerm = query.trim().toLocaleLowerCase();
    return students.filter((student) => {
      const matchesSearch =
        !searchTerm ||
        [
          student.name,
          student.admission_number,
          student.class_name,
          student.phone_number,
        ]
          .filter(Boolean)
          .some((value) => value.toLocaleLowerCase().includes(searchTerm));
      const matchesClass =
        classFilter === "all" ||
        (classFilter === "unassigned"
          ? !student.class_name
          : student.class_name === classFilter);
      return matchesSearch && matchesClass;
    });
  }, [students, query, classFilter]);

  const updateQuery = (value) => {
    setQuery(value);
    setPage(0);
  };

  const updateClassFilter = (value) => {
    setClassFilter(value);
    setPage(0);
  };

  const retryLoading = () => {
    setLoading(true);
    setError("");
    setRetryKey((current) => current + 1);
  };

  if (loading) {
    return (
      <div className="ui-page">
        <PageSkeleton label={t("students.loading")} cards={[720]} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="ui-page">
        <div className="ui-message" role="alert">
          <h2>{t("students.failed")}</h2>
          <p>{error}</p>
          <button type="button" className="ui-button" onClick={retryLoading}>
            {t("common.tryAgain")}
          </button>
        </div>
      </div>
    );
  }

  // Only an admin can open a student's profile.
  const canOpen = user?.role === "ADMIN";
  const visibleStudents = filteredStudents.slice(
    page * PAGE_SIZE,
    (page + 1) * PAGE_SIZE,
  );
  const pager = filteredStudents.length > PAGE_SIZE && (
    <Pager
      page={page}
      pageSize={PAGE_SIZE}
      total={filteredStudents.length}
      onChange={setPage}
    />
  );

  return (
    <div className="ui-page ui-enter">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{t("nav.students")}</h1>
          <p className="ui-sub">
            {[
              t("common.studentCount", { count: students.length }),
              t("common.boyCount", { count: countGender(students, "male") }),
              t("common.girlCount", { count: countGender(students, "female") }),
            ].join(", ")}
          </p>
        </div>
        {canOpen && (
          <div className="ui-actions">
            <Link className="ui-button is-beside-new" to="/students/enroll">
              {t("enroll.title")}
            </Link>
            <Link className="ui-button is-primary is-new" to="/new-student">
              <Plus size={17} strokeWidth={2} aria-hidden="true" />
              {t("nav.newStudent")}
            </Link>
          </div>
        )}
      </header>

      {students.length === 0 ? (
        <div className="ui-message">
          <h2>{t("announcements.noStudents")}</h2>
        </div>
      ) : (
        <>
          <div className="ui-toolbar">
            <SearchField
              label={t("common.searchStudents")}
              placeholder={t("students.searchHint")}
              value={query}
              onChange={updateQuery}
            />
            <CustomDropdown
              fits
              label={t("common.class")}
              value={classFilter}
              onChange={updateClassFilter}
              options={[
                { value: "all", label: t("printing.allClasses") },
                ...classes.map((name) => ({ value: name, label: name })),
                { value: "unassigned", label: t("search.noClass") },
              ]}
            />
            <Segments
              label={t("common.view")}
              options={withWords(VIEWS)}
              value={view}
              onChange={setView}
            />
          </div>

          {filteredStudents.length === 0 ? (
            <div className="ui-message" role="status">
              <h2>{t("students.noneFound")}</h2>
              <button
                type="button"
                className="ui-button"
                onClick={() => {
                  updateQuery("");
                  updateClassFilter("all");
                }}
              >
                {t("search.clear")}
              </button>
            </div>
          ) : view === "list" ? (
            <section className="ui-card has-rows" aria-label={t("nav.students")}>
              <StudentTable students={visibleStudents} canOpen={canOpen} />
              {pager}
            </section>
          ) : (
            <section aria-label={t("nav.students")}>
              <StudentCards students={visibleStudents} canOpen={canOpen} />
              {pager && <div className="st-pager">{pager}</div>}
            </section>
          )}
        </>
      )}
    </div>
  );
}

export default Students;
