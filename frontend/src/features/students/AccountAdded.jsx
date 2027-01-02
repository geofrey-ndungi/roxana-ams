import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Avatar from "../../components/Avatar";
import "./AddStudent.css";

// What the office gives to a new student or teacher. The server can't show the
// password again. line: who they are, under the name. note: something to know.
function AccountAdded({ person, line, note, profile, addLabel, onAddAnother }) {
  const { t } = useTranslation();
  return (
    <section className="ui-card as-done" role="status">
      <Avatar name={person.name} photo={person.photo} size="large" />
      <h2>{t("students.wasAdded", { name: person.name })}</h2>
      <p className="ui-soft">{line}</p>
      {note && <p className="as-note">{note}</p>}
      <dl className="ui-facts as-login">
        <div>
          <dt>{t("signIn.username")}</dt>
          <dd>{person.username}</dd>
        </div>
        <div>
          <dt>{t("signIn.password")}</dt>
          <dd>{person.password}</dd>
        </div>
      </dl>
      <p>{t("students.writeDown")}</p>
      <div className="ui-actions">
        <Link className="ui-button" to={profile}>
          {t("students.openProfile")}
        </Link>
        <button type="button" className="ui-button is-primary" onClick={onAddAnother}>
          {addLabel}
        </button>
      </div>
    </section>
  );
}

export default AccountAdded;
