// The questions on the Help page. Their words are in the word lists, under
// "help.questions". They say what the app really does, so change them when it changes.
// id: its name there, and for a link to it, such as /help#forgot-password
// to: the page it is about, for people who are signed in
// isClassTeacher: only for a teacher with a class of their own

const SIGNING_IN = {
  title: "help.groups.signingIn",
  questions: [
    { id: "forgot-password" },
    { id: "username" },
    { id: "too-many-tries" },
    { id: "signed-out" },
  ],
};

const ACCOUNT = {
  title: "help.groups.account",
  questions: [
    { id: "change-password", to: "/settings", page: "account.settings" },
    { id: "other-devices", to: "/settings", page: "account.settings" },
    { id: "dark-mode", to: "/settings", page: "account.settings" },
  ],
};

const STUDENT = [
  {
    title: "help.groups.results",
    questions: [
      { id: "results", to: "/examinations/results", page: "nav.results" },
      { id: "report-card", to: "/examinations/report-cards", page: "nav.reportCards" },
      { id: "transcript", to: "/settings", page: "account.settings" },
      { id: "wrong-mark" },
    ],
  },
  {
    title: "help.groups.schoolDays",
    questions: [
      { id: "wrong-attendance", to: "/my-attendance", page: "nav.attendance" },
      { id: "wrong-details", to: "/profile", page: "nav.myProfile" },
    ],
  },
];

const TEACHER = [
  {
    title: "help.groups.attendance",
    isClassTeacher: true,
    questions: [
      { id: "mark-attendance", to: "/attendance", page: "nav.attendance" },
      { id: "correct-attendance", to: "/attendance", page: "nav.attendance" },
    ],
  },
  {
    title: "help.groups.marks",
    questions: [
      { id: "enter-marks", to: "/examinations/results", page: "nav.results" },
      { id: "absent-from-exam", to: "/examinations/results", page: "nav.results" },
      { id: "change-submitted-marks", to: "/examinations/results", page: "nav.results" },
    ],
  },
  {
    title: "help.groups.reportCards",
    isClassTeacher: true,
    questions: [
      { id: "comments", to: "/examinations/report-cards", page: "nav.reportCards" },
      { id: "print-cards", to: "/examinations/report-cards", page: "nav.reportCards" },
    ],
  },
  {
    title: "help.groups.timetable",
    questions: [
      { id: "wrong-lesson", to: "/timetable", page: "nav.timetable" },
    ],
  },
];

const ADMIN = [
  {
    title: "help.groups.people",
    questions: [
      { id: "add-student", to: "/new-student", page: "nav.newStudent" },
      { id: "add-teacher", to: "/teachers/new", page: "help.pages.newTeacher" },
      { id: "reset-password", to: "/students", page: "nav.students" },
      { id: "enroll", to: "/students/enroll", page: "help.pages.enroll" },
      { id: "give-transcript", to: "/students", page: "nav.students" },
    ],
  },
  {
    title: "help.groups.examinations",
    questions: [
      { id: "new-exam", to: "/examinations/results", page: "nav.results" },
      { id: "release", to: "/examinations/results", page: "nav.results" },
    ],
  },
  {
    title: "help.groups.schoolYear",
    questions: [
      { id: "new-year", to: "/academic-years", page: "nav.academicYears" },
      { id: "announcement", to: "/announcements", page: "nav.announcements" },
    ],
  },
];

const BY_ROLE = { STUDENT, TEACHER, ADMIN };

/** The groups for this person, in the chosen language, or only the ones about signing in. */
export function questionsFor(user, t) {
  const isClassTeacher = user?.class_teacher_of?.length > 0;
  const groups = (BY_ROLE[user?.role] ?? []).filter(
    (group) => !group.isClassTeacher || isClassTeacher
  );
  return [...groups, ...(user ? [ACCOUNT] : []), SIGNING_IN].map((group) => ({
    title: t(group.title),
    questions: group.questions.map(({ id, to, page }) => ({
      id,
      to,
      page: page && t(page),
      question: t(`help.questions.${id}.question`),
      answer: t(`help.questions.${id}.answer`, { returnObjects: true }),
    })),
  }));
}

/** Keeps the questions that have every word, in the question or in the answer. */
export function findQuestions(groups, text) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return groups
    .map((group) => ({
      ...group,
      questions: group.questions.filter(({ question, answer }) => {
        const all = [group.title, question, ...answer].join(" ").toLowerCase();
        return words.every((word) => all.includes(word));
      }),
    }))
    .filter((group) => group.questions.length > 0);
}
