import {test,expect} from '@playwright/test';
import dotenv from 'dotenv';
dotenv.config({path:new URL('../../backend/.env',import.meta.url)});
test('requirements screens, sidebar, product details and billing review',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await page.getByLabel('Username',{exact:true}).fill(process.env.DEMO_ADMIN_USERNAME||'admin');await page.getByLabel('Password',{exact:true}).fill(process.env.DEMO_ADMIN_PASSWORD);await page.getByRole('button',{name:'Open workspace'}).click();
 await expect(page.getByText("Today's Average Bill Value",{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Collapse sidebar'}).click();await expect(page.locator('.app')).toHaveClass(/sidebar-collapsed/);await page.getByRole('button',{name:'Expand sidebar'}).click();
 for(const [nav,title] of [['Customers','Customers'],['Suppliers','Suppliers'],['Sales & invoices','Sales & Invoices'],['Purchases','Purchases'],['Rate Sticker','Rate Sticker'],['Sales Return','Sales Return']]){
   await page.locator('nav').getByRole('button',{name:nav,exact:true}).click();await expect(page.getByRole('heading',{name:title,exact:true}).first()).toBeVisible();await page.waitForTimeout(400);await expect(page.locator('[role="alert"]')).toHaveCount(0);
 }
 await page.locator('nav').getByRole('button',{name:'Products',exact:true}).click();await page.getByRole('button',{name:/Active Products/}).click();await expect(page.getByRole('button',{name:'View All Active Products'})).toBeVisible();await page.getByRole('button',{name:'View All Active Products'}).click();await page.locator('tbody tr').first().click();await expect(page.getByRole('heading',{name:'Product Details',exact:true})).toBeVisible();await page.getByRole('button',{name:'Stock History',exact:true}).click();await page.getByRole('button',{name:'Close dialog'}).click();
 await page.locator('nav').getByRole('button',{name:'Point of sale',exact:true}).click();await page.getByPlaceholder('Scan barcode / product code').fill('PRD-0001');await page.getByPlaceholder('Scan barcode / product code').press('Enter');await expect(page.getByRole('columnheader',{name:'GST (%)',exact:true})).toBeVisible();await page.getByLabel('Discount Percentage (after GST)').fill('10');await page.getByLabel('Round Off adjustment').fill('-1');await page.getByRole('button',{name:'Print & Confirm Bill',exact:true}).click();await expect(page.getByRole('heading',{name:'Print & Confirm Bill',exact:true})).toBeVisible();await page.getByRole('button',{name:'Edit Bill',exact:true}).click();
 await page.screenshot({path:'artifacts/requirements-pos.png',fullPage:true});expect(errors).toEqual([]);
});
test('billing opens POS and has no overview menu',async({page})=>{
 await page.goto('/');await page.getByLabel('Username',{exact:true}).fill('billing');await page.getByLabel('Password',{exact:true}).fill(process.env.DEMO_STAFF_PASSWORD);await page.getByRole('button',{name:'Open workspace'}).click();await expect(page.getByRole('button',{name:'Print & Confirm Bill',exact:true})).toBeVisible();await expect(page.locator('nav').getByRole('button',{name:'Overview',exact:true})).toHaveCount(0);
});
