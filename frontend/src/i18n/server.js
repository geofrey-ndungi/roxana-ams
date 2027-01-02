// The server always writes in English. In Kiswahili, its messages are changed here on
// their way to the page. One that isn't in server.sw.json stays in English.
import i18next from "i18next";
import messages from "./server.sw.json";

// "{{class}} has no students yet" also finds "Grade 5 has no students yet"
const PATTERNS = Object.keys(messages)
  .filter((text) => text.includes("{{"))
  .map((text) => {
    const pattern = text
      .split(/\{\{(\w+)\}\}/)
      .map((part, index) =>
        index % 2 ? `(?<${part}>.+?)` : part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      )
      .join("");
    return { find: new RegExp(`^${pattern}$`), text: messages[text] };
  });

// fromServer("Choose a class.") → "Chagua darasa."
export function fromServer(text) {
  if (i18next.language !== "sw" || typeof text !== "string") return text;
  if (Object.hasOwn(messages, text)) return messages[text];

  for (const pattern of PATTERNS) {
    const found = text.match(pattern.find)?.groups;
    if (!found) continue;
    return pattern.text.replace(/\{\{(\w+)\}\}/g, (_, name) =>
      name === "day" ? fromServer(found.day) : found[name],
    );
  }
  return text;
}

// The same for a whole answer, such as { name: ["This field is required."] }
export function answerFromServer(data) {
  if (Array.isArray(data)) return data.map(answerFromServer);
  if (data && Object.getPrototypeOf(data) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(data).map(([key, value]) => [key, answerFromServer(value)]),
    );
  }
  return fromServer(data);
}
