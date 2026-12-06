import { LOGO_BASE64 } from "../assets/logo"
import { ASSOCIATION_NAME, BRANCH_LABEL } from "../config"

// Échappe toute valeur dynamique avant de l'insérer dans le HTML d'impression
// (noms d'élèves, classes, notes, motifs...). Sans cela, un nom contenant du
// HTML s'exécuterait dans le navigateur de la personne qui imprime (AN-05).
export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}
const esc = escapeHtml

function headerHtml() {
  return `
    <div style="display:flex; align-items:center; gap:12px; border-bottom: 2px solid #1f645d; padding-bottom: 12px; margin-bottom: 16px;">
      <img src="${LOGO_BASE64}" style="width:72px; height:72px; object-fit:contain;" alt="" />
      <div>
        <div style="font-weight:bold; font-size:16px;">${ASSOCIATION_NAME}</div>
        <div style="font-size:12px; color:#555;">${BRANCH_LABEL}</div>
      </div>
    </div>
  `
}

function tableHtml(rows) {
  const columns = rows.length > 0 ? Object.keys(rows[0]) : []
  const headerCells = columns.map((c) => `<th>${esc(c)}</th>`).join("")
  const bodyRows = rows
    .map((r) => `<tr>${columns.map((c) => `<td>${esc(r[c] ?? "-")}</td>`).join("")}</tr>`)
    .join("")
  return `<table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`
}

const baseStyle = `
  <style>
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border: 1px solid #ccc; padding: 5px 6px; text-align: center; }
    th { background: #eff8f6; }
    .section { page-break-inside: avoid; margin-bottom: 24px; }
  </style>
`

// Attend le chargement des images (logo officiel) avant d'ouvrir l'impression,
// avec un plafond d'1,5 s pour ne jamais bloquer l'utilisateur.
function printWhenReady(root) {
  const pending = [...root.querySelectorAll("img")].filter((img) => !img.complete)
  const loaded = Promise.all(pending.map((img) => new Promise((res) => { img.onload = img.onerror = res })))
  const timeout = new Promise((res) => setTimeout(res, 1500))
  Promise.race([loaded, timeout]).then(() => setTimeout(() => window.print(), 50))
}

export function printReport({ title, subtitleLines, rows }) {
  const root = document.getElementById("print-root")
  if (!root) return
  const today = new Date().toLocaleDateString("ar-TN")
  const subtitleHtml = (subtitleLines || [])
    .map((line) => `<p style="margin:0 0 4px 0; font-size:13px; color:#555;">${esc(line)}</p>`)
    .join("")

  root.innerHTML = `
    ${baseStyle}
    <div style="direction: rtl; font-family: sans-serif; padding: 20px;">
      ${headerHtml()}
      <h2 style="margin:0 0 4px 0;">${esc(title)}</h2>
      ${subtitleHtml}
      <p style="font-size:11px; color:#888; margin-bottom:12px;">تاريخ الإصدار: ${today}</p>
      ${tableHtml(rows)}
    </div>
  `
  printWhenReady(root)
}

export function printMultiSection({ title, sections }) {
  const root = document.getElementById("print-root")
  if (!root) return
  const today = new Date().toLocaleDateString("ar-TN")

  const sectionsHtml = sections
    .map(
      (s) => `
        <div class="section">
          <h3 style="margin:0 0 6px 0; color:#1f645d;">${esc(s.heading)}</h3>
          ${(s.subtitleLines || [])
            .map((l) => `<p style="margin:0 0 4px 0; font-size:12px; color:#555;">${esc(l)}</p>`)
            .join("")}
          ${tableHtml(s.rows)}
        </div>
      `
    )
    .join("")

  root.innerHTML = `
    ${baseStyle}
    <div style="direction: rtl; font-family: sans-serif; padding: 20px;">
      ${headerHtml()}
      <h2 style="margin:0 0 4px 0;">${esc(title)}</h2>
      <p style="font-size:11px; color:#888; margin-bottom:16px;">تاريخ الإصدار: ${today}</p>
      ${sectionsHtml}
    </div>
  `
  printWhenReady(root)
}

