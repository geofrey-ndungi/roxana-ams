import { useOutletContext } from "react-router-dom";
import { Group } from "../settings/SettingsRows";
import ReturnTo from "./ReturnTo";
import "./Help.css";

// A list of sections. isDraft stays until the school has approved the text.
function LegalPage({ title, sections, isDraft = false }) {
  const { user } = useOutletContext();
  return (
    <div className="ui-page set-page legal-page ui-enter">
      <ReturnTo to={user ? "/settings" : "/help"} />
      <h1 className="ui-title">{title}</h1>
      <p className="ui-sub">
        {isDraft ? "Draft, not approved by the school yet" : "Roxana School"}
      </p>
      <div className="set-groups">
        {sections.map(({ heading, content }) => (
          <Group key={heading} title={heading}>
            <div className="legal-text">{content}</div>
          </Group>
        ))}
      </div>
    </div>
  );
}

export default LegalPage;
