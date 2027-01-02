import { Trans, useTranslation } from "react-i18next";
import { useOutletContext } from "react-router-dom";
import { Group } from "../settings/SettingsRows";
import ReturnTo from "./ReturnTo";
import { EMAIL, PHONE, PHONE_LINK } from "./contact";
import "./Help.css";

// One part of the text, such as "privacy.keeps" in the word lists. It has a title and
// a list, a paragraph, or a paragraph with one below it about reaching the office.
function Section({ name }) {
  const { t, i18n } = useTranslation();
  const items = `${name}.items`;
  const contact = `${name}.contact`;
  return (
    <Group title={t(`${name}.title`)}>
      <div className="legal-text">
        {i18n.exists(items) ? (
          <ul>
            {t(items, { returnObjects: true }).map((item, index) => (
              <li key={item}>
                <Trans i18nKey={`${items}.${index}`} components={{ b: <strong /> }} />
              </li>
            ))}
          </ul>
        ) : (
          <p>{t(`${name}.text`)}</p>
        )}
        {i18n.exists(contact) && (
          <p>
            <Trans
              i18nKey={contact}
              values={{ phone: PHONE, email: EMAIL }}
              components={{
                phone: <a className="ui-link" href={PHONE_LINK} />,
                email: <a className="ui-link" href={`mailto:${EMAIL}`} />,
              }}
            />
          </p>
        )}
      </div>
    </Group>
  );
}

// isDraft stays until the school has approved the text
function LegalPage({ title, sections, isDraft = false }) {
  const { t } = useTranslation();
  const { user } = useOutletContext();
  return (
    <div className="ui-page set-page legal-page ui-enter">
      <ReturnTo to={user ? "/settings" : "/help"} />
      <h1 className="ui-title">{title}</h1>
      <p className="ui-sub">{isDraft ? t("legal.draft") : "Roxana School"}</p>
      <div className="set-groups">
        {sections.map((name) => (
          <Section key={name} name={name} />
        ))}
      </div>
    </div>
  );
}

export default LegalPage;
