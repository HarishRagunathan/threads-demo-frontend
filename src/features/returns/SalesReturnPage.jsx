import React, { useState, useRef } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { useLiveData } from "../../hooks/useLiveData.js";
import { api } from "../../lib/api.js";
import { fmt, date, uid } from "../../lib/format.js";
import { printElement } from "../../lib/printing.js";
import { PageTitle } from "../../components/ui/PageTitle.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Field } from "../../components/ui/Field.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { Table } from "../../components/ui/Table.jsx";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
import { Invoice } from "../invoices/InvoiceDialog.jsx";

export function SalesReturnPage() {
  const { settings, notify } = useApp(),
    products = useLiveData("/products"),
    customers = useLiveData("/customers"),
    history = useLiveData("/return-bills");
  const [customerSearch, setCustomerSearch] = useState("");
  const [number, setNumber] = useState(
      () => sessionStorage.getItem("return-original-number") || "",
    ),
    [original, setOriginal] = useState(null),
    [without, setWithout] = useState(false),
    [scan, setScan] = useState(""),
    [items, setItems] = useState([]),
    [selected, setSelected] = useState({}),
    [customer, setCustomer] = useState(""),
    [reason, setReason] = useState("Size / fit"),
    [round, setRound] = useState(0),
    [review, setReview] = useState(false),
    [saved, setSaved] = useState(null),
    [view, setView] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const key = useRef(uid()),
    receipt = useRef();
  const [reservation, setReservation] = useState(null);
  const closeReview = () => {
    if (busy) return;
    setReview(false);
    if (saved) {
      setItems([]);
      setSelected({});
      setOriginal(null);
      setSaved(null);
      setRound(0);
      setReservation(null);
      key.current = uid();
    }
  };
  const chosen = items
    .filter((i) => Number(selected[i.id]) > 0)
    .map((i) => {
      const quantity = Number(selected[i.id]);
      const factor = original
        ? Number(original.total) /
          (Number(original.subtotal) + Number(original.tax) || 1)
        : 1;
      const prorate = (v) =>
        (Math.round(
          (Number(v) * 100 * factor * (Number(i.returned || 0) + quantity)) /
            Number(i.quantity),
        ) -
          Math.round(
            (Number(v) * 100 * factor * Number(i.returned || 0)) /
              Number(i.quantity),
          )) /
        100;
      return {
        ...i,
        quantity,
        total:
          original && i.return_total != null
            ? (Math.round(
                (Number(i.return_total) *
                  100 *
                  (Number(i.returned || 0) + quantity)) /
                  Number(i.quantity),
              ) -
                Math.round(
                  (Number(i.return_total) * 100 * Number(i.returned || 0)) /
                    Number(i.quantity),
                )) /
              100
            : prorate(i.total),
        tax: prorate(i.tax),
      };
    });
  const total =
    Math.round(
      (chosen.reduce((s, i) => s + i.total, 0) + Number(round)) * 100,
    ) / 100;
  let accumulated = 0,
    allocated = 0;
  const gross = chosen.reduce((s, i) => s + Math.round(i.total * 100), 0);
  const previewItems = chosen.map((i, index) => {
    accumulated += Math.round(i.total * 100);
    const cumulative = gross
      ? Math.round((total * 100 * accumulated) / gross)
      : index === chosen.length - 1
        ? Math.round(total * 100)
        : 0;
    const next = cumulative - allocated;
    allocated = cumulative;
    return {
      ...i,
      total: next / 100,
      tax:
        Math.round(i.total ? ((i.tax * next) / (i.total * 100)) * 100 : 0) /
        100,
    };
  });
  const tax = previewItems.reduce((s, i) => s + i.tax, 0);
  const display = saved || {
    number: reservation?.number || "Assigned on confirmation",
    created_at: reservation?.created_at || new Date().toISOString(),
    customer_snapshot: customers.data?.find((c) => c.id === Number(customer)),
    items: previewItems,
    subtotal: total - tax,
    tax,
    total,
  };
  const search = async () => {
    try {
      setError("");
      const docs = await api("/documents?kind=sale");
      const found = docs.find(
        (d) => d.number.toLowerCase() === number.trim().toLowerCase(),
      );
      if (!found) throw Error("Sales bill not found");
      const d = await api("/documents/" + found.id);
      if (d.status !== "completed") throw Error("This bill is cancelled");
      setOriginal(d);
      setCustomer(d.customer_id || "");
      setItems(d.items);
      setSelected({});
      setRound(0);
      key.current = uid();
    } catch (e) {
      setError(e.message);
    }
  };
  const confirm = async () => {
    setBusy(true);
    try {
      const bill = await api("/return-bills", {
        method: "POST",
        body: {
          document_id: original?.id || null,
          customer_id: customer ? Number(customer) : null,
          items: chosen.map((i) => ({ id: i.id, quantity: i.quantity })),
          reason,
          round_off: Number(round),
          idempotency_key: key.current,
        },
      });
      setSaved(bill);
      history.load();
      notify("Return bill saved. Available credit: " + fmt(bill.remaining));
      setTimeout(
        () =>
          printElement(receipt.current, { title: bill.number, paper: "A4" }),
        0,
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle
        title="Sales Return"
        description="Retrieve an original invoice or scan products to generate a return bill."
      />
      <ErrorBox error={error || history.error} />
      <section className="panel" style={{ padding: 20 }}>
        <label className="check-field">
          <input
            type="checkbox"
            checked={without}
            onChange={(e) => {
              setWithout(e.target.checked);
              setOriginal(null);
              setItems([]);
              setSelected({});
              setCustomer("");
              setRound(0);
              key.current = uid();
            }}
          />
          Return without original bill
        </label>
        {!without ? (
          <div className="toolbar">
            <Field
              label="Original Bill Number"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
            <Button onClick={search}>Search</Button>
            {original && (
              <Button variant="secondary" onClick={() => setView(true)}>
                View Original Bill
              </Button>
            )}
          </div>
        ) : (
          <form
            className="toolbar"
            onSubmit={(e) => {
              e.preventDefault();
              const p = products.data?.find(
                (p) => p.code === scan.trim() || p.barcode === scan.trim(),
              );
              if (!p) {
                setError("Unknown product code");
                return;
              }
              if (!items.some((i) => i.id === p.id)) {
                const taxable =
                    Number(p.selling_price) *
                    (1 - Number(p.discount_percent) / 100),
                  tax =
                    Math.round(
                      taxable * (settings.gst_enabled ? Number(p.gst_rate) : 0),
                    ) / 100;
                setItems([
                  ...items,
                  {
                    ...p,
                    product_name: p.name,
                    product_code: p.code,
                    price: p.selling_price,
                    quantity: 1,
                    returned: 0,
                    tax,
                    total: Math.round((taxable + tax) * 100) / 100,
                  },
                ]);
              }
              setScan("");
            }}
          >
            <Field
              label="QR Code / Product Code"
              value={scan}
              onChange={(e) => setScan(e.target.value)}
            />
            <Button>Add scanned product</Button>
          </form>
        )}
        {original && (
          <p>
            Original bill: {date(original.created_at)} · Amount{" "}
            {fmt(original.total)}
          </p>
        )}
        <Field
          label="Customer mobile number"
          value={
            original
              ? customers.data?.find((c) => c.id === Number(customer))
                  ?.mobile || ""
              : customerSearch
          }
          disabled={!!original}
          onChange={(e) => {
            setCustomerSearch(e.target.value);
            const match = customers.data?.find(
              (c) => c.mobile === e.target.value,
            );
            setCustomer(match?.id || "");
          }}
        />
        {without && (
          <Field
            label="Customer"
            value={customer}
            options={[
              { value: "", label: "Walk-in customer" },
              ...(customers.data || []).map((c) => ({
                value: c.id,
                label: c.name + " · " + c.mobile,
              })),
            ]}
            onChange={(e) => setCustomer(e.target.value)}
          />
        )}
        {customer && (
          <p>
            {customers.data?.find((c) => c.id === Number(customer))?.name} ·{" "}
            {customers.data?.find((c) => c.id === Number(customer))?.address} ·{" "}
            {
              customers.data?.find((c) => c.id === Number(customer))
                ?.customer_code
            }
          </p>
        )}
        <div className="toolbar">
          <Button
            variant="secondary"
            onClick={() =>
              setSelected(
                Object.fromEntries(
                  items
                    .filter((i) => without || i.quantity > i.returned)
                    .map((i) => [i.id, without ? 1 : i.quantity - i.returned]),
                ),
              )
            }
          >
            Full Return
          </Button>
          <Button variant="secondary" onClick={() => setSelected({})}>
            Partial Return
          </Button>
          <Field
            label="Return Reason"
            value={reason}
            options={[
              "Size / fit",
              "Damaged product",
              "Wrong item",
              "Changed mind",
              "Other reason",
            ]}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <Table
          rows={items}
          columns={[
            {
              key: "select",
              label: "Select",
              render: (i) => (
                <input
                  type="checkbox"
                  checked={!!selected[i.id]}
                  disabled={!without && i.returned >= i.quantity}
                  onChange={(e) =>
                    setSelected({
                      ...selected,
                      [i.id]: e.target.checked ? 1 : 0,
                    })
                  }
                />
              ),
            },
            {
              key: "serial",
              label: "S.No.",
              render: (i) => items.indexOf(i) + 1,
            },
            { key: "product_code", label: "QR Code / Product Code" },
            { key: "product_name", label: "Product Name" },
            {
              key: "meter",
              label: "Meter",
              render: (i) =>
                /blouse/i.test(i.product_name) ? i.meter || "-" : "-",
            },
            {
              key: "quantity",
              label: "Return Quantity",
              render: (i) => (
                <input
                  aria-label={"Return quantity " + i.product_name}
                  type="number"
                  min="1"
                  max={without ? 100000 : i.quantity - i.returned}
                  disabled={!selected[i.id]}
                  value={selected[i.id] || ""}
                  onChange={(e) =>
                    setSelected({ ...selected, [i.id]: e.target.value })
                  }
                />
              ),
            },
            { key: "price", label: "Price", render: (i) => fmt(i.price) },
            {
              key: "discount",
              label: "Discount",
              render: (i) => fmt(i.discount || 0),
            },
            { key: "gst_rate", label: "GST %" },
            {
              key: "total",
              label: "Return Amount",
              render: (i) => fmt(chosen.find((c) => c.id === i.id)?.total || 0),
            },
          ]}
        />
        <p>
          Total Return Quantity: {chosen.reduce((s, i) => s + i.quantity, 0)} ·
          Total Return Amount: {fmt(total)}
        </p>
        <Button
          disabled={!chosen.length || busy}
          onClick={async () => {
            if (
              chosen.some(
                (i) =>
                  !Number.isInteger(i.quantity) ||
                  i.quantity <= 0 ||
                  (!without &&
                    i.quantity >
                      Number(items.find((r) => r.id === i.id).quantity) -
                        Number(items.find((r) => r.id === i.id).returned)),
              )
            ) {
              setError("Check the return quantities");
              return;
            }
            setError("");
            setSaved(null);
            setBusy(true);
            try {
              if (
                reservation &&
                new Date(reservation.created_at).toLocaleDateString("en-CA", {
                  timeZone: "Asia/Kolkata",
                }) !==
                  new Date().toLocaleDateString("en-CA", {
                    timeZone: "Asia/Kolkata",
                  })
              )
                key.current = uid();
              setReservation(
                await api("/return-bill-reservation", {
                  method: "POST",
                  body: { idempotency_key: key.current },
                }),
              );
              setReview(true);
            } catch (e) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Generate Return Bill
        </Button>
      </section>
      <h2 style={{ marginTop: 24 }}>Saved Return Bills</h2>
      <Table
        rows={history.data || []}
        onRow={(r) => {
          setSaved(r);
          setReview(true);
        }}
        columns={[
          { key: "number", label: "Return Bill Number" },
          {
            key: "created_at",
            label: "Date & Time",
            render: (r) => date(r.created_at),
          },
          { key: "total", label: "Return Total", render: (r) => fmt(r.total) },
          {
            key: "remaining",
            label: "Available Credit",
            render: (r) => fmt(r.remaining),
          },
        ]}
      />
      {review && (
        <Modal title="Print & Confirm Return Bill" wide onClose={closeReview}>
          <ErrorBox error={error} />
          <div ref={receipt} className="invoice print-area">
            <h1>{settings.shop_name}</h1>
            <p>
              {settings.address} · {settings.mobile}
            </p>
            <h2>Return Bill — {display.number}</h2>
            <p>{date(display.created_at)}</p>
            <p>
              {display.customer_snapshot?.name || "Walk-in customer"} ·{" "}
              {display.customer_snapshot?.mobile || ""}
            </p>
            <table>
              <thead>
                <tr>
                  {[
                    "S.No.",
                    "Item Description",
                    "Size",
                    "Quantity",
                    "Rate",
                    "Amount",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {display.items.map((i, n) => (
                  <tr key={i.id}>
                    <td>{n + 1}</td>
                    <td>{i.product_name}</td>
                    <td>{i.size || "-"}</td>
                    <td>{i.quantity}</td>
                    <td>{fmt(i.price)}</td>
                    <td>{fmt(i.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="invoice-summary">
              <p>Amount: {fmt(display.subtotal)}</p>
              <p>GST: {fmt(display.tax)}</p>
              <strong>Total Amount: {fmt(display.total)}</strong>
            </div>
          </div>
          {!saved && (
            <Field
              label="Round Off"
              type="number"
              step="0.01"
              max={original ? 0 : 1000}
              min={-Math.min(1000, gross / 100)}
              value={round}
              onChange={(e) => setRound(e.target.value)}
            />
          )}
          <div className="modal-actions">
            <Button variant="secondary" disabled={busy} onClick={closeReview}>
              {saved ? "Close" : "Edit Return Bill"}
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                receipt.current.scrollIntoView({ behavior: "smooth" })
              }
            >
              Preview
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                saved
                  ? printElement(receipt.current, {
                      title: saved.number,
                      paper: "A4",
                    })
                  : confirm()
              }
            >
              {busy
                ? "Saving…"
                : saved
                  ? "Print Return Bill"
                  : "Confirm & Print"}
            </Button>
          </div>
        </Modal>
      )}
      {view && original && (
        <Invoice id={original.id} onClose={() => setView(false)} />
      )}
    </>
  );
}
