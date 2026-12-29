import { ChevronLeft, ChevronRight } from "lucide-react";
import "./Pager.css";

// "1–12 of 107" with arrows. "page" counts from 0.
function Pager({ page, pageSize, total, onChange, children }) {
  const lastPage = Math.max(Math.ceil(total / pageSize) - 1, 0);

  return (
    <footer className="pager">
      {children}
      <span>
        {total ? page * pageSize + 1 : 0}–{Math.min((page + 1) * pageSize, total)} of{" "}
        {total}
      </span>
      <button
        type="button"
        className="ui-icon-button"
        aria-label="Previous page"
        disabled={page === 0}
        onClick={() => onChange(page - 1)}
      >
        <ChevronLeft size={20} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="ui-icon-button"
        aria-label="Next page"
        disabled={page >= lastPage}
        onClick={() => onChange(page + 1)}
      >
        <ChevronRight size={20} aria-hidden="true" />
      </button>
    </footer>
  );
}

export default Pager;
