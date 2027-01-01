import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import api from "../../api/axios";
import AlertDialog from "../../components/AlertDialog";
import Avatar from "../../components/Avatar";
import CustomDropdown from "../../components/CustomDropdown";
import Dialog from "../../components/Dialog";
import SearchField from "../../components/SearchField";
import Segments from "../../components/Segments";
import useLeaveQuestion from "../../components/useLeaveQuestion";
import { retryPause } from "../../utils/retry";
import useAutosave from "../../utils/useAutosave";
import {
  BackToList,
  EmptyPane,
  PaneProblem,
  PaneTitle,
  PanesSkeleton,
  SaveState,
} from "./ExamPanes";
import ReportCardPaper from "./ReportCardPaper";
import { examName, levelGroup, mark, oneDecimal } from "./examAnalytics";
import useMovingRows from "./useMovingRows";
import useOpenItem from "./useOpenItem";
import usePrintCards from "./usePrintCards";
import "./ClassReportCards.css";

const PAGE = "/examinations/report-cards";

const hasComment = ({ comment }) => Boolean(comment.trim());
const orDash = (value, unit = "") => (value === null ? "–" : `${value}${unit}`);

// changes: a Map from "3/students/12" to the comment
const sendComments = async (changes) => {
  for (const [card, text] of changes) {
    await api.put(`/report-cards/${card}/comment/`, { text });
  }
};

function Level({ level }) {
  return level ? <span className={`is-${levelGroup(level)}`}>{level}</span> : "–";
}

function StudentRow({ student, isOpen, rowRef, onOpen }) {
  return (
    <button
      ref={rowRef}
      type="button"
      className="an-row cr-row"
      aria-current={isOpen || undefined}
      onClick={onOpen}
    >
      <Avatar name={student.name} photo={student.photo} />
      <span>
        <span className="an-title">
          <span>{student.name}</span>
        </span>
        <span className="an-line">
          Mean {oneDecimal(student.mean)}
          {student.level && `, ${student.level}`}
        </span>
      </span>
    </button>
  );
}

