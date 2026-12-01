import React, { useState } from "react";
import { api } from "../../lib/api.js";
import { uid } from "../../lib/format.js";
import { Modal } from "../../components/ui/Modal.jsx";
import { Field } from "../../components/ui/Field.jsx";
import { Button } from "../../components/ui/Button.jsx";
import { ErrorBox } from "../../components/ui/ErrorBox.jsx";
export function QuickSupplierDialog({ withGst, onClose, onSaved }) {
  const [form, setForm] = useState({
      name: "",
      mobile: "",
      address: "",
      gstin: "",
      whatsapp: "",
      city: "",
      state: "",
      pincode: "",
    }),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <Modal title="Add Supplier" onClose={onClose}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const { name, mobile, address, gstin, ...profile } = form;
            const s = await api("/suppliers", {
              method: "POST",
              body: {
                name,
                mobile,
                address,
                gstin,
                profile: {
                  ...profile,
                  gst_type: withGst ? "With GST" : "Without GST",
                  supplier_code: "SUP-" + uid().slice(0, 8).toUpperCase(),
                },
              },
            });
            onSaved(s);
          } catch (e) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {Object.entries({
          name: "Supplier Name",
          mobile: "Mobile Number",
          whatsapp: "WhatsApp Number",
          address: "Address",
          city: "City / Town",
          state: "State",
          pincode: "Pincode",
          ...(withGst ? { gstin: "GST Number" } : {}),
        }).map(([k, label]) => (
          <Field
            key={k}
            label={label}
            required
            value={form[k]}
            onChange={(e) => setForm({ ...form, [k]: e.target.value })}
          />
        ))}
        <ErrorBox error={error} />
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy}>Save Supplier</Button>
        </div>
      </form>
    </Modal>
  );
}
