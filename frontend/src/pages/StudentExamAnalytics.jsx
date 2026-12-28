import { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Download, Minus } from "lucide-react";
import CustomDropdown from "../components/CustomDropdown";
import "./StudentExamAnalytics.css";
import LineChart from "./LineChart";

const numericValue = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const hasValue = (value) =>
  value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));

const average = (values) =>
  values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : null;

const formatPercent = (value) =>
  hasValue(value) ? `${numericValue(value).toFixed(1)}` : "—";

const formatNumber = (value) => String(Number(numericValue(value).toFixed(1)));

const MINUS = "\u2212";
const signed = (value) =>
  `${value < 0 ? MINUS : "+"}${Math.abs(value).toFixed(1)}`;

// CBC performance levels. Points per learning area run 1 to MAX_POINTS.
// Change MAX_POINTS to 8 if the school reports on the eight-level scale.
const MAX_POINTS = 4;
// Where each level begins. The chart shades one band per level.


const levelCode = (grade) => String(grade || "").trim().toUpperCase().slice(0, 2);
const levelFromMeanPoints = (value) => {
  if (value === null) return "";
  const ratio = value / MAX_POINTS;
  if (ratio >= 0.875) return "EE";
  if (ratio >= 0.625) return "ME";
  if (ratio >= 0.375) return "AE";
  return "BE";
};

const EMPTY_MARKS = [];
const EMPTY_HISTORY = [];
const EMPTY_SUBJECTS = [];

const clip = (text, max) =>
  text && text.length > max ? `${text.slice(0, max - 1)}…` : text || "";

function Change({ value }) {
  if (value === null) return <span className="sea-change is-none">—</span>;
  if (Math.abs(value) < 0.05) {
    return (
      <span className="sea-change is-none">
        <Minus size={16} aria-hidden="true" />0.0
      </span>
    );
  }
  const up = value > 0;
  return (
    <span className={`sea-change ${up ? "is-up" : "is-down"}`}>
      {up ? (
        <ArrowUpRight size={16} aria-hidden="true" />
      ) : (
        <ArrowDownRight size={16} aria-hidden="true" />
      )}
      {signed(value)}
    </span>
  );
}

