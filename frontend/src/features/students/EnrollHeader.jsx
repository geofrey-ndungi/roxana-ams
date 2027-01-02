import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Breadcrumbs from "../../components/Breadcrumbs";
import Segments from "../../components/Segments";
import { withWords } from "../../i18n/words";

const VIEWS = [
  { value: "/students/enroll/list", label: "enroll.list" },
  { value: "/students/enroll", label: "enroll.board" },
];

export function EnrollBreadcrumbs() {
  const { t } = useTranslation();
  return (
    <Breadcrumbs
      items={[
        { label: t("nav.students"), to: "/students" },
        { label: t("enroll.title"), current: true },
      ]}
    />
  );
}

// waiting: how many students have no class for the year
// children: the buttons after the switch between the list and the board
function EnrollHeader({ view, waiting, year, children }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    <header className="ui-header en-header">
      <div>
        <h1 className="ui-title">{t("enroll.title")}</h1>
        {year && (
          <p className="ui-sub">
            {waiting
              ? t("enroll.waiting", { count: waiting, year: year.year })
              : t("enroll.noneWaiting", { year: year.year })}
          </p>
        )}
      </div>
      <div className="ui-actions">
        <Segments
          className="en-views"
          label={t("common.view")}
          options={withWords(VIEWS)}
          value={view}
          onChange={(path) => navigate(path)}
        />
        {children}
      </div>
    </header>
  );
}

export default EnrollHeader;
