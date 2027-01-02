import { useEffect, useMemo, useRef, useState } from "react";
import i18next from "i18next";
import { useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import PageSkeleton from "../../components/PageSkeleton";
import { absentSubjects, examOptionsOf, mark as formatMark } from "./examAnalytics";
import "./ExamAnalytics.css";
import "./ReportCards.css";

// Most phones can't show a PDF inside a page, so they download it instead.
const canPreview = navigator.pdfViewerEnabled !== false;

function Marks({ exam, marks }) {
  const { t } = useTranslation();
  return (
    <section className="ui-card has-rows" aria-label={t("exams.marks")}>
      <table className="ui-table">
        <thead>
          <tr>
            <th scope="col">{t("exams.learningArea")}</th>
            <th scope="col" className="is-number">
              {t("exams.mark")}
            </th>
            <th scope="col" className="is-number">
              {t("exams.level")}
            </th>
            <th scope="col" className="is-number">
              {t("exams.points")}
            </th>
          </tr>
        </thead>
        <tbody>
          {marks.map((mark) => (
            <tr key={mark.subject}>
              <th scope="row">{mark.subject_name}</th>
              <td className="is-number xa-strong">
                {formatMark(mark.percentage)}%
              </td>
              <td className="is-number">{mark.grade ?? "–"}</td>
              <td className="is-number">{mark.points ?? "–"}</td>
            </tr>
          ))}
          {absentSubjects(exam, marks).map((subject) => (
            <tr key={subject.subject}>
              <th scope="row">{subject.subject_name}</th>
              <td className="is-number xa-soft">{t("exams.absent")}</td>
              <td className="is-number">–</td>
              <td className="is-number">–</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Preview({ card, name, onClose }) {
  const { t } = useTranslation();
  const frameRef = useRef(null);

  return (
    <Dialog
      title={t("reportCards.card")}
      subtitle={name}
      size="full"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="ui-button"
            onClick={() => {
              frameRef.current.contentWindow.focus();
              frameRef.current.contentWindow.print();
            }}
          >
            {t("common.print")}
          </button>
          <a
            className="ui-button is-primary"
            href={card.url}
            download={card.fileName}
          >
            {t("common.download")}
          </a>
        </>
      }
    >
      <iframe
        ref={frameRef}
        className="rc-frame"
        src={`${card.url}#toolbar=0&view=FitH`}
        title={card.fileName}
      />
    </Dialog>
  );
}

function ReportCards() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const isStudent = user?.role === "STUDENT";
  const [examinations, setExaminations] = useState(null);
  const [examinationId, setExaminationId] = useState("");
  const [result, setResult] = useState(null);
  const [studentChoice, setStudentChoice] = useState("");
  const [card, setCard] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get("/examinations/")
      .then((response) => {
        const released = response.data.filter((exam) => exam.released_at);
        setExaminations(released);
        setExaminationId(String(released[0]?.id ?? ""));
      })
      .catch((requestError) => {
        setError(
          requestError.response?.data?.detail || i18next.t("exams.loadFailed")
        );
      });
  }, []);

  useEffect(() => {
    if (!examinationId) return;
    let active = true;
    api
      .get("/examination-results/", {
        params: { examination: examinationId },
      })
      .then((response) => {
        if (active) setResult(response.data);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail ||
              i18next.t("reportCards.loadFailed")
          );
        }
      });
    return () => {
      active = false;
    };
  }, [examinationId]);

  // While another exam loads, the last one stays on screen, dimmed.
  const isCurrent = String(result?.examination.id) === examinationId;
  const students = useMemo(() => {
    const names = new Map(
      result?.marks.map((mark) => [String(mark.student_id), mark.student_name])
    );
    return [...names]
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [result]);
  const student =
    students.find((item) => item.value === studentChoice) ?? students[0];
  const marks =
    result?.marks.filter(
      (mark) => String(mark.student_id) === student?.value
    ) ?? [];

  const name = isStudent ? user.full_name : student?.label;
  const className = result?.examination.class_name ?? (isStudent ? user.school_class : "");

  const openReportCard = async () => {
    setBusy(true);
    setError("");
    try {
      const { createReportCard } = await import("./reportCardPdf");
      const { pdf, fileName } = await createReportCard({ name, result, marks });
      if (canPreview) {
        setCard({ url: URL.createObjectURL(pdf.output("blob")), fileName });
      } else {
        pdf.save(fileName);
      }
    } catch (pdfError) {
      console.error(pdfError);
      setError(t("reportCards.createFailed"));
    } finally {
      setBusy(false);
    }
  };

  const closeReportCard = () => {
    URL.revokeObjectURL(card.url);
    setCard(null);
  };

  let content = null;
  if (result && (isCurrent || !error)) {
    content = (
      <div
        className={isCurrent ? "ui-enter" : "is-stale"}
        aria-busy={!isCurrent}
      >
        {marks.length ? (
          <Marks exam={result.examination} marks={marks} />
        ) : (
          <section className="ui-message">
            <h2>{t("exams.noMarks")}</h2>
          </section>
        )}
      </div>
    );
  } else if (examinations?.length === 0) {
    content = (
      <section className="ui-message">
        <h2>{t("reportCards.none")}</h2>
      </section>
    );
  } else if (!error) {
    content = (
      <PageSkeleton
        label={t("reportCards.loading")}
        hasTitle={false}
        cards={[520]}
      />
    );
  }

  return (
    <div className="ui-page xa-page">
      <header className="ui-header">
        <div>
          <h1 className="ui-title">{t("reportCards.title")}</h1>
          <p className="ui-sub">
            {[name, className].filter(Boolean).join(", ")}
          </p>
        </div>
        {examinations?.length > 0 && (
          <div className="ui-actions">
            <CustomDropdown
              className="xa-picker"
              label={t("exams.exam")}
              value={examinationId}
              search={t("exams.searchExams")}
              options={examOptionsOf(examinations)}
              onChange={(value) => {
                setExaminationId(value);
                setError("");
              }}
            />
            {!isStudent && (
              <CustomDropdown
                className="xa-picker rc-student"
                label={t("common.student")}
                placeholder={t("reportCards.noStudents")}
                value={student?.value ?? ""}
                options={students}
                onChange={setStudentChoice}
              />
            )}
            <button
              type="button"
              className="ui-button is-primary"
              onClick={openReportCard}
              disabled={!isCurrent || !marks.length || busy}
            >
              {t(canPreview ? "reportCards.preview" : "reportCards.download")}
            </button>
          </div>
        )}
      </header>

      {error && (
        <p className="ui-notice is-error" role="alert">
          {error}
        </p>
      )}
      {content}
      {card && <Preview card={card} name={name} onClose={closeReportCard} />}
    </div>
  );
}

export default ReportCards;