function Card({ exam, student, takesFocus, autosave, onComment }) {
  const commentId = useId();
  return (
    <>
      <div className="xp-pad cr-person">
        <Avatar name={student.name} photo={student.photo} size="medium" />
        <div>
          <PaneTitle takesFocus={takesFocus}>{student.name}</PaneTitle>
          <p className="ui-soft">{exam.class_name}</p>
        </div>
      </div>
      <dl className="cr-totals">
        {[
          ["Mean marks", oneDecimal(student.mean)],
          ["Level", orDash(student.level)],
          ["Total points", orDash(student.points)],
          ["Attendance", orDash(student.attendance, "%")],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <table className="cr-marks">
        <thead>
          <tr>
            <th scope="col">Learning area</th>
            <th scope="col">Last exam</th>
            <th scope="col">Mark</th>
            <th scope="col">Level</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {student.subjects.map((subject) => (
            <tr key={subject.subject}>
              <th scope="row">{subject.name}</th>
              <td className="ui-soft">
                {subject.last === null ? "–" : `${mark(subject.last)}%`}
              </td>
              <td className={subject.mark === null ? "ui-soft" : "cr-mark"}>
                {subject.mark === null ? "Absent" : `${mark(subject.mark)}%`}
              </td>
              <td className="cr-level">
                <Level level={subject.level} />
              </td>
              <td>{orDash(subject.points)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <section className="cr-comment">
        <div>
          <h3 id={commentId}>Your comment</h3>
          <SaveState autosave={autosave} />
        </div>
        <textarea
          aria-labelledby={commentId}
          maxLength={300}
          placeholder={`Write a comment for ${student.name.split(" ")[0]}`}
          value={student.comment}
          onChange={(event) => onComment(event.target.value)}
          onBlur={autosave.flush}
        />
      </section>
    </>
  );
}

function Preview({ exam, student, onPrint, onClose }) {
  return (
    <Dialog bare size="sheet" className="cr-preview" title={student.name} onClose={onClose}>
      <header className="sheet-head">
        <button type="button" className="ui-link" onClick={onClose}>
          Close
        </button>
        <h2>{student.name}</h2>
        <button type="button" className="ui-link" onClick={onPrint}>
          Print
        </button>
      </header>
      <div className="cr-desk" tabIndex={0} role="region" aria-label="Report card">
        <ReportCardPaper exam={exam} student={student} />
      </div>
    </Dialog>
  );
}

// For the class teacher: each student's card, with a comment that saves itself
function ClassReportCards() {
  const { openId, open, swap, close, isNarrow } = useOpenItem("student");
  const [exams, setExams] = useState(null); // the released ones
  const [examId, setExamId] = useState("");
  const [cards, setCards] = useState({}); // by the id of the exam
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [search, setSearch] = useState("");
  const [only, setOnly] = useState("all"); // or "left", those without a comment
  // Stays in "No comment" while you write
  const [written, setWritten] = useState(null);
  const [step, setStep] = useState(""); // which way the next card comes in
  const [previewing, setPreviewing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [pages, print] = usePrintCards();
  const autosave = useAutosave(sendComments);
  const { save, clear } = autosave;
  const listRef = useRef(null);

  useEffect(() => {
    if (exams && (!examId || cards[examId])) return undefined;
    let active = true;
    const load = exams
      ? api.get(`/report-cards/${examId}/`)
      : api.get("/examinations/", { params: { report_cards: true } });
    Promise.all([load, retryPause(tries)])
      .then(([{ data }]) => {
        if (!active) return;
        if (exams) {
          setCards((current) => ({ ...current, [examId]: data }));
        } else {
          const released = data.filter((exam) => exam.released_at);
          setExams(released);
          setExamId(String(released[0]?.id ?? ""));
        }
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [exams, examId, cards, tries]);

  const exam = cards[examId];
  const students = exam?.students ?? [];
  const wanted = students.find(({ enrollment }) => String(enrollment) === openId);
  const student = wanted ?? (isNarrow ? undefined : students[0]);
  const studentId = student?.enrollment;

  const query = search.trim().toLowerCase();
  const shown = students.filter(
    (one) =>
      one.name.toLowerCase().includes(query) &&
      (only === "all" ||
        !hasComment(one) ||
        (one.enrollment === studentId && written === studentId)),
  );
  const left = students.filter((one) => !hasComment(one)).length;
  const at = shown.indexOf(student);

  const { rowRef, rememberRows } = useMovingRows(`${only} ${studentId}`);

  // The arrows can go past the end of what the list shows
  useLayoutEffect(() => {
    listRef.current
      ?.querySelector("[aria-current]")
      ?.scrollIntoView({ block: "nearest" });
  }, [studentId]);

  const [question] = useLeaveQuestion(
    autosave.isUnsaved,
    (to) => to.pathname === PAGE,
  );

  const leaveStudent = (way = "") => {
    if (only === "left") rememberRows();
    setStep(way);
    setWritten(null);
    clear();
  };

  const go = (index, way) => {
    leaveStudent(way);
    swap(shown[index].enrollment);
  };

  const write = (comment) => {
    setWritten(studentId);
    setCards((current) => ({
      ...current,
      [examId]: {
        ...exam,
        students: students.map((one) => (one === student ? { ...one, comment } : one)),
      },
    }));
    save(`${examId}/students/${studentId}`, comment.trim());
  };

  const showOnly = (value) => {
    rememberRows();
    setOnly(value);
    setWritten(null);
    // Opens one that still needs a comment
    const first = students.find((one) => !hasComment(one));
    if (value === "left" && !isNarrow && first && hasComment(student)) {
      setStep("");
      clear();
      swap(first.enrollment);
    }
  };

  const printAll = () => {
    setAsking(false);
    print({
      exam,
      students,
      title: `Report cards, ${exam.class_name}, ${examName(exam.title, exam.term_label)}`,
    });
  };

  if (failed) {
    return (
      <div className="ui-panes an-page xp-page">
        <PaneProblem
          title="Report cards didn’t load"
          onRetry={() => {
            setFailed(false);
            setTries(tries + 1);
          }}
        />
      </div>
    );
  }
  if (!exams || (examId && !exam && !Object.keys(cards).length)) {
    return (
      <PanesSkeleton
        label="Loading report cards"
        showsList={!isNarrow || !openId}
        showsPane={!isNarrow || Boolean(openId)}
      />
    );
  }

  const hasOneClass = new Set(exams.map(({ class_name: name }) => name)).size < 2;
  const isEmpty = exams.length === 0;

  return (
    <div className="ui-panes an-page xp-page is-loaded">
      {(!isNarrow || !student) && (
        <section className="an-list is-office" aria-label="Students">
          <header className="an-head">
            <h1>Report cards</h1>
            {students.length > 0 && (
              <button
                type="button"
                className="ui-link cr-print-all"
                onClick={() => (left ? setAsking(true) : printAll())}
              >
                Print all
              </button>
            )}
          </header>
          {!isEmpty && (
            <div className="xp-picker">
              <CustomDropdown
                isSmall
                label="Exam"
                value={examId}
                options={exams.map((one) => ({
                  value: String(one.id),
                  label:
                    examName(one.title, one.term_label) +
                    (hasOneClass ? "" : `, ${one.class_name}`),
                }))}
                onChange={(value) => {
                  leaveStudent();
                  setExamId(value);
                }}
              />
            </div>
          )}
          {students.length > 0 && (
            <div className="an-scroll" ref={listRef}>
              <SearchField
                className="an-search"
                label="Search students"
                placeholder={`Search ${exam.class_name}`}
                value={search}
                onChange={setSearch}
              />
              <Segments
                className="cr-only"
                label="Students to show"
                value={only}
                onChange={showOnly}
                options={[
                  { value: "all", label: `All ${students.length}` },
                  { value: "left", label: `No comment ${left}` },
                ]}
              />
              {shown.map((one) => (
                <StudentRow
                  key={one.enrollment}
                  student={one}
                  isOpen={one === student}
                  rowRef={rowRef(one.enrollment)}
                  onOpen={() => {
                    leaveStudent();
                    open(one.enrollment);
                  }}
                />
              ))}
              <div role="status">
                {!shown.length && (
                  <p className="an-no-results">
                    {query ? "No results" : "Every student has a comment"}
                  </p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {student ? (
        <article className="an-reader">
          <header className="an-head">
            {isNarrow && <BackToList onBack={close} />}
            <button
              type="button"
              className="ui-icon-button"
              aria-label="Previous student"
              title="Previous student"
              disabled={at === 0 || !shown.length}
              onClick={() => go(Math.max(at - 1, 0), "is-back")}
            >
              <ChevronLeft size={22} strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ui-icon-button"
              aria-label="Next student"
              title="Next student"
              disabled={at === shown.length - 1 || !shown.length}
              onClick={() => go(at + 1, "is-next")}
            >
              <ChevronRight size={22} strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="ui-button is-beside-new xp-push"
              onClick={() => setPreviewing(true)}
            >
              Preview
            </button>
          </header>
          {/* The key makes another student start at the top again */}
          <div className={`an-scroll xp-scroll cr-card ${step}`} key={`${examId} ${studentId}`}>
            <Card
              exam={exam}
              student={student}
              takesFocus={isNarrow && !step}
              autosave={autosave}
              onComment={write}
            />
          </div>
        </article>
      ) : (
        (!isNarrow || !students.length) && (
          <div className="an-reader">
            {!isNarrow && <div className="an-head" />}
            {(isEmpty || exam) && !students.length && (
              <EmptyPane title={isEmpty ? "No report cards yet" : "No marks yet"} />
            )}
          </div>
        )
      )}

      {previewing && student && (
        <Preview
          exam={exam}
          student={student}
          onPrint={() =>
            print({
              exam,
              students: [student],
              title: `${student.name}, ${examName(exam.title, exam.term_label)}`,
            })
          }
          onClose={() => setPreviewing(false)}
        />
      )}
      {asking && (
        <AlertDialog
          title={left === 1 ? "1 student has no comment" : `${left} students have no comment`}
          text="Print all anyway?"
          left={{ label: "Cancel", onClick: () => setAsking(false) }}
          right={{ label: "Print", onClick: printAll }}
          onClose={() => setAsking(false)}
        />
      )}
      {question}
      {pages}
    </div>
  );
}

export default ClassReportCards;
