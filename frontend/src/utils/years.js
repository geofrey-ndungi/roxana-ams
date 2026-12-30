// Today where this computer is, as "2026-10-15"
const todayIso = () => new Date().toLocaleDateString("en-CA");

const newestOf = (years) => [...years].sort((a, b) => a.year - b.year).at(-1);

// The year the school is in: the one going on now, or between two years the one
// marked active. The same rule as current_academic_year on the server.
export const currentYear = (years, today = todayIso()) =>
  years.find((year) => year.start_date <= today && year.end_date >= today) ||
  years.find((year) => year.is_active) ||
  newestOf(years);

// The current year and the ones after it, which a new student can start in
export const startingYears = (years, today = todayIso()) => {
  const current = currentYear(years, today);
  return years
    .filter((year) => year.year >= current.year)
    .sort((a, b) => a.year - b.year)
    .map((year) => ({ value: String(year.id), label: String(year.year) }));
};

// The year to move a whole class into: the one going on now. Between two years it is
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
