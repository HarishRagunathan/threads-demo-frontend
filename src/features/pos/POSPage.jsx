import { PaymentPanel } from "./components/PaymentPanel.jsx";
import { BillReviewDialog } from "./components/BillReviewDialog.jsx";
import { HeldBillsDialog } from "./components/HeldBillsDialog.jsx";
import { BillTotals } from "./components/BillTotals.jsx";
import { CartItems } from "./components/CartItems.jsx";
import { ProductCatalog } from "./components/ProductCatalog.jsx";
import { ScannedItemsPanel } from "./components/ScannedItemsPanel.jsx";
import { resolvePayments, walkInPaymentError } from "./paymentState.js";
import { useApp } from "../../context/AppContext.jsx";
import { useData } from "../../hooks/useData.js";
import React, { useState, useRef, useEffect } from "react";
import { can } from "../../lib/permissions.js";
import { fmt, today, uid } from "../../lib/format.js";
import { api } from "../../lib/api.js";
import { PageTitle } from "../../components/ui/PageTitle.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Pause, ShoppingBag, ArrowUpRight } from "lucide-react";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
import { Field } from "../../components/ui/Field.jsx";
import { Invoice } from "../invoices/InvoiceDialog.jsx";

export function POS({ kind = "sale", embedded = false, onComplete }) {
  const { settings, notify, user } = useApp(),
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
  const key = useRef(uid());
  const [billInfo,setBillInfo]=useState(null),[clock,setClock]=useState(new Date()),[mobileSearch,setMobileSearch]=useState(''),[discountPercent,setDiscountPercent]=useState(0),[roundOff,setRoundOff]=useState(0),[returnNumber,setReturnNumber]=useState(''),[returnCredit,setReturnCredit]=useState(null);
  const [withGst,setWithGst]=useState(true),[billDate,setBillDate]=useState(today()),[remarks,setRemarks]=useState(''),[drafts,setDrafts]=useState([]);
  const reserve=()=>{if(kind==='sale') api('/bill-reservation',{method:'POST',body:{idempotency_key:key.current}}).then(setBillInfo).catch(e=>setError(e.message));};
  useEffect(()=>{reserve();const t=setInterval(()=>setClock(new Date()),1000);if(kind==='purchase') api('/purchase-drafts').then(setDrafts).catch(e=>setError(e.message));return()=>clearInterval(t);},[]);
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
      Number(cart.find((i) => i.product_id === p.id)?.quantity || 0) >= p.stock
    ) {
      setError("No more stock available for " + p.name);
      return;
    }
    setError("");
    setCart((c) => {
      const found = c.find((i) => i.product_id === p.id);
      if (kind === "sale" && (found?.quantity || 0) >= p.stock) {
        notify("No more stock available");
        return c;
      }
      return found
        ? c.map((i) =>
            i.product_id === p.id
              ? { ...i, quantity: Number(i.quantity) + 1 }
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
              discount: kind === "sale" ? Math.round(Number(p.selling_price)*Number(p.discount_percent||0)*100)/100 : 0,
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
      (taxable * (kind === "purchase" ? (withGst ? Number(i.gst_rate ?? p?.gst_rate ?? 0) : 0) : (settings.gst_enabled ? Number(p?.gst_rate || 0) : 0))) / 100,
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
    billDiscount = Math.round(gross*Number(discountPercent))/100,
    grandTotal = Math.round((gross-billDiscount+Number(roundOff))*100)/100,
    creditUsed = Math.min(Number(returnCredit?.remaining||0),Math.max(0,grandTotal)),
    total = Math.round((grandTotal-creditUsed)*100)/100;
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
    setCart(cart.map((i) => (i.product_id === id ? { ...i, [k]: v } : i)));
  const reset = () => {
    setCart([]);
    setPayments([{ method: "Cash", amount: "", reference: "" }]);
    setAutomaticPayment(kind === "sale");
    setCash("");
    setParty("");
    setReference("");
    setHeldId(null);
    key.current = uid();
    setDiscountPercent(0);setRoundOff(0);setReturnNumber('');setReturnCredit(null);setMobileSearch('');setBillInfo(null);reserve();
  };
  const complete = async () => {
    setBusy(true);
    setError("");
    try {
      const d = await api("/documents", {
        method: "POST",
        body: {
          kind,
          discount_percent:Number(discountPercent), round_off:Number(roundOff), return_bill_number:returnCredit?.number||'',with_gst:withGst,bill_date:billDate,remarks,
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
      else setInvoice(d.id);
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
        </PageTitle>
      )}
      <ErrorBox error={error || products.error || parties.error} />
      <section className="panel detail-grid" style={{padding:16}}><div><small>Bill Number</small><strong>{kind==='sale' ? billInfo?.number||'Reserving?' : 'Assigned on save'}</strong></div><div><small>Exact Date</small>{clock.toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})}</div><div><small>Exact Time</small>{clock.toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})}</div></section>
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
        <section className="panel checkout">
          <div className="panel-heading">
            <div>
              <h2>{kind === "sale" ? "Current bill" : "Purchase entry"}</h2>
              <p>
                {cart.length} items in your{" "}
                {kind === "sale" ? "basket" : "delivery"}
              </p>
            </div>
            <ShoppingBag size={20} />
          </div>
          <div className="checkout-body">
            {kind==='sale'&&<Field label="Customer mobile number" value={mobileSearch} onChange={e=>{setMobileSearch(e.target.value);const match=parties.data?.find(c=>c.mobile.replace(/\D/g,'').endsWith(e.target.value.replace(/\D/g,''))&&e.target.value.replace(/\D/g,'').length>=10);setParty(match?.id||'');}}/>}
            {kind==='purchase'&&<><Field label="Bill Type" options={[{value:'yes',label:'With GST'},{value:'no',label:'Without GST'}]} value={withGst?'yes':'no'} onChange={e=>setWithGst(e.target.value==='yes')}/><Field label="Bill Date" type="date" value={billDate} onChange={e=>setBillDate(e.target.value)}/><Field label="Remarks" value={remarks} onChange={e=>setRemarks(e.target.value)}/>{drafts.length>0&&<Field label="Saved drafts" value="" options={[{value:'',label:'Select draft'},...drafts.map(d=>({value:d.id,label:d.data.reference||'Draft '+d.id}))]} onChange={e=>{const d=drafts.find(d=>d.id===Number(e.target.value))?.data;if(d){setCart(d.items);setParty(d.supplier_id);setReference(d.reference);setBillDate(d.bill_date);setWithGst(d.with_gst);setRemarks(d.remarks||'');}}}/>}</>}

            <Field
              label={
                kind === "sale"
                  ? "Customer (optional for full payment)"
                  : "Supplier"
              }
              options={[
                {
                  value: "",
                  label:
                    kind === "sale" ? "Walk-in customer" : "Select supplier",
                },
                ...(parties.data || [])
                  .filter((p) => p.active)
                  .map((p) => ({ value: p.id, label: p.name })),
              ]}
              value={party}
              onChange={(e) => setParty(e.target.value)}
            />
            {kind === "purchase" && (
              <Field
                label="Supplier invoice reference"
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
                user={user}
              />
            )}
            <Field label="Discount Percentage (after GST)" type="number" min="0" max="100" disabled={!can(user,'discounts')} value={discountPercent} onChange={e=>setDiscountPercent(e.target.value)}/>
            <Field label="Round Off adjustment" type="number" step="0.01" min="-1000" max="1000" disabled={!can(user,'discounts')} value={roundOff} onChange={e=>setRoundOff(e.target.value)}/>
            {kind==='sale'&&<><Field label="Return Bill Number" placeholder="-" value={returnNumber} onChange={e=>{setReturnNumber(e.target.value);setReturnCredit(null);}}/><Button variant="secondary" onClick={async()=>{try{const credit=await api('/return-credit?number='+encodeURIComponent(returnNumber.trim()));setReturnCredit(credit);if(credit.customer_id)setParty(credit.customer_id);}catch(e){setError(e.message);}}}>Fetch return credit</Button></>}
            <p>Discount: {fmt(billDiscount)} ? Round Off: {fmt(roundOff)}</p>
            {returnCredit&&<p>Grand Total: {fmt(grandTotal)} ? Return Bill Adjustment: ?{fmt(creditUsed)} ? Available Credit: {fmt(returnCredit.remaining)}</p>}
            <BillTotals
              subtotal={subtotal}
              settings={settings}
              tax={tax}
              total={total}
            />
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
            />{" "}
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
                        parties.data?.find(p=>p.id===Number(party))?.name||"",
                      );
                      if (!label?.trim()) return;
                      await api("/held", {
                        method: "POST",
                        body: {
                          label,
                          data: {
                            items: cart, payments:billPayments,automaticPayment,cash,reference,discount_percent:Number(discountPercent),round_off:Number(roundOff),total,return_bill_number:returnCredit?.number||'',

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
              {kind==='purchase'&&<><Button variant="secondary" onClick={reset}>Clear All</Button><Button variant="secondary" disabled={!cart.length} onClick={async()=>{try{await api('/purchase-drafts',{method:'POST',body:{items:cart,supplier_id:party,reference,bill_date:billDate,with_gst:withGst,remarks}});setDrafts(await api('/purchase-drafts'));notify('Draft saved; stock unchanged');}catch(e){setError(e.message);}}}>Save as Draft</Button></>}
              <Button
                disabled={!cart.length || busy || (kind==='sale'&&!billInfo)}
                icon={ArrowUpRight}
                onClick={() => {
                  setError("");
                  if (!Number.isFinite(total)||total<0||Number(discountPercent)<0||Number(discountPercent)>100) {setError("Check discount and round off");return;}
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
                  const paymentError = walkInPaymentError({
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
                  setPreview(true);
                }}
              >
                {kind === "sale" ? "Print & Confirm Bill" : "Save Supplier Bill"}
              </Button>
            </div>
          </div>
        </section>
      </div>
      {preview && (
        <BillReviewDialog
          kind={kind}
          billInfo={billInfo} billDate={clock} subtotal={subtotal} tax={tax} discount={billDiscount} roundOff={roundOff} credit={creditUsed} cancel={()=>{reset();setPreview(false);}}
          busy={busy}
          setPreview={setPreview}
          lines={lines}
          total={total}
          paid={paid}
          complete={complete}
        />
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
          restore={data=>{setPayments(data.payments||[{method:'Cash',amount:'',reference:''}]);setAutomaticPayment(data.automaticPayment!==false);setCash(data.cash||'');setReference(data.reference||'');setDiscountPercent(data.discount_percent||0);setRoundOff(data.round_off||0);setReturnNumber(data.return_bill_number||'');setReturnCredit(null);if(data.return_bill_number)api('/return-credit?number='+encodeURIComponent(data.return_bill_number)).then(setReturnCredit).catch(e=>setError(e.message));reserve();}}
          submissionKey={key}
        />
      )}
      {invoice && <Invoice id={invoice} initialAction="print" onClose={() => setInvoice(null)} />}
    </>
  );
}
