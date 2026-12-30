import { Mail, Phone } from "lucide-react";
import "./ContactRow.css";

const WAYS = {
  phone: { label: "Phone", scheme: "tel:", Icon: Phone },
  email: { label: "Email", scheme: "mailto:", Icon: Mail },
};

// A way to reach someone, inside a list with the class "contact-rows".
// Without a value there is nothing to open.
function ContactRow({ way, value }) {
  const { label, scheme, Icon } = WAYS[way];
  const Row = value ? "a" : "div";
  return (
    <li>
      <Row className="contact-row" href={value ? `${scheme}${value}` : undefined}>
        <Icon strokeWidth={1.8} aria-hidden="true" />
        <div>
          <span>{label}</span>
          <strong>{value || "Not given"}</strong>
        </div>
      </Row>
    </li>
  );
}

export default ContactRow;
