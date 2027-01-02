import { useEffect, useState } from "react";
import { Navigate, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import PageSkeleton from "../../components/PageSkeleton";
import { startingYears } from "../../utils/years";
import AccountAdded from "./AccountAdded";
import AddStudentForm from "./AddStudentForm";
import "./AddStudent.css";

function AddStudent() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const isAdmin = user?.role === "ADMIN";
  const [options, setOptions] = useState(null);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [created, setCreated] = useState(null);
  // Kept for the next student, since a class is often added in one go
  const [chosen, setChosen] = useState({ classId: "", yearId: "" });

  useEffect(() => {
    if (!isAdmin) return undefined;
    let active = true;
    Promise.all([api.get("/school-classes/"), api.get("/academic-years/")])
      .then(([classes, years]) => {
        if (!active) return;
        const starting = years.data.length ? startingYears(years.data) : [];
        setOptions({ classes: classes.data, years: starting });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [isAdmin, retryKey]);

  if (!isAdmin) return <Navigate to="/" replace />;

  // Every student goes into a class for a year, so both have to exist first
  const canAdd = options?.years.length > 0 && options.classes.length > 0;
  const showsForm = canAdd && !created && !failed;
  let content = (
    <PageSkeleton label={t("students.loadingForm")} cards={[[560, 300]]} hasTitle={false} />
  );
  if (failed) {
    content = (
      <div className="ui-message" role="alert">
        <h2>{t("students.formFailed")}</h2>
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
    );
  } else if (created) {
    content = (
      <AccountAdded
        person={created}
        line={
          created.class_name
            ? `${created.class_name}, ${created.academic_year}`
            : t("students.notInClass")
        }
        profile={`/students/${created.id}`}
        addLabel={t("students.addAnother")}
        note={options.years.find(({ value }) => value === chosen.yearId)?.note}
        onAddAnother={() => setCreated(null)}
      />
    );
  } else if (showsForm) {
    content = (
      <AddStudentForm
        classes={options.classes}
        years={options.years}
        classId={chosen.classId}
        yearId={chosen.yearId || options.years[0].value}
        onCreated={(student, choices) => {
          setChosen(choices);
          setCreated(student);
          window.scrollTo(0, 0);
        }}
      />
    );
  } else if (options) {
    content = (
      <div className="ui-message">
        <h2>{options.years.length ? t("printing.noClasses") : t("years.noYear")}</h2>
      </div>
    );
  }

  return (
    <div className="ui-page ui-enter">
      {/* The form has this title in its own bar, beside its buttons */}
      {!showsForm && (
        <header className="ui-header">
          <h1 className="ui-title">{t("nav.newStudent")}</h1>
        </header>
      )}
      {content}
    </div>
  );
}

export default AddStudent;