function receiptRow(label, value) {
  return `
    <div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px dashed #ddd; font-size:14px;">
      <span style="color:#555;">${esc(label)}</span>
      <span style="font-weight:bold;">${esc(value)}</span>
    </div>
  `
}

export function printReceipt({ studentName, className, monthText, amount, date, note, receiptNo, duplicateCount }) {
  const root = document.getElementById("print-root")
  if (!root) return
  const today = new Date().toLocaleDateString("ar-TN")
  const isDuplicate = duplicateCount && duplicateCount > 1

  root.innerHTML = `
    ${baseStyle}
    <style>
      @page { size: A5; margin: 10mm; }
      .rc { direction: rtl; font-family: 'Tajawal', 'Segoe UI', sans-serif; color: #1b1d21; }
      .rc-card { max-width: 480px; margin: 0 auto; border: 1.5px solid #1f645d; border-radius: 14px; padding: 22px 24px; position: relative; }
      .rc-card::before { content: ""; position: absolute; inset: 5px; border: 1px solid #d6b65c; border-radius: 10px; pointer-events: none; }
      .rc-title { text-align: center; color: #12403b; font-size: 20px; font-weight: 700; margin: 6px 0 2px; letter-spacing: .5px; }
      .rc-no { text-align: center; font-size: 12px; color: #6b6a66; margin: 0 0 14px; }
      .rc-no b { color: #12403b; font-size: 14px; }
      .rc-amount { text-align: center; margin: 12px 0 14px; }
      .rc-amount span { display: inline-block; border: 1.5px solid #d6b65c; background: #fbf7ec; color: #12403b; border-radius: 12px; padding: 8px 22px; font-size: 22px; font-weight: 700; }
      .rc-sign { display: flex; justify-content: space-between; margin-top: 44px; font-size: 12px; }
      .rc-sign div { width: 42%; text-align: center; border-top: 1px solid #57565a; padding-top: 4px; }
      .rc-foot { text-align: center; font-size: 10px; color: #9d9a93; margin-top: 16px; }
    </style>
    <div class="rc">
      <div class="rc-card">
        ${isDuplicate ? `<div style="text-align:center; background:#fef2f2; color:#b91c1c; border:1px solid #fecaca; border-radius:8px; padding:6px; font-size:12px; font-weight:bold; margin-bottom:10px;">نسخة مكررة — طُبع هذا الوصل ${esc(duplicateCount)} مرات</div>` : ""}
        ${headerHtml()}
        <p class="rc-title">وصل دفع اشتراك</p>
        <p class="rc-no">${receiptNo ? `رقم الوصل : <b>${esc(receiptNo)}</b>${isDuplicate ? ` <span style="color:#b91c1c; font-weight:bold;">— COPIE</span>` : ""}` : "&nbsp;"}</p>
        ${receiptRow("اسم الطالب", studentName)}
        ${receiptRow("القسم", className || "-")}
        ${receiptRow("شهر الاشتراك", monthText)}
        ${receiptRow("تاريخ الدفع", date)}
        ${receiptRow("طريقة الدفع", "نقداً")}
        ${note ? receiptRow("ملاحظة", note) : ""}
        <div class="rc-amount"><span>${esc(amount)} د.ت</span></div>
        <div class="rc-sign"><div>إمضاء المسؤول</div><div>إمضاء ولي الأمر</div></div>
        <p class="rc-foot">تاريخ الإصدار : ${esc(today)}</p>
      </div>
    </div>
  `
  printWhenReady(root)
}

function miniReceiptRow(label, value, valueHtml) {
  return `
    <div style="display:flex; justify-content:space-between; padding:2.5px 0; border-bottom:1px dashed #ddd; font-size:10px;">
      <span style="color:#555;">${esc(label)}</span>
      <span style="font-weight:bold;">${valueHtml ?? esc(value)}</span>
    </div>
  `
}

