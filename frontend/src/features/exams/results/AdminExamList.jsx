import { Pencil, Plus, Trash2 } from "lucide-react";
import searchIcon from "../../../assets/examinations/search.svg";
import AdminResultsBreadcrumb from "./AdminResultsBreadcrumb";
import ExamFilterMenu from "./ExamFilterMenu";
import { formatExamDate } from "./examHelpers";

const matchesFilters = (group, { search, year, status }) =>
  `${group.title} ${group.term}`
    .toLocaleLowerCase()
    .includes(search.trim().toLocaleLowerCase()) &&
  (year === "all" || group.year === year) &&
  (status === "all" || group.isReleased === (status === "released"));

function AdminExamList({
  groups,
  loading,
  failed,
  busy,
  filters,
  onFiltersChange,
  onNavigate,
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

  return (
    <>
      <AdminResultsBreadcrumb screen="list" onNavigate={onNavigate} />
      <header className="ex-admin-heading">
        <div>
          <h1>Examination results</h1>
        </div>
        <button
          type="button"
          className="ex-button ex-create-button ex-admin-create"
          onClick={onCreate}
        >
          <Plus size={16} strokeWidth={2} aria-hidden="true" />
          New examination
        </button>
      </header>

      <section className="ex-admin-filters" aria-label="Filter examinations">
        <label className="ex-admin-search ex-admin-list-search">
          <img src={searchIcon} alt="" />
          <span className="sr-only">Search exams</span>
          <input
            type="search"
            placeholder="Search exams"
            value={filters.search}
            onChange={(event) => changeFilters({ search: event.target.value })}
          />
        </label>
        <ExamFilterMenu years={years} filters={filters} onChange={changeFilters} />
      </section>

      <section className="ex-admin-list-card" aria-label="Past examinations">
        {loading ? (
          <div className="ex-admin-loading" role="status">
            <h2>Loading examinations…</h2>
            <p>Fetching exam dates and release status.</p>
            <div className="ex-admin-skeleton-list" aria-hidden="true">
              {Array.from({ length: 4 }, (_, index) => (
                <span key={index} />
              ))}
            </div>
          </div>
        ) : groups.length === 0 && failed ? (
          <div className="ex-admin-empty">
            <h2>Could not load examinations</h2>
            <p>Check your connection and try again.</p>
            <button
              type="button"
              className="ex-admin-pill-button"
              onClick={onRetry}
            >
              Try again
            </button>
          </div>
        ) : groups.length === 0 ? (
          <div className="ex-admin-empty">
            <h2>No past exams yet</h2>
            <p>Past examinations will appear here when they are available.</p>
            <p>There are no results to review or release.</p>
          </div>
        ) : visibleGroups.length === 0 ? (
          <div className="ex-admin-empty ex-admin-filter-empty">
            <h2>No matching examinations</h2>
            <p>Try a different search or filter.</p>
          </div>
        ) : (
          <>
            <div className="ex-admin-table-wrap">
              <table className="ex-admin-table">
                <thead>
                  <tr>
                    <th>Exam name</th>
                    <th>Academic year / term</th>
                    <th>Date created</th>
                    <th>Status</th>
                    <th className="ex-admin-actions-cell">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visibleGroups.map((group) => (
                    <tr key={group.key}>
                      <td>
                        <button
                          type="button"
                          className="ex-admin-link"
                          onClick={() => onOpen(group)}
                        >
                          {group.title}
                        </button>
                      </td>
                      <td>{group.term}</td>
                      <td>{formatExamDate(group.createdAt)}</td>
                      <td>
                        <span
                          className={`ex-admin-status ${
                            group.isReleased ? "is-released" : "is-pending"
                          }`}
                        >
                          {group.isReleased
                            ? "Results released"
                            : "Pending"}
                        </span>
                      </td>
                      <td className="ex-admin-actions-cell">
                        <div className="ex-admin-icon-actions">
                          <button
                            type="button"
                            className="ex-admin-icon-button"
                            disabled={busy}
                            title="Edit exam"
                            aria-label={`Edit ${group.title}`}
                            onClick={() => onEdit(group)}
                          >
                            <Pencil size={18} strokeWidth={1.9} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="ex-admin-icon-button is-danger"
                            disabled={busy}
                            title="Delete exam"
                            aria-label={`Delete ${group.title}`}
                            onClick={() => onDelete(group)}
                          >
                            <Trash2 size={18} strokeWidth={1.9} aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ex-admin-list-footer">
              {visibleGroups.length} of {groups.length} examinations
            </p>
          </>
        )}
      </section>
    </>
  );
}

export default AdminExamList;
