import React, { useState } from "react";
import { useLiveData } from "../../hooks/useLiveData.js";
import { useApp } from "../../context/AppContext.jsx";
import { api } from "../../lib/api.js";
import { fmt, today, uid } from "../../lib/format.js";
import { exportExcel } from "../../lib/export.js";
import { PageTitle } from "../../components/ui/PageTitle.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Table } from "../../components/ui/Table.jsx";
import { Field } from "../../components/ui/Field.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
import { PartyHistory } from "../parties/PartyHistory.jsx";
const code = () => "CUS-" + uid().slice(0, 12).toUpperCase();
export function CustomerManager() {
  const { notify, user } = useApp(),
    customers = useLiveData("/customers"),
    sales = useLiveData("/documents?kind=sale");
  const [search, setSearch] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(today()),
    [edit, setEdit] = useState(null),
    [history, setHistory] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const rows = (customers.data || [])
    .filter((c) =>
      (c.name + " " + c.mobile).toLowerCase().includes(search.toLowerCase()),
    )
    .map((c) => {
      const docs = (sales.data || []).filter(
        (d) =>
          d.customer_id === c.id &&
          d.status === "completed" &&
          (!from ||
            new Date(d.created_at).toLocaleDateString("en-CA", {
              timeZone: "Asia/Kolkata",
            }) >= from) &&
          (!to ||
            new Date(d.created_at).toLocaleDateString("en-CA", {
              timeZone: "Asia/Kolkata",
            }) <= to),
      );
      return {
        ...c,
        bills: docs.map((d) => d.number).join(", "),
        period_amount: docs.reduce((s, d) => s + Number(d.total), 0),
      };
    });
  return (
    <>
      <PageTitle
        title="Customers"
        description="Manage your customers, view their purchase history and buying products."
      >
        <Button
          variant="secondary"
          onClick={() => exportExcel(rows, "customers")}
        >
          Export
        </Button>
        <Button
          onClick={() => {
            setError("");
            setEdit({
              customer_code: code(),
              name: "",
              mobile: "",
              email: "",
              address: "",
              active: true,
            });
          }}
        >
          Add Customer
        </Button>
      </PageTitle>
      <ErrorBox error={error || customers.error} />
      <div className="stats">
        {[
          ["Total Customers", customers.data?.length || 0],
          [
            "Regular Customers",
            (customers.data || []).filter((c) => Number(c.visit_count) >= 3)
              .length,
          ],
          [
            "Return Customers",
            (customers.data || []).filter((c) => Number(c.visit_count) >= 2)
              .length,
          ],
        ].map(([k, v]) => (
          <div className="stat" key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <section className="panel">
        <div className="toolbar">
          <Field
            label="Search by Name or Mobile"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {user.role === "admin" && (
            <>
              <Field
                label="From Date"
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
              />
              <Field
                label="To Date"
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
              />
              <Button
                variant="secondary"
                onClick={() => {
                  const d = new Date();
                  d.setMonth(d.getMonth() - 1);
                  setFrom(
                    d.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }),
                  );
                  setTo(today());
                }}
              >
                Last 1 Month
              </Button>
            </>
          )}
        </div>
        <Table
          adjustable
          rows={rows}
          columns={[
            {
              key: "serial",
              label: "S.No.",
              render: (r) => rows.indexOf(r) + 1,
            },
            { key: "customer_code", label: "Customer ID" },
            { key: "name", label: "Customer Name" },
            { key: "mobile", label: "Mobile Number" },
            { key: "visit_count", label: "Visit Count" },
            {
              key: "total_purchase",
              label: "Total Purchase Amount",
              render: (r) => fmt(r.total_purchase),
            },
            ...(user.role === "admin"
              ? [
                  { key: "bills", label: "Bill No. (Selected Period)" },
                  {
                    key: "period_amount",
                    label: "Amount (Selected Period)",
                    render: (r) => fmt(r.period_amount),
                  },
                ]
              : []),
            {
              key: "actions",
              label: "Actions",
              render: (r) => (
                <div className="row-actions">
                  <button className="text-button" onClick={() => setEdit(r)}>
                    Edit
                  </button>
                  <button className="text-button" onClick={() => setHistory(r)}>
                    History
                  </button>
                  <button
                    className="text-button"
                    onClick={async () => {
                      if (confirm("Deactivate customer?"))
                        try {
                          await api("/customers/" + r.id, { method: "DELETE" });
                          customers.load();
                        } catch (e) {
                          setError(e.message);
                        }
                    }}
                  >
                    Deactivate
                  </button>
                </div>
              ),
            },
          ]}
        />
      </section>
      {edit && (
        <Modal
          title={edit.id ? "Edit Customer" : "Add Customer"}
          onClose={() => setEdit(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await api("/customers" + (edit.id ? "/" + edit.id : ""), {
                  method: edit.id ? "PUT" : "POST",
                  body: edit,
                });
                setEdit(null);
                customers.load();
                notify("Customer saved successfully");
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field
              label="Customer ID"
              required
              readOnly
              value={edit.customer_code}
            />
            {!edit.id && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setEdit({ ...edit, customer_code: code() })}
              >
                Refresh ID
              </Button>
            )}
            {[
              ["name", "Customer Name", "text"],
              ["mobile", "Mobile Number", "tel"],
              ["email", "Email", "email"],
              ["address", "Address", "textarea"],
            ].map(([k, l, t]) => (
              <Field
                key={k}
                label={l}
                type={t}
                required={k !== "email"}
                value={edit[k]}
                onChange={(e) => setEdit({ ...edit, [k]: e.target.value })}
              />
            ))}
            <ErrorBox error={error} />
            <div className="modal-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEdit(null)}
              >
                Cancel
              </Button>
              <Button disabled={busy}>Save Customer</Button>
            </div>
          </form>
        </Modal>
      )}
      {history && (
        <PartyHistory
          party={history}
          kind="sale"
          onClose={() => setHistory(null)}
        />
      )}
    </>
  );
}
