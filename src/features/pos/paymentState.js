export function resolvePayments(payments, total, automatic) {
  if (!automatic) return payments;
  return [
    {
      method: payments[0]?.method || "Cash",
      reference: payments[0]?.reference || "",
      amount: total,
    },
  ];
}

export function customerPaymentError({ kind, customerId }) {
  return kind === "sale" && !customerId
    ? "Create or select a customer before billing"
    : "";
}
