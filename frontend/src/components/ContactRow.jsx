import { Mail, Phone } from "lucide-react";
import { useTranslation } from "react-i18next";
import "./ContactRow.css";

const WAYS = {
  phone: { label: "profile.phone", scheme: "tel:", Icon: Phone },
  email: { label: "profile.email", scheme: "mailto:", Icon: Mail },
};

// A way to reach someone, inside a list with the class "contact-rows".
// Without a value there is nothing to open.
function ContactRow({ way, value }) {
  const { t } = useTranslation();
  const { label, scheme, Icon } = WAYS[way];
  const Row = value ? "a" : "div";
  return (
    <li>
      <Row className="contact-row" href={value ? `${scheme}${value}` : undefined}>
        <Icon strokeWidth={1.8} aria-hidden="true" />
        <div>
          <span>{t(label)}</span>
          <strong>{value || t("profile.notGiven")}</strong>
        </div>
      </Row>
    </li>
  );
}

export default ContactRow;
