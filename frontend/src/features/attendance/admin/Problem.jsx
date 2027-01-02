import { useTranslation } from "react-i18next";

function Problem({ onRetry }) {
  const { t } = useTranslation();
  return (
    <div className="ui-message aa-message" role="alert">
      <h2>{t("attendance.notLoaded")}</h2>
      <button type="button" className="ui-button is-small" onClick={onRetry}>
        {t("common.tryAgain")}
      </button>
    </div>
  );
}

export default Problem;
