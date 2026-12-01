import React, { useState, useId } from "react";
export function CustomerSearch({ customers, value, onChange, onSelect }) {
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(-1);
  const id = useId();
  const matches = customers
    .filter(
      (c) =>
        c.active &&
        (c.name + " " + c.mobile)
          .toLowerCase()
          .includes(value.trim().toLowerCase()),
    )
    .slice(0, 8);
  const visible = open && Boolean(value.trim());
  const choose = (c) => {
    onSelect(c);
    setOpen(false);
    setActive(-1);
  };
  return (
    <div
      className="customer-search"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <label className="field">
        <span>Search customer</span>
        <input
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={visible}
          aria-controls={id}
          aria-activedescendant={
            visible && active >= 0 ? id + "-" + active : undefined
          }
          autoComplete="off"
          placeholder="Search by name or mobile number"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((i) => Math.min(i + 1, matches.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => Math.max(0, i - 1));
            }
            if (e.key === "Enter" && visible && matches[active]) {
              e.preventDefault();
              choose(matches[active]);
            }
          }}
        />
      </label>
      {visible && (
        <div className="customer-suggestions">
          <ul id={id} role="listbox" aria-label="Customer suggestions">
            {matches.map((c, i) => (
              <li
                key={c.id}
                id={id + "-" + i}
                role="option"
                aria-selected={active === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(c)}
              >
                <strong>{c.name}</strong>
                <span>{c.mobile}</span>
                <small>{c.address}</small>
              </li>
            ))}
          </ul>
          {!matches.length && (
            <p role="status">
              No customers found. Create a customer to continue.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
