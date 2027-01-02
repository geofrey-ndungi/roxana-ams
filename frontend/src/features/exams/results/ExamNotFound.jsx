import { useTranslation } from "react-i18next";

function ExamNotFound({ onBack }) {
  const { t } = useTranslation();
  return (
    <section className="ui-message">
      <h2>{t("results.notFound")}</h2>
      <button type="button" className="ui-button" onClick={onBack}>
        {t("results.allExams")}
      </button>
    </section>
  );
}

export default ExamNotFound;
