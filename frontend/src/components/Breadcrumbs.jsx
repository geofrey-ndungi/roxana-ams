import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import "./Breadcrumbs.css";

// items: [{ label, to }, { label, onClick }, { label, current: true }]
function Breadcrumbs({ items, label }) {
  const { t } = useTranslation();
  return (
    <nav className="breadcrumbs" aria-label={label || t("common.breadcrumb")}>
      <ol>
        {items.map((item, index) => (
          <li key={`${item.label}-${index}`}>
            {index > 0 && <ChevronRight size={14} aria-hidden="true" />}
            {item.current ? (
              <span aria-current="page">{item.label}</span>
            ) : item.to ? (
              <Link to={item.to}>{item.label}</Link>
            ) : (
              <button type="button" onClick={item.onClick}>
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
