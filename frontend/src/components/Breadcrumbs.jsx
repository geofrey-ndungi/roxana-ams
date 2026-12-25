import { Link } from "react-router-dom";
import { House } from "lucide-react";
import "./Breadcrumbs.css";

function Breadcrumbs({ items, label = "Breadcrumb" }) {
  return (
    <nav className="app-breadcrumb" aria-label={label}>
      <ol className="app-breadcrumb-list">
        <li>
          <Link
            to="/dashboard"
            className="app-breadcrumb-segment app-breadcrumb-home"
            aria-label="Dashboard"
            title="Dashboard"
          >
            <House size={15} aria-hidden="true" />
          </Link>
        </li>
        {items.map((item, index) => (
          <li
            key={`${item.label}-${index}`}
            className={
              index === items.length - 1
                ? "app-breadcrumb-item-enter"
                : undefined
            }
          >
            {item.current ? (
              <span
                className="app-breadcrumb-segment is-current"
                aria-current="page"
                title={item.label}
              >
                {item.label}
              </span>
            ) : (
              <button
                type="button"
                className="app-breadcrumb-segment"
                onClick={item.onClick}
                title={item.label}
              >
                {item.label}
              </button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export default Breadcrumbs;
