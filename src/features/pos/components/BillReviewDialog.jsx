import { Modal } from "../../../components/ui/Modal.jsx";
import { Table } from "../../../components/ui/Table.jsx";
import { fmt } from "../../../lib/format.js";
import { Button } from "../../../components/ui/Button.jsx";
import React, { useState } from "react";
import { InvoiceReceipt } from "../../invoices/InvoiceReceipt.jsx";

export function BillReviewDialog({
  kind,
  billInfo,
  billDate,
  subtotal,
  tax,
  discount,
  roundOff,
  credit,
  cancel,
  busy,
  setPreview,
  lines,
  total,
  paid,
  complete,
  previewInvoice,
  settings,
  children,
}) {
  const [full, setFull] = useState(false);
  return (
    <Modal
      title={kind === "sale" ? "Print & Confirm Bill" : "Confirm purchase"}
      onClose={() => !busy && setPreview(false)}
    >
      <p>
        {billInfo?.number} | {billDate?.toLocaleString("en-IN")}
      </p>
      <p>
        Total Amount: {fmt(subtotal)} | GST: {fmt(tax)} | Discount:{" "}
        {fmt(discount)} | Round Off: {fmt(roundOff)} | Return Bill Adjustment:{" "}
        {fmt(credit)}
      </p>
      {children}
      {full && previewInvoice && (
        <InvoiceReceipt invoice={previewInvoice} settings={settings} />
      )}
      <div className="info-note">
        {kind === "sale"
          ? "Completing this bill reduces stock and records the selected demo payments."
          : "Receiving this purchase increases stock and records supplier payments."}
      </div>
      <Table
        rows={lines}
        columns={[
          { key: "name", label: "Product", render: (i) => i.p?.name },
          { key: "quantity", label: "Qty" },
          { key: "total", label: "Total", render: (i) => fmt(i.total) },
        ]}
      />
      <div className="confirmation-total">
        <span>Grand total</span>
        <strong>{fmt(total)}</strong>
      </div>
      <p className="muted">
        Payment recorded: {fmt(paid)} · Balance: {fmt(total - paid)}
      </p>
      <div className="modal-actions">
        <Button variant="secondary" onClick={() => setFull(!full)}>
          View Bill
        </Button>
        <Button variant="danger" disabled={busy} onClick={cancel}>
          Cancel Bill
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => setPreview(false)}
        >
          Edit Bill
        </Button>
        <Button disabled={busy} onClick={complete}>
          {busy ? "Saving…" : "Confirm & Print"}
        </Button>
      </div>
    </Modal>
  );
}
