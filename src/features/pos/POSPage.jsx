import { CustomerSearch } from "./components/CustomerSearch.jsx";
import { Modal } from "../../components/ui/Modal.jsx";
import { QuickSupplierDialog } from "../suppliers/QuickSupplierDialog.jsx";
import { PaymentPanel } from "./components/PaymentPanel.jsx";
import { BillReviewDialog } from "./components/BillReviewDialog.jsx";
import { HeldBillsDialog } from "./components/HeldBillsDialog.jsx";
import { BillTotals } from "./components/BillTotals.jsx";
import { CartItems } from "./components/CartItems.jsx";
import { ProductCatalog } from "./components/ProductCatalog.jsx";
import { ScannedItemsPanel } from "./components/ScannedItemsPanel.jsx";
import { resolvePayments, customerPaymentError } from "./paymentState.js";
import { useApp } from "../../context/AppContext.jsx";
import { useData } from "../../hooks/useData.js";
import React, { useState, useRef, useEffect } from "react";
import { can } from "../../lib/permissions.js";
import { fmt, today, uid } from "../../lib/format.js";
import { api } from "../../lib/api.js";
import { PageTitle } from "../../components/ui/PageTitle.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Pause, ShoppingBag, ArrowUpRight, Receipt } from "lucide-react";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
import { Field } from "../../components/ui/Field.jsx";
import { Invoice } from "../invoices/InvoiceDialog.jsx";

