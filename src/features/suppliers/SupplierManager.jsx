import React, { useState, useRef } from "react";
import { useLiveData } from "../../hooks/useLiveData.js";
import { useApp } from "../../context/AppContext.jsx";
import { api, API } from "../../lib/api.js";
import { fmt, today, date, uid } from "../../lib/format.js";
import { exportExcel } from "../../lib/export.js";
import { PageTitle } from "../../components/ui/PageTitle.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Table } from "../../components/ui/Table.jsx";
import { Field } from "../../components/ui/Field.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
import { Invoice } from "../invoices/InvoiceDialog.jsx";
const sections = {
  "Basic Details": [
    ["name", "Supplier Name", true],
    ["shop_name", "Shop / Firm Name"],
    ["supplier_code", "Supplier Code"],
    ["category", "Shop Type / Category"],
  ],
  "Contact Details": [
    ["mobile", "Mobile Number", true],
    ["alternate_mobile", "Alternate Mobile"],
    ["whatsapp", "WhatsApp Number", true],
    ["email", "Email ID"],
  ],
  "Address Details": [
    ["address", "Address (Shop / Office)", true],
    ["city", "City / Town", true],
    ["state", "State", true],
    ["pincode", "Pincode", true],
  ],
  "Financial & Compliance Details": [
    ["bank_name", "Bank Name"],
    ["account_number", "Account Number"],
    ["ifsc", "IFSC Code"],
    ["account_holder", "Account Holder Name"],
    ["branch", "Branch"],
    ["upi", "UPI ID"],
    ["gpay", "GPay Number"],
    ["phonepe", "PhonePe Number"],
    ["gstin", "GST Number"],
    ["pan", "PAN Number"],
    ["gst_category", "GST Category"],
    ["state_code", "State Code"],
  ],
  "Additional Details": [
    ["payment_terms", "Payment Terms"],
    ["credit_limit", "Credit Limit"],
    ["opening_balance", "Opening Balance"],
    ["remarks", "Remarks / Notes"],
  ],
};
const main = ["name", "mobile", "email", "address", "gstin"];
const fresh = () => ({
  name: "",
  mobile: "",
  email: "",
  address: "",
  gstin: "",
  active: true,
  profile: {
    gst_type: "Without GST",
    supplier_code: "SUP-" + uid().slice(0, 8).toUpperCase(),
  },
});
const day = (r) => String(r.date || r.bill_date || r.created_at).slice(0, 10);
export function SupplierManager() {
  const { notify } = useApp(),
    suppliers = useLiveData("/suppliers"),
    purchases = useLiveData("/documents?kind=purchase");
  const [search, setSearch] = useState(""),
    [status, setStatus] = useState("all"),
    [sort, setSort] = useState("latest"),
    [edit, setEdit] = useState(null),
    [selected, setSelected] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const docs = purchases.data?.filter((d) => d.status === "completed") || [];
  const rows = (suppliers.data || [])
    .filter(
      (s) =>
        (status === "all" || s.active === (status === "active")) &&
        (
          s.name +
          " " +
          s.mobile +
          " " +
          s.gstin +
          " " +
          (s.profile?.shop_name || "")
        )
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .map((s) => {
      const d = docs.filter((d) => d.supplier_id === s.id);
      return {
        ...s,
        total: d.reduce((v, d) => v + Number(d.total), 0),
        balance:
          d.reduce(
            (v, d) =>
              v + Number(d.total) - Number(d.paid) - Number(d.returned_amount),
            0,
          ) +
          Number(s.profile?.opening_balance || 0) +
          Number(s.entry_balance || 0),
      };
    })
    .sort((a, b) =>
      sort === "name" ? a.name.localeCompare(b.name) : b.id - a.id,
    );
  return (
    <>
      <PageTitle
        title="Suppliers"
        description="Manage your suppliers, contact details, bank & GST information, and purchase history."
      >
        <Button
          onClick={() => {
            setError("");
            setEdit(fresh());
          }}
        >
          Add Supplier
        </Button>
      </PageTitle>
      <ErrorBox error={error || suppliers.error || purchases.error} />
      <div className="stats">
        {[
          ["Total Suppliers", suppliers.data?.length || 0],
          [
            "Active Suppliers",
            suppliers.data?.filter((s) => s.active).length || 0,
          ],
          [
            "Invoice Due",
            fmt(
              docs.reduce(
                (s, d) =>
                  s +
                  Number(d.total) -
                  Number(d.paid) -
                  Number(d.returned_amount),
                0,
              ),
            ),
          ],
          [
            "Total Purchases (YTD)",
            fmt(
              docs
                .filter((d) => day(d).startsWith(today().slice(0, 4)))
                .reduce((s, d) => s + Number(d.total), 0),
            ),
          ],
        ].map(([k, v]) => (
          <div className="stat" key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <div className={selected ? "supplier-layout" : ""}>
        <section className="panel">
          <h2 style={{ padding: 20 }}>Suppliers List</h2>
          <div className="toolbar">
            <Field
              label="Search by name, mobile, GST, or shop name"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Field
              label="Status"
              options={[
                { value: "all", label: "All" },
                { value: "active", label: "Active" },
                { value: "inactive", label: "Inactive" },
              ]}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            />
            <Field
              label="Sort"
              options={[
                { value: "latest", label: "Latest" },
                { value: "name", label: "Name" },
              ]}
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            />
          </div>
          <Table
            adjustable
            rows={rows}
            onRow={(s) => setSelected(s.id)}
            columns={[
              {
                key: "name",
                label: "Supplier Name / Shop",
                render: (s) => (
                  <>
                    <strong>{s.name}</strong>
                    <small>
                      {s.profile?.shop_name} · {s.profile?.city}
                    </small>
                  </>
                ),
              },
              { key: "mobile", label: "Mobile" },
              { key: "gstin", label: "GST Number" },
              {
                key: "total",
                label: "Total Purchases",
                render: (s) => fmt(s.total),
              },
              {
                key: "balance",
                label: "Balance",
                render: (s) => fmt(s.balance),
              },
              {
                key: "active",
                label: "Status",
                render: (s) => (s.active ? "Active" : "Inactive"),
              },
              {
                key: "actions",
                label: "Actions",
                render: (s) => (
                  <button
                    className="text-button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEdit(s);
                    }}
                  >
                    Edit
                  </button>
                ),
              },
            ]}
          />
        </section>
        {selected && (
          <SupplierProfile
            key={selected}
            id={selected}
            onClose={() => setSelected(null)}
            onEdit={setEdit}
          />
        )}
      </div>
      {edit && (
        <Modal
          wide
          drawer
          title={edit.id ? "Edit Supplier" : "Add New Supplier"}
          onClose={() => setEdit(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                await api("/suppliers" + (edit.id ? "/" + edit.id : ""), {
                  method: edit.id ? "PUT" : "POST",
                  body: edit,
                });
                setEdit(null);
                suppliers.load();
                notify("Supplier saved");
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field
              label="Supplier Type"
              value={edit.profile?.gst_type || "Without GST"}
              options={["With GST", "Without GST"]}
              onChange={(e) =>
                setEdit({
                  ...edit,
                  profile: { ...edit.profile, gst_type: e.target.value },
                })
              }
            />
            {Object.entries(sections).map(([section, fields]) => (
              <section key={section}>
                <h3 style={{ marginTop: 20 }}>{section}</h3>
                <div className="form-grid">
                  {fields.map(([k, label, required]) => (
                    <Field
                      key={k}
                      label={label}
                      required={
                        required ||
                        (k === "gstin" && edit.profile?.gst_type === "With GST")
                      }
                      type={
                        ["opening_balance", "credit_limit"].includes(k)
                          ? "number"
                          : k === "email"
                            ? "email"
                            : "text"
                      }
                      step="0.01"
                      value={
                        (main.includes(k) ? edit[k] : edit.profile?.[k]) || ""
                      }
                      onChange={(e) =>
                        setEdit(
                          main.includes(k)
                            ? { ...edit, [k]: e.target.value }
                            : {
                                ...edit,
                                profile: {
                                  ...edit.profile,
                                  [k]: e.target.value,
                                },
                              },
                        )
                      }
                    />
                  ))}
                </div>
              </section>
            ))}
            <label className="check-field">
              <input
                type="checkbox"
                checked={edit.active}
                onChange={(e) => setEdit({ ...edit, active: e.target.checked })}
              />
              Active
            </label>
            <ErrorBox error={error} />
            <div className="modal-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={() =>
                  setEdit(edit.id ? { ...fresh(), id: edit.id } : fresh())
                }
              >
                Clear
              </Button>
              <Button disabled={busy}>Save Supplier</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
function SupplierProfile({ id, onClose, onEdit }) {
  const { notify } = useApp(),
    { data, error, load } = useLiveData("/suppliers/" + id + "/profile");
  const [tab, setTab] = useState("Overview"),
    [from, setFrom] = useState(today().slice(0, 4) + "-04-01"),
    [to, setTo] = useState(today()),
    [invoice, setInvoice] = useState(null),
    [entry, setEntry] = useState(null),
    [upload, setUpload] = useState(null),
    [formError, setFormError] = useState(""),
    [busy, setBusy] = useState(false);
  if (!data)
    return (
      <section className="panel">
        <ErrorBox error={error} />
        Loading supplier…
      </section>
    );
  const { supplier: s, purchases, payments, entries, files } = data;
  const total = purchases.reduce(
      (v, d) => v + Number(d.total) - Number(d.returned),
      0,
    ),
    paid =
      payments.reduce(
        (v, p) => v + (p.is_refund ? -1 : 1) * Number(p.amount),
        0,
      ) +
      entries
        .filter((e) => e.kind === "payment")
        .reduce((v, e) => v + Number(e.amount), 0),
    opening = Number(s.profile.opening_balance || 0),
    adjustment = entries
      .filter((e) => e.kind === "adjustment")
      .reduce((v, e) => v + Number(e.amount), 0),
    outstanding = opening + total - paid + adjustment;
  const inRange = (r) => day(r) >= from && day(r) <= to,
    filteredPurchases = purchases.filter(inRange),
    allPayments = [
      ...payments.map((p) => ({
        ...p,
        date: p.created_at,
        amount: (p.is_refund ? -1 : 1) * Number(p.amount),
        remarks: p.number,
      })),
      ...entries.filter((e) => e.kind === "payment"),
    ],
    filteredPayments = allPayments.filter(inRange);
  let running = opening;
  const statement = [
    ...purchases.map((d) => ({
      date: d.created_at,
      type: "Purchase",
      reference: d.number,
      debit: Number(d.total),
      credit: 0,
    })),
    ...(data.returns || []).map((r) => ({
      date: r.created_at,
      type: "Purchase return",
      reference: r.number,
      debit: 0,
      credit: Number(r.amount),
    })),
    ...allPayments.map((p) => ({
      date: p.date,
      type: "Payment",
      reference: p.reference,
      debit: 0,
      credit: Number(p.amount),
    })),
    ...entries
      .filter((e) => e.kind === "adjustment")
      .map((e) => ({
        date: e.date,
        type: "Adjustment",
        reference: e.reference,
        debit: Number(e.amount) > 0 ? Number(e.amount) : 0,
        credit: Number(e.amount) < 0 ? -Number(e.amount) : 0,
      })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r, i) => ({ ...r, id: i, running: (running += r.debit - r.credit) }))
    .filter(inRange);
  const stats = (items) => (
    <div className="detail-grid">
      {items.map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  );
  const openEntry = (kind) => {
    setFormError("");
    setEntry({
      kind,
      amount: "",
      date: today(),
      method: "Cash",
      reference: "",
      remarks: "",
      idempotency_key: uid(),
    });
  };
  return (
    <aside className="panel supplier-profile" style={{ padding: 20 }}>
      <div className="toolbar">
        <h2>Supplier Profile</h2>
        <Button variant="secondary" onClick={() => onEdit(s)}>
          Edit
        </Button>
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
      </div>
      <h3>
        {s.name} · {s.active ? "Active" : "Inactive"}
      </h3>
      <p>
        {s.profile.supplier_code || "SUP-" + s.id} · {s.profile.category} ·{" "}
        {s.profile.city}, {s.profile.state}
      </p>
      {stats([
        ["Total Purchases", fmt(total)],
        ["Total Paid", fmt(paid)],
        ["Outstanding", fmt(outstanding)],
        ["Invoices", purchases.length],
      ])}
      <div className="tab-bar">
        {[
          "Overview",
          "Purchase History",
          "Payment History",
          "Manage Balance",
          "Documents",
        ].map((t) => (
          <Button
            key={t}
            variant={tab === t ? "primary" : "secondary"}
            onClick={() => setTab(t)}
          >
            {t}
          </Button>
        ))}
      </div>
      <ErrorBox error={error || formError} />
      {tab === "Overview" &&
        Object.entries(sections).map(([section, fields]) => (
          <section key={section}>
            <h3>{section}</h3>
            {stats(
              fields.map(([k, l]) => [
                l,
                (main.includes(k) ? s[k] : s.profile[k]) || "-",
              ]),
            )}
          </section>
        ))}
      {["Purchase History", "Payment History", "Manage Balance"].includes(
        tab,
      ) && (
        <div className="toolbar">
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
        </div>
      )}
      {tab === "Purchase History" && (
        <>
          <h3>Purchase History</h3>
          <p>All purchase invoices from this supplier.</p>
          {stats([
            ["Total Purchases", filteredPurchases.length],
            [
              "Purchase Value",
              fmt(filteredPurchases.reduce((v, d) => v + Number(d.total), 0)),
            ],
            [
              "Total Items",
              filteredPurchases.reduce((v, d) => v + Number(d.quantity), 0),
            ],
          ])}
          <Table
            rows={filteredPurchases}
            columns={[
              { key: "number", label: "Invoice No." },
              {
                key: "created_at",
                label: "Purchase Date",
                render: (r) => date(r.created_at),
              },
              { key: "quantity", label: "Items / Qty" },
              { key: "total", label: "Amount", render: (r) => fmt(r.total) },
              { key: "status", label: "Status", render: () => "Received" },
              {
                key: "action",
                label: "Action",
                render: (r) => (
                  <button
                    className="text-button"
                    onClick={() => setInvoice(r.id)}
                  >
                    View
                  </button>
                ),
              },
            ]}
          />
        </>
      )}
      {tab === "Payment History" && (
        <>
          <h3>Payment History</h3>
          {stats([
            [
              "Total Paid",
              fmt(filteredPayments.reduce((v, p) => v + Number(p.amount), 0)),
            ],
            ["No. of Payments", filteredPayments.length],
            [
              "Last Payment",
              filteredPayments.length
                ? date(
                    [...filteredPayments].sort((a, b) =>
                      day(b).localeCompare(day(a)),
                    )[0].date,
                  )
                : "-",
            ],
          ])}
          <Table
            rows={filteredPayments}
            columns={[
              {
                key: "date",
                label: "Payment Date",
                render: (r) => date(r.date),
              },
              { key: "method", label: "Payment Mode" },
              { key: "reference", label: "Reference No." },
              { key: "amount", label: "Amount", render: (r) => fmt(r.amount) },
              { key: "remarks", label: "Remarks" },
            ]}
          />
        </>
      )}
      {tab === "Manage Balance" && (
        <>
          <h3>
            Current Balance: {fmt(outstanding)}{" "}
            {Math.abs(outstanding) < 0.01 ? "· Settled" : ""}
          </h3>
          {stats([
            ["Opening Balance", fmt(opening)],
            ["Total Purchases", fmt(total)],
            ["Total Payments", fmt(paid)],
            ["Adjustments", fmt(adjustment)],
          ])}
          <h3>Balance Statement</h3>
          <Table
            rows={statement}
            columns={[
              { key: "date", label: "Date", render: (r) => date(r.date) },
              { key: "type", label: "Transaction Type" },
              { key: "reference", label: "Reference No." },
              { key: "debit", label: "Debit", render: (r) => fmt(r.debit) },
              { key: "credit", label: "Credit", render: (r) => fmt(r.credit) },
              {
                key: "running",
                label: "Running Balance",
                render: (r) => fmt(r.running),
              },
            ]}
          />
          <div className="toolbar">
            <Button onClick={() => openEntry("payment")}>Record Payment</Button>
            <Button variant="secondary" onClick={() => openEntry("adjustment")}>
              Adjust Balance
            </Button>
            <Button
              variant="secondary"
              onClick={() => exportExcel(statement, "supplier-statement-" + id)}
            >
              Download Statement
            </Button>
          </div>
        </>
      )}
      {tab === "Documents" && (
        <>
          <h3>Documents</h3>
          <p>
            Store and manage supplier related documents (GST, PAN, bank, etc.).
          </p>
          <Button
            onClick={() => setUpload({ name: "", type: "Other", file: null })}
          >
            Upload Document
          </Button>
          <Table
            rows={files}
            columns={[
              { key: "name", label: "Document Name" },
              { key: "type", label: "Document Type" },
              { key: "filename", label: "File" },
              {
                key: "created_at",
                label: "Uploaded On",
                render: (r) => date(r.created_at),
              },
              {
                key: "actions",
                label: "Actions",
                render: (r) => (
                  <div className="row-actions">
                    <a
                      href={API + "/suppliers/" + id + "/files/" + r.id}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View
                    </a>
                    <a
                      href={
                        API +
                        "/suppliers/" +
                        id +
                        "/files/" +
                        r.id +
                        "?download=1"
                      }
                    >
                      Download
                    </a>
                    <button
                      className="text-button"
                      onClick={async () => {
                        if (confirm("Delete " + r.name + "?"))
                          try {
                            await api("/suppliers/" + id + "/files/" + r.id, {
                              method: "DELETE",
                            });
                            load();
                          } catch (e) {
                            setFormError(e.message);
                          }
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ),
              },
            ]}
          />
          <p>
            {files.length} Documents | Total Size:{" "}
            {(files.reduce((s, f) => s + f.size, 0) / 1048576).toFixed(2)} MB |
            PDF, JPG, PNG | Maximum 10 MB per file
          </p>
        </>
      )}
      {entry && (
        <Modal
          title={entry.kind === "payment" ? "Record Payment" : "Adjust Balance"}
          onClose={() => setEntry(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await api("/suppliers/" + id + "/entries", {
                  method: "POST",
                  body: entry,
                });
                setEntry(null);
                load();
                notify("Supplier balance updated");
              } catch (e) {
                setFormError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {[
              [
                "amount",
                entry.kind === "adjustment"
                  ? "Adjustment amount (+ increase / − decrease)"
                  : "Payment Amount",
                "number",
              ],
              ["date", "Date", "date"],
              ["reference", "Reference No.", "text"],
              ["remarks", "Remarks / Reason", "textarea"],
            ].map(([k, l, t]) => (
              <Field
                key={k}
                label={l}
                type={t}
                step="0.01"
                required={k !== "reference"}
                value={entry[k]}
                onChange={(e) => setEntry({ ...entry, [k]: e.target.value })}
              />
            ))}
            <Field
              label="Payment Mode"
              options={["Bank Transfer", "GPay", "NEFT", "Cash", "UPI", "Card"]}
              value={entry.method}
              onChange={(e) => setEntry({ ...entry, method: e.target.value })}
            />
            <ErrorBox error={formError} />
            <Button disabled={busy}>Save</Button>
          </form>
        </Modal>
      )}
      {upload && (
        <Modal title="Upload Document" onClose={() => setUpload(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                if (!upload.file || upload.file.size > 10485760)
                  throw Error("Choose a PDF, JPG or PNG up to 10 MB");
                const bytes = new Uint8Array(await upload.file.arrayBuffer());
                let binary = "";
                for (let i = 0; i < bytes.length; i += 8192)
                  binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
                await api("/suppliers/" + id + "/files", {
                  method: "POST",
                  body: {
                    name: upload.name,
                    type: upload.type,
                    filename: upload.file.name,
                    data: btoa(binary),
                  },
                });
                setUpload(null);
                load();
                notify("Document uploaded");
              } catch (e) {
                setFormError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <Field
              label="Document Name"
              required
              value={upload.name}
              onChange={(e) => setUpload({ ...upload, name: e.target.value })}
            />
            <Field
              label="Document Type"
              options={["GST", "PAN", "Bank", "Business", "Other"]}
              value={upload.type}
              onChange={(e) => setUpload({ ...upload, type: e.target.value })}
            />
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              required
              onChange={(e) =>
                setUpload({ ...upload, file: e.target.files[0] })
              }
            />
            <ErrorBox error={formError} />
            <Button disabled={busy}>Save Document</Button>
          </form>
        </Modal>
      )}
      {invoice && <Invoice id={invoice} onClose={() => setInvoice(null)} />}
    </aside>
  );
}