function StudentExamLoadingSkeleton() {
  return (
    <div
      className="sea-skeleton"
      role="status"
      aria-label="Loading examination results"
    >
      <div className="sea-skeleton-content" aria-hidden="true">
        <div className="sea-skeleton-stats">
          {Array.from({ length: 4 }, (_, index) => (
            <div className="sea-card sea-skeleton-stat" key={index}>
              <span className="sea-skeleton-block is-label" />
              <span className="sea-skeleton-block is-value" />
            </div>
          ))}
        </div>

        <section className="sea-card sea-skeleton-table">
          <span className="sea-skeleton-block is-section-title" />
          <div className="sea-skeleton-table-rows">
            {Array.from({ length: 5 }, (_, index) => (
              <div className="sea-skeleton-table-row" key={index}>
                <span className="sea-skeleton-block is-subject" />
                <span className="sea-skeleton-block is-cell" />
                <span className="sea-skeleton-block is-level" />
                <span className="sea-skeleton-block is-cell" />
                <span className="sea-skeleton-block is-change" />
              </div>
            ))}
          </div>
        </section>

        <div className="sea-skeleton-charts">
          {Array.from({ length: 2 }, (_, index) => (
            <section className="sea-card sea-skeleton-chart" key={index}>
              <div className="sea-skeleton-chart-header">
                <span className="sea-skeleton-block is-chart-title" />
                <span className="sea-skeleton-block is-legend" />
              </div>
              <svg
                className="sea-skeleton-plot"
                viewBox="0 0 540 260"
                preserveAspectRatio="none"
              >
                <line x1="20" y1="30" x2="520" y2="30" />
                <line x1="20" y1="90" x2="520" y2="90" />
                <line x1="20" y1="150" x2="520" y2="150" />
                <line x1="20" y1="210" x2="520" y2="210" />
                <path d="M28 178 C80 164 112 112 164 128 S246 178 292 130 S375 74 420 96 S480 74 512 48" />
                <circle cx="28" cy="178" r="6" />
                <circle cx="164" cy="128" r="6" />
                <circle cx="292" cy="130" r="6" />
                <circle cx="420" cy="96" r="6" />
                <circle cx="512" cy="48" r="6" />
              </svg>
              <div className="sea-skeleton-chart-labels">
                {Array.from({ length: 5 }, (_, labelIndex) => (
                  <span className="sea-skeleton-block" key={labelIndex} />
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="sea-card sea-skeleton-comment">
          <span className="sea-skeleton-block is-comment-label" />
          <span className="sea-skeleton-block is-comment-text" />
        </div>
      </div>
    </div>
  );
}

function StudentExamAnalytics({
  examinations,
  selectedExam,
  selectedId,
  result,
  loading,
  onExamChange,
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const marks = result?.marks || EMPTY_MARKS;
  const history = result?.student_analytics?.history || EMPTY_HISTORY;

  const currentIndex = history.findIndex(
    (item) => String(item.id) === String(selectedExam?.id)
  );
  const previousHistory = currentIndex > 0 ? history[currentIndex - 1] : undefined;
  const previousSubjectHistory = previousHistory?.subjects || EMPTY_SUBJECTS;

  const previousScoreBySubject = useMemo(
    () =>
      new Map(
        previousSubjectHistory.map((subject) => [
          String(subject.subject),
          subject.student_percentage,
        ])
      ),
    [previousSubjectHistory]
  );

  // The chart ends at the selected exam and looks back up to four exams.
  const recentExams = useMemo(
    () =>
      currentIndex >= 0
        ? history.slice(Math.max(0, currentIndex - 4), currentIndex + 1)
        : history.slice(-5),
    [history, currentIndex]
  );

  const percentages = marks.map((mark) => numericValue(mark.percentage));
  const points = marks.map((mark) => numericValue(mark.points));
  const meanScore = average(percentages);
  const meanPoints = average(points);
  const totalPoints = points.reduce((total, value) => total + value, 0);
  const overallLevel =
    levelCode(result?.overall_grade) || levelFromMeanPoints(meanPoints);

  const examOptions = examinations.map((exam) => ({
    value: String(exam.id),
    label: `${exam.title} · ${exam.term_label}`,
  }));
  const studentName = marks[0]?.student_name || "Student";
  const firstName = studentName.trim().split(/\s+/)[0] || "Student";
  const initials =
    studentName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "S";
  const admissionNumber =
    result?.student?.admission_number || marks[0]?.admission_number || "";

  // Data for the "Performance over time" chart.
  const timeChart = useMemo(() => {
    if (!recentExams.length) return null;
    return {
      you: recentExams.map((item) => numericValue(item.student_average_percentage)),
      cls: recentExams.map((item) => numericValue(item.class_average_percentage)),
      labels: recentExams.map((item) => [
        clip(item.term_label, 16),
        clip(item.title, 16),
      ]),
      titles: recentExams.map((item) => `${item.title} · ${item.term_label}`),
    };
  }, [recentExams]);

  // Data for the "Subject performance" chart. The class average for each
  // subject comes from this exam's history entry. If your API names that field
  // differently, change classScoreOf below. Without it the chart shows only
  // the student's line.
  const classScoreOf = (subject) =>
    subject?.class_percentage ?? subject?.class_average_percentage;
  const currentSubjects =
    (currentIndex >= 0 ? history[currentIndex]?.subjects : null) || EMPTY_SUBJECTS;
  const subjectChart = useMemo(() => {
    if (!marks.length) return null;
    const classBySubject = new Map(
      currentSubjects.map((subject) => [String(subject.subject), classScoreOf(subject)])
    );
    const you = marks.map((mark) => numericValue(mark.percentage));
    const hasClass = marks.every((mark) =>
      hasValue(classBySubject.get(String(mark.subject)))
    );
    const cls = hasClass
      ? marks.map((mark) => numericValue(classBySubject.get(String(mark.subject))))
      : null;
    return {
      you,
      cls,
      labels: marks.map((mark) => {
        const [first, ...rest] = String(mark.subject_name).split(" ");
        return [first, rest.join(" ")];
      }),
      titles: marks.map((mark) => mark.subject_name),
    };
  }, [marks, currentSubjects]);

  const downloadReportCard = async () => {
    if (!marks.length) return;
    setDownloading(true);
    setDownloadError("");
    try {
      const { jsPDF } = await import("jspdf");
      const { default: autoTable } = await import("jspdf-autotable");
      const document = new jsPDF();

      document.setFont("helvetica", "bold");
      document.setFontSize(18);
      document.text("Roxana School", 105, 22, { align: "center" });
      document.setFontSize(14);
      document.text("Examination Report Card", 105, 31, { align: "center" });
      document.setFont("helvetica", "normal");
      document.setFontSize(10);
      document.text(`Student: ${studentName}`, 16, 45);
      document.text(`Class: ${selectedExam.class_name}`, 16, 52);
      document.text(`Examination: ${selectedExam.title}`, 16, 59);
      document.text(`Term: ${selectedExam.term_label}`, 16, 66);

      autoTable(document, {
        startY: 76,
        head: [["Subject", "Mark", "Percentage", "Grade", "Points"]],
        body: marks.map((mark) => [
          mark.subject_name,
          `${mark.score} / ${mark.max_score}`,
          `${mark.percentage}%`,
          mark.grade || "—",
          mark.points ?? "—",
        ]),
        theme: "grid",
        headStyles: { fillColor: [30, 45, 77] },
        styles: { fontSize: 10, cellPadding: 3 },
      });

      const finalY = document.lastAutoTable?.finalY || 80;
      document.setFont("helvetica", "bold");
      document.text(
        `Average: ${meanScore === null ? "—" : `${meanScore.toFixed(2)}%`}`,
        16,
        finalY + 12
      );
      document.setFont("helvetica", "normal");
      document.setFontSize(8);
      document.text(
        "This report card contains no class or subject rankings.",
        16,
        finalY + 22
      );

      const safeName = studentName.trim().replace(/[^a-z0-9]+/gi, "-");
      document.save(`${safeName || "student"}-report-card.pdf`);
    } catch (error) {
      console.error(error);
      setDownloadError("Couldn't download the report card. Please try again.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section className="sea-dashboard" aria-labelledby="sea-title">
      <header className="sea-header">
        <div className="sea-learner">
          <div className="sea-avatar" aria-hidden="true">
            {initials}
          </div>
          <div className="sea-heading">
            <h1 id="sea-title">{marks.length ? studentName : "Student analytics"}</h1>
            <p>
              {selectedExam
                ? [selectedExam.class_name, admissionNumber && `Admission number ${admissionNumber}`]
                    .filter(Boolean)
                    .join(" · ")
                : "Review your released examination results."}
            </p>
          </div>
        </div>
        <div className="sea-actions">
          <div className="sea-exam-picker">
            <span>Examination</span>
            <CustomDropdown
              className="sea-dropdown"
              label="Choose examination"
              value={selectedId}
              options={examOptions}
              onChange={onExamChange}
              placeholder="Choose an examination"
            />
          </div>
          <button
            type="button"
            className="sea-download-button"
            onClick={downloadReportCard}
            disabled={!marks.length || downloading}
          >
            <Download size={18} aria-hidden="true" />
            {downloading ? "Preparing…" : "Report card"}
          </button>
        </div>
      </header>

      {downloadError && (
        <p className="sea-download-error" role="alert">
          {downloadError}
        </p>
      )}

      {loading ? (
        <StudentExamLoadingSkeleton />
      ) : !marks.length ? (
        <section className="sea-empty">
          <h2>No marks are available</h2>
          <p>Your released learning area results will appear here.</p>
        </section>
      ) : (
        <>
          <dl className="sea-summary" aria-label="Exam summary">
            <div className="sea-stat">
              <dt>Overall level</dt>
              <dd className="sea-stat-value">{overallLevel || "—"}</dd>
              
            </div>
            <div className="sea-stat">
              <dt>Mean score</dt>
              <dd className="sea-stat-value">{formatPercent(meanScore)}</dd>
              
            </div>
            <div className="sea-stat">
              <dt>Total points</dt>
              <dd className="sea-stat-value">
                {formatNumber(totalPoints)}
                <span> / {marks.length * MAX_POINTS}</span>
              </dd>
            </div>
            <div className="sea-stat">
              <dt>Mean points</dt>
              <dd className="sea-stat-value">
                {meanPoints === null ? "—" : meanPoints.toFixed(1)}
                <span> / {MAX_POINTS}</span>
              </dd>
            </div>
          </dl>

          <section className="sea-section sea-card" aria-labelledby="sea-areas-title">
            <h2 id="sea-areas-title">Learning areas</h2>
            <div className="sea-scroll">
              <table className="sea-table">
                <colgroup>
                  <col />
                  <col />
                  <col />
                  <col />
                  <col />
                </colgroup>
                <thead>
                  <tr>
                    <th scope="col">Learning area</th>
                    <th scope="col">Score</th>
                    <th scope="col" className="level">Level</th>
                    <th scope="col">Points</th>
                    <th scope="col">Dev</th>
                  </tr>
                </thead>
                <tbody>
                  {marks.map((mark) => {
                    const rawPrevious = previousScoreBySubject.get(String(mark.subject));
                    const change = hasValue(rawPrevious)
                      ? numericValue(mark.percentage) - numericValue(rawPrevious)
                      : null;
                    return (
                      <tr key={mark.subject}>
                        <th scope="row">{mark.subject_name}</th>
                        <td className="num strong">{formatPercent(mark.percentage)}</td>
                        <td className="level">
                          <b>{mark.grade || "—"}</b>
                        </td>
                        <td className="num">{hasValue(mark.points) ? formatNumber(mark.points) : "—"}</td>
                        <td className="num">
                          <Change value={change} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <div className="sea-charts">
            {timeChart ? (
              <LineChart
                id="time"
                endLabels
                title="Performance over time"
                youName={firstName}
                you={timeChart.you}
                compare={timeChart.cls}
                labels={timeChart.labels}
                titles={timeChart.titles}
                ariaLabel={`Mean score across ${recentExams.length} recent examinations. Latest: ${firstName} ${formatPercent(
                  timeChart.you[timeChart.you.length - 1]
                )}, class average ${formatPercent(timeChart.cls[timeChart.cls.length - 1])}.`}
              />
            ) : (
              <section className="sea-card sea-chart-card">
                <h2>Performance over time</h2>
                <p className="sea-chart-empty">
                  Your exam history will appear here as more results are released.
                </p>
              </section>
            )}
            {subjectChart && (
              <LineChart
                id="subjects"
                title="Subject performance"
                youName={firstName}
                you={subjectChart.you}
                compare={subjectChart.cls}
                labels={subjectChart.labels}
                titles={subjectChart.titles}
                ariaLabel={`Score in each of ${marks.length} learning areas for this examination.`}
              />
            )}
          </div>

          <p className="sea-teacher-comment">
            <b>Class teacher’s comment:</b> No comment has been added for this exam yet.
          </p>
        </>
      )}
    </section>
  );
}

export default StudentExamAnalytics;