import { useEffect, useMemo, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import api from "../api/axios";
import CustomDropdown from "../components/CustomDropdown";
import { absentSubjects, examName, mark as formatMark } from "../utils/examAnalytics";
import "./ExamAnalytics.css";
import "./ReportCards.css";

// Most phones can't show a PDF inside a page, so they download it instead.
const canPreview = navigator.pdfViewerEnabled !== false;

function Marks({ exam, marks }) {
  return (
    <table className="xa-table rc-table">
      <thead>
        <tr>
          <th scope="col" className="xa-left">Learning area</th>
          <th scope="col">Mark</th>
          <th scope="col">Level</th>
          <th scope="col">Points</th>
        </tr>
      </thead>
      <tbody>
        {marks.map((mark) => (
          <tr key={mark.subject}>
            <th scope="row" className="xa-left">{mark.subject_name}</th>
            <td className="xa-strong">{formatMark(mark.percentage)}%</td>
            <td>{mark.grade ?? "–"}</td>
            <td>{mark.points ?? "–"}</td>
          </tr>
        ))}
        {absentSubjects(exam, marks).map((subject) => (
          <tr key={subject.subject}>
            <th scope="row" className="xa-left">{subject.subject_name}</th>
            <td className="xa-soft">Absent</td>
            <td>–</td>
            <td>–</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Preview({ card, onClose }) {
  const dialogRef = useRef(null);
  const frameRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog ref={dialogRef} className="rc-dialog" aria-label="Report card" onCancel={onClose}>
      <header>
        <button type="button" className="xa-button" onClick={onClose}>
          Close
        </button>
        <div className="xa-actions">
          <button
            type="button"
            className="xa-button"
            onClick={() => {
              frameRef.current.contentWindow.focus();
              frameRef.current.contentWindow.print();
            }}
          >
            Print
          </button>
          <a className="xa-button is-main" href={card.url} download={card.fileName}>
            Download
          </a>
        </div>
      </header>
      <iframe ref={frameRef} src={`${card.url}#toolbar=0&view=FitH`} title={card.fileName} />
    </dialog>
  );
}

function ReportCards() {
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
          requestError.response?.data?.detail || "Couldn't load examinations."
        );
      });
  }, []);

  useEffect(() => {
    if (!examinationId) return;
    let active = true;
    api
      .get("/examination-results/", { params: { examination: examinationId } })
      .then((response) => {
        if (active) setResult(response.data);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail || "Couldn't load this report card."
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
    result?.marks.filter((mark) => String(mark.student_id) === student?.value) ?? [];

  const name = isStudent ? user.full_name : student?.label;
  const className = result?.examination.class_name ?? user?.school_class;

  const openReportCard = async () => {
    setBusy(true);
    setError("");
    try {
      const { createReportCard } = await import("../utils/reportCardPdf");
      const { pdf, fileName } = await createReportCard({ name, result, marks });
      if (canPreview) {
        setCard({ url: URL.createObjectURL(pdf.output("blob")), fileName });
      } else {
        pdf.save(fileName);
      }
    } catch (pdfError) {
      console.error(pdfError);
      setError("Couldn't create the report card. Please try again.");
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
      <div className={isCurrent ? undefined : "is-stale"} aria-busy={!isCurrent}>
        {marks.length ? (
          <Marks exam={result.examination} marks={marks} />
        ) : (
          <section className="xa-empty">
            <h2>No marks yet</h2>
          </section>
        )}
      </div>
    );
  } else if (examinations?.length === 0) {
    content = (
      <section className="xa-empty">
        <h2>No report cards yet</h2>
      </section>
    );
  } else if (!error) {
    content = (
      <div className="xa-skeleton" role="status" aria-label="Loading report card">
        <div />
        <div />
      </div>
    );
  }

  return (
    <div className="xa-page">
      <header className="xa-header rc-header">
        <div>
          <h1>Report cards</h1>
          <p>{[name, className].filter(Boolean).join(", ")}</p>
        </div>
        {examinations?.length > 0 && (
          <div className="xa-actions">
            <CustomDropdown
              className="xa-picker rc-exam"
              label="Exam"
              value={examinationId}
              options={examinations.map((exam) => ({
                value: String(exam.id),
                label: [
                  examName(exam.title, exam.term_label),
                  !isStudent && exam.class_name,
                ]
                  .filter(Boolean)
                  .join(", "),
              }))}
              onChange={(value) => {
                setExaminationId(value);
                setError("");
              }}
            />
            {!isStudent && (
              <CustomDropdown
                className="xa-picker rc-student"
                label="Student"
                placeholder="No students"
                value={student?.value ?? ""}
                options={students}
                onChange={setStudentChoice}
              />
            )}
            <button
              type="button"
              className="xa-button is-main"
              onClick={openReportCard}
              disabled={!isCurrent || !marks.length || busy}
            >
              {canPreview ? "Preview report card" : "Download report card"}
            </button>
          </div>
        )}
      </header>

      {error && <p className="xa-alert" role="alert">{error}</p>}
      {content}
      {card && <Preview card={card} onClose={closeReportCard} />}
    </div>
  );
}

export default ReportCards;
