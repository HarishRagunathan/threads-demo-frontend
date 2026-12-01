import React from "react";
import { fmt } from "../../lib/format.js";

export function InvoiceItems({ items, thermal = false }) {
  if (thermal)
    return (
      <table className="receipt-items">
        <thead>
          <tr>
            <th>Item</th>
            <th>Qty</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td>
                <strong>{i.product_name}</strong>
                <small>{i.product_code}</small>
                <small>{fmt(i.price)} / piece</small>
                <small>
                  Discount {fmt(i.discount)} · Demo GST {i.gst_rate}%:{" "}
                  {fmt(i.tax)}
                </small>
                {i.returned > 0 && <small>{i.returned} returned</small>}
              </td>
              <td>{i.quantity}</td>
              <td>{fmt(i.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  return (
    <table className="receipt-items">
      <thead>
        <tr>
          <th>S.No.</th>
          <th>Item Description</th>
          <th>Meter</th>
          <th>Quantity</th>
          <th>Price / Meter (INR)</th>
          <th>Disc %</th>
          <th>Demo GST</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        {items.map((i, n) => (
          <tr key={i.id}>
            <td>{n + 1}</td>
            <td>
              <strong>{i.product_name}</strong>
              <small>{i.product_code}</small>
            </td>
            <td>{Number(i.meter || 1).toFixed(3)}</td>
            <td>
              {i.quantity}
              {i.returned > 0 && <small>{i.returned} returned</small>}
            </td>
            <td>{fmt(Number(i.price) / Number(i.meter || 1))}</td>
            <td>
              {i.price * i.quantity
                ? ((Number(i.discount) * 100) / (i.price * i.quantity)).toFixed(
                    2,
                  )
                : 0}
              %
            </td>
            <td>
              {i.gst_rate}%<small>{fmt(i.tax)}</small>
            </td>
            <td>{fmt(i.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
