import React, { useState, useRef } from "react";
import { useApp } from "../../context/AppContext.jsx";
import { api } from "../../lib/api.js";
import { qrData } from "../../lib/qr.js";
import { fmt, date } from "../../lib/format.js";
import { printElement } from "../../lib/printing.js";
import { PageTitle } from "../../components/ui/PageTitle.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { Field } from "../../components/ui/Field.jsx";
import { Table } from "../../components/ui/Table.jsx";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
export function RateStickersPage() {
  const { settings } = useApp();
  const [number, setNumber] = useState(""),
    [bill, setBill] = useState(null),
    [products, setProducts] = useState([]),
    [selected, setSelected] = useState({}),
    [size, setSize] = useState("50x30"),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  const preview = useRef();
  const rows = (bill?.items || []).map((i) => ({
    ...i,
    product: products.find((p) => p.id === i.product_id),
  }));
  const chosen = rows.filter((i) => selected[i.id]?.checked),
    count = chosen.reduce((s, i) => s + Number(selected[i.id].qty), 0);
  const [width, height] = size.split("x").map(Number);
  const valid = () => {
    if (
      !count ||
      count > 1000 ||
      chosen.some(
        (i) =>
          !Number.isInteger(Number(selected[i.id].qty)) ||
          Number(selected[i.id].qty) < 1,
      )
    ) {
      setError("Choose 1–1,000 stickers with whole print quantities");
      return false;
    }
    setError("");
    return true;
  };
  const change = (id, k, v) => {
    setSelected({ ...selected, [id]: { ...selected[id], [k]: v } });
    setReady(false);
  };
  const download = async () => {
    if (!valid()) return;
    try {
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ unit: "mm", format: "a4" });
      let n = 0;
      const cols = Math.floor(190 / width),
        perPage = cols * Math.floor(277 / height);
      for (const i of chosen)
        for (let q = 0; q < Number(selected[i.id].qty); q++) {
          if (n && n % perPage === 0) pdf.addPage();
          const local = n % perPage,
            x = 10 + (local % cols) * width,
            y = 10 + Math.floor(local / cols) * height;
          pdf.setFontSize(8);
          pdf.text(
            String(settings.shop_name || "Shop").slice(0, 32),
            x + 2,
            y + 4,
          );
          pdf.setFontSize(7);
          pdf.text(i.product_code, x + 2, y + 8);
          pdf.text(
            pdf.splitTextToSize(i.product_name, width - 4).slice(0, 1),
            x + 2,
            y + 12,
          );
          pdf.setFontSize(9);
          pdf.text(
            "INR " + Number(i.product?.selling_price || 0).toFixed(2),
            x + 2,
            y + 17,
          );
          pdf.text(selected[i.id].letter || "", x + 2, y + 22);
          pdf.addImage(
            qrData(i.product?.barcode || i.product_code),
            "PNG",
            x + width - 18,
            y + height - 18,
            16,
            16,
          );
          n++;
        }
      pdf.save("rate-stickers-" + bill.number + ".pdf");
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <>
      <PageTitle
        title="Rate Sticker"
        description="Generate and print price stickers from a Purchase Bill."
      />
      <ErrorBox error={error} />
      <section className="panel" style={{ padding: 20 }}>
        <div className="toolbar">
          <Field
            label="Purchase Bill No."
            required
            value={number}
            onChange={(e) => setNumber(e.target.value)}
          />
          <Button
            onClick={async () => {
              try {
                setError("");
                const docs = await api("/documents?kind=purchase");
                const d = docs.find(
                  (d) =>
                    d.number.toLowerCase() === number.trim().toLowerCase() ||
                    d.reference.toLowerCase() === number.trim().toLowerCase(),
                );
                if (!d) throw Error("Purchase bill not found");
                const [b, p] = await Promise.all([
                  api("/documents/" + d.id),
                  api("/products"),
                ]);
                setBill(b);
                setProducts(p);
                setSelected(
                  Object.fromEntries(
                    b.items.map((i) => [
                      i.id,
                      { checked: false, qty: i.quantity, letter: "" },
                    ]),
                  ),
                );
                setReady(false);
              } catch (e) {
                setError(e.message);
              }
            }}
          >
            Fetch Bill
          </Button>
        </div>
        {bill && (
          <>
            <div className="detail-grid">
              {[
                ["Purchase Bill No.", bill.number],
                ["Supplier", bill.party],
                ["Bill Date", date(bill.bill_date || bill.created_at)],
                ["Total Items", rows.length],
                ["Total Qty.", rows.reduce((s, i) => s + i.quantity, 0)],
                ["Bill Amount", fmt(bill.total)],
              ].map(([k, v]) => (
                <div key={k}>
                  <small>{k}</small>
                  {v}
                </div>
              ))}
            </div>
            <h2>Products in This Bill</h2>
            <label>
              <input
                type="checkbox"
                checked={rows.length > 0 && chosen.length === rows.length}
                onChange={(e) => {
                  setSelected(
                    Object.fromEntries(
                      rows.map((i) => [
                        i.id,
                        { ...selected[i.id], checked: e.target.checked },
                      ]),
                    ),
                  );
                  setReady(false);
                }}
              />
              Select All
            </label>
            <Table
              rows={rows}
              columns={[
                {
                  key: "select",
                  label: "Select",
                  render: (i) => (
                    <input
                      type="checkbox"
                      checked={selected[i.id]?.checked || false}
                      onChange={(e) =>
                        change(i.id, "checked", e.target.checked)
                      }
                    />
                  ),
                },
                { key: "product_name", label: "Product (Variant / Size)" },
                { key: "quantity", label: "Qty." },
                {
                  key: "price",
                  label: "Purchase Rate",
                  render: (i) => fmt(i.price),
                },
                {
                  key: "selling",
                  label: "MRP / Sell Price",
                  render: (i) => fmt(i.product?.selling_price),
                },
                {
                  key: "letter",
                  label: "Special Letter",
                  render: (i) => (
                    <select
                      aria-label={"Special Letter " + i.product_name}
                      value={selected[i.id]?.letter || ""}
                      onChange={(e) => change(i.id, "letter", e.target.value)}
                    >
                      {["", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].map((l) => (
                        <option key={l} value={l}>
                          {l || "-"}
                        </option>
                      ))}
                    </select>
                  ),
                },
                {
                  key: "qty",
                  label: "Print Qty.",
                  render: (i) => (
                    <input
                      aria-label={"Print quantity " + i.product_name}
                      type="number"
                      min="1"
                      max="1000"
                      value={selected[i.id]?.qty || 1}
                      onChange={(e) => change(i.id, "qty", e.target.value)}
                    />
                  ),
                },
                {
                  key: "print",
                  label: "Print Option",
                  render: (i) => (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        change(i.id, "checked", true);
                        preview.current?.scrollIntoView({ behavior: "smooth" });
                      }}
                    >
                      Print
                    </Button>
                  ),
                },
              ]}
            />
            <h2>Sticker Preview & Print</h2>
            <Field
              label="Sticker Size"
              options={["50x30", "60x40", "70x50"]}
              value={size}
              onChange={(e) => {
                setSize(e.target.value);
                setReady(false);
              }}
            />
            <div
              ref={preview}
              className="print-area rate-stickers"
              style={{ display: "flex", flexWrap: "wrap", gap: 0 }}
            >
              {chosen.flatMap((i) =>
                Array.from(
                  {
                    length: Math.min(
                      1000,
                      Math.max(0, Number(selected[i.id].qty) || 0),
                    ),
                  },
                  (_, n) => (
                    <article
                      key={i.id + "-" + n}
                      style={{
                        width: width + "mm",
                        height: height + "mm",
                        border: "1px dashed #aaa",
                        padding: "2mm",
                        background: "#fff",
                        color: "#000",
                        breakInside: "avoid",
                        position: "relative",
                        fontSize: "9px",
                      }}
                    >
                      <strong>{settings.shop_name}</strong>
                      <div>{i.product_code}</div>
                      <div>
                        {i.product_name} {i.size}
                      </div>
                      <strong>{fmt(i.product?.selling_price)}</strong>
                      <div>{selected[i.id].letter}</div>
                      <img
                        src={qrData(i.product?.barcode || i.product_code)}
                        alt={"QR " + i.product_code}
                        style={{
                          position: "absolute",
                          right: "1mm",
                          bottom: "1mm",
                          width: "16mm",
                          height: "16mm",
                        }}
                      />
                    </article>
                  ),
                ),
              )}
            </div>
            <p>Total Qty: {count}</p>
            <div className="toolbar">
              <Button
                onClick={() => {
                  if (valid()) setReady(true);
                }}
              >
                Continue to Print
              </Button>
              <Button
                disabled={!ready}
                onClick={() => {
                  if (valid())
                    printElement(preview.current, {
                      title: "Rate Stickers",
                      paper: "A4",
                    });
                }}
              >
                Print Rate Stickers
              </Button>
              <Button variant="secondary" onClick={download}>
                Download PDF
              </Button>
            </div>
          </>
        )}
      </section>
    </>
  );
}
