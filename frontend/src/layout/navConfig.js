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
} from "lucide-react";

// An item with a "to" is a real page. An item with soon: true is greyed out.
// To change an icon later, change the name here (and in the import above).

export const studentNav = {
  main: [
    { label: "Dashboard", icon: LayoutGrid, to: "/dashboard" },
    { label: "My Profile", icon: User, to: "/profile", section: "School management" },
    { label: "Subjects", icon: BookOpen, to: "/subjects", section: "School management" },
    { label: "Attendance", icon: ClipboardCheck, to: "/my-attendance", section: "Daily operations" },
    { label: "Timetable", icon: Calendar, to: "/timetable", section: "Daily operations" },
    {
      label: "Examinations",
      icon: FileText,
      section: "Daily operations",
      children: [
        { label: "Results", icon: ClipboardCheck, to: "/examinations/results" },
        { label: "Report cards", icon: ScrollText, to: "/examinations/report-cards" },
      ],
    },
    { label: "Announcements", icon: Megaphone, to: "/announcements", section: "Daily operations" },
  ],
  sectionTitle: "My School",
  school: [
    { label: "Library", icon: Library, soon: true },
    { label: "Help", icon: CircleHelp, soon: true },
  ],
};

export const teacherNav = {
  main: [
    { label: "Dashboard", icon: LayoutGrid, to: "/dashboard" },
    { label: "Subjects", icon: BookOpen, to: "/subjects", section: "School management" },
    { label: "Attendance", icon: ClipboardCheck, to: "/attendance", section: "Daily operations" },
    { label: "Timetable", icon: Calendar, to: "/timetable", section: "Daily operations" },
    {
      label: "Examinations",
      icon: FileText,
      section: "Daily operations",
      children: [
        { label: "Results", icon: ClipboardCheck, to: "/examinations/results" },
        { label: "Report cards", icon: ScrollText, to: "/examinations/report-cards" },
        { label: "Analytics", icon: ChartNoAxesCombined, to: "/examinations/analytics" },
      ],
    },
    { label: "Announcements", icon: Megaphone, to: "/announcements", section: "Daily operations" },
  ],
  sectionTitle: "",
  school: [],
};

export const adminNav = {
  main: [
    { label: "Dashboard", icon: LayoutGrid, to: "/dashboard" },
    { label: "Students", icon: UserGroup, to: "/students", section: "School management" },
    { label: "New student", icon: UserPlus, to: "/new-student", section: "School management" },
    { label: "Teachers", icon: Users, to: "/teachers", section: "School management" },
    { label: "Classes", icon: DoorOpen, to: "/classes", section: "School management" },
    { label: "Subjects", icon: BookOpen, to: "/subjects", section: "School management" },
    { label: "Academic years", icon: CalendarRange, to: "/academic-years", section: "School management" },
    { label: "Attendance", icon: ClipboardCheck, to: "/attendance", section: "Daily operations" },
    { label: "Timetable", icon: Calendar, to: "/timetable", section: "Daily operations" },
    {
      label: "Examinations",
      icon: FileText,
      section: "Daily operations",
      children: [
        { label: "Results", icon: ClipboardCheck, to: "/examinations/results" },
        { label: "Report cards", icon: ScrollText, to: "/examinations/report-cards" },
        { label: "Analytics", icon: ChartNoAxesCombined, to: "/examinations/analytics" },
      ],
    },
    { label: "Announcements", icon: Megaphone, to: "/announcements", section: "Daily operations" },
  ],
  sectionTitle: "",
  school: [],
};