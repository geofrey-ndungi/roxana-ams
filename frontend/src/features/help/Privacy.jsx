import { useTranslation } from "react-i18next";
import LegalPage from "./LegalPage";

// The text is in the word lists, under "privacy"
const SECTIONS = [
  "privacy.keeps",
  "privacy.uses",
  "privacy.sees",
  "privacy.device",
  "privacy.howLong",
  "privacy.asks",
];

function Privacy() {
  const { t } = useTranslation();
  return <LegalPage title={t("account.privacy")} sections={SECTIONS} isDraft />;
}

export default Privacy;
