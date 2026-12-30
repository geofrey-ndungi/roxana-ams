// Today where this computer is, as "2026-10-15"
const todayIso = () => new Date().toLocaleDateString("en-CA");

// The year to enroll students in: the one going on now. Between two years it is
// the one that starts next, so nobody lands in a year that is already over.
export const enrollmentYear = (years, today = todayIso()) => {
  const byStart = [...years].sort((a, b) => a.start_date.localeCompare(b.start_date));
  return byStart.find((year) => year.end_date >= today) || byStart.at(-1);
};

export const yearOptions = (years, today = todayIso()) =>
  years.map((year) => ({
    value: String(year.id),
    label: year.end_date < today ? `${year.year} (ended)` : String(year.year),
  }));
