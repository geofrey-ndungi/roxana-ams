import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import AlertDialog from "../../components/AlertDialog";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import PageSkeleton from "../../components/PageSkeleton";
import Pager from "../../components/Pager";
import SearchField from "../../components/SearchField";
import { enrollmentYear, yearOptions } from "../../utils/years";
import EnrollHeader, { EnrollBreadcrumbs } from "./EnrollHeader";
import { loadLists, placeStudents } from "./enrollment";
import "./EnrollStudents.css";

const PAGE_SIZE = 25;

// Splits the students for one year: who still needs a class, and who has one
const sortStudents = (lists, yearId) => {
  const classNames = new Map(lists.classes.map(({ id, name }) => [id, name]));
  const students = placeStudents(lists, yearId).map((student) => ({
    ...student,
    lastClass: student.lastClass?.name || "",
    className: classNames.get(student.place),
  }));
  return {
    waiting: students.filter((student) => student.place === null),
    placed: students.filter((student) => student.className),
  };
};

const matches = (student, text) =>
  [student.name, student.admission_number].some((value) =>
    value?.toLocaleLowerCase().includes(text),
  );

// choice: "all", "none" for new students, or the name of a class
const wasIn = (student, choice) =>
  choice === "all" || student.lastClass === (choice === "none" ? "" : choice);

