import { useEffect, useState } from "react";
import { ChevronRight, FileText, Mail, Phone, Shield } from "lucide-react";
import { Link, useLocation, useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import SearchField from "../../components/SearchField";
import { Group, Row } from "../settings/SettingsRows";
import ReturnTo from "./ReturnTo";
import { EMAIL, PHONE, PHONE_LINK } from "./contact";
import { findQuestions, questionsFor } from "./questions";
import "./Help.css";

function Question({ item, isOpen, canOpenPage }) {
  const { t } = useTranslation();
  return (
    <details className="help-item" id={item.id} open={isOpen}>
      <summary className="set-row">
        <span className="set-cell">
          <span className="set-label">{item.question}</span>
          <ChevronRight
            className="set-chevron"
            size={16}
            strokeWidth={2.4}
            aria-hidden="true"
          />
        </span>
      </summary>
      <div className="help-answer">
        {item.answer.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {canOpenPage && item.to && (
          <Link className="ui-link" to={item.to}>
            {t("help.openPage", { page: item.page })}
          </Link>
        )}
      </div>
    </details>
  );
}

// Also for someone who can't sign in. Then it only has the questions about that.
function Help() {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  const { hash } = useLocation();
  const [query, setQuery] = useState("");
  const asked = hash.slice(1);
  const groups = questionsFor(user, t);
  const found = findQuestions(groups, query);

  // A link to one question, such as the one on the sign in page
  useEffect(() => {
    if (asked) document.getElementById(asked)?.scrollIntoView({ block: "center" });
  }, [asked]);

  return (
    <div className="ui-page set-page help-page ui-enter">
      {/* Students have Help in the sidebar, the others only in Settings */}
      <ReturnTo to={user && user.role !== "STUDENT" ? "/settings" : undefined} />
      <h1 className="ui-title">{t("nav.help")}</h1>
      <SearchField
        className="help-search"
        label={t("help.search")}
        value={query}
        onChange={setQuery}
      />

      <div className="set-groups">
        {found.map((group) => (
          <Group key={group.title} title={group.title}>
            {group.questions.map((item) => (
              <Question
                key={item.id}
                item={item}
                isOpen={item.id === asked}
                canOpenPage={Boolean(user)}
              />
            ))}
          </Group>
        ))}
        <p className="help-none" role="status">
          {found.length === 0 && t("help.none")}
        </p>

        <Group title={t("help.office")}>
          <Row
            label={t("help.call")}
            Icon={Phone}
            tone="is-green"
            value={PHONE}
            href={PHONE_LINK}
            isPlain
          />
          <Row
            label={t("profile.email")}
            Icon={Mail}
            tone="is-blue"
            value={EMAIL}
            href={`mailto:${EMAIL}`}
            isPlain
          />
        </Group>

        <Group title={t("help.about")}>
          <Row label={t("account.privacy")} Icon={Shield} tone="is-indigo" to="/privacy" />
          <Row label={t("account.terms")} Icon={FileText} tone="is-grey" to="/terms" />
        </Group>
      </div>
    </div>
  );
}

export default Help;
