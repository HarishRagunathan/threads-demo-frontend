import { X } from "lucide-react";
import React from "react";

export function Modal({
  title,
  children,
  onClose,
  wide = false,
  drawer = false,
}) {
  return (
    <div
      className="overlay"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={"modal " + (wide ? "wide" : "") + (drawer ? " drawer" : "")}
      >
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" className="icon-button" onClick={onClose}>
            <X size={21} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
