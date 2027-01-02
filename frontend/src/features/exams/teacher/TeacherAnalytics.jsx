import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../../api/axios";
import CustomDropdown from "../../../components/CustomDropdown";
import { retryPause } from "../../../utils/retry";
import useNarrow from "../../announcements/useNarrow";
import { EmptyPane, PaneProblem, PanesSkeleton } from "../ExamPanes";
import Trend from "../Trend";
import PaperReport from "./PaperReport";
import StudentSheet from "./StudentSheet";
import { paperName, readPaper, releasedExams } from "./teacherAnalytics";
import "../ExamAnalytics.css";
import "./TeacherAnalytics.css";

function PaperList({ papers, open, onOpen }) {
  const { t } = useTranslation();
  return (
    <section className="an-list xa-noprint" aria-label={t("results.yourClasses")}>
      <header className="an-head">
        <h1>{t("search.examAnalytics")}</h1>
      </header>
      <div className="an-scroll">
        {papers.map((paper) => (
          <button
            key={paper.key}
            type="button"
            className="an-row"
            aria-current={paper === open || undefined}
            onClick={() => onOpen(paper)}
          >
            <span>
              <span className="an-title">
                <span>{paper.subject_name}</span>
              </span>
              <span className="an-line">{paper.class_name}</span>
            </span>
            {paper.change !== null && <Trend change={paper.change} size={18} arrowOnly />}
          </button>
        ))}
      </div>
    </section>
  );
}

// For a teacher without a class of their own: the learning areas they teach, one class
// at a time. What is open is in the address: the exam of that class, the learning area
// and the student.
function TeacherAnalytics() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { state } = useLocation();
  const isNarrow = useNarrow();
  const [exams, setExams] = useState(null);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const paneRef = useRef(null);

  const examId = params.get("exam");
  const exam =
    exams?.find((item) => item.exams.some(({ id }) => String(id) === examId)) ?? exams?.[0];
  const loadId = exam?.exams[0].id;
  const isStale = data !== null && data.examination !== loadId;

  useEffect(() => {
    let active = true;
    Promise.all([api.get("/examinations/"), retryPause(tries)])
      .then((responses) => active && setExams(releasedExams(responses[0].data)))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [tries]);

  useEffect(() => {
    if (!loadId) return undefined;
    let active = true;
    Promise.all([
      api.get("/examination-analytics/teacher/", { params: { examination: loadId } }),
      retryPause(tries),
    ])
      .then((responses) => active && setData(responses[0].data))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [loadId, tries]);

  const papers = useMemo(
    () => data?.papers.map((paper) => readPaper(paper, data.current)) ?? [],
    [data],
  );
  // While another exam loads, the same class stays open
  const wantedClass = exam?.exams.find(({ id }) => String(id) === examId)?.class_name;
  const inClass = papers.filter((paper) => paper.class_name === wantedClass);
  const paper =
    inClass.find(({ subject }) => String(subject) === params.get("subject")) ??
    inClass[0] ??
    papers.find(({ marks }) => marks.length) ??
    papers[0];
  const others = papers.filter(
    (item) => item !== paper && item.examination === paper.examination && item.marks.length,
  );
  const student =
    !isStale && paper?.students.find(({ id }) => String(id) === params.get("student"));

  const paperKey = paper && paperName(paper);
  useEffect(() => {
    paneRef.current?.scrollTo(0, 0);
  }, [paperKey]);

  const addressOf = (examination, subject) => `?exam=${examination}&subject=${subject}`;
  const openPaper = (item) =>
    navigate(addressOf(item.examination, item.subject), { replace: true });
  const pickExam = (key) => {
    setFailed(false);
    const next = exams.find(({ value }) => value === key).exams;
    const same = next.find(({ class_name: name }) => name === paper?.class_name) ?? next[0];
    navigate(addressOf(same.id, paper?.subject ?? ""), { replace: true });
  };
  // Back closes the student, and nothing more
  const openStudent = (id) =>
    navigate(`${addressOf(paper.examination, paper.subject)}&student=${id}`, {
      state: { fromClass: true },
    });
  const closeStudent = () => {
    if (state?.fromClass) navigate(-1);
    else openPaper(paper);
  };

  const showsList = papers.length > 1 && !isNarrow;

  if (!failed && (!exams || (exam && !data))) {
    return <PanesSkeleton label={t("analytics.loading")} showsList={!isNarrow} />;
  }

  let content;
  if (failed) {
    content = (
      <PaneProblem
        title={t("analytics.failed")}
        onRetry={() => {
          setFailed(false);
          setTries(tries + 1);
        }}
      />
    );
  } else if (!exam) {
    content = <EmptyPane title={t("analytics.noneReleased")} />;
  } else if (!paper.marks.length) {
    content = <EmptyPane title={t("analytics.noMarksInExam")} />;
  } else {
    content = (
      <div className={`ex-content ${isStale ? "is-stale" : ""}`} aria-busy={isStale}>
        <PaperReport paper={paper} others={others} data={data} onOpen={openStudent} />
      </div>
    );
  }

  // On a phone the classes are in a dropdown, which already says which one it is
  const picksHere = isNarrow && papers.length > 1;
  const Title = showsList ? "h2" : "h1";
  return (
    <div className="ui-panes an-page xa-page ta-page is-loaded">
      {showsList && <PaperList papers={papers} open={paper} onOpen={openPaper} />}
      <div className="ex-page" ref={paneRef}>
        <header className="ex-title">
          <div className="ta-title">
            <Title>{paper && !picksHere ? paperName(paper) : t("search.examAnalytics")}</Title>
            {picksHere && <b className="ta-printed">{paperName(paper)}</b>}
            {paper && (
              <p className="ui-soft">
                {t("analytics.satIt", { sat: paper.marks.length, of: paper.students.length })}
              </p>
            )}
          </div>
          {exam && (
            <div>
              {picksHere && (
                <CustomDropdown
                  isSmall
                  className="ex-picker ta-class xa-noprint"
                  label={t("exams.learningArea")}
                  value={paper.key}
                  options={papers.map((item) => ({ value: item.key, label: paperName(item) }))}
                  onChange={(key) => openPaper(papers.find((item) => item.key === key))}
                />
              )}
              <CustomDropdown
                isSmall
                fits={!isNarrow}
                className="ex-picker"
                label={t("exams.exam")}
                value={exam.value}
                search={t("exams.searchExams")}
                options={exams}
                onChange={pickExam}
              />
              <button
                type="button"
                className="ui-button is-beside-new xa-noprint"
                onClick={() => window.print()}
              >
                {t("common.print")}
              </button>
            </div>
          )}
        </header>
        {content}
      </div>
      {student && (
        <StudentSheet
          student={student}
          paper={paper}
          others={others}
          data={data}
          onClose={closeStudent}
        />
      )}
    </div>
  );
}

export default TeacherAnalytics;
