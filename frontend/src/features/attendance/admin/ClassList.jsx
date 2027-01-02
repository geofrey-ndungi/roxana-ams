import { useEffect, useRef } from "react";
import { ChevronRight } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { STATUSES } from "../../dashboard/attendance";
import { markedOf } from "./counts";

const KEYS = Object.keys(STATUSES);

function Numbers({ schoolClass }) {
  const { t } = useTranslation();
  const marked = markedOf(schoolClass.counts);
  const { students } = schoolClass;

  if (students > 0 && marked >= students) {
    return KEYS.map((key) => <td key={key}>{schoolClass.counts[key]}</td>);
  }
  let note = t("attendance.NONE");
  if (students === 0) note = t("reportCards.noStudents");
  else if (marked) note = t("attendance.markedOf", { marked, of: students });
  return (
    <td colSpan={KEYS.length} className={students ? "is-waiting" : "ui-soft"}>
      {note}
    </td>
  );
}

// linkTo: gives the address of a class. returnedFrom: the class that was just open.
function ClassList({ classes, linkTo, returnedFrom }) {
  const { t } = useTranslation();
  const returnedRef = useRef(null);

  // Someone using the keyboard continues where they were
  useEffect(() => {
    returnedRef.current?.focus({ preventScroll: true, focusVisible: false });
  }, []);

  return (
    <table className="aa-table aa-classes">
      <thead>
        <tr>
          <th scope="col">{t("common.class")}</th>
          <th scope="col">{t("account.classTeacherPlain")}</th>
          {KEYS.map((key) => (
            <th key={key} scope="col">
              {t(STATUSES[key].label)}
            </th>
          ))}
          <th aria-hidden="true" />
        </tr>
      </thead>
      <tbody>
        {classes.map((schoolClass) => (
          <tr key={schoolClass.id}>
            <th scope="row">
              <Link
                ref={String(schoolClass.id) === returnedFrom ? returnedRef : undefined}
                to={linkTo(schoolClass.id)}
              >
                {schoolClass.name}
              </Link>
            </th>
            <td className={schoolClass.teacher ? undefined : "ui-soft"}>
              {schoolClass.teacher || t("attendance.noTeacher")}
            </td>
            <Numbers schoolClass={schoolClass} />
            <td aria-hidden="true">
              <ChevronRight size={16} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default ClassList;
