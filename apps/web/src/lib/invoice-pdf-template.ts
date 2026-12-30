import { BRAND_CONFIG, formatDateIN, formatINR } from "@aarogita/shared";

interface InvoicePdfItem {
  itemName: string;
  itemType: string;
  sacCode: string;
  quantity: number;
  basePrice: number;
  cgstAmount: number;
  sgstAmount: number;
  totalPrice: number;
}

interface InvoicePdfData {
  invoiceNumber: string;
  date: string;
  status: string;
  branch: {
    name: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    phone: string;
    gstin: string;
  };
  patient: {
    fullName: string;
    patientCode: string;
    phone: string;
  };
  items: InvoicePdfItem[];
  subtotalBase: number;
  cgstTotal: number;
  sgstTotal: number;
  discountAmount: number;
  grandTotal: number;
  paidTotal: number;
  balanceDue: number;
  payments: Array<{ mode: string; amount: number; referenceNo: string | null }>;
}

export function renderGstInvoiceHtml(data: InvoicePdfData): string {
  const esc = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const rowsHtml = data.items
    .map(
      (item) => `
      <tr>
        <td>${esc(item.itemName)} <span class="badge">${esc(item.itemType)}</span></td>
        <td class="mono">${esc(item.sacCode)}</td>
        <td class="num">${item.quantity}</td>
        <td class="num">${esc(formatINR(item.basePrice * item.quantity))}</td>
        <td class="num">${esc(formatINR(item.cgstAmount * item.quantity))}</td>
        <td class="num">${esc(formatINR(item.sgstAmount * item.quantity))}</td>
        <td class="num bold">${esc(formatINR(item.totalPrice * item.quantity))}</td>
      </tr>`
    )
    .join("");

  const paymentsHtml = data.payments
    .map(
      (p) =>
        `<li>${esc(p.mode.toUpperCase())}: <strong>${esc(formatINR(p.amount))}</strong>${p.referenceNo ? ` (Ref: ${esc(p.referenceNo)})` : ""}</li>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>GST Tax Invoice ${esc(data.invoiceNumber)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 28px; font-family: 'Plus Jakarta Sans', 'Segoe UI', sans-serif; color: #141A19; background: #ECEEE9; }
    .toolbar { width: 210mm; margin: 0 auto 12px; display: flex; justify-content: flex-end; }
    .print-btn { background: #0C4452; color: #fff; border: none; border-radius: 10px; padding: 9px 16px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .sheet { width: 210mm; min-height: 297mm; margin: 0 auto; background: #fff; border-radius: 6px; padding: 18mm 18mm 14mm; display: flex; flex-direction: column; box-shadow: 0 24px 60px -24px rgba(7, 40, 49, 0.22); }
    .header { display: flex; justify-content: space-between; border-bottom: 1.5px solid #B07D4F; padding-bottom: 18px; }
    .brand { font-family: 'Instrument Serif', Georgia, serif; font-size: 34px; font-weight: 400; color: #0C4452; margin: 0; line-height: 1; }
    .sub { font-size: 12px; color: #4B5563; margin-top: 2px; }
    .right { text-align: right; font-size: 11px; color: #4B5563; line-height: 1.5; }
    .title { font-size: 15px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px; color: #0F4C5C; margin: 18px 0 12px; }
    .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; background: #E6F0EE; border-radius: 8px; padding: 12px 14px; font-size: 12px; }
    .mono { font-family: monospace; }
    table { width: 100%; border-collapse: collapse; margin-top: 18px; font-size: 12px; }
    th, td { border-bottom: 1px solid #e5e7eb; padding: 9px 8px; text-align: left; }
    th { background: #f8f9fa; color: #4B5563; font-size: 11px; text-transform: uppercase; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .bold { font-weight: 700; }
    .badge { font-size: 10px; background: #E6F0EE; color: #0F4C5C; border-radius: 4px; padding: 1px 5px; margin-left: 4px; text-transform: capitalize; }
    .totals { margin-top: 18px; margin-left: auto; width: 290px; font-size: 13px; }
    .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
    .grand { border-top: 2px solid #0F4C5C; margin-top: 6px; padding-top: 8px !important; font-size: 16px; font-weight: 700; color: #0F4C5C; }
    .payments { margin-top: 20px; font-size: 12px; background: #f8f9fa; padding: 12px 14px; border-radius: 8px; }
    .footer { margin-top: auto; font-size: 10px; color: #6B7280; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 12px; }
    @media print { body { background: #fff; padding: 0; } .toolbar { display: none; } .sheet { width: 210mm; min-height: 297mm; border: none; border-radius: 0; box-shadow: none; } }
  </style>
</head>
<body>
  <div class="toolbar"><button class="print-btn" onclick="window.print()">Print / Save as PDF</button></div>
  <div class="sheet" style="position:relative;overflow:hidden;">
    <img src="/images/logo-square.png" alt="" aria-hidden="true" style="position:absolute;bottom:-30px;right:-30px;width:210px;height:210px;object-fit:contain;opacity:0.045;pointer-events:none;" />
    <div class="header">
      <div>
        <img src="/images/logo-horizontal.png" alt="${esc(BRAND_CONFIG.name)}" style="height:40px;width:auto;object-fit:contain;" />
        <div class="sub">${esc(BRAND_CONFIG.legalEntityName)}</div>
      </div>
      <div class="right">
        <strong>${esc(data.branch.name)}</strong><br />
        ${esc(data.branch.address)}, ${esc(data.branch.city)}, ${esc(data.branch.state)} - ${esc(data.branch.pincode)}<br />
        Phone: ${esc(data.branch.phone)}<br />
        <strong>GSTIN: <span class="mono">${esc(data.branch.gstin)}</span></strong>
      </div>
    </div>

    <div class="title">Tax Invoice</div>

    <div class="meta">
      <div>
        <div><strong>Billed To:</strong> ${esc(data.patient.fullName)} (${esc(data.patient.patientCode)})</div>
        <div>Phone: <span class="mono">${esc(data.patient.phone)}</span></div>
      </div>
      <div style="text-align:right;">
        <div><strong>Invoice No:</strong> <span class="mono">${esc(data.invoiceNumber)}</span></div>
        <div>Date: ${esc(formatDateIN(data.date))} · Status: ${esc(data.status.toUpperCase())}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Item / Service</th>
          <th>SAC</th>
          <th class="num">Qty</th>
          <th class="num">Base</th>
          <th class="num">CGST</th>
          <th class="num">SGST</th>
          <th class="num">Total</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="totals">
      <div><span>Subtotal (Base)</span><span>${esc(formatINR(data.subtotalBase))}</span></div>
      <div><span>CGST (50% of GST)</span><span>${esc(formatINR(data.cgstTotal))}</span></div>
      <div><span>SGST (50% of GST)</span><span>${esc(formatINR(data.sgstTotal))}</span></div>
      ${data.discountAmount > 0 ? `<div><span>Discount</span><span>- ${esc(formatINR(data.discountAmount))}</span></div>` : ""}
      <div class="grand"><span>Grand Total</span><span>${esc(formatINR(data.grandTotal))}</span></div>
      <div><span>Paid</span><span>${esc(formatINR(data.paidTotal))}</span></div>
      <div><span>Balance Due</span><span>${esc(formatINR(data.balanceDue))}</span></div>
    </div>

    ${
      data.payments.length > 0
        ? `<div class="payments"><strong>Payment Breakdown</strong><ul style="margin:6px 0 0;padding-left:18px;">${paymentsHtml}</ul></div>`
        : ""
    }

    <div class="footer">
      This is a computer-generated GST Tax Invoice from ${esc(BRAND_CONFIG.legalEntityName)} (${esc(BRAND_CONFIG.supportEmail)}).<br />
      Finalized invoices are immutable; refunds are issued strictly via formal Credit Notes.
    </div>
  </div>
</body>
</html>`;
}
