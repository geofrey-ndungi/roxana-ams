// The questions on the Help page. They say what the app really does, so change them
// when it changes.
// id: for a link to one question, such as /help#forgot-password
// to: the page it is about, for people who are signed in
// isClassTeacher: only for a teacher with a class of their own

const SIGNING_IN = {
  title: "Signing in",
  questions: [
    {
      id: "forgot-password",
      question: "I forgot my password",
      answer: [
        "Ask the school office for a new one. They can make it while you wait.",
        "After you sign in with it, choose your own under Settings and privacy, Change password.",
      ],
    },
    {
      id: "username",
      question: "What is my username?",
      answer: [
        "It is usually your first and last name with a dot between them, like amani.kamau. The school office can look it up for you.",
      ],
    },
    {
      id: "too-many-tries",
      question: "It says “Too many wrong tries”",
      answer: [
        "Wait 15 minutes and try again. If you don’t remember your password, ask the school office for a new one. It works straight away.",
      ],
    },
    {
      id: "signed-out",
      question: "Why was I signed out?",
      answer: [
        "You are signed out after 15 minutes without doing anything, so nobody else can use your account on a computer you left open. It also happens when your password is changed.",
      ],
    },
  ],
};

const ACCOUNT = {
  title: "Your account",
  questions: [
    {
      id: "change-password",
      question: "How do I change my password?",
      answer: [
        "Open Settings and privacy and choose Change password. You need your current password. Every other device is signed out.",
      ],
      to: "/settings",
      page: "Settings and privacy",
    },
    {
      id: "other-devices",
      question: "I am still signed in on another device",
      answer: [
        "Open Settings and privacy and choose Active sessions. Sign out the devices you don’t use or don’t know. If you don’t know one, change your password too.",
      ],
      to: "/settings",
      page: "Settings and privacy",
    },
    {
      id: "dark-mode",
      question: "How do I turn on dark mode?",
      answer: ["Choose Dark under Appearance in Settings and privacy."],
      to: "/settings",
      page: "Settings and privacy",
    },
  ],
};

const STUDENT = [
  {
    title: "Results and report cards",
    questions: [
      {
        id: "results",
        question: "Where are my results?",
        answer: [
          "Open Examinations, then Results, and choose the exam at the top. An exam is only there after the school has released its results.",
        ],
        to: "/examinations/results",
        page: "Results",
      },
      {
        id: "report-card",
        question: "How do I download my report card?",
        answer: [
          "Choose the exam under Results and press Download report card. It is a PDF that you can print or send.",
        ],
        to: "/examinations/results",
        page: "Results",
      },
      {
        id: "transcript",
        question: "How do I get my transcript?",
        answer: [
          "A transcript has the results of all your years. The school gives it to students who are moving to another school and have cleared.",
          "When the office has allowed it, you can download it under Settings and privacy.",
        ],
        to: "/settings",
        page: "Settings and privacy",
      },
      {
        id: "wrong-mark",
        question: "One of my marks is wrong",
        answer: ["Talk to the teacher of that subject, or to your class teacher."],
      },
    ],
  },
  {
    title: "School days",
    questions: [
      {
        id: "wrong-attendance",
        question: "My attendance is wrong",
        answer: ["Tell your class teacher which day it is. They can correct it."],
        to: "/my-attendance",
        page: "Attendance",
      },
      {
        id: "wrong-details",
        question: "My name, phone number or guardian is wrong",
        answer: ["Ask the school office to change it. You can see what they have under My Profile."],
        to: "/profile",
        page: "My Profile",
      },
    ],
  },
];

