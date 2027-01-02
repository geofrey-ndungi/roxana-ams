import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Avatar from "../../../components/Avatar";
import { fromServer } from "../../../i18n/server";
import Trend from "../Trend";
import { AreaRow } from "./NeedsAttention";
import {
  FROM_SCHOOL,
  mostImproved,
  studentPage,
} from "./schoolAnalytics";

const whole = (value) => (value === null ? "–" : Math.round(value));

function Students({ title, students }) {
  return (
    <section>
      <h2>{title}</h2>
      <ul>
        {students.map((student) => {
          const change = student.change === null ? null : Math.round(student.change);
          return (
            <li key={student.id}>
              <Link className="sa-item" to={studentPage(student)} state={FROM_SCHOOL}>
                <Avatar name={student.name} photo={student.photo} />
                <span>
                  <b>{student.name}</b>
                  <small>{student.class_name}</small>
                </span>
                <strong>{whole(student.mean)}</strong>
                {change !== null && (
                  <em>
                    <Trend change={change} />
                  </em>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function SmallTable({ title, heads, rows }) {
  return (
    <section>
      <h2>{title}</h2>
      <table className="ui-table">
        <thead>
          <tr>
            {heads.map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, ...values]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {values.map((value, index) => (
                <td key={heads[index + 1]}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// The smaller questions under the classes. One without an answer isn't there.
function SchoolExtras({ data, cells, onOpen }) {
  const { t } = useTranslation();
  const improved = mostImproved(cells);
  const top = data.classes.map((row) => row.top).filter(Boolean);
  const moved = data.classes.filter(({ moves }) => moves);
  const days = data.attendance.filter(({ students }) => students > 0);
  const gender = data.gender.filter(({ girls, boys }) => girls !== null || boys !== null);

  return (
    <div className="sa-extras">
      {improved.length > 0 && (
        <section>
          <h2>{t("analytics.mostImproved")}</h2>
          <ul>
            {improved.map((cell) => (
              <AreaRow key={cell.key} cell={cell} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      )}
      {data.support.length > 0 && (
        <Students title={t("analytics.toSupport")} students={data.support} />
      )}
      {top.length > 0 && <Students title={t("analytics.topInEach")} students={top} />}
      {days.length > 0 && (
        <section>
          <h2>{t("analytics.attendanceAndResults")}</h2>
          <dl className="sa-days">
            {days.map(({ label, mean, students }) => (
              <div key={label}>
                <dt>
                  {fromServer(label)}
                  <small>{t("common.studentCountIn", { count: students })}</small>
                </dt>
                <dd>
                  <i style={{ width: `${mean}%` }} />
                  <b>{whole(mean)}</b>
                </dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {moved.length > 0 && (
        <SmallTable
          title={t("analytics.changedLevel")}
          heads={[
            t("common.class"),
            t("analytics.upShort"),
            t("analytics.same"),
            t("analytics.downShort"),
          ]}
          rows={moved.map(({ name, moves }) => [
            name,
            <span key="up" className={moves.up ? "xa-up" : "xa-soft"}>
              {moves.up}
            </span>,
            moves.same,
            <span key="down" className={moves.down ? "xa-down" : "xa-soft"}>
              {moves.down}
            </span>,
          ])}
        />
      )}
      {gender.length > 0 && (
        <SmallTable
          title={t("analytics.girlsAndBoys")}
          heads={[t("exams.learningArea"), t("analytics.girls"), t("analytics.boys")]}
          rows={gender.map(({ subject, girls, boys }) => [subject, whole(girls), whole(boys)])}
        />
      )}
    </div>
  );
}

export default SchoolExtras;
