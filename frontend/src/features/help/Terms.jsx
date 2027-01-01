import LegalPage from "./LegalPage";

const SECTIONS = [
  {
    heading: "Who can use it",
    content: (
      <p>
        Students, teachers and staff of Roxana School, with the account that the school
        gave them.
      </p>
    ),
  },
  {
    heading: "Your account",
    content: (
      <ul>
        <li>Keep your password to yourself, and change the first one you were given.</li>
        <li>Sign out on a computer that other people use too.</li>
        <li>Tell the school office if you think someone else has used your account.</li>
      </ul>
    ),
  },
  {
    heading: "What isn’t allowed",
    content: (
      <ul>
        <li>Using someone else’s account, or letting someone use yours.</li>
        <li>Trying to see or change records that aren’t yours to see or change.</li>
        <li>Sharing the details, results or photos of other people.</li>
        <li>Changing a report card or a transcript after you downloaded it.</li>
      </ul>
    ),
  },
  {
    heading: "Results and documents",
    content: (
      <p>
        The app shows the marks the school has released. If one is wrong, tell the school
        and it will be looked at. A report card or transcript is official when the school
        has signed and stamped it.
      </p>
    ),
  },
  {
    heading: "When an account is closed",
    content: (
      <p>
        The school can close an account when someone leaves, or when these rules are
        broken.
      </p>
    ),
  },
  {
    heading: "When the app doesn’t work",
    content: (
      <p>
        The app can be down for a while, for example for an update. The school office can
        still help you then.
      </p>
    ),
  },
  {
    heading: "Changes",
    content: (
      <p>The school can change these terms, and tells you with an announcement in the app.</p>
    ),
  },
];

const Terms = () => <LegalPage title="Terms of service" sections={SECTIONS} isDraft />;

export default Terms;
