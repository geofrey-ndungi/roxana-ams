import logo from "../../assets/logo.png";
import { examName, mark, oneDecimal } from "./examAnalytics";
import "./ReportCardPaper.css";

const orDash = (value, unit = "") => (value === null ? "–" : `${value}${unit}`);

// The report card of one student, as it is printed on A4. Always dark on white.
// reportCardPdf.js draws the same card as a file, so change them together.
function ReportCardPaper({ exam, student }) {
  return (
    <div className="rp-paper">
      <header>
        <img src={logo} alt="" />
        <strong>Roxana School</strong>
        <span>Report card, {examName(exam.title, exam.term_label)}</span>
      </header>
      <dl>
        {[
          ["Name", student.name],
          ["Mean marks", oneDecimal(student.mean)],
          ["Class", exam.class_name],
          ["Level", orDash(student.level)],
          ["Attendance", orDash(student.attendance, "%")],
          ["Total points", orDash(student.points)],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <table>
        <thead>
          <tr>
            <th scope="col">Learning area</th>
            <th scope="col">Mark</th>
            <th scope="col">Level</th>
            <th scope="col">Points</th>
          </tr>
        </thead>
        <tbody>
          {student.subjects.map((subject) => (
            <tr key={subject.subject}>
              <th scope="row">{subject.name}</th>
              <td>{subject.mark === null ? "Absent" : `${mark(subject.mark)}%`}</td>
              <td>{orDash(subject.level)}</td>
              <td>{orDash(subject.points)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3>Class teacher’s comment</h3>
      <p>{student.comment}</p>
      <footer>
        <span>
          {exam.class_teacher ? `${exam.class_teacher}, class teacher` : "Class teacher"}
        </span>
        <span>Head teacher</span>
      </footer>
    </div>
  );
}

export default ReportCardPaper;
