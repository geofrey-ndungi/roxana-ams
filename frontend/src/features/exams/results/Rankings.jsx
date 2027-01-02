import { useState } from "react";
import { useTranslation } from "react-i18next";
import CustomDropdown from "../../../components/CustomDropdown";

const OVERALL = "overall";

// Rankings for the whole class, or for one subject at a time.
function Rankings({ rankings }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState(OVERALL);

  const groups = new Map();
  rankings.forEach((row) => {
    const key = row.type === "CLASS" ? OVERALL : String(row.subject);
    const label = row.type === "CLASS" ? t("results.wholeClass") : row.subject_name;
    if (!groups.has(key)) groups.set(key, { label, rows: [] });
    groups.get(key).rows.push(row);
  });
  if (groups.size === 0) return null;

  // There is no overall ranking when nobody has a mark in every subject.
  const active = groups.has(chosen)
    ? chosen
    : groups.has(OVERALL)
      ? OVERALL
      : groups.keys().next().value;

  return (
    <section className="ui-card has-rows">
      <div className="ui-card-head">
        <h2 className="ui-heading">{t("results.rankings")}</h2>
        {groups.size > 1 && (
          <CustomDropdown
            isSmall
            fits
            label={t("results.chooseRanking")}
            value={active}
            onChange={setChosen}
            options={[...groups].map(([key, { label }]) => ({ value: key, label }))}
          />
        )}
      </div>
      <div className="ui-table-wrap">
        <table className="ui-table ex-rankings">
          <thead>
            <tr>
              <th scope="col">{t("results.rank")}</th>
              <th scope="col">{t("common.student")}</th>
              <th scope="col" className="is-end">
                {active === OVERALL ? t("results.average") : t("exams.mark")}
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.get(active).rows.map((row) => (
              <tr key={row.student_id}>
                <td>{row.rank}</td>
                <th scope="row">{row.student_name}</th>
                <td className="is-end">{row.percentage}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default Rankings;
