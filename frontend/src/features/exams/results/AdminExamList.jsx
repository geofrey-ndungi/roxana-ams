import { Plus } from "lucide-react";
import CustomDropdown from "../../../components/CustomDropdown";
import MoreMenu from "../../../components/MoreMenu";
import PageSkeleton from "../../../components/PageSkeleton";
import SearchField from "../../../components/SearchField";
import Segments from "../../../components/Segments";
import { formatExamDate, groupByTerm, shortTitle } from "./examHelpers";

const STATUSES = [
  { value: "all", label: "All" },
  { value: "released", label: "Released" },
  { value: "pending", label: "Not released" },
];

const matchesFilters = (group, { search, year, status }) =>
  `${group.title} ${group.term}`
    .toLocaleLowerCase()
    .includes(search.trim().toLocaleLowerCase()) &&
  (year === "all" || group.year === year) &&
  (status === "all" || group.isReleased === (status === "released"));

function ExamRow({ group, busy, onOpen, onEdit, onDelete }) {
  return (
    <li>
      <button type="button" className="ex-exam" onClick={() => onOpen(group)}>
        <span className="ex-exam-name">{shortTitle(group)}</span>
        <span className="ex-exam-date">Created {formatExamDate(group.createdAt)}</span>
        <span className={`ex-exam-state ${group.isReleased ? "" : "is-waiting"}`}>
          {group.isReleased ? "Released" : "Not released"}
        </span>
      </button>
      <MoreMenu
        label={`More for ${shortTitle(group)}, ${group.term}`}
        disabled={busy}
        items={[
          { label: "Edit", onSelect: () => onEdit(group) },
          { label: "Delete", onSelect: () => onDelete(group), isDanger: true },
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
  const years = Array.from(
    new Set(groups.map((group) => group.year).filter(Boolean))
  ).sort((a, b) => Number(b) - Number(a));
  const visibleGroups = groups.filter((group) => matchesFilters(group, filters));
  const changeFilters = (changes) =>
    onFiltersChange({ ...filters, ...changes });

  let content;
  if (loading && groups.length === 0) {
    content = <PageSkeleton label="Loading examinations" hasTitle={false} cards={[420]} />;
  } else if (groups.length === 0) {
    content = (
      <div className="ui-message">
        <h2>{failed ? "Examinations didn’t load" : "No examinations yet"}</h2>
        {failed && (
          <button type="button" className="ui-button" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  } else {
    content = (
      <>
        <div className="ex-tools">
          <Segments
            label="Examinations to show"
            options={STATUSES}
            value={filters.status}
            onChange={(status) => changeFilters({ status })}
          />
          <CustomDropdown
            isSmall
            fits
            label="Year"
            value={filters.year}
            onChange={(year) => changeFilters({ year })}
            options={[
              { value: "all", label: "All years" },
              ...years.map((year) => ({ value: year, label: year })),
            ]}
          />
          <SearchField
            label="Search examinations"
            placeholder="Name or term"
            value={filters.search}
            onChange={(search) => changeFilters({ search })}
          />
        </div>

        {visibleGroups.length === 0 && (
          <p className="ex-none" role="status">
            No examinations found.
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
        <h1 className="ui-title">Examination results</h1>
        <button
          type="button"
          className="ui-button is-primary is-new"
          onClick={onCreate}
        >
          <Plus size={22} strokeWidth={1.8} aria-hidden="true" />
          New examination
        </button>
      </header>
      {content}
    </>
  );
}

export default AdminExamList;
