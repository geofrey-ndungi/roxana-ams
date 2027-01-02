import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import api from "../../../api/axios";
import Busy from "../../../components/Busy";
import AlertDialog from "../../../components/AlertDialog";
import CustomDropdown from "../../../components/CustomDropdown";
import Toast from "../../../components/Toast";
import useLeaveQuestion from "../../../components/useLeaveQuestion";
import { retryPause } from "../../../utils/retry";
import useAutosave from "../../../utils/useAutosave";
import {
  BackToList,
  EmptyPane,
  PaneProblem,
  PaneTitle,
  PanesSkeleton,
  RowBones,
  SaveState,
} from "../ExamPanes";
import { examOptions } from "../examAnalytics";
import useOpenItem from "../useOpenItem";
import MarkSheet from "./MarkSheet";
import Rankings from "./Rankings";
import { errorMessage, groupExaminations } from "./examHelpers";
import { countDone, isBad, sendMarks, toSheet } from "./marks";
import useExamResult from "./useExamResult";
import "./TeacherResults.css";

const PAGE = "/examinations/results";

const nameOf = (paper) => `${paper.subject_name}, ${paper.exam.class_name}`;

// The papers this teacher marks, for each examination. The server keeps one
// examination for every class, and here they are together.
const toGroups = (examinations) =>
  groupExaminations(examinations.filter((exam) => exam.subjects.length)).map((group) => ({
    key: group.key,
    title: group.title,
    termLabel: group.term,
    papers: group.exams
      .flatMap((exam) => exam.subjects.map((subject) => ({ ...subject, exam })))
      .sort((a, b) => nameOf(a).localeCompare(nameOf(b))),
  }));

const hasBad = ({ students, max }) => students.some(({ score }) => isBad(score, max));

function PaperRow({ paper, sheet, isOpen, onOpen }) {
  const { t } = useTranslation();
  const submitted = sheet?.submitted ?? (paper.submitted || Boolean(paper.exam.released_at));
  const done = sheet ? countDone(sheet) : paper.done;
  const total = sheet ? sheet.students.length : paper.exam.student_count;
  return (
    <button
      type="button"
      className="an-row"
      aria-current={isOpen || undefined}
      onClick={onOpen}
    >
      <span className="an-title">
        <span>{nameOf(paper)}</span>
      </span>
      <span className={`an-line ${submitted ? "" : "is-waiting"}`}>
        {submitted
          ? t("results.submitted")
          : done
            ? t("results.marked", { done, of: total })
            : t("results.notStarted")}
      </span>
    </button>
  );
}

// Only when the administrator released the results with rankings
function PaperRankings({ paper, onError }) {
  const { result } = useExamResult({
    examId: paper.exam.id,
    releasedAt: paper.exam.released_at,
    onError,
  });
  const rankings = (result?.rankings ?? []).filter(
    (row) => row.type === "CLASS" || row.subject === paper.subject,
  );
  if (!rankings.length) return null;
  return (
    <div className="tr-rankings ui-enter">
      <Rankings rankings={rankings} />
    </div>
  );
}

