import { test, expect } from "@playwright/test";
test("customer-required billing, remembered selections, generated bill and edit", async ({
  page,
}) => {
  let saved,
    submitted = 0;
  const customer = {
    id: 1,
    name: "Asha",
    mobile: "9876543210",
    address: "Chennai",
    active: true,
    total_purchase: 100,
  };
  const customers = [customer];
  let billingOptions = {
    cashiers: ["Priya"],
    counters: ["01"],
    bill_types: ["Retail"],
  };
  const product = {
    id: 1,
    name: "Cotton fabric",
    code: "FAB-1",
    barcode: "8501242",
    active: true,
    stock: 20,
    meter: 2,
    selling_price: 200,
    purchase_price: 100,
    gst_rate: 5,
  };
  const settings = {
    shop_name: "Test shop",
    gst_enabled: true,
    credit_sales: true,
    tax_mode: "intra",
    paper: "A4",
  };
  await page.route("**/api/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.replace("/api", "");
    let data = [];
    if (path === "/auth/me")
      data = { id: 1, name: "Admin", role: "admin", permissions: [] };
    else if (path === "/settings") data = settings;
    else if (path === "/billing-options") {
      if (req.method() === "PUT") billingOptions = req.postDataJSON();
      data = billingOptions;
    } else if (path === "/customers") {
      if (req.method() === "POST") {
        data = { ...req.postDataJSON(), id: 2, active: true };
        customers.push(data);
      } else data = customers;
    } else if (path === "/products") data = [product];
    else if (path === "/bill-reservation")
      data = { number: "TEST-001", created_at: new Date().toISOString() };
    else if (path === "/documents" && req.method() === "POST") {
      const b = req.postDataJSON();
      submitted++;
      expect(b.customer_id).toBe(1);
      expect(b.billing).toEqual({
        bill_type: "Retail",
        counter: "01",
        cashier: "Priya",
      });
      saved = {
        ...b,
        id: 12,
        number: "TEST-001",
        created_at: new Date().toISOString(),
        status: "completed",
        party: customer.name,
        party_snapshot: customer,
        shop_snapshot: { ...settings, billing: b.billing },
        subtotal: 200,
        tax: 10,
        total: 210,
        return_credit: 0,
        round_off: 0,
        bill_discount: 0,
        returns: [],
        items: b.items.map((i) => ({
          ...i,
          id: 1,
          product_name: product.name,
          product_code: product.code,
          meter: 2,
          price: 200,
          total: 210,
          tax: 10,
          taxable: 200,
          returned: 0,
        })),
        payments: b.payments,
      };
      data = saved;
    } else if (path === "/documents/12") data = saved;
    else if (path === "/documents/12/print") data = { duplicate: false };
    await route.fulfill({ json: data });
  });
  await page.goto("/");
  await page
    .locator("nav")
    .getByRole("button", { name: "Point of sale" })
    .click();
  await page
    .getByRole("combobox", { name: "Bill Type", exact: true })
    .selectOption("Retail");
  await page
    .getByRole("combobox", { name: "Counter No.", exact: true })
    .selectOption("01");
  await page
    .getByRole("combobox", { name: "Cashier Name", exact: true })
    .selectOption("Priya");
  await page.getByPlaceholder("Scan barcode / product code").fill("8501242");
  await expect(page.locator(".pos-product-table tbody tr")).toHaveCount(1);
  await expect(page.getByLabel("Price", { exact: true })).toHaveValue("100");
  await page
    .getByRole("button", { name: "Bill the product", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("Select a customer");
  expect(submitted).toBe(0);
  await page.getByRole("combobox", {name:"Search customer",exact:true}).fill("Ash");
  await page.getByRole("option", {name:/Asha/}).click();
  await expect(page.locator(".pos-info-cards")).toContainText("Chennai");
  await expect(page.getByRole("heading",{name:"Current bill",exact:true})).toHaveCount(0);
  await page.screenshot({path:"test-results/pos-redesign.png",fullPage:true});
  await page
    .getByRole("button", { name: "Deselect customer", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Search customer", exact: true }),
  ).toHaveValue("");
  await page.getByRole("combobox", {name:"Search customer",exact:true}).fill("Ash");
  await page.getByRole("option", {name:/Asha/}).click();
  await page
    .getByRole("button", { name: "Bill the product", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Bill generated successfully" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Download PDF", exact: true }),
  ).toBeVisible();
  expect(submitted).toBe(1);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download PDF", exact: true }).click();
  expect((await download).suggestedFilename()).toContain("TEST-001");
  await page.getByRole("button", { name: "Edit bill", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save edited bill", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".customer-details")).toContainText("Asha");
  await page.getByLabel("Qty", { exact: true }).fill("2");
  await page
    .getByRole("button", { name: "Save edited bill", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Bill generated successfully" }),
  ).toBeVisible();
  expect(saved.edit_id).toBe(12);
  expect(saved.items[0].quantity).toBe("2");
  await page.reload();
  await page
    .locator("nav")
    .getByRole("button", { name: "Point of sale" })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Cashier Name", exact: true }),
  ).toHaveValue("Priya");
  await expect(
    page
      .locator("nav")
      .getByRole("button", { name: "Rate Sticker", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Create customer", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Create customer",
    exact: true,
  });
  await dialog.getByLabel("Customer name", { exact: true }).fill("Meena");
  await dialog.getByLabel("Mobile number", { exact: true }).fill("9876543211");
  await dialog.getByLabel("Address", { exact: true }).fill("Madurai");
  await dialog
    .getByRole("button", { name: "Save customer", exact: true })
    .click();
  await expect(page.locator(".customer-details")).toContainText("Meena");
  await page
    .locator("nav")
    .getByRole("button", { name: "Billing setup", exact: true })
    .click();
  await page.getByLabel("New Cashier name", { exact: true }).fill("Kavya");
  await page
    .locator("section")
    .filter({
      has: page.getByRole("heading", { name: "Cashier name", exact: true }),
    })
    .getByRole("button", { name: "Add", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Save billing setup", exact: true })
    .click();
  await expect(
    page.getByText("Billing options saved", { exact: true }),
  ).toBeVisible();
  expect(billingOptions.cashiers).toContain("Kavya");
});
