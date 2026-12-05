import { useRef, useState } from "react";
import Icon from "./Icon";
import LoadingSkeleton from "./LoadingSkeleton";
import useOutsideClick from "../hooks/useOutsideClick";

const CustomSelect = ({
  options = [],
  size,
  placeholder,
  name,
  id,
  value = "",
  handleChange,
  isDisabled = false,
  state,
  additionalClasses = "",
  editable = true,
  isLoading = false,
  menuMaxHeight,
}) => {
  const inputState = state ? `input-${state}` : "";
  const rootRef = useRef(null);
  const [showMenu, setShowMenu] = useState(false);
  const canEdit = editable && !isDisabled && !isLoading;

  const selectedLabel =
    value === "" || value == null
      ? placeholder
      : options.find((option) => option.value == value)?.label ?? placeholder;

  useOutsideClick(rootRef, () => setShowMenu(false), showMenu);

  return (
    <div className={`custom-select ${additionalClasses}`} ref={rootRef}>
      <select
        name={name}
        id={id}
        value={value}
        disabled={!canEdit}
        onChange={(event) => {
          if (canEdit) handleChange(event.target.value);
        }}
      >
        {options.map((option, index) => (
          <option
            key={index}
            value={option.value}
            disabled={option.isDisabled}
          >
            {option.label}
          </option>
        ))}
      </select>

      <div className={`input-select-wrapper ${size} w-full`}>
        <button
          type="button"
          className={`input-select w-full text-left
            ${size}
            ${inputState}
            ${isDisabled ? "disabled" : ""}
            ${showMenu && canEdit ? "show-menu" : ""}
            ${editable ? "" : "read-only"}`}
          disabled={!canEdit}
          aria-busy={isLoading}
          aria-expanded={showMenu && canEdit}
          onClick={() => setShowMenu((open) => !open)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              setShowMenu(false);
            }
          }}
        >
          <span>
            {isLoading ? (
              <LoadingSkeleton
                className="h-[14px] w-[120px]"
                label="Loading options..."
              />
            ) : (
              selectedLabel
            )}
          </span>

          <Icon
            iconName="ChevronDown"
            fill="#8693A0"
            className="icon"
          />
        </button>

        {showMenu && canEdit && (
          <ul className={`input-select-menu w-full ${menuMaxHeight || ""}`}>
            {options.map((option, index) => (
              <li
                key={index}
                className={option.isDisabled ? "disabled" : ""}
                onClick={() => {
                  if (!canEdit || option.isDisabled) return;

                  handleChange(option.value);
                  setShowMenu(false);
                }}
              >
                {option.label}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default CustomSelect;