import { useEffect, useRef, useState } from "react";
import { Check, ChevronsUpDown, Globe } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CAN_CHOOSE, LANGUAGES } from "../i18n";
import Flag from "./Flag";
import "./LanguageMenu.css";

const MENU_ID = "language-menu";
const GAP = 8;

// The browser closes the menu on Escape or a press outside it.
function LanguageMenu({ onChange }) {
  const { t, i18n } = useTranslation();
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const [open, setOpen] = useState(false);
  const { code: current, name } = LANGUAGES.find(({ code }) => code === i18n.language);

  // On a phone the bar scrolls away, and the menu would stay behind
  useEffect(() => {
    if (!open) return undefined;
    const close = () => menuRef.current?.hidePopover();
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const label = t("bar.language", { name });
  if (!CAN_CHOOSE) {
    return (
      <span className="workspace-language is-fixed" aria-label={label}>
        <Globe size={18} strokeWidth={1.7} aria-hidden="true" />
        <span>{name}</span>
      </span>
    );
  }

  const place = (event) => {
    if (event.newState !== "open") return;
    const box = buttonRef.current.getBoundingClientRect();
    menuRef.current.style.top = `${box.bottom + GAP}px`;
    menuRef.current.style.right = `${document.documentElement.clientWidth - box.right}px`;
  };

  const focusOn = (index) => {
    const buttons = menuRef.current.querySelectorAll("button");
    buttons[(index + buttons.length) % buttons.length].focus();
  };

  const onKeyDown = (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const buttons = [...menuRef.current.querySelectorAll("button")];
    focusOn(buttons.indexOf(document.activeElement) + step);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`workspace-language ${open ? "is-open" : ""}`}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        popoverTarget={MENU_ID}
      >
        <Globe size={19} strokeWidth={1.7} aria-hidden="true" />
        <span>{name}</span>
        <ChevronsUpDown size={14} strokeWidth={2} aria-hidden="true" />
      </button>
      <div
        ref={menuRef}
        id={MENU_ID}
        popover="auto"
        role="menu"
        className="ui-menu language-menu"
        onBeforeToggle={place}
        onToggle={(event) => {
          const isOpen = event.newState === "open";
          setOpen(isOpen);
          if (isOpen) focusOn(LANGUAGES.findIndex(({ code }) => code === current));
        }}
        onKeyDown={onKeyDown}
      >
        {LANGUAGES.map((language) => (
          <button
            key={language.code}
            type="button"
            role="menuitemradio"
            aria-checked={language.code === current}
            lang={language.code}
            onClick={() => {
              menuRef.current.hidePopover();
              if (language.code !== current) onChange(language.code);
            }}
          >
            <Check size={17} strokeWidth={2.4} aria-hidden="true" />
            <Flag code={language.code} />
            {language.name}
          </button>
        ))}
      </div>
    </>
  );
}

export default LanguageMenu;
