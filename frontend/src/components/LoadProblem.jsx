import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Busy from "./Busy";
import PageMessage from "./PageMessage";

// Instead of the page of one student, teacher or class, when there is nothing to show.
// problem: "missing" when it doesn't exist, or "offline" when it couldn't be loaded.
// name: "student", "teacher" or "class". listPath: the page with all of them.
function LoadProblem({ problem, name, listPath, icon, retrying, onRetry }) {
  const { t } = useTranslation();
  if (problem === "missing") {
    return (
      <PageMessage icon={icon || "person"} title={t(`notFound.missing.${name}`)}>
        <Link className="ui-button is-primary" to={listPath}>
          {t(`notFound.seeAll.${name}`)}
        </Link>
      </PageMessage>
    );
  }
  return (
    <PageMessage icon="offline" title={t(`notFound.failed.${name}`)}>
      <button
        type="button"
        className="ui-button is-primary"
        disabled={retrying}
        aria-busy={retrying}
        onClick={onRetry}
      >
        <Busy on={retrying} text={t("common.loading")}>
          {t("common.tryAgain")}
        </Busy>
      </button>
    </PageMessage>
  );
}

export default LoadProblem;
