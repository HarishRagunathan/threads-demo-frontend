import { useApp } from "../../context/AppContext.jsx";
import { fmt, today, date } from "../../lib/format.js";
import { useLiveData } from "../../hooks/useLiveData.js";
import { Field } from "../../components/ui/Field.jsx";
import { useData } from "../../hooks/useData.js";
import React, { useState } from "react";
import { PageTitle } from "../../components/ui/PageTitle.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Download, Plus, Search } from "lucide-react";
import { exportExcel } from "../../lib/export.js";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
import { Loading } from "../../components/ui/Loading.jsx";
import { Table } from "../../components/ui/Table.jsx";
import { docColumns } from "../../components/documents/documentColumns.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { POS } from "../pos/POSPage.jsx";
import { Invoice } from "../invoices/InvoiceDialog.jsx";

export function Documents({ kind }) {
  const { notify, user } = useApp(),
    { data, loading, error, load } = useLiveData("/documents?kind=" + kind);
  const [search, setSearch] = useState(""),
    [day, setDay] = useState(""),
    [create, setCreate] = useState(false),
    [invoice, setInvoice] = useState(null);
  const [from, setFrom] = useState(""),
    [output, setOutput] = useState(null);
  const suppliers = useLiveData(
    kind === "purchase" ? "/suppliers" : "/customers",
  );
  const currentMonth = today().slice(0, 7),
    previousDate = new Date(today() + "T12:00:00+05:30");
  previousDate.setMonth(previousDate.getMonth() - 1);
  const previousMonth = previousDate
    .toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    .slice(0, 7);
  const monthTotal = (m) =>
    (data || [])
      .filter(
        (d) =>
          d.status === "completed" &&
          String(d.bill_date || d.created_at).slice(0, 7) === m,
      )
      .reduce((s, d) => s + Number(d.total), 0);
  const growth = monthTotal(previousMonth)
    ? (
        ((monthTotal(currentMonth) - monthTotal(previousMonth)) /
          monthTotal(previousMonth)) *
        100
      ).toFixed(1) + "%"
    : "No previous month purchases";
  const rows = (data || []).filter(
    (r) =>
      (
        r.number +
        " " +
        r.party +
        " " +
        r.reference +
        " " +
        r.mobile +
        " " +
        r.items_summary
      )
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (!from ||
        new Date(r.bill_date || r.created_at).toLocaleDateString("en-CA", {
          timeZone: "Asia/Kolkata",
        }) >= from) &&
      (!day ||
        new Date(r.bill_date || r.created_at).toLocaleDateString("en-CA", {
          timeZone: "Asia/Kolkata",
        }) <= day),
  );
  return (
    <>
      <PageTitle
        title={kind === "sale" ? "Sales & Invoices" : "Purchases"}
        description={
          kind === "sale"
            ? "View, search, and download your sales invoices and bills."
            : "Manage purchase bills, supplier bills and stock inward."
        }
      >
        <Button
          variant="secondary"
          icon={Download}
          onClick={() => exportExcel(rows, kind + "s")}
        >
          Export
        </Button>
        <Button icon={Plus} onClick={() => setCreate(true)}>
          {kind === "sale" ? "New sale" : "Add Supplier Bill"}
        </Button>
      </PageTitle>
      <ErrorBox error={error} />
      <div className="stats">
        {(kind === "sale"
          ? [
              [
                "Today Bills",
                (data || []).filter(
                  (d) =>
                    d.status === "completed" &&
                    new Date(d.created_at).toLocaleDateString("en-CA", {
                      timeZone: "Asia/Kolkata",
                    }) === today(),
                ).length,
              ],
              ["Bill Date", today()],
            ]
          : [
              [
                "Total Purchases (This Month)",
                fmt(
                  (data || [])
                    .filter(
                      (d) =>
                        d.status === "completed" &&
                        String(d.bill_date || d.created_at).slice(0, 7) ===
                          today().slice(0, 7),
                    )
                    .reduce((s, d) => s + Number(d.total), 0),
                ),
              ],
              [
                "Number of Purchase Bills",
                (data || []).filter(
                  (d) =>
                    d.status === "completed" &&
                    String(d.bill_date || d.created_at).slice(0, 7) ===
                      today().slice(0, 7),
                ).length,
              ],
              [
                "Total Purchase Qty",
                (data || [])
                  .filter((d) => d.status === "completed")
                  .reduce((s, d) => s + Number(d.quantity || 0), 0),
              ],
              ["Monthly Growth", growth],
              [
                "Active Suppliers",
                suppliers.data?.filter((s) => s.active).length || 0,
              ],
            ]
        ).map(([k, v]) => (
          <div className="stat" key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <section className="panel">
        <div className="toolbar">
          <div className="search">
            <Search size={17} />
            <input
              placeholder={
                kind === "sale"
                  ? "Search Bill Number, Customer Name or Mobile"
                  : "Search Bill No., Supplier or Item"
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Field
            label="From Date"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
          <input
            aria-label="To Date"
            type="date"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </div>
        {loading ? (
          <Loading />
        ) : (
          <Table
            rows={rows}
            adjustable
            columns={[
              {
                key: "serial",
                label: "S.No.",
                render: (r) => rows.indexOf(r) + 1,
              },
              {
                key: "number",
                label: kind === "sale" ? "Bill Number" : "Purchase Bill No.",
              },
              {
                key: "created_at",
                label: "Date & Time",
                render: (r) => date(r.bill_date || r.created_at),
              },
              {
                key: "party",
                label: kind === "sale" ? "Customer Name" : "Supplier Name",
              },
              { key: "items_summary", label: "Items" },
              { key: "quantity", label: "Qty" },
              {
                key: "total",
                label: "Bill Amount",
                render: (r) => fmt(r.total),
              },
              { key: "status", label: "Status" },
              {
                key: "actions",
                label: "Actions",
                render: (r) => (
                  <div
                    className="row-actions"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      className="text-button"
                      onClick={() => {
                        setOutput(null);
                        setInvoice(r.id);
                      }}
                    >
                      View
                    </button>
                    <button
                      className="text-button"
                      onClick={() => {
                        setOutput("print");
                        setInvoice(r.id);
                      }}
                    >
                      Print
                    </button>
                    <button
                      className="text-button"
                      onClick={() => {
                        setOutput("download");
                        setInvoice(r.id);
                      }}
                    >
                      Download
                    </button>
                  </div>
                ),
              },
            ]}
            onRow={(r) => {
              setOutput(null);
              setInvoice(r.id);
            }}
          />
        )}
      </section>
      {create && (
        <Modal title={"New " + kind} wide onClose={() => setCreate(false)}>
          <POS
            kind={kind}
            embedded
            onComplete={(id) => {
              setCreate(false);
              setOutput("print");
              setInvoice(id);
              load();
            }}
          />
        </Modal>
      )}
      {invoice && (
        <Invoice
          id={invoice}
          initialAction={output}
          onClose={() => {
            setInvoice(null);
            load();
          }}
        />
      )}
    </>
  );
}
