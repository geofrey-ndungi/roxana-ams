import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChartColumn, ChevronLeft } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../../api/axios";
import CustomDropdown from "../../../components/CustomDropdown";
import ExamAnalytics from "../ExamAnalytics";
import { schoolExams, schoolPage } from "./schoolAnalytics";
import SchoolReport from "./SchoolReport";
import "../ExamAnalytics.css";
import "./SchoolAnalytics.css";

function Skeleton() {
  const { t } = useTranslation();
  const bone = (width, height, margin) => (
    <span className="ui-bone" style={{ width, height, margin }} />
  );
  return (
    <div role="status" aria-label={t("analytics.loading")}>
      <div className="ex-row sa-row">
        <div className="ex-bones sa-mean">
          {bone(110, 16)}
          {bone(120, 40, "16px 0 0")}
          {bone("100%", 12, "44px 0 0")}
        </div>
        <div className="ex-bones">
          {bone(190, 16)}
          {bone("100%", 150, "20px 0 0")}
        </div>
      </div>
      <div className="ex-bones">
        {bone(180, 16, "0 0 28px")}
        {[96, 90, 94, 88, 92].map((width) => (
          <span key={width}>{bone(`${width}%`, 14, "0 0 30px")}</span>
        ))}
      </div>
    </div>
  );
}

function Message({ title, button, onPress }) {
  return (
    <section className="ui-message ex-message" role="status">
      <ChartColumn size={56} strokeWidth={1.1} aria-hidden="true" />
      <h2>{title}</h2>
      {button && (
        <button type="button" className="ui-button is-small" onClick={onPress}>
          {button}
        </button>
      )}
    </section>
  );
}

// "‹ All classes", on the page of one class
function BackToSchool({ examId }) {
  const { t } = useTranslation();
  const { state } = useLocation();
  const navigate = useNavigate();
  return (
    <Link
      className="ui-link ui-back sa-back xa-noprint"
      to={schoolPage(examId)}
      onClick={(event) => {
        const opensNewTab = event.metaKey || event.ctrlKey || event.shiftKey;
        if (!state?.fromList || opensNewTab) return;
        event.preventDefault();
        navigate(-1);
      }}
    >
      <ChevronLeft size={18} strokeWidth={2.2} aria-hidden="true" />
      {t("printing.allClasses")}
    </Link>
  );
}

// The whole school in one exam. A class or a student opens the page that their class
// teacher has too. What was loaded stays here, so coming back is instant.
function AdminExamAnalytics() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [examinations, setExaminations] = useState(null);
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [asked, setAsked] = useState(0); // goes up to load it again
  const pageRef = useRef(null);
  const place = useRef({ examId: "", top: 0 });

  const classExamId = params.get("exam");
  const inAddress = params.get("school");
  const exams = useMemo(() => examinations && schoolExams(examinations), [examinations]);
  const exam =
    exams?.find(({ ids }) => ids.includes(inAddress)) ??
    exams?.find(({ hasMarks }) => hasMarks) ??
    exams?.[0];
  const examId = classExamId ? "" : (exam?.value ?? "");
  const isCurrent = Boolean(data) && String(data.examination) === examId;

  useEffect(() => {
    api
      .get("/examinations/")
      .then((response) => setExaminations(response.data))
      .catch(() => setFailed(true));
  }, [asked]);

  useEffect(() => {
    if (!examId) return undefined;
    let isWanted = true;
    api
      .get("/examination-analytics/school/", { params: { examination: examId } })
      .then((response) => {
        if (!isWanted) return;
        setData(response.data);
        setFailed(false);
      })
      .catch(() => isWanted && setFailed(true));
    return () => {
      isWanted = false;
    };
  }, [examId, asked]);

  // On a wide screen this page scrolls by itself. Back from a class, it is where it was.
  useLayoutEffect(() => {
    const page = pageRef.current;
    if (!page || !isCurrent) return;
    if (place.current.examId === examId) page.scrollTop = place.current.top;
    place.current = { examId, top: page.scrollTop };
  }, [examId, isCurrent]);

  if (classExamId) {
    return <ExamAnalytics backLink={<BackToSchool examId={classExamId} />} />;
  }

  const pick = (id) => {
    setFailed(false);
    setParams({ school: id });
  };
  const retry = () => {
    setFailed(false);
    setAsked(asked + 1);
  };

  let content;
  if (failed) {
    content = (
      <Message
        title={t("analytics.failed")}
        button={t("common.tryAgain")}
        onPress={retry}
      />
    );
  } else if (exams?.length === 0) {
    content = <Message title={t("analytics.noExams")} />;
  } else if (!data) {
    content = <Skeleton />;
  } else if (data.sat === 0) {
    const other = exams.find(({ hasMarks }) => hasMarks);
    content = (
      <Message
        title={t("exams.noMarks")}
        button={other && t("analytics.showOther", { name: other.label })}
        onPress={() => pick(other.value)}
      />
    );
  } else {
    content = <SchoolReport key={data.examination} data={data} isStale={!isCurrent} />;
  }

  return (
    <div
      className="ui-panes xa-page ex-page"
      ref={pageRef}
      onScroll={({ currentTarget }) => {
        place.current.top = currentTarget.scrollTop;
      }}
    >
      <header className="ex-title">
        <h1>{t("search.examAnalytics")}</h1>
        {exam && (
          <div>
            <CustomDropdown
              isSmall
              fits
              className="ex-picker"
              label={t("exams.exam")}
              value={exam.value}
              search={t("exams.searchExams")}
              options={exams}
              onChange={pick}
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
  );
}

export default AdminExamAnalytics;
