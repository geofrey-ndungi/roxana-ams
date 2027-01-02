// The app in English and Kiswahili. Each language has one file with all its words, and
// a page asks for one by its name: t("nav.students"). A word that is missing in
// Kiswahili shows in English.
import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./en.json";
import sw from "./sw.json";
import { readPreference, savePreference } from "../utils/preferences";

export const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "sw", name: "Kiswahili" },
];

// Most pages are only in English so far, so the school can't choose yet
export const CAN_CHOOSE = import.meta.env.DEV;

const isOurs = (code) => LANGUAGES.some((language) => language.code === code);

const saved = CAN_CHOOSE ? readPreference("language") : null;

i18next.use(initReactI18next).init({
  resources: { en: { translation: en }, sw: { translation: sw } },
  lng: isOurs(saved) ? saved : "en",
  fallbackLng: "en",
  initAsync: false, // the words are here already
  interpolation: { escapeValue: false }, // React does that
});
document.documentElement.lang = i18next.language;

// This browser remembers it too, for the sign in page
export function showLanguage(code) {
  if (!CAN_CHOOSE || !isOurs(code)) return;
  savePreference("language", code);
  document.documentElement.lang = code;
  if (code !== i18next.language) i18next.changeLanguage(code);
}

export default i18next;
