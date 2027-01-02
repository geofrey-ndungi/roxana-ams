import i18next from "i18next";

// Lists at the top of a file name their words, such as "nav.classes", because the
// language can change later. This gives [{ value, label }] with the words themselves.
export const withWords = (options) =>
  options.map((option) => ({ ...option, label: i18next.t(option.label) }));
