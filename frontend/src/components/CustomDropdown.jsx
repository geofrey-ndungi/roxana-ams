import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import "./CustomDropdown.css";

const MENU_HEIGHT = 320;
const GAP = 6; // between the button and its menu
const EDGE = 8; // kept free at the edge of the window

// Puts the menu under its button, or above when there is more room there.
const placeMenu = (trigger, menu) => {
  const box = trigger.getBoundingClientRect();
  const below = window.innerHeight - box.bottom - GAP - EDGE;
  const above = box.top - GAP - EDGE;
  const height = Math.min(menu.scrollHeight, MENU_HEIGHT);
  const opensUp = below < height && above > below;

  menu.style.minWidth = `${box.width}px`;
  menu.style.maxHeight = `${Math.min(MENU_HEIGHT, opensUp ? above : below)}px`;
  menu.style.transformOrigin = opensUp ? "bottom left" : "top left";
  const furthestLeft = window.innerWidth - menu.offsetWidth - EDGE;
  menu.style.left = `${Math.max(EDGE, Math.min(box.left, furthestLeft))}px`;
  menu.style.top = `${
    opensUp ? box.top - GAP - menu.offsetHeight : box.bottom + GAP
  }px`;
};

// isSmall: the lower version, for card headings and rows
// Icon: the arrow beside the choice
// fits: as wide as its longest option, instead of filling the space
function CustomDropdown({
  id,
  label,
  value,
  options,
  onChange,
  placeholder = "Select an option",
  disabled = false,
  autoFocus = false,
  isSmall = false,
  fits = false,
  invalid = false,
  Icon = ChevronDown,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const showActive = useRef(false);
  const typeaheadRef = useRef("");
  const typeaheadTimerRef = useRef(null);
  const listboxId = useId();
  const selectedIndex = options.findIndex(
    (option) => String(option.value) === String(value ?? "")
  );
  const enabledIndices = options.reduce(
    (indices, option, index) =>
      option.disabled ? indices : [...indices, index],
    []
  );
  const isDisabled = disabled || enabledIndices.length === 0;
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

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
      if (event?.target !== menu) placeMenu(triggerRef.current, menu);
    };
    menu.showPopover();
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      if (menu.isConnected) menu.hidePopover();
    };
  }, [open]);

  // Keeps the option in view on opening and with the keys. Not for the mouse,
  // or the list would run away under it.
  useLayoutEffect(() => {
    if (!open || !showActive.current) return;
    showActive.current = false;
    const menu = menuRef.current;
    const option = menu.children[activeIndex];
    if (!option) return;
    const top = option.offsetTop - EDGE;
    const bottom = option.offsetTop + option.offsetHeight + EDGE;
    if (top < menu.scrollTop) menu.scrollTop = top;
    else if (bottom > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = bottom - menu.clientHeight;
    }
  }, [open, activeIndex]);

  useEffect(() => () => clearTimeout(typeaheadTimerRef.current), []);

  const openMenu = (index = selectedIndex) => {
    const startingIndex =
      index >= 0 && !options[index]?.disabled
        ? index
        : enabledIndices[0] ?? -1;
    showActive.current = true;
    setActiveIndex(startingIndex);
    setOpen(true);
  };

  const moveActiveIndex = (direction) => {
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
    setOpen(false);
  };

  const handleKeyDown = (event) => {
    if (isDisabled) return;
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
      if (open) selectOption(options[activeIndex]);
      else openMenu();
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Tab") {
      setOpen(false);
    } else if (
      event.key.length === 1 &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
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
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className={!selectedOption ? "is-placeholder" : ""}>
          {selectedOption?.label || placeholder}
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
        className={`custom-dropdown-menu ${open ? "is-open" : ""}`}
        id={listboxId}
        role="listbox"
        aria-label={`${label} options`}
        aria-hidden={!open}
      >
        {options.map((option, index) => {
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
              <span>{option.label}</span>
              {selected && <Check size={16} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default CustomDropdown;
