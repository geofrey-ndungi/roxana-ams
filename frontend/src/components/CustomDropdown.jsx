import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { useTranslation } from "react-i18next";
import SearchField from "./SearchField";
import "./CustomDropdown.css";

const MENU_HEIGHT = 320;
const LONG_MENU_HEIGHT = 420; // for a list in groups
const LONG_LIST = 8; // more options than this get the search field
const GAP = 6; // between the button and its menu
const EDGE = 8; // kept free at the edge of the window

// Puts the menu under its button, or above when there is more room there.
const placeMenu = (trigger, menu, list, tallest) => {
  const box = trigger.getBoundingClientRect();
  const below = window.innerHeight - box.bottom - GAP - EDGE;
  const above = box.top - GAP - EDGE;
  const natural = menu.offsetHeight - list.offsetHeight + list.scrollHeight;
  const height = Math.min(natural, tallest);
  const opensUp = below < height && above > below;

  menu.style.minWidth = `${box.width}px`;
  menu.style.maxHeight = `${Math.min(tallest, opensUp ? above : below)}px`;
  menu.style.transformOrigin = opensUp ? "bottom left" : "top left";
  const furthestLeft = window.innerWidth - menu.offsetWidth - EDGE;
  menu.style.left = `${Math.max(EDGE, Math.min(box.left, furthestLeft))}px`;
  menu.style.top = `${
    opensUp ? box.top - GAP - menu.offsetHeight : box.bottom + GAP
  }px`;
};

// Options that follow each other with the same group get one heading
const toSections = (options) => {
  const sections = [];
  options.forEach((option, index) => {
    if (!index || option.group !== options[index - 1].group) {
      sections.push({ title: option.group, items: [] });
    }
    sections.at(-1).items.push({ option, index });
  });
  return sections;
};

const wordsOf = (text) => text.toLocaleLowerCase().split(/[\s,.-]+/).filter(Boolean);

// Every word has to start a word of the option, so "5" doesn't find "2025".
// "grade 5" stays together, or it would also find Grade 4 in Term 5.
const findOptions = (options, query) => {
  const texts = options.map(
    ({ label, group = "" }) => ` ${wordsOf(`${label} ${group}`).join(" ")}`
  );
  const words = wordsOf(query);
  const parts = [];
  for (let index = 0; index < words.length; index += 1) {
    const pair = ` ${words[index]} ${words[index + 1]}`;
    const isPair =
      /^\d+$/.test(words[index + 1]) && texts.some((text) => text.includes(pair));
    parts.push(isPair ? pair : ` ${words[index]}`);
    if (isPair) index += 1;
  }
  return options.filter((_, index) =>
    parts.every((part) => texts[index].includes(part))
  );
};