function StudentTable({ students, selected, allSelected, someSelected, onToggle, onToggleAll }) {
  const { t } = useTranslation();
  return (
    <div className="ui-table-wrap">
      <table className="ui-table en-table">
        <thead>
          <tr>
            <th scope="col">
              <label className="ui-check">
                <input
                  type="checkbox"
                  checked={allSelected}
                  ref={(box) => {
                    if (box) box.indeterminate = someSelected && !allSelected;
                  }}
                  onChange={(event) => onToggleAll(event.target.checked)}
                />
                {t("common.selectAll")}
              </label>
            </th>
            <th scope="col">{t("profile.admissionNumber")}</th>
            <th scope="col">{t("enroll.lastClass")}</th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <th scope="row">
                <label className="ui-check">
                  <input
                    type="checkbox"
                    checked={selected.has(student.id)}
                    onChange={(event) => onToggle(student.id, event.target.checked)}
                  />
                  <Avatar name={student.name} photo={student.photo} />
                  {student.name}
                </label>
              </th>
              <td>{student.admission_number || "–"}</td>
              <td>{student.lastClass || "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EnrollStudents() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";

  const [lists, setLists] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const [yearId, setYearId] = useState("");
  const [classId, setClassId] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const [query, setQuery] = useState("");
  const [lastClass, setLastClass] = useState("all");
  const [page, setPage] = useState(0);

  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    loadLists()
      .then((loaded) => {
        if (!active) return;
        setLists(loaded);
        setYearId(String(enrollmentYear(loaded.years)?.id ?? ""));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, retryKey]);

  const { waiting, placed } = useMemo(
    () => (lists ? sortStudents(lists, yearId) : { waiting: [], placed: [] }),
    [lists, yearId],
  );

  if (!isAdmin) return <Navigate to="/" replace />;

  if (!lists) {
    return (
      <div className="ui-page">
        <EnrollBreadcrumbs />
        {failed ? (
          <div className="ui-message" role="alert">
            <h2>{t("students.failed")}</h2>
            <button
              type="button"
              className="ui-button"
              onClick={() => {
                setFailed(false);
                setRetryKey((current) => current + 1);
              }}
            >
              {t("common.tryAgain")}
            </button>
          </div>
        ) : (
          <PageSkeleton label={t("students.loading")} cards={[110, 560]} />
        )}
      </div>
    );
  }

  const year = lists.years.find(({ id }) => String(id) === yearId);
  const schoolClass = lists.classes.find(({ id }) => String(id) === classId);
  const text = query.trim().toLocaleLowerCase();

  const found = waiting.filter(
    (student) => matches(student, text) && wasIn(student, lastClass),
  );
  const chosen = waiting.filter((student) => selected.has(student.id));
  // Someone you search for may be missing because they have a class already
  const alreadyPlaced = text ? placed.filter((student) => matches(student, text)) : [];
  const lastClasses = [
    ...new Set(waiting.map((student) => student.lastClass).filter(Boolean)),
  ].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const toggle = (ids, isOn) => {
    setNotice("");
    setSelected((current) => {
      const next = new Set(current);
      ids.forEach((id) => (isOn ? next.add(id) : next.delete(id)));
      return next;
    });
  };

  const showAllStudents = () => {
    setQuery("");
    setLastClass("all");
    setPage(0);
  };

  // Unticks everyone the new choice hides, so that they aren't enrolled unseen
  const changeLastClass = (value) => {
    setLastClass(value);
    setPage(0);
    setSelected(
      new Set(chosen.filter((student) => wasIn(student, value)).map(({ id }) => id)),
    );
  };

  const changeYear = (value) => {
    setYearId(value);
    setSelected(new Set());
    setNotice("");
    setError("");
    showAllStudents();
  };

  const enroll = async () => {
    setBusy(true);
    setNotice("");
    setError("");
    let saved = false;
    try {
      const { data } = await api.post("/enrollments/bulk/", {
        students: chosen.map((student) => student.id),
        school_class: schoolClass.id,
        academic_year: year.id,
      });
      saved = true;
      setSelected(new Set());
      showAllStudents();
      setNotice(
        t("enroll.enrolled", { count: data.enrolled, class: schoolClass.name, year: year.year }),
      );
    } catch (requestError) {
      const detail = requestError.response?.data?.detail;
      setError(typeof detail === "string" ? detail : t("enroll.enrollNotSure"));
    }

    // Fresh lists either way: after an error, someone else may have changed them
    try {
      setLists(await loadLists());
    } catch {
      // Without a new list, the old one would still offer the students just enrolled
      if (saved) setLists(null);
      if (saved) setFailed(true);
    }
    setBusy(false);
    setConfirming(false);
  };

  return (
    <div className="ui-page ui-enter">
      <EnrollBreadcrumbs />
      <EnrollHeader view="/students/enroll/list" year={year} waiting={waiting.length} />

      {notice && (
        <p className="ui-notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="ui-notice is-error" role="alert">
          {error}
        </p>
      )}

      {!year || lists.classes.length === 0 ? (
        <div className="ui-message">
          <h2>{year ? t("printing.noClasses") : t("years.noYear")}</h2>
        </div>
      ) : (
        <div className="ui-stack">
          <section className="ui-card en-place" aria-label={t("enroll.where")}>
            <div className="ui-label">
              <span aria-hidden="true">{t("common.year")}</span>
              <CustomDropdown
                label={t("common.year")}
                options={yearOptions(lists.years)}
                value={yearId}
                onChange={changeYear}
              />
            </div>
            <div className="ui-label">
              <span aria-hidden="true">{t("common.class")}</span>
              <CustomDropdown
                label={t("common.class")}
                placeholder={t("common.chooseClass")}
                options={lists.classes.map(({ id, name }) => ({ value: id, label: name }))}
                value={classId}
                onChange={setClassId}
              />
            </div>
            <button
              type="button"
              className="ui-button is-primary"
              disabled={!schoolClass || chosen.length === 0}
              onClick={() => setConfirming(true)}
            >
              {chosen.length
                ? t("enroll.enrollCount", { count: chosen.length })
                : t("enroll.enroll")}
            </button>
          </section>

          {waiting.length === 0 ? (
            <div className="ui-message">
              <h2>{t("enroll.everyoneHas", { year: year.year })}</h2>
              <Link className="ui-button" to="/students">
                {t("enroll.allStudents")}
              </Link>
            </div>
          ) : (
            <section className="ui-card has-rows" aria-label={t("enroll.withoutClass")}>
              <div className="ui-toolbar en-toolbar">
                <SearchField
                  label={t("common.searchStudents")}
                  placeholder={t("enroll.nameOrNumber")}
                  value={query}
                  onChange={(value) => {
                    setQuery(value);
                    setPage(0);
                  }}
                />
                <CustomDropdown
                  fits
                  label={t("enroll.lastClass")}
                  value={lastClass}
                  onChange={changeLastClass}
                  options={[
                    { value: "all", label: t("enroll.anyLastClass") },
                    ...lastClasses.map((name) => ({ value: name, label: name })),
                    { value: "none", label: t("enroll.newStudents") },
                  ]}
                />
                {chosen.length > 0 && (
                  <span className="en-count">
                    {t("enroll.selected", { count: chosen.length })}
                    <button
                      type="button"
                      className="ui-link"
                      onClick={() => setSelected(new Set())}
                    >
                      {t("common.clear")}
                    </button>
                  </span>
                )}
              </div>

              {found.length === 0 ? (
                <p className="ui-empty" role="status">
                  {alreadyPlaced.length
                    ? t("enroll.alreadyIn", {
                        name: alreadyPlaced[0].name,
                        class: alreadyPlaced[0].className,
                        year: year.year,
                      })
                    : t("students.noneFoundStop")}
                </p>
              ) : (
                <>
                  <StudentTable
                    students={found.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)}
                    selected={selected}
                    allSelected={found.every((student) => selected.has(student.id))}
                    someSelected={found.some((student) => selected.has(student.id))}
                    onToggle={(id, isOn) => toggle([id], isOn)}
                    onToggleAll={(isOn) =>
                      toggle(
                        found.map((student) => student.id),
                        isOn,
                      )
                    }
                  />
                  {found.length > PAGE_SIZE && (
                    <Pager
                      page={page}
                      pageSize={PAGE_SIZE}
                      total={found.length}
                      onChange={setPage}
                    />
                  )}
                </>
              )}
            </section>
          )}
        </div>
      )}

      {confirming && (
        <AlertDialog
          title={t("enroll.askEnroll", { count: chosen.length })}
          text={t(chosen.length === 1 ? "enroll.willJoinOne" : "enroll.willJoinMany", {
            name: chosen[0].name,
            class: schoolClass.name,
            year: year.year,
          })}
          left={{ label: t("common.cancel"), onClick: () => setConfirming(false) }}
          right={{
            label: (
              <Busy on={busy} text={t("enroll.enrolling")}>
                {t("enroll.enroll")}
              </Busy>
            ),
            onClick: enroll,
          }}
          busy={busy}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

export default EnrollStudents;
