import { InvoiceItems } from "./InvoiceItems.jsx";
import React from "react";
import { Badge } from "../../components/ui/Badge.jsx";
import { date, fmt } from "../../lib/format.js";
import { invoiceTotals } from "./invoiceTotals.js";
import { qrData, upiUri } from "../../lib/qr.js";

export function InvoiceReceipt({ invoice: d, settings, duplicate = false }) {
  const { paid, returned, due } = invoiceTotals(d);
  return (
    <article
      className={
        "invoice print-area " + (settings.paper === "80mm" ? "thermal" : "")
      }
    >
      <div className="invoice-header">
        <div>
          <span className="eyebrow">
            {d.kind === "sale" ? "RETAIL SALES INVOICE" : "PURCHASE RECORD"}
          </span>
          <h1>{settings.shop_name}</h1>
          <p>
            {settings.address}
            <br />
            {settings.mobile}
          </p>
        </div>
        <div>
          <Badge tone="amber">DEMO · NOT A TAX INVOICE</Badge>
          <h3>{d.number}</h3>
          <p>
            {date(d.created_at)}
            <br />
            {d.status.toUpperCase()}
            {duplicate ? " · DUPLICATE COPY" : ""}
          </p>
        </div>
      </div>
      <p className="invoice-party">
        <strong>{d.kind === "sale" ? "Customer" : "Supplier"}:</strong>{" "}
        {d.party || "Walk-in customer"}{" "}
        {d.mobile || d.party_snapshot?.mobile || ""}
        {d.staff && (
          <>
            <br />
            <strong>Billed by:</strong> {d.staff}
          </>
        )}
      </p>
      {d.kind === "sale" && d.shop_snapshot?.billing && (
        <div className="detail-grid">
          {[
            ["Bill date", d.bill_date?.slice(0, 10)],
            ["Bill type", d.shop_snapshot.billing.bill_type],
            ["Counter No.", d.shop_snapshot.billing.counter],
            ["Cashier", d.shop_snapshot.billing.cashier],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              {v}
            </div>
          ))}
        </div>
      )}
      <p className="muted">
        GSTIN: {settings.gstin || "Demo only"} ·{" "}
        {d.reference && "Reference: " + d.reference}
      </p>
      {d.kind === "purchase" && (
        <div className="detail-grid">
          {[
            ["Bill Type", d.with_gst ? "With GST" : "Without GST"],
            ["Bill Date", d.bill_date || date(d.created_at)],
            ["Remarks", d.remarks || "-"],
            ["Due Date", d.due_date || "-"],
            [
              "Closed Date",
              due <= 0
                ? date(d.payments?.at(-1)?.created_at || d.created_at)
                : "-",
            ],
            ["Status", due <= 0 ? "Closed" : "Open"],
            ["Supplier GST No.", d.party_snapshot?.gstin || "-"],
            ["Supplier Address", d.party_snapshot?.address || "-"],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              {v}
            </div>
          ))}
        </div>
      )}
      <InvoiceItems items={d.items} thermal={settings.paper === "80mm"} />
      <div className="invoice-summary">
        <div>
          <span>Taxable amount</span>
          <strong>{fmt(d.subtotal)}</strong>
        </div>
        {d.kind === "purchase" && !d.with_gst ? null : d.tax_mode ===
          "inter" ? (
          <div>
            <span>Demo IGST</span>
            <strong>{fmt(d.tax)}</strong>
          </div>
        ) : (
          <>
            <div>
              <span>Demo CGST</span>
              <strong>{fmt(Math.round(Number(d.tax) * 50) / 100)}</strong>
            </div>
            <div>
              <span>Demo SGST</span>
              <strong>
                {fmt(Number(d.tax) - Math.round(Number(d.tax) * 50) / 100)}
              </strong>
            </div>
          </>
        )}
        {Number(d.bill_discount) > 0 && (
          <div>
            <span>Discount ({d.discount_percent}%)</span>
            <strong>?{fmt(d.bill_discount)}</strong>
          </div>
        )}
        {Number(d.round_off) !== 0 && (
          <div>
            <span>Round Off</span>
            <strong>{fmt(d.round_off)}</strong>
          </div>
        )}
        <div className="grand-total">
          <span>Total</span>
          <strong>{fmt(d.total)}</strong>
        </div>
        {Number(d.return_credit) > 0 && (
          <div>
            <span>
              Return Bill Adjustment{" "}
              {d.return_credit_bills?.map((r) => r.number).join(", ")}
            </span>
            <strong>?{fmt(d.return_credit)}</strong>
          </div>
        )}
        <div>
          <span>Returns</span>
          <strong>{fmt(returned)}</strong>
        </div>
        <div>
          <span>Net payments</span>
          <strong>{fmt(paid)}</strong>
        </div>
        <div>
          <span>Balance due</span>
          <strong>{fmt(due)}</strong>
        </div>
      </div>
      <div className="invoice-footer">
        {upiUri(d) && (
          <div>
            <strong>Payment Mode: UPI</strong>
            <br />
            <img
              width="160"
              height="160"
              src={qrData(upiUri(d))}
              alt="UPI QR code for exact bill total"
            />
            <p>
              {d.upi.id} · Amount: {fmt(d.total)}
            </p>
            {d.payments
              .filter((p) => p.method === "UPI")
              .map((p) => (
                <p key={p.id}>
                  Transaction ID: {p.reference || "Not supplied"} · Recorded
                  Amount: {fmt(p.amount)} (manually recorded)
                </p>
              ))}
          </div>
        )}
        {settings.footer}
        <br />
        All payments are demo records. No actual payment processing.
      </div>
    </article>
  );
}
