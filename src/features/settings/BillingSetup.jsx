import React, { useState, useEffect } from "react";
import {
  UsersRound,
  ReceiptText,
  Monitor,
  Plus,
  Trash2,
  Check,
  Save,
  Settings2,
} from "lucide-react";
import { useData } from "../../hooks/useData.js";
import { api } from "../../lib/api.js";
import { useApp } from "../../context/AppContext.jsx";
import { PageTitle } from "../../components/ui/PageTitle.jsx";
import { Field } from "../../components/ui/Field.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
import { Loading } from "../../components/ui/Loading.jsx";
import "./billingSetup.css";
const groups = [
  {
    key: "cashiers",
    label: "Cashier name",
    title: "Cashiers",
    description: "The people behind every great checkout.",
    placeholder: "e.g. Harish",
    icon: UsersRound,
    tone: "violet",
    singular: "cashier",
  },
  {
    key: "bill_types",
    label: "Bill type",
    title: "Bill types",
    description: "Organize the way your store bills.",
    placeholder: "e.g. Cash / Retail",
    icon: ReceiptText,
    tone: "blue",
    singular: "bill type",
  },
  {
    key: "counters",
    label: "Counter No.",
    title: "Counters",
    description: "A dedicated identity for every checkout.",
    placeholder: "e.g. Counter 01",
    icon: Monitor,
    tone: "teal",
    singular: "counter",
  },
];
export function BillingSetup() {
  const { data, error, loading } = useData("/billing-options");
  const { notify } = useApp();
  const [form, setForm] = useState(null),
    [saved, setSaved] = useState(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [draft, setDraft] = useState({});
  useEffect(() => {
    if (data) {
      setForm(data);
      setSaved(data);
    }
  }, [data]);
  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const add = (key) => {
    const name = (draft[key] || "").trim();
    if (!name) return;
    if (form[key].some((v) => v.toLowerCase() === name.toLowerCase())) {
      setMessage("That entry already exists");
      return;
    }
    setMessage("");
    setForm({ ...form, [key]: [...form[key], name] });
    setDraft({ ...draft, [key]: "" });
  };
  return (
    <div className="billing-setup-page">
      <PageTitle
        title="Billing setup"
        description="A smoother checkout starts with the right setup."
      />
      <ErrorBox error={message || error} />
      {loading && !form && <Loading />}
      {form && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMessage("");
            try {
              const result = await api("/billing-options", {
                method: "PUT",
                body: form,
              });
              setSaved(result);
              setForm(result);
              notify("Billing options saved");
            } catch (e) {
              setMessage(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="setup-overview">
            <span className="setup-overview-icon">
              <Settings2 size={24} />
            </span>
            <div>
              <strong>Make it yours. Keep checkout simple.</strong>
              <p>Manage your team, bill types and counters in one place.</p>
            </div>
            <span className="setup-overview-count">
              {groups.reduce((n, g) => n + form[g.key].length, 0)} configured
              options
            </span>
          </div>
          <fieldset disabled={busy} className="setup-grid">
            {groups.map(
              ({
                key,
                label,
                title,
                description,
                placeholder,
                icon: Icon,
                tone,
                singular,
              }) => (
                <section
                  key={key}
                  className={"setup-card setup-" + tone}
                  aria-label={title}
                >
                  <header>
                    <span className="setup-card-icon">
                      <Icon size={23} />
                    </span>
                    <span className="setup-count">
                      {form[key].length}{" "}
                      {form[key].length === 1 ? "entry" : "entries"}
                    </span>
                  </header>
                  <h2>{title}</h2>
                  <p className="setup-description">{description}</p>
                  <div className="setup-add">
                    <Field
                      label={"New " + label}
                      placeholder={placeholder}
                      maxLength={80}
                      value={draft[key] || ""}
                      onChange={(e) =>
                        setDraft({ ...draft, [key]: e.target.value })
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          add(key);
                        }
                      }}
                    />
                    <Button
                      type="button"
                      icon={Plus}
                      disabled={!(draft[key] || "").trim()}
                      onClick={() => add(key)}
                    >
                      Add
                    </Button>
                  </div>
                  <div className="setup-list-heading">
                    <span>YOUR {title.toUpperCase()}</span>
                    <small>Available at checkout</small>
                  </div>
                  {form[key].length ? (
                    <ul className="setup-entry-list">
                      {form[key].map((name, i) => (
                        <li key={name}>
                          <span className="setup-entry-avatar">
                            {key === "cashiers"
                              ? name
                                  .trim()
                                  .split(/\s+/)
                                  .map((w) => w[0])
                                  .slice(0, 2)
                                  .join("")
                                  .toUpperCase()
                              : String(i + 1).padStart(2, "0")}
                          </span>
                          <strong>{name}</strong>
                          <button
                            type="button"
                            className="setup-remove"
                            title={"Remove " + name}
                            aria-label={"Remove " + name}
                            onClick={() =>
                              setForm({
                                ...form,
                                [key]: form[key].filter((v) => v !== name),
                              })
                            }
                          >
                            <Trash2 size={16} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="setup-empty">
                      <Icon size={25} />
                      <strong>No {title.toLowerCase()} yet</strong>
                      <span>Add your first {singular} above.</span>
                    </div>
                  )}
                  <footer>
                    <Check size={14} />
                    <span>Choose once in POS. Change whenever you need.</span>
                  </footer>
                </section>
              ),
            )}
          </fieldset>
          <div className="setup-savebar">
            <div className="setup-save-status" role="status">
              <span
                className={
                  dirty ? "setup-status-dot pending" : "setup-status-dot"
                }
              />
              <div>
                <strong>
                  {dirty
                    ? "You have unsaved changes"
                    : "Your billing setup is up to date"}
                </strong>
                <p>
                  {dirty
                    ? "Save to make these options available at checkout."
                    : "Add or remove options to customize your checkout."}
                </p>
              </div>
            </div>
            <div className="setup-save-actions">
              {dirty && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    setForm(saved);
                    setDraft({});
                    setMessage("");
                  }}
                >
                  Discard changes
                </Button>
              )}
              <Button icon={Save} disabled={busy || !dirty}>
                {busy ? "Saving..." : "Save billing setup"}
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