// options: { value, label, disabled }, and for a list in groups also
//   group: the heading it is under
//   name and note: what the list shows instead of the label, left and right
// search: the name of the search field, which a long list gets
// isSmall: the lower version, for card headings and rows
// Icon: the arrow beside the choice
// fits: as wide as its longest option, instead of filling the space
function CustomDropdown({
  id,
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled = false,
  autoFocus = false,
  isSmall = false,
  fits = false,
  invalid = false,
  search = "",
  Icon = ChevronDown,
  className = "",
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const listRef = useRef(null);
  const showActive = useRef(false);
  const typeaheadRef = useRef("");
  const typeaheadTimerRef = useRef(null);
  const listboxId = useId();
  const [query, setQuery] = useState("");
  const hasGroups = options.some(({ group }) => group);
  const hasSearch = Boolean(search) && options.length > LONG_LIST;
  const tallest = hasGroups ? LONG_MENU_HEIGHT : MENU_HEIGHT;
  // The ones in the menu. The indexes below are of this list.
  const shown = hasSearch ? findOptions(options, query) : options;
  const selectedIndex = shown.findIndex(
    (option) => String(option.value) === String(value ?? "")
  );
  const enabledIndices = shown.reduce(
    (indices, option, index) =>
      option.disabled ? indices : [...indices, index],
    []
  );
  const isDisabled = disabled || options.every((option) => option.disabled);
  const selectedOption = options.find(
    (option) => String(option.value) === String(value ?? "")
  );

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  // The menu opens in the browser's top layer, so a dialog or a scrolling
  // table can't cut it off. That means placing it ourselves.
  useLayoutEffect(() => {
    if (!open) return undefined;
    const menu = menuRef.current;
    const place = (event) => {
      if (menu.contains(event?.target)) return;
      placeMenu(triggerRef.current, menu, listRef.current, tallest);
    };
    menu.showPopover();
    place();
    // Not by touch, where the keyboard would cover the list
    if (matchMedia("(pointer: fine)").matches) {
      menu.querySelector("input")?.focus({ preventScroll: true });
    }
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      if (menu.isConnected) menu.hidePopover();
    };
  }, [open, tallest]);

  // Fewer found, so a lower menu
  useLayoutEffect(() => {
    if (open) placeMenu(triggerRef.current, menuRef.current, listRef.current, tallest);
  }, [open, query, tallest]);

  // Keeps the option in view on opening and with the keys. Not for the mouse,
  // or the list would run away under it.
  useLayoutEffect(() => {
    if (!open || !showActive.current) return;
    showActive.current = false;
    const list = listRef.current;
    const option = list.querySelectorAll('[role="option"]')[activeIndex];
    if (!option) return;
    // The heading stays on top of the list
    const heading = option.parentElement.querySelector(".custom-dropdown-heading");
    const top = option.offsetTop - (heading?.offsetHeight ?? EDGE);
    const bottom = option.offsetTop + option.offsetHeight + EDGE;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (bottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = bottom - list.clientHeight;
    }
  }, [open, activeIndex]);

  useEffect(() => () => clearTimeout(typeaheadTimerRef.current), []);

  const openMenu = (index = selectedIndex) => {
    const startingIndex =
      index >= 0 && shown[index] && !shown[index].disabled
        ? index
        : enabledIndices[0] ?? -1;
    showActive.current = true;
    setActiveIndex(startingIndex);
    setOpen(true);
  };

  const close = () => {
    // The search field is about to go
    if (menuRef.current.contains(document.activeElement)) triggerRef.current.focus();
    setOpen(false);
  };

  const changeQuery = (text) => {
    setQuery(text);
    const found = findOptions(options, text);
    setActiveIndex(found.findIndex((option) => !option.disabled));
    if (listRef.current) listRef.current.scrollTop = 0;
  };

  const moveActiveIndex = (direction) => {
    if (!enabledIndices.length) return;
    const currentPosition = enabledIndices.indexOf(activeIndex);
    const nextPosition =
      currentPosition < 0
        ? direction > 0
          ? 0
          : enabledIndices.length - 1
        : (currentPosition + direction + enabledIndices.length) %
          enabledIndices.length;
    setActiveIndex(enabledIndices[nextPosition]);
  };

  const selectOption = (option) => {
    if (option.disabled) return;
    onChange(String(option.value));
    typeaheadRef.current = "";
    clearTimeout(typeaheadTimerRef.current);
    close();
  };

  const handleKeyDown = (event) => {
    if (isDisabled) return;
    const isTyping = event.target.tagName === "INPUT";
    if (isTyping && ["Home", "End", " "].includes(event.key)) return;
    showActive.current = true;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) openMenu();
      else moveActiveIndex(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openMenu(enabledIndices.at(-1));
      else moveActiveIndex(-1);
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActiveIndex(
        event.key === "Home" ? enabledIndices[0] : enabledIndices.at(-1)
      );
      setOpen(true);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) openMenu();
      else if (shown[activeIndex]) selectOption(shown[activeIndex]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      close();
    } else if (isTyping) {
      return;
    } else if (
      event.key.length === 1 &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      if (hasSearch) {
        event.preventDefault();
        setOpen(true);
        changeQuery((open ? query : "") + event.key);
        return;
      }
      const character = event.key.toLocaleLowerCase();
      const previous = typeaheadRef.current;
      const query =
        previous && [...previous].every((item) => item === character)
          ? character
          : previous + character;
      typeaheadRef.current = query;
      const matchIndex = options.findIndex(
        (option) =>
          !option.disabled &&
          String(option.label).toLocaleLowerCase().startsWith(query)
      );
      if (matchIndex >= 0) {
        event.preventDefault();
        setActiveIndex(matchIndex);
        setOpen(true);
      }
      clearTimeout(typeaheadTimerRef.current);
      typeaheadTimerRef.current = setTimeout(() => {
        typeaheadRef.current = "";
      }, 700);
    }
  };

  return (
    <div
      className={`custom-dropdown ${isSmall ? "is-small" : ""} ${
        fits ? "is-fit" : ""
      } ${className}`}
      ref={rootRef}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`custom-dropdown-trigger ${open ? "is-open" : ""}`}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        aria-controls={listboxId}
        aria-activedescendant={open ? `${listboxId}-option-${activeIndex}` : undefined}
        disabled={isDisabled}
        autoFocus={autoFocus}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className={!selectedOption ? "is-placeholder" : ""}>
          {selectedOption?.label || (placeholder ?? t("common.selectOption"))}
          {/* Unseen, so the width doesn't change with the choice */}
          {fits &&
            options.map((option) => (
              <span key={option.value} className="custom-dropdown-size">
                {option.label}
              </span>
            ))}
        </span>
        <Icon size={16} aria-hidden="true" />
      </button>
      <div
        ref={menuRef}
        popover="manual"
        className={`custom-dropdown-menu ${open ? "is-open" : ""} ${
          hasSearch ? "has-search" : ""
        }`}
        aria-hidden={!open}
        // So a search starts empty the next time, but not while it fades out
        onTransitionEnd={(event) => {
          if (!open && event.target === menuRef.current) setQuery("");
        }}
      >
        {hasSearch && (
          <div className="custom-dropdown-search" onKeyDown={handleKeyDown}>
            <SearchField
              label={search}
              value={query}
              onChange={changeQuery}
              controls={listboxId}
              activeId={shown.length ? `${listboxId}-option-${activeIndex}` : undefined}
            />
          </div>
        )}
        <div
          ref={listRef}
          className="custom-dropdown-list"
          id={listboxId}
          role="listbox"
          aria-label={t("common.options", { name: label })}
        >
          {toSections(shown).map(({ title, items }) => (
            <div
              key={title ?? ""}
              className="custom-dropdown-group"
              role={title ? "group" : "presentation"}
              aria-label={title}
            >
              {title && (
                <div className="custom-dropdown-heading" aria-hidden="true">
                  {title}
                </div>
              )}
              {items.map(({ option, index }) => {
                const selected = index === selectedIndex;
                return (
                  <button
                    type="button"
                    role="option"
                    aria-selected={selected}
                    aria-disabled={option.disabled || undefined}
                    className={`custom-dropdown-option ${
                      index === activeIndex ? "is-active" : ""
                    } ${selected ? "is-selected" : ""}`}
                    id={`${listboxId}-option-${index}`}
                    key={option.value}
                    tabIndex={-1}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectOption(option)}
                    disabled={option.disabled}
                  >
                    <span>{option.name ?? option.label}</span>
                    {option.note && (
                      <span className="custom-dropdown-note">{option.note}</span>
                    )}
                    {selected && <Check size={16} aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        {shown.length === 0 && (
          <p className="custom-dropdown-none" role="status">
            {t("common.nothingFound")}
          </p>
        )}
      </div>
    </div>
  );
}

export default CustomDropdown;