// Prints a batch of pre-issued receipts, 8 per A4 page (2 columns x 4 rows),
// each with a dashed cutting border and a blank line for the payment
// date/signature to be filled in by hand when the student actually pays
// during the month. Cards are laid out in the same order the receipt
// numbers were assigned (class, then name), and since the grid runs inside
// an RTL container the browser places card 1 at the top-right and fills
// right-to-left, top-to-bottom — so numbers increment correctly as read.
export function printReceiptsGrid({ monthText, receipts }) {
  const root = document.getElementById("print-root")
  if (!root || receipts.length === 0) return

  const PER_PAGE = 8

  const cardHtml = (r) => {
    const isPaid = !!r.paidDate
    const dateValue = isPaid
      ? `<span style="color:#1f645d;">${esc(r.paidDate)} ✓</span>`
      : "............."
    return `
    <div style="border:1.5px dashed #1f645d; border-radius:6px; padding:7px 9px; display:flex; flex-direction:column; justify-content:space-between; height:100%; box-sizing:border-box; overflow:hidden;">
      <div>
        <div style="display:flex; align-items:center; gap:4px; border-bottom:1px solid #1f645d; padding-bottom:2px; margin-bottom:3px;">
          <img src="${LOGO_BASE64}" style="width:20px; height:20px; object-fit:contain; flex-shrink:0;" />
          <div style="font-size:7.5px; line-height:1.15; overflow:hidden;">
            <div style="font-weight:bold;">${ASSOCIATION_NAME}</div>
            <div style="color:#555;">${BRANCH_LABEL}</div>
          </div>
        </div>
        <p style="text-align:center; font-weight:bold; color:#1f645d; margin:0 0 1px 0; font-size:11.5px;">وصل دفع اشتراك — ${esc(r.monthText || monthText)}</p>
        <p style="text-align:center; font-size:8.5px; color:#888; margin:0 0 3px 0;">رقم الوصل: ${esc(r.receiptNo)}${r.isCopy ? ` <span style="color:#b91c1c; font-weight:bold;">— COPIE</span>` : ""}</p>
        ${miniReceiptRow("اسم الطالب", r.studentName)}
        ${miniReceiptRow("القسم", r.className || "-")}
        ${miniReceiptRow("المبلغ المستحق", `${r.amount} د.ت`)}
        ${miniReceiptRow("تاريخ الدفع", null, dateValue)}
      </div>
      <div style="display:flex; justify-content:space-between; align-items:center; gap:4px;">
        <span style="border-top:1px solid #333; padding-top:2px; font-size:7.5px; width:38%; text-align:center;">إمضاء المسؤول</span>
        <span style="border:1px dashed #999; border-radius:50%; width:24px; height:24px; display:flex; align-items:center; justify-content:center; font-size:5.5px; color:#999; text-align:center; line-height:1.1; flex-shrink:0;">ختم<br/>الجمعية</span>
        <span style="border-top:1px solid #333; padding-top:2px; font-size:7.5px; width:38%; text-align:center;">إمضاء ولي الأمر</span>
      </div>
    </div>
  `
  }

  const pages = []
  for (let i = 0; i < receipts.length; i += PER_PAGE) pages.push(receipts.slice(i, i + PER_PAGE))

  const pagesHtml = pages
    .map(
      (page, idx) => `
        <div style="display:grid; grid-template-columns:1fr 1fr; grid-template-rows:repeat(4, 1fr); gap:4mm; width:190mm; height:270mm; box-sizing:border-box; ${idx < pages.length - 1 ? "page-break-after:always;" : ""}">
          ${page.map(cardHtml).join("")}
        </div>
      `
    )
    .join("")

  root.innerHTML = `
    <style>
      @page { size: A4; margin: 10mm; }
    </style>
    <div style="direction: rtl; font-family: sans-serif;">
      ${pagesHtml}
    </div>
  `
  printWhenReady(root)
}