function TeacherResults() {
  const { t } = useTranslation();
  const { openId, open, close, isNarrow } = useOpenItem("paper");
  const [groups, setGroups] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [groupKey, setGroupKey] = useState("");
  const [sheets, setSheets] = useState({}); // by the id of the paper
  const [sheetFailed, setSheetFailed] = useState(null); // the id of a paper
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");
  const autosave = useAutosave(sendMarks);
  const { save, drop, flush, clear } = autosave;

  useEffect(() => {
    let active = true;
    Promise.all([api.get("/examinations/"), retryPause(tries)])
      .then(([{ data }]) => active && setGroups(toGroups(data)))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [tries]);

  const wanted = useMemo(
    () => groups?.find(({ papers }) => papers.some(({ id }) => String(id) === openId)),
    [groups, openId],
  );
  const group = wanted ?? groups?.find(({ key }) => key === groupKey) ?? groups?.[0];
  const paper =
    wanted?.papers.find(({ id }) => String(id) === openId) ??
    (isNarrow ? undefined : group?.papers[0]);
  const paperId = paper?.id;
  const sheet = sheets[paperId];
  const isReleased = Boolean(paper?.exam.released_at);

  const mustLoad = Boolean(paperId) && !sheet && sheetFailed !== paperId;
  useEffect(() => {
    if (!mustLoad) return undefined;
    let active = true;
    api
      .get(`/examination-subjects/${paperId}/marks/`)
      .then(({ data }) => {
        if (active) setSheets((current) => ({ ...current, [paperId]: toSheet(data) }));
      })
      .catch(() => active && setSheetFailed(paperId));
    return () => {
      active = false;
    };
  }, [mustLoad, paperId]);

  const [question] = useLeaveQuestion(
    Object.values(sheets).some(hasBad) || autosave.isUnsaved,
    // Going to another class keeps everything
    (to) => to.pathname === PAGE,
  );

  const changeSheet = (changes) =>
    setSheets((current) => ({
      ...current,
      [paperId]: { ...current[paperId], ...changes(current[paperId]) },
    }));

  const changeMark = ({ enrollment }, mark) => {
    changeSheet(({ students }) => ({
      students: students.map((one) =>
        one.enrollment === enrollment ? { ...one, ...mark } : one,
      ),
    }));
    const key = `${paperId}:${enrollment}`;
    if (isBad(mark.score, sheet.max)) {
      drop(key);
      clear(); // "Saved" isn't about this one
    } else {
      save(key, { paper: paperId, enrollment, ...mark });
    }
  };

  const showPaper = (id) => {
    clear();
    setToast("");
    open(id);
  };

  const run = async (action) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      setToast(errorMessage(error, t("common.checkConnection")));
    }
    setBusy(false);
    setAsking(false);
  };

  const submit = () =>
    run(async () => {
      if (!(await flush())) return;
      await api.post(`/examination-subjects/${paperId}/submit/`, { allow_missing: true });
      changeSheet(() => ({ submitted: true }));
      clear();
    });

  const reopen = () =>
    run(async () => {
      await api.post(`/examination-subjects/${paperId}/reopen/`);
      changeSheet(() => ({ submitted: false }));
    });

  const showError = useCallback((message) => setToast(message), []);

  const showsList = !isNarrow || !paper;
  const showsPane = !isNarrow || Boolean(openId);

  if (failed) {
    return (
      <div className="ui-panes an-page xp-page">
        <PaneProblem
          title={t("results.examsFailed")}
          onRetry={() => {
            setFailed(false);
            setTries(tries + 1);
          }}
        />
      </div>
    );
  }
  if (!groups) {
    return (
      <PanesSkeleton
        label={t("results.loadingExams")}
        showsList={!isNarrow || !openId}
        showsPane={showsPane}
      />
    );
  }

  const done = sheet ? countDone(sheet) : 0;
  const left = (sheet?.students.length ?? 0) - done;
  const isEmpty = groups.length === 0;

  return (
    <div className="ui-panes an-page xp-page tr-page is-loaded">
      {showsList && (
        <section className="an-list is-office" aria-label={t("results.yourClasses")}>
          <header className="an-head">
            <h1>{t("search.examResults")}</h1>
          </header>
          {!isEmpty && (
            <>
              <div className="xp-picker">
                <CustomDropdown
                  isSmall
                  label={t("results.examination")}
                  value={group.key}
                  search={t("exams.searchExams")}
                  options={examOptions(groups.map((item) => ({ ...item, value: item.key })))}
                  onChange={(key) => {
                    setGroupKey(key);
                    clear();
                    if (openId) close();
                  }}
                />
              </div>
              <div className="an-scroll ui-enter" key={group.key}>
                {group.papers.map((item) => (
                  <PaperRow
                    key={item.id}
                    paper={item}
                    sheet={sheets[item.id]}
                    isOpen={item === paper}
                    onOpen={() => showPaper(item.id)}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {isEmpty && (
        <div className="an-reader">
          {!isNarrow && <div className="an-head" />}
          <EmptyPane title={t("analytics.noExams")} />
        </div>
      )}

      {paper && (
        <article className="an-reader">
          <header className="an-head">
            {isNarrow && <BackToList onBack={close} />}
            <span className="xp-push" />
            <SaveState autosave={autosave} />
            {sheet && !sheet.submitted && sheet.students.length > 0 && (
              <button
                type="button"
                className="ui-button is-primary is-beside-new"
                disabled={busy || done === 0 || hasBad(sheet)}
                aria-busy={busy}
                onClick={() => (left ? setAsking(true) : submit())}
              >
                <Busy on={busy && !asking} text={t("results.submitting")}>
                  {t("results.submitMarks")}
                </Busy>
              </button>
            )}
            {sheet?.submitted && !isReleased && (
              <button
                type="button"
                className="ui-button is-beside-new"
                disabled={busy}
                aria-busy={busy}
                onClick={reopen}
              >
                <Busy on={busy} text={t("password.changing")}>
                  {t("results.changeMarks")}
                </Busy>
              </button>
            )}
          </header>
          {/* The key makes another class start at the top again */}
          <div className="an-scroll xp-scroll ui-enter" key={paperId}>
            <div className="xp-pad">
              <PaneTitle takesFocus={isNarrow}>{nameOf(paper)}</PaneTitle>
              {sheet && (
                <p className="ui-soft">
                  {isReleased
                    ? t("results.resultsReleased")
                    : sheet.submitted
                      ? t("results.submitted")
                      : sheet.students.length
                        ? t("results.marked", { done, of: sheet.students.length })
                        : t("results.noStudentsInClass")}
                </p>
              )}
              {mustLoad && (
                <div role="status" aria-label={t("results.loadingMarks")}>
                  <RowBones />
                </div>
              )}
            </div>
            {sheetFailed === paperId && (
              <PaneProblem title={t("results.marksFailed")} onRetry={() => setSheetFailed(null)} />
            )}
            {sheet?.students.length > 0 && (
              <MarkSheet sheet={sheet} onChange={changeMark} onLeaveField={flush} />
            )}
            {isReleased && paper.exam.include_rankings && (
              <PaperRankings paper={paper} onError={showError} />
            )}
          </div>
        </article>
      )}

      {asking && (
        <AlertDialog
          title={t("results.noMarkLeft", { count: left })}
          text={t("results.submitAnyway")}
          left={{ label: t("common.cancel"), onClick: () => setAsking(false) }}
          right={{
            label: (
              <Busy on={busy} text={t("results.submitting")}>
                {t("results.submit")}
              </Busy>
            ),
            onClick: submit,
          }}
          busy={busy}
          onClose={() => setAsking(false)}
        />
      )}
      {question}
      <div role="status">
        {toast && (
          <Toast key={toast} isLong onDone={() => setToast("")}>
            {toast}
          </Toast>
        )}
      </div>
    </div>
  );
}

export default TeacherResults;
