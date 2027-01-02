import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import CustomDropdown from "../../../components/CustomDropdown";
import MoreMenu from "../../../components/MoreMenu";
import PageSkeleton from "../../../components/PageSkeleton";
import SearchField from "../../../components/SearchField";
import Segments from "../../../components/Segments";
import { formatExamDate, groupByTerm, shortTitle } from "./examHelpers";
import { withWords } from "../../../i18n/words";

const STATUSES = [
  { value: "all", label: "common.all" },
  { value: "released", label: "results.released" },
  { value: "pending", label: "results.notReleased" },
];

const matchesFilters = (group, { search, year, status }) =>
  `${group.title} ${group.term}`
    .toLocaleLowerCase()
    .includes(search.trim().toLocaleLowerCase()) &&
  (year === "all" || group.year === year) &&
  (status === "all" || group.isReleased === (status === "released"));

function ExamRow({ group, busy, onOpen, onEdit, onDelete }) {
  const { t } = useTranslation();
  return (
    <li>
      <button type="button" className="ex-exam" onClick={() => onOpen(group)}>
        <span className="ex-exam-name">{shortTitle(group)}</span>
        <span className="ex-exam-date">
          {t("results.created", { date: formatExamDate(group.createdAt) })}
        </span>
        <span className={`ex-exam-state ${group.isReleased ? "" : "is-waiting"}`}>
          {group.isReleased ? t("results.released") : t("results.notReleased")}
        </span>
      </button>
      <MoreMenu
        label={t("results.moreFor", { exam: shortTitle(group), term: group.term })}
        disabled={busy}
        items={[
          { label: t("common.edit"), onSelect: () => onEdit(group) },
          { label: t("common.delete"), onSelect: () => onDelete(group), isDanger: true },
        ]}
      />
    </li>
  );
}

function AdminExamList({
  groups,
  loading,
  failed,
  busy,
  filters,
  onFiltersChange,
  onRetry,
  onCreate,
  onOpen,
  onEdit,
  onDelete,
}) {
  const { t } = useTranslation();
  const years = Array.from(
    new Set(groups.map((group) => group.year).filter(Boolean))
  ).sort((a, b) => Number(b) - Number(a));
  const visibleGroups = groups.filter((group) => matchesFilters(group, filters));
  const changeFilters = (changes) =>
    onFiltersChange({ ...filters, ...changes });

  let content;
  if (loading && groups.length === 0) {
    content = (
      <PageSkeleton label={t("results.loadingExams")} hasTitle={false} cards={[420]} />
    );
  } else if (groups.length === 0) {
    content = (
      <div className="ui-message">
        <h2>{failed ? t("results.examsFailed") : t("analytics.noExams")}</h2>
        {failed && (
          <button type="button" className="ui-button" onClick={onRetry}>
            {t("common.tryAgain")}
          </button>
        )}
      </div>
    );
  } else {
    content = (
      <>
        <div className="ex-tools">
          <Segments
            label={t("results.examsToShow")}
            options={withWords(STATUSES)}
            value={filters.status}
            onChange={(status) => changeFilters({ status })}
          />
          <CustomDropdown
            isSmall
            fits
            label={t("common.year")}
            value={filters.year}
            onChange={(year) => changeFilters({ year })}
            options={[
              { value: "all", label: t("common.allYears") },
              ...years.map((year) => ({ value: year, label: year })),
            ]}
          />
          <SearchField
            label={t("results.searchExaminations")}
            placeholder={t("results.nameOrTerm")}
            value={filters.search}
            onChange={(search) => changeFilters({ search })}
          />
        </div>

        {visibleGroups.length === 0 && (
          <p className="ex-none" role="status">
            {t("results.noneFound")}
          </p>
        )}
        {groupByTerm(visibleGroups).map((term) => (
          <section key={term.title} className="ex-term">
            <h2 className="ui-heading">{term.title}</h2>
            <ul className="ex-list">
              {term.groups.map((group) => (
                <ExamRow
                  key={group.key}
                  group={group}
                  busy={busy}
                  onOpen={onOpen}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          </section>
        ))}
      </>
    );
  }

  return (
    <>
      <header className="ui-header">
        <h1 className="ui-title">{t("search.examResults")}</h1>
        <button type="button" className="ui-button is-primary is-new" onClick={onCreate}>
          <Plus size={17} strokeWidth={2} aria-hidden="true" />
          {t("results.new")}
        </button>
      </header>
      {content}
    </>
  );
}

export default AdminExamList;
