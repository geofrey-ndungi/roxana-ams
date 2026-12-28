import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import "./CustomDropdown.css";

function CustomDropdown({
  id,
  label,
  value,
  options,
  onChange,
  placeholder = "Select an option",
  disabled = false,
  autoFocus = false,
  className = "",
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef(null);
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

  useEffect(() => () => clearTimeout(typeaheadTimerRef.current), []);

  const openMenu = (index = selectedIndex) => {
    const startingIndex =
      index >= 0 && !options[index]?.disabled
        ? index
        : enabledIndices[0] ?? -1;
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
    <div className={`custom-dropdown ${className}`.trim()} ref={rootRef}>
      <button
        id={id}
        type="button"
        className={`custom-dropdown-trigger ${open ? "is-open" : ""}`}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={open ? `${listboxId}-option-${activeIndex}` : undefined}
        disabled={isDisabled}
        autoFocus={autoFocus}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className={!selectedOption ? "is-placeholder" : ""}>
          {selectedOption?.label || placeholder}
        </span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      <div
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
              {selected && <Check size={15} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default CustomDropdown;
