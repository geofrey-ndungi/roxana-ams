import i18next from "i18next";

// The server sends these in English. One it doesn't know stays as it is.

// "Male"
export const genderWord = (gender) =>
  gender &&
  i18next.t(`profile.genders.${gender.toLowerCase()}`, { defaultValue: gender });

// "Mother"
export const relationshipWord = (relationship) =>
  i18next.t(`profile.relationships.${relationship.toLowerCase().replaceAll(" ", "-")}`, {
    defaultValue: relationship,
  });
