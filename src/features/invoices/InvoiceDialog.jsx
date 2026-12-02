import "./invoiceView.css";
import { InvoiceActionDialog } from "./InvoiceActionDialog.jsx";
import { InvoicePayments } from "./InvoicePayments.jsx";
import { InvoiceReceipt } from "./InvoiceReceipt.jsx";
import { flushSync } from "react-dom";
import { printElement } from "../../lib/printing.js";
import { Download, Printer } from "lucide-react";
import { useApp } from "../../context/AppContext.jsx";
import { useData } from "../../hooks/useData.js";
import React, { useState, useRef, useEffect } from "react";
import { uid, fmt } from "../../lib/format.js";
import { Modal } from "../../components/ui/Modal.jsx";
import { Loading } from "../../components/ui/Loading.jsx";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
import { can } from "../../lib/permissions.js";
import { Button } from "../../components/ui/Button.jsx";
import { api } from "../../lib/api.js";
import { Field } from "../../components/ui/Field.jsx";

export function Invoice({ id, onClose, initialAction, inline = false }) {
  const { settings, user, notify, go } = useApp(),
    { data: d, loading, error, load } = useData("/documents/" + id);
  const [action, setAction] = useState(null),
    [form, setForm] = useState({}),
    [formError, setFormError] = useState(""),
    [busy, setBusy] = useState(false),
    [duplicate, setDuplicate] = useState(false);
  const actionKey = useRef(uid());
  const receiptRef = useRef(null);
  const [exporting, setExporting] = useState(false);
  const [paper, setPaper] = useState(null);
  const autoOutput = useRef(false);
  useEffect(() => {
    if (d && initialAction && !autoOutput.current) {
      autoOutput.current = true;
      outputInvoice(initialAction);
    }
  }, [d]);
  if (loading && !d)
    return (
      <Modal title="Invoice" onClose={onClose}>
        <Loading />
      </Modal>
    );
  if (!d)
    return (
      <Modal title="Invoice" onClose={onClose}>
        <ErrorBox error={error} />
      </Modal>
    );
  const paid = d.payments.reduce(
      (s, p) => s + (p.is_refund ? -1 : 1) * Number(p.amount),
      0,
    ),
    returned = d.returns.reduce((s, r) => s + Number(r.amount), 0),
    due =
      d.status === "cancelled"
        ? 0
        : Number(d.total) - Number(d.return_credit || 0) - returned - paid;
  const open = (a) => {
    actionKey.current = uid();
    setAction(a);
    setFormError("");
    setForm({
      amount: Math.max(due, 0),
      method: "Cash",
      reference: "",
      item_id: d.items.find((i) => i.returned < i.quantity)?.id || "",
      quantity: 1,
      reason: "",
      condition: "sellable",
    });
  };
  const outputSettings = {
    ...settings,
    ...(d.shop_snapshot || {}),
    paper: paper || settings.paper || "A4",
  };
  const outputInvoice = async (mode) => {
    setExporting(true);
    try {
      const pdfModule =
        mode === "download" ? await import("./invoicePdf.js") : null;
      const result = await api("/documents/" + id + "/print", {
        method: "POST",
      });
      flushSync(() => setDuplicate(mode === "copy" || result.duplicate));
      if (pdfModule)
        pdfModule.downloadInvoice(d, outputSettings, result.duplicate);
      else
        printElement(receiptRef.current.firstElementChild, {
          paper: outputSettings.paper,
          title: d.number,
        });
    } catch (e) {
      notify(e.message);
    } finally {
      setExporting(false);
    }
  };
  const Frame = inline ? "section" : Modal;
  return (
    <Frame
      {...(inline
        ? { className: "generated-invoice" }
        : {
            title:
              d.kind === "purchase"
                ? "Purchase Bill Details - " + d.number
                : d.number,
            onClose,
            wide: true,
          })}
    >
      <ErrorBox error={error} />
      <div className="invoice-output-options">
        {inline && (
          <div className="receipt-preview-heading">
            <h2>Receipt preview</h2>
            <p>
              {d.number} <span> / </span> {d.party || d.party_snapshot?.name}
            </p>
          </div>
        )}
        <Field
          label="Receipt paper"
          options={["A4", "80mm"]}
          value={outputSettings.paper}
          onChange={(e) => setPaper(e.target.value)}
        />
        {!inline && (
          <p>Download a PDF directly, or print only this retail receipt.</p>
        )}
        {inline && can(user, "reprint") && (
          <div className="receipt-primary-actions">
            <Button
              icon={Printer}
              variant="secondary"
              disabled={exporting}
              onClick={() => outputInvoice("print")}
            >
              Print Bill
            </Button>
            <Button
              icon={Download}
              disabled={exporting}
              onClick={() => outputInvoice("download")}
            >
              {exporting ? "Preparing..." : "Download PDF"}
            </Button>
          </div>
        )}
      </div>
      <div className={inline ? "receipt-workspace" : undefined}>
        <div className={inline ? "receipt-document-column" : undefined}>
          <div
            ref={receiptRef}
            className={inline ? "receipt-paper" : undefined}
          >
            <InvoiceReceipt
              invoice={d}
              settings={outputSettings}
              duplicate={duplicate}
            />
          </div>
          {inline ? (
            <details className="receipt-payment-history">
              <summary>
                Payment history <span>{d.payments.length} records</span>
              </summary>
              <InvoicePayments d={d} />
            </details>
          ) : (
            <InvoicePayments d={d} />
          )}
        </div>
        <aside className={inline ? "receipt-side-panel" : undefined}>
          {inline && (
            <div className="receipt-at-glance">
              <span className="receipt-status">
                {d.status === "cancelled"
                  ? "Cancelled"
                  : due > 0
                    ? "Payment pending"
                    : "Payment complete"}
              </span>
              <p>Bill total</p>
              <strong className="receipt-total">{fmt(d.total)}</strong>
              <div className="receipt-mini-totals">
                <div>
                  <span>Paid</span>
                  <strong>{fmt(paid)}</strong>
                </div>
                <div>
                  <span>Balance due</span>
                  <strong>{fmt(due)}</strong>
                </div>
                <div>
                  <span>Products</span>
                  <strong>{d.items.length}</strong>
                </div>
                <div>
                  <span>Total quantity</span>
                  <strong>
                    {d.items.reduce((sum, i) => sum + Number(i.quantity), 0)}
                  </strong>
                </div>
              </div>
              <h3>Manage this bill</h3>
              <p className="receipt-manage-note">
                Make a correction or manage payments and returns.
              </p>
            </div>
          )}
          <div className="modal-actions wrap">
            {d.kind === "sale" &&
              d.status === "completed" &&
              !d.returns.length &&
              !Number(d.return_credit) &&
              can(user, "sales") && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    sessionStorage.setItem("edit-bill", String(d.id));
                    onClose();
                    go("pos");
                    window.dispatchEvent(new Event("edit-bill"));
                  }}
                >
                  Edit bill
                </Button>
              )}
            {!inline && can(user, "reprint") && (
              <>
                <Button
                  icon={Download}
                  disabled={exporting}
                  onClick={() => outputInvoice("download")}
                >
                  {exporting ? "Preparing…" : "Download PDF"}
                </Button>
                <Button
                  variant="secondary"
                  icon={Printer}
                  disabled={exporting}
                  onClick={() => outputInvoice("print")}
                >
                  Print Bill
                </Button>
                <Button
                  variant="secondary"
                  disabled={exporting}
                  onClick={() => outputInvoice("copy")}
                >
                  Copy Bill
                </Button>
                <Button
                  variant="secondary"
                  onClick={() =>
                    receiptRef.current.scrollIntoView({ behavior: "smooth" })
                  }
                >
                  View Full Bill
                </Button>
              </>
            )}
            <details
              className="receipt-more-actions"
              open={inline ? undefined : true}
            >
              <summary>More actions</summary>
              {inline && can(user, "reprint") && (
                <Button
                  variant="secondary"
                  disabled={exporting}
                  onClick={() => outputInvoice("copy")}
                >
                  Print duplicate copy
                </Button>
              )}
              {d.status === "completed" && (
                <>
                  {due > 0 && (
                    <Button
                      variant="secondary"
                      onClick={() => open("payments")}
                    >
                      Record payment
                    </Button>
                  )}
                  {can(user, d.kind === "sale" ? "returns" : "purchases") &&
                    d.items.some((i) => i.returned < i.quantity) && (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          if (d.kind === "sale") {
                            sessionStorage.setItem(
                              "return-original-number",
                              d.number,
                            );
                            onClose();
                            go("returns");
                          } else open("returns");
                        }}
                      >
                        Return items
                      </Button>
                    )}
                  {user.role === "admin" && !d.returns.length && (
                    <Button variant="danger" onClick={() => open("cancel")}>
                      Cancel invoice
                    </Button>
                  )}
                </>
              )}
            </details>
          </div>
        </aside>
      </div>
      {action && (
        <InvoiceActionDialog
          action={action}
          busy={busy}
          setAction={setAction}
          setBusy={setBusy}
          id={id}
          form={form}
          actionKey={actionKey}
          load={load}
          notify={notify}
          setFormError={setFormError}
          due={due}
          setForm={setForm}
          d={d}
          formError={formError}
        />
      )}
    </Frame>
  );
}
