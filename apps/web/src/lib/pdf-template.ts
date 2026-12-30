import { BRAND_CONFIG, formatDateIN } from "@aarogita/shared";
import { sanitizeRichHtml } from "@/lib/sanitize-html";

interface TreatmentPdfData {
  documentTitle: string;
  documentId: string;
  version: number;
  finalizedAt: string | null;
  branch: {
    name: string;
    address: string;
    city: string;
    state: string;
    phone: string;
    email: string | null;
  };
  patient: {
    fullName: string;
    patientCode: string;
    phone: string;
    dob: string;
    gender: string;
  };
  practitioner: {
    fullName: string;
    title: string | null;
    signatureDataUrl: string | null;
  };
  chiefComplaint: string | null;
  diagnosis: string | null;
  contentHtml: string;
}

/**
 * Branded A4 HTML renderer for "Treatment Suggested" documents.
 * Strictly excludes private_internal_notes, NMC registration numbers, and drug e-Rx fields.
 */
export function renderTreatmentSuggestedHtml(data: TreatmentPdfData): string {
  const dateLabel = formatDateIN(data.finalizedAt ?? new Date());
  const escapeHtml = (value: string) =>
    value
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(data.documentTitle)} — ${escapeHtml(data.patient.fullName)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    @page { size: A4; margin: 0; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: 'Plus Jakarta Sans', 'Segoe UI', sans-serif;
      color: #141A19;
      background: #ECEEE9;
    }
    .sheet {
      position: relative;
      overflow: hidden;
      width: 210mm;
      min-height: 297mm;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 6px;
      padding: 18mm 18mm 14mm;
      display: flex;
      flex-direction: column;
      box-shadow: 0 24px 60px -24px rgba(7, 40, 49, 0.22);
    }
    .doc-bottom {
      margin-top: auto;
      padding-top: 24px;
    }
    .toolbar {
      max-width: 794px;
      margin: 0 auto 12px auto;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .print-btn {
      background: #0F4C5C;
      color: #ffffff;
      border: none;
      border-radius: 8px;
      padding: 9px 16px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1.5px solid #B07D4F;
      padding-bottom: 20px;
    }
    .brand-name { font-family: 'Instrument Serif', Georgia, serif; font-size: 34px; font-weight: 400; color: #0C4452; margin: 0; line-height: 1; }
    .brand-sub { font-size: 12px; color: #4B5563; margin-top: 2px; }
    .branch-info { text-align: right; font-size: 11px; color: #4B5563; line-height: 1.5; }
    .meta-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin: 20px 0;
      padding: 14px 16px;
      background: #E6F0EE;
      border-radius: 8px;
      font-size: 12px;
    }
    .meta-label { font-size: 10px; text-transform: uppercase; color: #0F4C5C; font-weight: 700; letter-spacing: 0.4px; }
    .meta-val { margin-top: 2px; font-weight: 600; color: #111827; }
    .clinical-box {
      margin: 16px 0;
      padding: 12px 14px;
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      font-size: 13px;
    }
    .clinical-label { font-size: 11px; font-weight: 700; color: #0F4C5C; margin-bottom: 4px; }
    .doc-title {
      font-size: 16px;
      font-weight: 700;
      color: #0F4C5C;
      margin: 24px 0 10px;
      border-bottom: 1px solid #E5E7EB;
      padding-bottom: 6px;
    }
    .rich-content { font-size: 13px; line-height: 1.65; color: #111827; }
    .rich-content h1, .rich-content h2, .rich-content h3 { color: #0F4C5C; margin: 14px 0 6px; }
    .rich-content ul, .rich-content ol { padding-left: 22px; }
    .rich-content table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    .rich-content th, .rich-content td { border: 1px solid #D1D5DB; padding: 6px 10px; text-align: left; }
    .rich-content th { background: #E6F0EE; }
    .rich-content mark { background: #FEF08A; padding: 0 2px; }
    .sig-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-top: 16px;
      border-top: 1px solid #E5E7EB;
    }
    .sig-box { text-align: right; }
    .sig-img { max-height: 60px; max-width: 180px; object-fit: contain; display: block; margin-left: auto; margin-bottom: 4px; }
    .sig-name { font-size: 13px; font-weight: 700; color: #111827; }
    .sig-title { font-size: 11px; color: #4B5563; }
    .footer { margin-top: 24px; font-size: 10px; color: #6B7280; text-align: center; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .sheet { width: 210mm; min-height: 297mm; border: none; border-radius: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
  </div>
  <div class="sheet" style="animation: fadeInSheet 0.4s ease-out;">
    <img src="/images/logo-square.png" alt="" aria-hidden="true" style="position:absolute;bottom:-30px;right:-30px;width:210px;height:210px;object-fit:contain;opacity:0.045;pointer-events:none;" />
    <div class="header">
      <div>
        <img src="/images/logo-horizontal.png" alt="${escapeHtml(BRAND_CONFIG.name)}" style="height:40px;width:auto;object-fit:contain;" />
        <div class="brand-sub">${escapeHtml(BRAND_CONFIG.legalEntityName)}</div>
      </div>
      <div class="branch-info">
        <strong>${escapeHtml(data.branch.name)}</strong><br />
        ${escapeHtml(data.branch.address)}, ${escapeHtml(data.branch.city)}, ${escapeHtml(data.branch.state)}<br />
        ${escapeHtml(data.branch.phone)}${data.branch.email ? ` · ${escapeHtml(data.branch.email)}` : ""}
      </div>
    </div>

    <div class="meta-grid">
      <div>
        <div class="meta-label">Patient</div>
        <div class="meta-val">${escapeHtml(data.patient.fullName)} (${escapeHtml(data.patient.patientCode)})</div>
        <div>${escapeHtml(data.patient.phone)} · ${escapeHtml(data.patient.gender)} · DOB: ${escapeHtml(formatDateIN(data.patient.dob))}</div>
      </div>
      <div style="text-align: right;">
        <div class="meta-label">Document</div>
        <div class="meta-val">${escapeHtml(data.documentTitle)} (v${data.version})</div>
        <div>Date: ${escapeHtml(dateLabel)} · Ref: ${escapeHtml(data.documentId.slice(0, 8).toUpperCase())}</div>
      </div>
    </div>

    ${
      data.chiefComplaint || data.diagnosis
        ? `<div class="clinical-box">
            ${data.chiefComplaint ? `<div class="clinical-label">Chief Complaint</div><div style="margin-bottom:8px;">${escapeHtml(data.chiefComplaint)}</div>` : ""}
            ${data.diagnosis ? `<div class="clinical-label">Clinical Diagnosis / Assessment</div><div>${escapeHtml(data.diagnosis)}</div>` : ""}
          </div>`
        : ""
    }

    <div class="doc-title">${escapeHtml(data.documentTitle)}</div>
    <div class="rich-content">${sanitizeRichHtml(data.contentHtml)}</div>

    <div class="doc-bottom">
      <div class="sig-row">
        <div style="font-size:10px;color:#6B7280;">
          Digitally finalized and archived in ${escapeHtml(BRAND_CONFIG.name)} Clinic OS.
        </div>
        <div class="sig-box">
          ${data.practitioner.signatureDataUrl ? `<img class="sig-img" src="${data.practitioner.signatureDataUrl}" alt="Signature" />` : `<div style="height:40px;"></div>`}
          <div class="sig-name">${escapeHtml(data.practitioner.fullName)}</div>
          ${data.practitioner.title ? `<div class="sig-title">${escapeHtml(data.practitioner.title)}</div>` : ""}
        </div>
      </div>

      <div class="footer">
        ${escapeHtml(BRAND_CONFIG.legalEntityName)} · ${escapeHtml(BRAND_CONFIG.supportEmail)} · ${escapeHtml(BRAND_CONFIG.websiteUrl)}
      </div>
    </div>
  </div>
</body>
</html>`;
}
