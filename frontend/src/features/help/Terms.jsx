import { useTranslation } from "react-i18next";
import LegalPage from "./LegalPage";

// The text is in the word lists, under "terms"
const SECTIONS = [
  "terms.who",
  "terms.account",
  "terms.notAllowed",
  "terms.documents",
  "terms.closed",
  "terms.down",
  "terms.changes",
];

function Terms() {
  const { t } = useTranslation();
  return <LegalPage title={t("account.terms")} sections={SECTIONS} isDraft />;
}

export default Terms;