const TEACHER = [
  {
    title: "Attendance",
    isClassTeacher: true,
    questions: [
      {
        id: "mark-attendance",
        question: "How do I mark attendance?",
        answer: [
          "Open Attendance. Everyone starts as Present, so only change the students who are late, excused or absent, and press Save.",
          "For an excused student you can write the reason.",
        ],
        to: "/attendance",
        page: "Attendance",
      },
      {
        id: "correct-attendance",
        question: "How do I correct an earlier day?",
        answer: [
          "Go back with the arrows, or press the date to choose a day. Make the change and press Update. Days that haven’t come yet can’t be marked, and there is no school on Saturday and Sunday.",
        ],
        to: "/attendance",
        page: "Attendance",
      },
    ],
  },
  {
    title: "Exam marks",
    questions: [
      {
        id: "enter-marks",
        question: "How do I enter marks?",
        answer: [
          "Open Examinations, then Results, and choose your class and subject. Marks are saved while you type.",
          "When you are done, press Submit marks, so the office knows they are ready.",
        ],
        to: "/examinations/results",
        page: "Results",
      },
      {
        id: "absent-from-exam",
        question: "A student missed the exam",
        answer: [
          "Press Absent next to their name. They get no mark, it doesn’t count in their mean, and their report card says Absent.",
        ],
        to: "/examinations/results",
        page: "Results",
      },
      {
        id: "change-submitted-marks",
        question: "I submitted a wrong mark",
        answer: [
          "Press Change marks, correct it and submit again. After the results are released you can’t change them anymore, so then tell the school office.",
        ],
        to: "/examinations/results",
        page: "Results",
      },
    ],
  },
  {
    title: "Report cards",
    isClassTeacher: true,
    questions: [
      {
        id: "comments",
        question: "How do I write the comments?",
        answer: [
          "Open Examinations, then Report cards, and choose a student. The comment is saved while you type. Choose No comment above the list to see who is left.",
        ],
        to: "/examinations/report-cards",
        page: "Report cards",
      },
      {
        id: "print-cards",
        question: "How do I print the report cards?",
        answer: [
          "Press Print all for the whole class. For one student, choose the student, press Preview and then Print.",
        ],
        to: "/examinations/report-cards",
        page: "Report cards",
      },
    ],
  },
  {
    title: "Timetable",
    questions: [
      {
        id: "wrong-lesson",
        question: "A lesson in my timetable is wrong",
        answer: ["Tell the school office. Only they can change the timetable."],
        to: "/timetable",
        page: "Timetable",
      },
    ],
  },
];

const ADMIN = [
  {
    title: "Students and teachers",
    questions: [
      {
        id: "add-student",
        question: "How do I add a new student?",
        answer: [
          "Open New student and fill in the form. At the end you get a username and a password for the student. Write the password down, because it is only shown once.",
        ],
        to: "/new-student",
        page: "New student",
      },
      {
        id: "add-teacher",
        question: "How do I add a new teacher?",
        answer: [
          "Open Teachers and press New teacher. You can choose their class and subjects right away. Write the password down, because it is only shown once.",
        ],
        to: "/teachers/new",
        page: "New teacher",
      },
      {
        id: "reset-password",
        question: "Someone forgot their password",
        answer: [
          "Open their profile and press Reset password. Give them the new one. They are signed out everywhere, and the old password stops working.",
        ],
        to: "/students",
        page: "Students",
      },
      {
        id: "enroll",
        question: "How do I move students to their next class?",
        answer: [
          "Open Students and press Enroll students. Choose last year’s class and drag each student to the next one, or move the whole class with one button. Nothing changes until you press Save.",
        ],
        to: "/students/enroll",
        page: "Enroll students",
      },
      {
        id: "give-transcript",
        question: "A student is moving to another school",
        answer: [
          "Open their profile. Under Transcript you can download it, to print and stamp. If they have cleared, you can also let the student download it.",
        ],
        to: "/students",
        page: "Students",
      },
    ],
  },
  {
    title: "Examinations",
    questions: [
      {
        id: "new-exam",
        question: "How do I add an examination?",
        answer: [
          "Open Examinations, then Results, and press New examination. Its teachers can then enter the marks.",
        ],
        to: "/examinations/results",
        page: "Results",
      },
      {
        id: "release",
        question: "How do students get to see their results?",
        answer: [
          "Open the examination and press Release results. Before that, students see nothing. You also choose there whether each student sees their own place in the class.",
        ],
        to: "/examinations/results",
        page: "Results",
      },
    ],
  },
  {
    title: "The school year",
    questions: [
      {
        id: "new-year",
        question: "How do I add the next school year?",
        answer: [
          "Open Academic years and press New year. Fill in the dates of the year and its three terms. The app changes to the new year by itself on its first day.",
        ],
        to: "/academic-years",
        page: "Academic years",
      },
      {
        id: "announcement",
        question: "How do I tell everyone something?",
        answer: [
          "Open Announcements and write a new one. It can go to everyone, the teachers, the students or some classes. Pin it, or give it a last day, if people who join later should see it too.",
        ],
        to: "/announcements",
        page: "Announcements",
      },
    ],
  },
];

const BY_ROLE = { STUDENT, TEACHER, ADMIN };

/** The groups for this person, or only the ones about signing in. */
export function questionsFor(user) {
  if (!user) return [SIGNING_IN];
  const isClassTeacher = user.class_teacher_of?.length > 0;
  return [
    ...(BY_ROLE[user.role] ?? []).filter((group) => !group.isClassTeacher || isClassTeacher),
    ACCOUNT,
    SIGNING_IN,
  ];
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
