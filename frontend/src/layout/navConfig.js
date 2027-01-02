import {
  LayoutGrid,
  User,
  BookOpen,
  ClipboardCheck,
  ChartNoAxesCombined,
  Calendar,
  Library,
  CircleHelp,
  UserGroup,
  UserPlus,
  Users,
  DoorOpen,
  CalendarRange,
  Megaphone,
  FileText,
  ScrollText,
  Settings2,
} from "lucide-react";

// The labels are the names of words in i18n/en.json and sw.json.
// An item with a "to" is a real page. An item with soon: true is greyed out.
// "page" is its name in the search, for a label that needs the one above it.
// To change an icon later, change the name here (and in the import above).

export const studentNav = {
  main: [
    { label: "nav.dashboard", icon: LayoutGrid, to: "/dashboard" },
    { label: "nav.myProfile", icon: User, to: "/profile", section: "nav.schoolManagement" },
    { label: "nav.attendance", icon: ClipboardCheck, to: "/my-attendance", section: "nav.dailyOperations" },
    { label: "nav.timetable", icon: Calendar, to: "/timetable", section: "nav.dailyOperations" },
    {
      label: "nav.examinations",
      icon: FileText,
      section: "nav.dailyOperations",
      children: [
        { label: "nav.results", page: "search.examResults", icon: ClipboardCheck, to: "/examinations/results" },
        { label: "nav.reportCards", icon: ScrollText, to: "/examinations/report-cards" },
      ],
    },
    { label: "nav.announcements", icon: Megaphone, to: "/announcements", section: "nav.dailyOperations" },
  ],
  sectionTitle: "nav.mySchool",
  school: [
    { label: "nav.library", icon: Library, soon: true },
    { label: "nav.help", icon: CircleHelp, to: "/help" },
  ],
};

export const classTeacherNav = {
  main: [
    { label: "nav.dashboard", icon: LayoutGrid, to: "/dashboard" },
    { label: "nav.attendance", icon: ClipboardCheck, to: "/attendance", section: "nav.dailyOperations" },
    { label: "nav.timetable", icon: Calendar, to: "/timetable", section: "nav.dailyOperations" },
    {
      label: "nav.examinations",
      icon: FileText,
      section: "nav.dailyOperations",
      children: [
        { label: "nav.results", page: "search.examResults", icon: ClipboardCheck, to: "/examinations/results" },
        { label: "nav.reportCards", icon: ScrollText, to: "/examinations/report-cards" },
        { label: "nav.analytics", page: "search.examAnalytics", icon: ChartNoAxesCombined, to: "/examinations/analytics" },
      ],
    },
    { label: "nav.announcements", icon: Megaphone, to: "/announcements", section: "nav.dailyOperations" },
  ],
  sectionTitle: "",
  school: [],
};

// Someone who only teaches subjects has no register to mark and no report cards
const CLASS_TEACHER_ONLY = ["/attendance", "/examinations/report-cards"];
const isForEveryone = ({ to }) => !CLASS_TEACHER_ONLY.includes(to);

export const teacherNav = {
  ...classTeacherNav,
  main: classTeacherNav.main
    .filter(isForEveryone)
    .map((item) =>
      item.children ? { ...item, children: item.children.filter(isForEveryone) } : item,
    ),
};

export const adminNav = {
  main: [
    { label: "nav.dashboard", icon: LayoutGrid, to: "/dashboard" },
    { label: "nav.students", icon: UserGroup, to: "/students", section: "nav.schoolManagement" },
    { label: "nav.newStudent", icon: UserPlus, to: "/new-student", section: "nav.schoolManagement" },
    { label: "nav.teachers", icon: Users, to: "/teachers", section: "nav.schoolManagement" },
    { label: "nav.classes", icon: DoorOpen, to: "/classes", section: "nav.schoolManagement" },
    { label: "nav.subjects", icon: BookOpen, to: "/subjects", section: "nav.schoolManagement" },
    { label: "nav.academicYears", icon: CalendarRange, to: "/academic-years", section: "nav.schoolManagement" },
    { label: "nav.attendance", icon: ClipboardCheck, to: "/attendance", section: "nav.dailyOperations" },
    { label: "nav.timetable", icon: Calendar, to: "/timetable", section: "nav.dailyOperations" },
    {
      label: "nav.examinations",
      icon: FileText,
      section: "nav.dailyOperations",
      children: [
        { label: "nav.results", page: "search.examResults", icon: ClipboardCheck, to: "/examinations/results" },
        { label: "nav.reportCards", icon: ScrollText, to: "/examinations/report-cards" },
        { label: "nav.analytics", page: "search.examAnalytics", icon: ChartNoAxesCombined, to: "/examinations/analytics" },
      ],
    },
    { label: "nav.announcements", icon: Megaphone, to: "/announcements", section: "nav.dailyOperations" },
  ],
  sectionTitle: "",
  school: [],
};

// The pages that the search in the top bar finds
export const pagesOf = (nav) => [
  ...nav.main.flatMap((item) => item.children ?? item),
  { label: "account.settings", icon: Settings2, to: "/settings" },
  { label: "nav.help", icon: CircleHelp, to: "/help" },
];
