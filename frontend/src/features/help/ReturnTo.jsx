import { ChevronLeft } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";

const LABELS = { "/settings": "account.settings", "/help": "nav.help" };

// Goes back to the page whose row was pressed, to the same place on it.
// to: for someone who came another way. Without it there is no link for them.
function ReturnTo({ to }) {
  const { t } = useTranslation();
  const { state } = useLocation();
  const navigate = useNavigate();
  const from = LABELS[state?.from] && state.from;
  const target = from || to;
  if (!target) return null;

  const goBack = (event) => {
    const opensNewTab = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
    if (!from || opensNewTab) return;
    event.preventDefault();
    navigate(-1);
  };

  return (
    <Link className="ui-link ui-back" to={target} onClick={goBack}>
      <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
      {t(LABELS[target])}
    </Link>
  );
}

export default ReturnTo;
