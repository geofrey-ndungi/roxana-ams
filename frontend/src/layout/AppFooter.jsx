import { useTranslation } from "react-i18next";

function AppFooter() {
  const { t } = useTranslation();
  return (
    <footer className="app-footer">
      {t("footer", { year: new Date().getFullYear() })}
    </footer>
  );
}

export default AppFooter;