export function POS({ kind = "sale", embedded = false, onComplete }) {
  const { settings, notify, user, go } = useApp(),
    products = useData("/products"),
    parties = useData(kind === "sale" ? "/customers" : "/suppliers"),
    held = useData("/held");
  const [search, setSearch] = useState(""),
    [cart, setCart] = useState([]),
    [party, setParty] = useState(""),
    [reference, setReference] = useState(""),
    [payments, setPayments] = useState([
      { method: "Cash", amount: "", reference: "" },
    ]),
    [cash, setCash] = useState(""),
    [error, setError] = useState(""),
    [preview, setPreview] = useState(false),
    [busy, setBusy] = useState(false),
    [invoice, setInvoice] = useState(null),
    [showHeld, setShowHeld] = useState(false),
    [heldId, setHeldId] = useState(null);
  const [showSupplier, setShowSupplier] = useState(false),
    [dueDate, setDueDate] = useState("");
  const options = useData("/billing-options");
  const [billing, setBilling] = useState(() => {
    try {
      return (
        JSON.parse(localStorage.getItem("billing-defaults-" + user.id)) || {}
      );
    } catch {
      return {};
    }
  });
  const [newCustomer, setNewCustomer] = useState(null);
  const [editing, setEditing] = useState(null);
  const [step, setStep] = useState(1);
  const changeBilling = (field, value) => {
    const next = { ...billing, [field]: value };
    setBilling(next);
    localStorage.setItem("billing-defaults-" + user.id, JSON.stringify(next));
  };
  const selectedCustomer = parties.data?.find((c) => c.id === Number(party));
  const [draftId, setDraftId] = useState(null);
  const key = useRef(uid());
  const [billInfo, setBillInfo] = useState(null),
    [clock, setClock] = useState(new Date()),
    [mobileSearch, setMobileSearch] = useState(""),
    [discountPercent, setDiscountPercent] = useState(0),
    [roundOff, setRoundOff] = useState(0),
    [returnNumber, setReturnNumber] = useState(""),
    [returnCredit, setReturnCredit] = useState(null);
  const [withGst, setWithGst] = useState(true),
    [billDate, setBillDate] = useState(today()),
    [remarks, setRemarks] = useState(""),
    [drafts, setDrafts] = useState([]);
  const reserve = () => {
    if (kind === "sale")
      api("/bill-reservation", {
        method: "POST",
        body: { idempotency_key: key.current },
      })
        .then((info) => setBillInfo((old) => ({ ...old, ...info })))
        .catch((e) => setError(e.message));
  };
  useEffect(() => {
    const openEdit = () => {
      const editId = kind === "sale" && sessionStorage.getItem("edit-bill");
      if (editId) {
        sessionStorage.removeItem("edit-bill");
        api("/documents/" + editId)
          .then((d) => {
            setStep(1);
            setInvoice(null);
            key.current = uid();
            setEditing(d);
            setParty(d.customer_id);
            setCart(
              d.items.map((i) => ({
                product_id: i.product_id,
                quantity: i.quantity,
                price: Number(i.price),
                discount: Number(i.discount),
                gst_rate: Number(i.gst_rate),
              })),
            );
            setBillDate(d.bill_date?.slice(0, 10) || today());
            setDiscountPercent(d.discount_percent);
            setRoundOff(d.round_off);
            setBilling(d.shop_snapshot?.billing || {});
            setAutomaticPayment(false);
            setPayments(
              d.payments
                .filter((p) => !p.is_refund)
                .map((p) => ({
                  method: p.method,
                  amount: p.amount,
                  reference: p.reference,
                })),
            );
          })
          .catch((e) => setError(e.message));
      }
    };
    openEdit();
    window.addEventListener("edit-bill", openEdit);
    reserve();
    const t = setInterval(() => setClock(new Date()), 1000);
    if (kind === "purchase")
      api("/purchase-drafts")
        .then(setDrafts)
        .catch((e) => setError(e.message));
    return () => {
      clearInterval(t);
      window.removeEventListener("edit-bill", openEdit);
    };
  }, []);
  useEffect(() => {
    if (
      step === 1 &&
      !editing &&
      billInfo?.created_at &&
      new Date(billInfo.created_at).toLocaleDateString("en-CA", {
        timeZone: "Asia/Kolkata",
      }) !== clock.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })
    ) {
      key.current = uid();
      setBillInfo(null);
      reserve();
    }
  }, [clock, billInfo, step, editing]);
  const [automaticPayment, setAutomaticPayment] = useState(kind === "sale");
  const scanInput = useRef(null);
  const list = (products.data || []).filter(
    (p) =>
      p.active &&
      (p.name + " " + (p.category || "") + " " + (p.brand || ""))
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const add = (p) => {
    if (!p.active) {
      setError("This product is inactive.");
      return;
    }
    if (
      kind === "sale" &&
      Number(cart.find((i) => i.product_id === p.id)?.quantity || 0) >=
        p.stock +
          Number(
            editing?.items.find((i) => i.product_id === p.id)?.quantity || 0,
          )
    ) {
      setError("No more stock available for " + p.name);
      return;
    }
    setError("");
    setCart((c) => {
      const found = c.find((i) => i.product_id === p.id);
      if (
        kind === "sale" &&
        (found?.quantity || 0) >=
          p.stock +
            Number(
              editing?.items.find((i) => i.product_id === p.id)?.quantity || 0,
            )
      ) {
        notify("No more stock available");
        return c;
      }
      return found
        ? c.map((i) =>
            i.product_id === p.id
              ? {
                  ...i,
                  quantity: Number(i.quantity) + 1,
                  discount:
                    Number(i.quantity) > 0
                      ? Math.round(
                          ((Number(i.discount) * (Number(i.quantity) + 1)) /
                            Number(i.quantity)) *
                            100,
                        ) / 100
                      : 0,
                }
              : i,
          )
        : [
            ...c,
            {
              product_id: p.id,
              quantity: 1,
              price: Number(
                kind === "sale" ? p.selling_price : p.purchase_price,
              ),
              discount:
                kind === "sale"
                  ? Math.round(
                      Number(p.selling_price) * Number(p.discount_percent || 0),
                    ) / 100
                  : 0,
              gst_rate: Number(p.gst_rate),
            },
          ];
    });
    setSearch("");
    requestAnimationFrame(() => scanInput.current?.focus());
  };
  const lines = cart.map((i) => {
    const p = products.data?.find((p) => p.id === i.product_id);
    const taxable =
      Math.round(Number(i.price) * 100) * Number(i.quantity) -
      Math.round(Number(i.discount) * 100);
    const tax = Math.round(
      (taxable *
        (kind === "purchase"
          ? withGst
            ? Number(i.gst_rate ?? p?.gst_rate ?? 0)
            : 0
          : settings.gst_enabled
            ? Number(p?.gst_rate || 0)
            : 0)) /
        100,
    );
    return {
      ...i,
      p,
      taxable: taxable / 100,
      tax: tax / 100,
      total: (taxable + tax) / 100,
    };
  });
  const subtotal = lines.reduce((s, i) => s + i.taxable, 0),
    tax = lines.reduce((s, i) => s + i.tax, 0),
    gross = Math.round((subtotal + tax) * 100) / 100,
    billDiscount = Math.round(gross * Number(discountPercent)) / 100,
    grandTotal =
      Math.round((gross - billDiscount + Number(roundOff)) * 100) / 100,
    creditUsed = Math.min(
      Number(returnCredit?.remaining || 0),
      Math.max(0, grandTotal),
    ),
    total = Math.round((grandTotal - creditUsed) * 100) / 100;
  const billPayments = resolvePayments(payments, total, automaticPayment);
  const changePayments = (next) => {
    setAutomaticPayment(false);
    setPayments(next);
  };
  const fillFullPayment = () => {
    setAutomaticPayment(true);
    setPayments([
      {
        method: billPayments[0]?.method || "Cash",
        amount: total,
        reference: billPayments[0]?.reference || "",
      },
    ]);
    setError("");
  };
  const changeMethod = (index, method) =>
    setPayments(
      billPayments.map((p, i) => (i === index ? { ...p, method } : p)),
    );
  const changeReference = (index, reference) =>
    setPayments(
      billPayments.map((p, i) => (i === index ? { ...p, reference } : p)),
    );
  const paid = billPayments.reduce((s, p) => s + Number(p.amount || 0), 0);
  const cashAmount = billPayments
    .filter((p) => p.method === "Cash")
    .reduce((s, p) => s + Number(p.amount || 0), 0);
  const update = (id, k, v) =>
    setCart(
      cart.map((i) =>
        i.product_id === id
          ? {
              ...i,
              [k]: v,
              ...((k === "quantity" || k === "price") && Number(i[k]) > 0
                ? {
                    discount:
                      Math.round(
                        ((Number(i.discount) * Number(v)) / Number(i[k])) * 100,
                      ) / 100,
                  }
                : {}),
            }
          : i,
      ),
    );
  const reset = () => {
    setEditing(null);
    setStep(1);
    setCart([]);
    setPayments([{ method: "Cash", amount: "", reference: "" }]);
    setAutomaticPayment(kind === "sale");
    setCash("");
    setParty("");
    setReference("");
    setRemarks("");
    setBillDate(today());
    setWithGst(true);
    setHeldId(null);
    setDraftId(null);
    setDueDate("");
    key.current = uid();
    setDiscountPercent(0);
    setRoundOff(0);
    setReturnNumber("");
    setReturnCredit(null);
    setMobileSearch("");
    setBillInfo(null);
    reserve();
  };
  const complete = async () => {
    setBusy(true);
    setError("");
    try {
      const d = await api("/documents", {
        method: "POST",
        body: {
          kind,
          edit_id: editing?.id,
          billing: kind === "sale" ? billing : undefined,
          discount_percent: Number(discountPercent),
          round_off: Number(roundOff),
          return_bill_number: returnCredit?.number || "",
          with_gst: withGst,
          bill_date: billDate,
          due_date: dueDate || null,
          remarks,
          customer_id: kind === "sale" && party ? Number(party) : null,
          supplier_id: kind === "purchase" && party ? Number(party) : null,
          reference,
          items: cart,
          payments: billPayments.filter((p) => Number(p.amount) > 0),
          idempotency_key: key.current,
        },
      });
      if (heldId) {
        try {
          await api("/held/" + heldId, { method: "DELETE" });
        } catch {
          notify("Sale completed. Remove the old held bill manually.");
        }
      }
      if (draftId) {
        await api("/purchase-drafts/" + draftId, { method: "DELETE" }).catch(
          () => notify("Purchase saved; old draft could not be removed."),
        );
        setDrafts(await api("/purchase-drafts"));
      }
      reset();
      products.load();
      held.load();
      setPreview(false);
      notify(
        kind === "sale"
          ? "Sale completed. Stock updated."
          : "Purchase received. Stock updated.",
      );
      if (onComplete) onComplete(d.id);
      else {
        setInvoice(d.id);
        setStep(2);
        setBillInfo((info) => ({ ...info, completedId: d.id }));
      }
    } catch (e) {
      setError(e.message);
      setPreview(false);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {!embedded && (
        <PageTitle
          title="Let’s make a sale."
          description="Retail counter billing · Scan one piece, collect payment, and print a receipt."
        >
          <Button
            variant="secondary"
            icon={Pause}
            onClick={() => setShowHeld(true)}
          >
            Held bills ({held.data?.length || 0})
          </Button>
          {kind === "sale" && can(user, "sales") && (
            <Button
              variant="secondary"
              icon={Receipt}
              onClick={() => go("sales")}
            >
              Sales & invoices
            </Button>
          )}
        </PageTitle>
      )}
      <ErrorBox
        error={error || products.error || parties.error || options.error}
      />
      {kind === "sale" && (
        <ol className="pos-steps" aria-label="Billing steps">
          <li aria-current={step === 1 ? "step" : undefined}>
            <span className="step-number">{step === 2 ? "\u2713" : "1"}</span>
            <div>
              <strong>Add products</strong>
              <small>Customer and bill details</small>
            </div>
          </li>
          <li aria-current={step === 2 ? "step" : undefined}>
            <span className="step-number">2</span>
            <div>
              <strong>Generated bill</strong>
              <small>Review and download</small>
            </div>
          </li>
        </ol>
      )}
      {step === 2 && (
        <section className="bill-success-banner">
          <div className="bill-success-icon" aria-hidden="true">
            {"\u2713"}
          </div>
          <div>
            <h2>Bill generated successfully</h2>
            <p>Your bill is saved. Download a copy or start your next sale.</p>
          </div>
          <Button
            variant="secondary"
            onClick={() => {
              setStep(1);
              setInvoice(null);
            }}
          >
            New bill
          </Button>
          {!invoice && (
            <Button onClick={() => setInvoice(billInfo?.completedId)}>
              View bill
            </Button>
          )}
        </section>
      )}
      <div hidden={step !== 1}>
        <div className="pos-info-cards">
          <section className="panel pos-info-card">
            <header>
              <h2>Bill details</h2>
              <p>Your counter and billing information</p>
            </header>
            <div className="bill-fields">
              <div className="bill-number">
                <small>Bill No.</small>
                <strong>
                  {editing?.number || billInfo?.number || "Assigned on save"}
                </strong>
              </div>
              <Field
                label="Bill date"
                type="date"
                value={billDate}
                onChange={(e) => setBillDate(e.target.value)}
              />
              {kind === "sale" &&
                [
                  ["bill_type", "Bill Type", "bill_types"],
                  ["counter", "Counter No.", "counters"],
                  ["cashier", "Cashier Name", "cashiers"],
                ].map(([key, label, list]) => (
                  <Field
                    key={key}
                    label={label}
                    value={billing[key] || ""}
                    options={[
                      { value: "", label: "Select " + label },
                      ...(options.data?.[list] || []).map((value) => ({
                        value,
                        label: value,
                      })),
                    ]}
                    onChange={(e) => changeBilling(key, e.target.value)}
                  />
                ))}
            </div>
            {kind === "sale" && (
              <p className="muted">
                Selections are remembered until you change them. Manage choices
                in Admin / Billing setup.
              </p>
            )}
          </section>
          {kind === "sale" && (
            <section className="panel pos-info-card">
              <header>
                <h2>Customer</h2>
                <p>Find an existing customer or create a new one</p>
              </header>
              <CustomerSearch
                customers={parties.data || []}
                value={mobileSearch}
                onChange={(value) => {
                  setMobileSearch(value);
                  setParty("");
                }}
                onSelect={(c) => {
                  setError("");
                  setParty(c.id);
                  setMobileSearch(c.name + " - " + c.mobile);
                }}
              />
              <div className="row-actions customer-actions">
                {selectedCustomer && (
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setParty("");
                      setMobileSearch("");
                    }}
                  >
                    Deselect customer
                  </Button>
                )}
                {can(user, "customers") && (
                  <Button
                    onClick={() =>
                      setNewCustomer({
                        name: "",
                        mobile: "",
                        email: "",
                        address: "",
                      })
                    }
                  >
                    Create customer
                  </Button>
                )}
              </div>
              {selectedCustomer ? (
                <div className="customer-details">
                  <div>
                    <small>Name</small>
                    {selectedCustomer.name}
                  </div>
                  <div>
                    <small>Mobile</small>
                    {selectedCustomer.mobile}
                  </div>
                  <div>
                    <small>Address</small>
                    {selectedCustomer.address}
                  </div>
                  <div>
                    <small>Total purchased</small>
                    {fmt(selectedCustomer.total_purchase)}
                  </div>
                </div>
              ) : (
                <p>Create or select a customer before generating a bill.</p>
              )}
            </section>
          )}
        </div>
        <div className={"pos-layout " + (kind === "sale" ? "scan-only" : "")}>
          {kind === "sale" ? (
            <ScannedItemsPanel
              products={products}
              scanInput={scanInput}
              add={add}
              setError={setError}
              cart={cart}
              lines={lines}
              setCart={setCart}
              update={update}
              user={user}
            />
          ) : (
            <ProductCatalog
              scanInput={scanInput}
              products={products}
              search={search}
              setSearch={setSearch}
              add={add}
              setError={setError}
              list={list}
              kind={kind}
            />
          )}
          <section
            className={
              kind === "sale" ? "pos-billing-footer" : "panel checkout"
            }
          >
            {kind === "purchase" && (
              <div className="panel-heading">
                <div>
                  <h2>Purchase entry</h2>
                  <p>
                    {cart.length} items in your{" "}
                    {kind === "sale" ? "basket" : "delivery"}
                  </p>
                </div>
                <ShoppingBag size={20} />
              </div>
            )}
            <div className="checkout-body">
              {kind === "purchase" && (
                <>
                  <Field
                    label="Bill Type"
                    options={[
                      { value: "yes", label: "With GST" },
                      { value: "no", label: "Without GST" },
                    ]}
                    value={withGst ? "yes" : "no"}
                    onChange={(e) => setWithGst(e.target.value === "yes")}
                  />
                  <Field
                    label="Bill Date"
                    type="date"
                    value={billDate}
                    onChange={(e) => setBillDate(e.target.value)}
                  />
                  <Field
                    label="Remarks"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />
                  {drafts.length > 0 && (
                    <Field
                      label="Saved drafts"
                      value=""
                      options={[
                        { value: "", label: "Select draft" },
                        ...drafts.map((d) => ({
                          value: d.id,
                          label: d.data.reference || "Draft " + d.id,
                        })),
                      ]}
                      onChange={(e) => {
                        const d = drafts.find(
                          (d) => d.id === Number(e.target.value),
                        )?.data;
                        if (d) {
                          setDraftId(Number(e.target.value));
                          key.current = d.idempotency_key || uid();
                          setDueDate(d.due_date || "");
                          setPayments(d.payments || []);
                          setDiscountPercent(d.discount_percent || 0);
                          setRoundOff(d.round_off || 0);
                          setCart(d.items);
                          setParty(d.supplier_id);
                          setReference(d.reference);
                          setBillDate(d.bill_date);
                          setWithGst(d.with_gst);
                          setRemarks(d.remarks || "");
                        }
                      }}
                    />
                  )}
                </>
              )}
              {kind === "purchase" && (
                <Field
                  label="Supplier"
                  value={party}
                  options={[
                    { value: "", label: "Select supplier" },
                    ...(parties.data || [])
                      .filter((p) => p.active)
                      .map((p) => ({ value: p.id, label: p.name })),
                  ]}
                  onChange={(e) => setParty(e.target.value)}
                />
              )}
              {kind === "purchase" && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => setShowSupplier(true)}
                  >
                    Add Supplier
                  </Button>
                  <Field
                    label="Due Date"
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                  />
                </>
              )}
              {kind === "purchase" && (
                <Field
                  label="Bill No."
                  required
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                />
              )}
              {kind === "purchase" && (
                <CartItems
                  cart={cart}
                  lines={lines}
                  setCart={setCart}
                  update={update}
                  kind={kind}
                  withGst={withGst}
                  user={user}
                />
              )}
              <details
                className="billing-adjustments"
                open={kind === "purchase" ? true : undefined}
              >
                <summary>Discount, rounding and return credit</summary>
                <div className="adjustment-fields">
                  <Field
                    label="Discount Percentage (after GST)"
                    type="number"
                    min="0"
                    max="100"
                    disabled={!can(user, "discounts")}
                    value={discountPercent}
                    onChange={(e) => setDiscountPercent(e.target.value)}
                  />
                  <Field
                    label="Round Off adjustment"
                    type="number"
                    step="0.01"
                    min="-1000"
                    max="1000"
                    disabled={!can(user, "discounts")}
                    value={roundOff}
                    onChange={(e) => setRoundOff(e.target.value)}
                  />
                  {kind === "sale" && (
                    <>
                      <Field
                        label="Return Bill Number"
                        placeholder="-"
                        value={returnNumber}
                        onChange={(e) => {
                          setReturnNumber(e.target.value);
                          setReturnCredit(null);
                        }}
                      />
                      <Button
                        variant="secondary"
                        onClick={async () => {
                          try {
                            const credit = await api(
                              "/return-credit?number=" +
                                encodeURIComponent(returnNumber.trim()),
                            );
                            setReturnCredit(credit);
                            if (credit.customer_id)
                              setParty(credit.customer_id);
                          } catch (e) {
                            setError(e.message);
                          }
                        }}
                      >
                        Fetch return credit
                      </Button>
                    </>
                  )}
                </div>
              </details>
              <p>
                Discount: {fmt(billDiscount)} | Round Off: {fmt(roundOff)}
              </p>
              {returnCredit && (
                <p>
                  Grand Total: {fmt(grandTotal)} | Return Bill Adjustment: -
                  {fmt(creditUsed)} | Available Credit:{" "}
                  {fmt(returnCredit.remaining)}
                </p>
              )}
              <BillTotals
                subtotal={subtotal}
                settings={settings}
                hideTax={kind === "purchase" && !withGst}
                tax={tax}
                total={total}
              />
              <details
                className="billing-payment"
                open={kind === "purchase" ? true : undefined}
              >
                <summary>Payment details</summary>
                {editing ? (
                  <p>
                    Existing payments are retained. Record any additional
                    payment from the saved bill.
                  </p>
                ) : (
                  <PaymentPanel
                    payments={billPayments}
                    setPayments={changePayments}
                    onFullPayment={fillFullPayment}
                    onMethodChange={changeMethod}
                    onReferenceChange={changeReference}
                    automaticPayment={automaticPayment}
                    total={total}
                    paid={paid}
                    cashAmount={cashAmount}
                    cash={cash}
                    setCash={setCash}
                  />
                )}{" "}
              </details>
              <div className="checkout-actions">
                {kind === "sale" && (
                  <Button
                    variant="secondary"
                    icon={Pause}
                    disabled={!cart.length}
                    onClick={async () => {
                      try {
                        const label = window.prompt(
                          "Customer Name (required)",
                          parties.data?.find((p) => p.id === Number(party))
                            ?.name || "",
                        );
                        if (!label?.trim()) return;
                        await api("/held", {
                          method: "POST",
                          body: {
                            label,
                            data: {
                              idempotency_key: key.current,
                              items: cart,
                              payments: billPayments,
                              automaticPayment,
                              cash,
                              reference,
                              discount_percent: Number(discountPercent),
                              round_off: Number(roundOff),
                              total,
                              return_bill_number: returnCredit?.number || "",

                              customer_id: party ? Number(party) : null,
                            },
                          },
                        });
                        reset();
                        held.load();
                        notify("Bill held. Stock is unchanged.");
                      } catch (e) {
                        setError(e.message);
                      }
                    }}
                  >
                    Hold
                  </Button>
                )}
                {kind === "purchase" && (
                  <>
                    <Button variant="secondary" onClick={reset}>
                      Clear All
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={!cart.length}
                      onClick={async () => {
                        try {
                          await api("/purchase-drafts", {
                            method: "POST",
                            body: {
                              items: cart,
                              idempotency_key: key.current,
                              due_date: dueDate,
                              payments: billPayments.filter(
                                (p) => Number(p.amount) > 0,
                              ),
                              discount_percent: Number(discountPercent),
                              round_off: Number(roundOff),
                              supplier_id: party,
                              reference,
                              bill_date: billDate,
                              with_gst: withGst,
                              remarks,
                            },
                          });
                          setDrafts(await api("/purchase-drafts"));
                          notify("Draft saved; stock unchanged");
                        } catch (e) {
                          setError(e.message);
                        }
                      }}
                    >
                      Save as Draft
                    </Button>
                  </>
                )}
                <Button
                  disabled={
                    !cart.length || busy || (kind === "sale" && !billInfo)
                  }
                  icon={ArrowUpRight}
                  onClick={() => {
                    setError("");
                    if (
                      kind === "sale" &&
                      (!party ||
                        !billDate ||
                        !billing.bill_type ||
                        !billing.counter ||
                        !billing.cashier)
                    ) {
                      setError(
                        "Select a customer, bill date, bill type, counter and cashier before billing",
                      );
                      return;
                    }
                    if (
                      kind === "purchase" &&
                      (!reference.trim() || !party || !billDate)
                    ) {
                      setError("Supplier, Bill No. and Bill Date are required");
                      return;
                    }
                    if (
                      !Number.isFinite(total) ||
                      total < 0 ||
                      Number(discountPercent) < 0 ||
                      Number(discountPercent) > 100
                    ) {
                      setError("Check discount and round off");
                      return;
                    }
                    if (
                      lines.some(
                        (i) =>
                          i.quantity < 1 ||
                          !Number.isInteger(Number(i.quantity)) ||
                          i.taxable < 0,
                      )
                    ) {
                      setError("Check quantities and discounts");
                      return;
                    }
                    if (paid > total + 0.001) {
                      setError(
                        "Payment exceeds total. Record only the amount after cash change.",
                      );
                      return;
                    }
                    const paymentError = customerPaymentError({
                      kind,
                      customerId: party,
                      total,
                      paid,
                    });
                    if (paymentError) {
                      setError(paymentError);
                      return;
                    }
                    if (cash && Number(cash) < cashAmount) {
                      setError("Cash tendered is less than the cash payment");
                      return;
                    }
                    if (kind === "sale") complete();
                    else setPreview(true);
                  }}
                >
                  {kind === "sale"
                    ? editing
                      ? "Save edited bill"
                      : "Bill the product"
                    : "Save Supplier Bill"}
                </Button>
              </div>
            </div>
          </section>
        </div>
      </div>
      {preview && (
        <BillReviewDialog
          kind={kind}
          billInfo={billInfo}
          billDate={new Date(billInfo?.created_at || clock)}
          subtotal={subtotal}
          tax={tax}
          discount={billDiscount}
          roundOff={roundOff}
          credit={creditUsed}
          cancel={() => {
            reset();
            setPreview(false);
          }}
          busy={busy}
          setPreview={setPreview}
          lines={lines}
          total={total}
          paid={paid}
          complete={complete}
          settings={settings}
          previewInvoice={{
            kind,
            number: billInfo?.number || "Preview",
            created_at: billInfo?.created_at || clock.toISOString(),
            status: "preview",
            party:
              parties.data?.find((p) => p.id === Number(party))?.name ||
              "Walk-in customer",
            mobile:
              parties.data?.find((p) => p.id === Number(party))?.mobile || "",
            items: lines.map((i) => ({
              ...i,
              id: i.product_id,
              product_name: i.p?.name,
              product_code: i.p?.code,
              size: i.p?.size,
              hsn: i.p?.hsn,
              gst_rate: i.p?.gst_rate,
              discount: i.discount,
            })),
            payments: billPayments,
            returns: [],
            subtotal,
            tax,
            total: grandTotal,
            bill_discount: billDiscount,
            discount_percent: discountPercent,
            round_off: roundOff,
            return_credit: creditUsed,
            tax_mode: settings.tax_mode,
            with_gst: withGst,
          }}
        >
          <Field
            label="Final Discount Percentage"
            type="number"
            min="0"
            max="100"
            disabled={!can(user, "discounts")}
            value={discountPercent}
            onChange={(e) => setDiscountPercent(e.target.value)}
          />
          <Field
            label="Final Round Off"
            type="number"
            step="0.01"
            disabled={!can(user, "discounts")}
            value={roundOff}
            onChange={(e) => setRoundOff(e.target.value)}
          />
          <Field
            label="Payment Type"
            value={billPayments[0]?.method || "Cash"}
            options={["Cash", "UPI", "Card", "Demo gateway"]}
            onChange={(e) => changeMethod(0, e.target.value)}
          />
        </BillReviewDialog>
      )}
      {showHeld && (
        <HeldBillsDialog
          setShowHeld={setShowHeld}
          held={held}
          cart={cart}
          setCart={setCart}
          setParty={setParty}
          setHeldId={setHeldId}
          setPayments={(next) => {
            setPayments(next);
            setAutomaticPayment(kind === "sale");
          }}
          restore={(data) => {
            setPayments(
              data.payments || [{ method: "Cash", amount: "", reference: "" }],
            );
            setAutomaticPayment(data.automaticPayment !== false);
            setCash(data.cash || "");
            setReference(data.reference || "");
            setDiscountPercent(data.discount_percent || 0);
            setRoundOff(data.round_off || 0);
            setReturnNumber(data.return_bill_number || "");
            setReturnCredit(null);
            if (data.return_bill_number)
              api(
                "/return-credit?number=" +
                  encodeURIComponent(data.return_bill_number),
              )
                .then(setReturnCredit)
                .catch((e) => setError(e.message));
            reserve();
          }}
          submissionKey={key}
        />
      )}
      {newCustomer && (
        <Modal title="Create customer" onClose={() => setNewCustomer(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError("");
              try {
                const c = await api("/customers", {
                  method: "POST",
                  body: newCustomer,
                });
                await parties.load();
                setParty(c.id);
                setMobileSearch("");
                setNewCustomer(null);
                notify("Customer created");
              } catch (e) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            }}
          >
            {[
              ["name", "Customer name"],
              ["mobile", "Mobile number"],
              ["email", "Email"],
              ["address", "Address"],
            ].map(([key, label]) => (
              <Field
                key={key}
                label={label}
                required={key !== "email"}
                type={key === "email" ? "email" : "text"}
                value={newCustomer[key]}
                onChange={(e) =>
                  setNewCustomer({ ...newCustomer, [key]: e.target.value })
                }
              />
            ))}
            <ErrorBox error={error} />
            <Button disabled={busy}>Save customer</Button>
          </form>
        </Modal>
      )}
      {showSupplier && (
        <QuickSupplierDialog
          withGst={withGst}
          onClose={() => setShowSupplier(false)}
          onSaved={(s) => {
            parties.load();
            setParty(s.id);
            setShowSupplier(false);
            notify("Supplier added");
          }}
        />
      )}
      {invoice && (
        <Invoice
          id={invoice}
          inline={step === 2}
          onClose={() => setInvoice(null)}
        />
      )}
    </>
  );
}
