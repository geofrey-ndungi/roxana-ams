import { Pencil, Trash2 } from "lucide-react";
import PageSkeleton from "../../../components/PageSkeleton";
import SearchField from "../../../components/SearchField";
import { formatExamDate } from "./examHelpers";

const matchesFilters = (group, { search, year, status }) =>
  `${group.title} ${group.term}`
    .toLocaleLowerCase()
    .includes(search.trim().toLocaleLowerCase()) &&
  (year === "all" || group.year === year) &&
  (status === "all" || group.isReleased === (status === "released"));

function ExamTable({ groups, busy, onOpen, onEdit, onDelete }) {
  return (
    <div className="ui-table-wrap">
      <table className="ui-table ex-list">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Term</th>
            <th scope="col">Created</th>
            <th scope="col">Results</th>
            <th scope="col">
              <span className="ui-hidden">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <tr key={group.key}>
              <th scope="row">
                <button type="button" className="ui-open" onClick={() => onOpen(group)}>
                  {group.title}
                </button>
              </th>
              <td>{group.term}</td>
              <td>{formatExamDate(group.createdAt)}</td>
              <td>
                <span className={`ui-status ${group.isReleased ? "is-green" : "is-orange"}`}>
                  {group.isReleased ? "Released" : "Not released"}
                </span>
              </td>
              <td className="ex-row-actions">
                <button
                  type="button"
                  className="ui-icon-button"
                  disabled={busy}
                  title="Edit"
                  aria-label={`Edit ${group.title}`}
                  onClick={() => onEdit(group)}
                >
                  <Pencil size={17} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="ui-icon-button is-danger"
                  disabled={busy}
                  title="Delete"
                  aria-label={`Delete ${group.title}`}
                  onClick={() => onDelete(group)}
                >
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
        <div className="ui-toolbar">
          <SearchField
            label="Search examinations"
            placeholder="Name or term"
            value={filters.search}
            onChange={(search) => changeFilters({ search })}
          />
          <select
            className="ui-field"
            aria-label="Year"
            value={filters.year}
            onChange={(event) => changeFilters({ year: event.target.value })}
          >
            <option value="all">All years</option>
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
          <select
            className="ui-field"
            aria-label="Results"
            value={filters.status}
            onChange={(event) => changeFilters({ status: event.target.value })}
          >
            <option value="all">All results</option>
            <option value="released">Released</option>
            <option value="pending">Not released</option>
          </select>
        </div>

        {visibleGroups.length === 0 ? (
          <div className="ui-message" role="status">
            <h2>No examinations found</h2>
            <button
              type="button"
              className="ui-button"
              onClick={() => changeFilters({ search: "", year: "all", status: "all" })}
            >
              Clear search
            </button>
          </div>
        ) : (
          <section className="ui-card has-rows" aria-label="Examinations">
            <ExamTable
              groups={visibleGroups}
              busy={busy}
              onOpen={onOpen}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          </section>
        )}
      </>
    );
  }

  return (
    <>
      <header className="ui-header">
        <h1 className="ui-title">Examination results</h1>
        <button type="button" className="ui-button is-primary" onClick={onCreate}>
          New examination
        </button>
      </header>
      {content}
    </>
  );
}

export default AdminExamList;
