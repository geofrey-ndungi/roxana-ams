import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import i18next from "i18next";
import { useTranslation } from "react-i18next";
import api from "../../../api/axios";
import Avatar from "../../../components/Avatar";
import CustomDropdown from "../../../components/CustomDropdown";
import Toast from "../../../components/Toast";
import { REASONS, STATUSES, reasonText } from "../../dashboard/attendance";

// A teacher can have written something of their own
const reasonOptions = (reason) => {
  const options = REASONS.map((value) => ({ value, label: reasonText(value) }));
  if (!reason) return options;
  if (!REASONS.includes(reason)) options.unshift({ value: reason, label: reason });
  return [...options, { value: "", label: i18next.t("attendance.noReason") }];
};

// onReason(id, reason): shows it in the list
function AwayList({ students, onReason }) {
  const { t } = useTranslation();
  const [savedId, setSavedId] = useState(null);
  const [failed, setFailed] = useState(0);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const save = async ({ id, reason: before }, reason) => {
    onReason(id, reason);
    try {
      await api.patch(`/attendance/${id}/`, { reason });
      setSavedId(id);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setSavedId(null), 1600);
    } catch (error) {
      console.error(error);
      onReason(id, before);
      setFailed(failed + 1);
    }
  };

  return (
    <>
      <table className="aa-table aa-away">
        <thead>
          <tr>
            <th scope="col">{t("common.student")}</th>
            <th scope="col">{t("common.class")}</th>
            <th scope="col">{t("attendance.status")}</th>
            <th scope="col">{t("attendance.reason")}</th>
            <th scope="col">{t("profile.relationships.parent")}</th>
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <th scope="row">
                <span>
                  <Avatar name={student.name} photo={student.photo} />
                  <Link className="ui-open" to={`/students/${student.student_id}`}>
                    {student.name}
                  </Link>
                </span>
              </th>
              <td>{student.class_name}</td>
              <td className={`is-${student.status.toLowerCase()}`}>
                {t(STATUSES[student.status].label)}
              </td>
              <td>
                <span className="aa-reason">
                  <CustomDropdown
                    isSmall
                    label={t("attendance.reasonFor", { name: student.name })}
                    placeholder={t("attendance.addReason")}
                    value={student.reason}
                    options={reasonOptions(student.reason)}
                    onChange={(reason) => reason !== student.reason && save(student, reason)}
                  />
                  <Check
                    size={16}
                    strokeWidth={2.4}
                    className={savedId === student.id ? "is-shown" : undefined}
                    aria-hidden="true"
                  />
                </span>
              </td>
              <td>
                {student.parent ? (
                  <>
                    {student.parent.name},{" "}
                    <a href={`tel:${student.parent.phone.replace(/[^+\d]/g, "")}`}>
                      {student.parent.phone}
                    </a>
                  </>
                ) : (
                  <span className="ui-soft">{t("attendance.noParent")}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <span className="ui-hidden" role="status">
        {savedId && t("attendance.reasonSaved")}
      </span>
      {failed > 0 && (
        <Toast key={failed} isLong onDone={() => setFailed(0)}>
          {t("attendance.reasonFailed")}
        </Toast>
      )}
    </>
  );
}

export default AwayList;
