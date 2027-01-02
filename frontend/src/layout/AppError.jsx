import { useTranslation } from "react-i18next";
import PageMessage from "../components/PageMessage";

// Instead of the whole app, when a page breaks
function AppError() {
  const { t } = useTranslation();
  return (
    <main className="ui-page is-message" style={{ minHeight: "100dvh" }}>
      <PageMessage icon="door" title={t("common.wentWrong")}>
        <a className="ui-button is-primary" href="/">
          {t("common.openAgain")}
        </a>
      </PageMessage>
    </main>
  );
}

export default AppError;
