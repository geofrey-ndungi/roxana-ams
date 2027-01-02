import { EMAIL, PHONE, PHONE_LINK } from "./contact";
import LegalPage from "./LegalPage";

const SECTIONS = [
  {
    heading: "What the school keeps",
    content: (
      <ul>
        <li>
          <strong>Students:</strong> name, username, admission number, class, gender, date
          of birth, home area, phone number and photo.
        </li>
        <li>
          <strong>Guardians:</strong> name, relationship to the student, phone number and
          email address.
        </li>
        <li>
          <strong>Teachers:</strong> name, username, gender, date of birth, home area,
          phone number, email address, photo, and the classes and subjects they teach.
        </li>
        <li>
          <strong>School records:</strong> attendance with the reason for an excused day,
          exam marks, and the comments on report cards.
        </li>
        <li>
          <strong>Announcements:</strong> which ones each person has read.
        </li>
        <li>
          <strong>Signing in:</strong> the kind of device and browser, and when it was last
          used. After wrong passwords, the internet address is remembered for 15 minutes.
        </li>
      </ul>
    ),
  },
  {
    heading: "What it is used for",
    content: (
      <p>
        To run the school: classes and timetables, attendance, exams and report cards, and
        reaching a guardian. It isn’t sold and isn’t used for advertising.
      </p>
    ),
  },
  {
    heading: "Who can see it",
    content: (
      <ul>
        <li>
          <strong>A student</strong> sees their own details, attendance, results and report
          cards. If the school releases an exam with rankings, they also see their own
          place, but not the names or marks of others.
        </li>
        <li>
          <strong>A class teacher</strong> sees the names, photos, attendance and results
          of their own class.
        </li>
        <li>
          <strong>A subject teacher</strong> sees the names of the students they teach, and
          the marks in their own subject.
        </li>
        <li>
          <strong>The school office</strong> sees everything above. Only the office sees
          the birthday, home area and guardians of other people.
        </li>
        <li>
          <strong>Nobody</strong> can read a password, not even the office. They can only
          make a new one.
        </li>
      </ul>
    ),
  },
  {
    heading: "What is saved on your device",
    content: (
      <p>
        The app saves that you are signed in, your theme and a few other choices in your
        browser. You can turn the choices off under Settings and privacy, Cookie and
        storage preferences. There are no cookies that follow you to other websites.
      </p>
    ),
  },
  {
    heading: "How long it is kept",
    content: (
      <p>
        The school still has to decide how long records are kept after a student or a
        teacher leaves.
      </p>
    ),
  },
  {
    heading: "What you can ask",
    content: (
      <>
        <p>
          You can ask to see what the school keeps about you or your child, to correct it,
          or to delete it. The school may need to keep some records, and will tell you if
          that is so.
        </p>
        <p>
          Call <a className="ui-link" href={PHONE_LINK}>{PHONE}</a> or write to{" "}
          <a className="ui-link" href={`mailto:${EMAIL}`}>{EMAIL}</a>. If you aren’t happy
          with the answer, you can complain to Kenya’s Office of the Data Protection
          Commissioner.
        </p>
      </>
    ),
  },
];

const Privacy = () => <LegalPage title="Privacy policy" sections={SECTIONS} isDraft />;

export default Privacy;
