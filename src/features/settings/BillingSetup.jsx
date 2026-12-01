import React, { useState, useEffect } from "react";
import { useData } from "../../hooks/useData.js";
import { api } from "../../lib/api.js";
import { useApp } from "../../context/AppContext.jsx";
import { PageTitle } from "../../components/ui/PageTitle.jsx";
import { Field } from "../../components/ui/Field.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
export function BillingSetup() {
  const { data, error } = useData("/billing-options");
  const { notify } = useApp();
  const [form, setForm] = useState(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({});
  useEffect(() => {
    if (data) setForm(data);
  }, [data]);
  return (
    <>
      <PageTitle
        title="Billing setup"
        description="Create cashier names, bill types and counters for the point of sale."
      />
      <ErrorBox error={message || error} />
      {form && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMessage("");
            try {
              await api("/billing-options", { method: "PUT", body: form });
              notify("Billing options saved");
            } catch (e) {
              setMessage(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="pos-info-cards">
            {[
              ["cashiers", "Cashier name"],
              ["bill_types", "Bill type"],
              ["counters", "Counter No."],
            ].map(([key, label]) => (
              <section className="panel checkout-body" key={key}>
                <h2>{label}</h2>
                <Field
                  label={"New " + label}
                  value={draft[key] || ""}
                  onChange={(e) =>
                    setDraft({ ...draft, [key]: e.target.value })
                  }
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const name = (draft[key] || "").trim();
                    if (!name) return;
                    if (
                      form[key].some(
                        (v) => v.toLowerCase() === name.toLowerCase(),
                      )
                    ) {
                      setMessage("That entry already exists");
                      return;
                    }
                    setForm({ ...form, [key]: [...form[key], name] });
                    setDraft({ ...draft, [key]: "" });
                  }}
                >
                  Add
                </Button>
                <ul>
                  {form[key].map((name) => (
                    <li key={name}>
                      {name}{" "}
                      <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                          setForm({
                            ...form,
                            [key]: form[key].filter((v) => v !== name),
                          })
                        }
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <Button disabled={busy}>Save billing setup</Button>
        </form>
      )}
    </>
  );
}
