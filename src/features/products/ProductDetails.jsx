import React, { useState } from "react";
import { useLiveData } from "../../hooks/useLiveData.js";
import { Modal } from "../../components/ui/Modal.jsx";
import { Table } from "../../components/ui/Table.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
import { fmt, date } from "../../lib/format.js";
export function ProductDetails({ product: p, onClose }) {
  const { data, error } = useLiveData("/products/" + p.id + "/history"),
    [tab, setTab] = useState("Purchase Details");
  const purchases = data?.purchases || [],
    qty = purchases.reduce((s, i) => s + Number(i.quantity), 0),
    value = purchases.reduce((s, i) => s + Number(i.taxable), 0),
    last = purchases[0];
  return (
    <Modal wide title="Product Details" onClose={onClose}>
      <ErrorBox error={error} />
      {p.image && (
        <img
          src={p.image}
          alt={p.name}
          style={{ width: 100, height: 100, objectFit: "cover" }}
        />
      )}
      <h2>{p.name}</h2>
      <div className="detail-grid">
        {[
          ["SKU", p.code],
          ["Barcode", p.barcode],
          ["Category", p.category],
          ["Brand", p.brand],
          ["Total Purchased", qty],
          ["Average Purchase Price", fmt(qty ? value / qty : 0)],
          ["Current Stock", p.stock],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            {v || "-"}
          </div>
        ))}
      </div>
      <div className="tab-bar">
        {["Purchase Details", "Stock History", "Supplier History"].map((t) => (
          <Button
            key={t}
            variant={t === tab ? "primary" : "secondary"}
            onClick={() => setTab(t)}
          >
            {t}
          </Button>
        ))}
      </div>
      {tab === "Purchase Details" && (
        <>
          {last && (
            <div className="detail-grid">
              {[
                ["Supplier Name", last.supplier],
                [
                  "Supplier Code",
                  last.profile?.supplier_code || "SUP-" + last.supplier_id,
                ],
                ["Supplier Contact Number", last.mobile],
                ["Last Purchase Date", date(last.created_at)],
                ["Purchase Price", fmt(last.price)],
                ["Quantity Purchased", last.quantity],
                ["Total Purchase Value", fmt(last.total)],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  {v || "-"}
                </div>
              ))}
            </div>
          )}
          <h3>All Purchase Records (This Product)</h3>
          <Table
            rows={purchases}
            columns={[
              {
                key: "serial",
                label: "S.No.",
                render: (r) => purchases.indexOf(r) + 1,
              },
              {
                key: "created_at",
                label: "Purchase Date",
                render: (r) => date(r.created_at),
              },
              { key: "number", label: "Bill Number" },
              { key: "supplier", label: "Supplier" },
              { key: "quantity", label: "Quantity" },
              {
                key: "price",
                label: "Purchase Price",
                render: (r) => fmt(r.price),
              },
              {
                key: "total",
                label: "Total Value",
                render: (r) => fmt(r.total),
              },
            ]}
          />
        </>
      )}
      {tab === "Stock History" && (
        <Table
          rows={data?.movements || []}
          columns={[
            {
              key: "created_at",
              label: "Date",
              render: (r) => date(r.created_at),
            },
            { key: "quantity", label: "Quantity change" },
            { key: "reason", label: "Reason" },
          ]}
        />
      )}
      {tab === "Supplier History" && (
        <Table
          rows={Object.values(
            purchases.reduce((a, r) => {
              const v = a[r.supplier_id] || {
                id: r.supplier_id,
                supplier: r.supplier,
                mobile: r.mobile,
                quantity: 0,
                total: 0,
              };
              v.quantity += Number(r.quantity);
              v.total += Number(r.total);
              a[r.supplier_id] = v;
              return a;
            }, {}),
          )}
          columns={[
            { key: "supplier", label: "Supplier" },
            { key: "mobile", label: "Contact" },
            { key: "quantity", label: "Total Purchased" },
            {
              key: "total",
              label: "Purchase Value",
              render: (r) => fmt(r.total),
            },
          ]}
        />
      )}
    </Modal>
  );
}
