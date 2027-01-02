import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import api from "../../api/axios";
import Busy from "../../components/Busy";
import CustomDropdown from "../../components/CustomDropdown";
import EmptyPage from "../../components/EmptyPage";
import { PaneProblem, PanesSkeleton } from "./ExamPanes";
import ReportCardPaper from "./ReportCardPaper";
import {
  absentSubjects,
  examName,
  examOptions,
  oneDecimal,
  summarise,
  withoutSharedStart,
  withoutTerm,
} from "./examAnalytics";
import useOpenItem from "./useOpenItem";
import usePrintCards from "./usePrintCards";
import "./ClassReportCards.css";
import "./ExamAnalytics.css";
import "./StudentReportCards.css";

// From the answer of the server to what the paper shows
const toPaper = (result, card, name) => {
  const { examination: exam, levels = [] } = result;
  const marks = result.marks.filter((mark) => mark.enrollment === card.enrollment);
  const totals = Object.fromEntries(summarise(marks, levels).map(([value, key]) => [key, value]));
  const extra = result.report_cards?.[card.enrollment];
  const subjects = [
    ...marks.map((mark) => ({
      subject: mark.subject,
      name: mark.subject_name,
      mark: Number(mark.percentage),
      level: mark.grade ?? null,
      points: mark.points ?? null,
    })),
    ...absentSubjects(exam, marks).map((subject) => ({
      subject: subject.subject,
      name: subject.subject_name,
      mark: null,
      level: null,
      points: null,
    })),
  ].sort((a, b) => a.name.localeCompare(b.name));
  return {
    marks,
    exam: { ...exam, class_teacher: result.class_teacher },
    student: {
      enrollment: card.enrollment,
      name,
      mean: card.mean,
      level: totals.level ?? null,
      points: totals.totalPoints ?? null,
      attendance: extra?.attendance ?? null,
      comment: extra?.comment ?? "",
      subjects,
    },
  };
};

// The report cards of the student who is signed in: a list, and the open one as paper
function StudentReportCards() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const { openId, swap, isNarrow } = useOpenItem("exam");
  const [cards, setCards] = useState(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  const [results, setResults] = useState({}); // what was opened before, by exam
  const [lastId, setLastId] = useState(null);
  const [cardFailed, setCardFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [pages, print] = usePrintCards();

  useEffect(() => {
    let active = true;
    api
      .get("/student/report-cards/")
      .then((response) => active && setCards(response.data))
      .catch((error) => {
        console.error(error);
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [tries]);

  const card = cards?.find(({ id }) => String(id) === openId) ?? cards?.[0];
  const cardId = card?.id;
  const result = results[cardId];
  const isMissing = Boolean(cardId) && !result && !cardFailed;

  useEffect(() => {
    if (!isMissing) return undefined;
    let active = true;
    api
      .get("/examination-results/", { params: { examination: cardId } })
      .then(
        (response) => active && setResults((before) => ({ ...before, [cardId]: response.data })),
      )
      .catch((error) => {
        console.error(error);
        if (active) setCardFailed(true);
      });
    return () => {
      active = false;
    };
  }, [cardId, isMissing]);

  if (failed) {
    return (
      <div className="ui-panes">
        <PaneProblem
          title={t("reportCards.listFailed")}
          onRetry={() => {
            setFailed(false);
            setTries(tries + 1);
          }}
        />
      </div>
    );
  }
  if (!cards) return <PanesSkeleton label={t("reportCards.loading")} showsList={!isNarrow} />;
  if (!cards.length) {
    return (
      <EmptyPage
        title={t("reportCards.title")}
        subtitle={user.school_class}
        icon="paper"
        text={t("reportCards.none")}
      />
    );
  }

  const names = withoutSharedStart(cards.map((one) => withoutTerm(one.title, one.term_label)));

  // While another card loads, the last one stays, dimmed
  const last = cards.find(({ id }) => id === lastId);
  const shown = result ? card : !cardFailed && results[lastId] ? last : null;
  const paper = shown && toPaper(results[shown.id], shown, user.full_name);

  const choose = (id) => {
    if (result) setLastId(cardId);
    setCardFailed(false);
    setDownloadFailed(false);
    swap(id);
  };

  const download = async () => {
    setDownloading(true);
    setDownloadFailed(false);
    try {
      const { createReportCard } = await import("./reportCardPdf");
      const { pdf, fileName } = await createReportCard({
        name: user.full_name,
        result,
        marks: paper.marks,
      });
      pdf.save(fileName);
    } catch (error) {
      console.error(error);
      setDownloadFailed(true);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="ui-panes an-page xp-page is-loaded">
      {isNarrow ? (
        <h1 className="sc-title">{t("reportCards.title")}</h1>
      ) : (
        <section className="an-list" aria-label={t("reportCards.title")}>
          <header className="an-head">
            <h1>{t("reportCards.title")}</h1>
          </header>
          <div className="an-scroll">
            {cards.map((one, index) => (
              <button
                key={one.id}
                type="button"
                className="an-row sc-row"
                aria-current={one === card || undefined}
                onClick={() => one !== card && choose(one.id)}
              >
                <span>
                  <strong>{one.term_label}</strong>
                  <span className="an-line">{names[index]}</span>
                </span>
                <b>{oneDecimal(one.mean)}</b>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="an-reader" aria-label={t("reportCards.card")}>
        <header className="an-head sc-head">
          {isNarrow && (
            <CustomDropdown
              isSmall
              label={t("reportCards.card")}
              value={cardId}
              options={examOptions(
                cards.map((one, index) => ({
                  value: one.id,
                  title: one.title,
                  termLabel: one.term_label,
                  name: names[index],
                })),
              )}
              onChange={choose}
            />
          )}
          <div className="an-actions">
            <button
              type="button"
              className="ui-button is-small"
              disabled={!result}
              onClick={() =>
                print({
                  exam: paper.exam,
                  students: [paper.student],
                  title: `Report card, ${user.full_name}, ${examName(card.title, card.term_label)}`,
                })
              }
            >
              {t("common.print")}
            </button>
            <button
              type="button"
              className="ui-button is-small is-primary"
              disabled={!result || downloading}
              aria-busy={downloading}
              onClick={download}
            >
              <Busy on={downloading} text={t("settings.preparing")}>
                {t("common.download")}
              </Busy>
            </button>
          </div>
        </header>
        {downloadFailed && (
          <p className="ui-notice is-error sc-error" role="alert">
            {t("reportCards.downloadFailed")}
          </p>
        )}
        {cardFailed && !result ? (
          <PaneProblem title={t("reportCards.loadFailed")} onRetry={() => setCardFailed(false)} />
        ) : (
          // The key makes another card start at the top again
          <div className="cr-desk" key={shown?.id ?? "loading"} tabIndex={0} aria-busy={!result}>
            {paper ? (
              <div className={`sc-card ${result ? "" : "is-stale"}`}>
                <ReportCardPaper exam={paper.exam} student={paper.student} />
              </div>
            ) : (
              <div
                className="sc-sheet"
                role="status"
                aria-label={t("reportCards.loading")}
              />
            )}
          </div>
        )}
      </section>
      {pages}
    </div>
  );
}

export default StudentReportCards;
