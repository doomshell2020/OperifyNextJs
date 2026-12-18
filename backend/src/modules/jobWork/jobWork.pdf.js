const { escapeHtml, render } = require('../../utils/legacyPdf');

function formatDateSlash(value) {
  if (!value) return '';
  const str = value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${m[3]}/${m[2]}/${m[1]}`;
}

function fmtNum(val, decimals = 3) {
  return Number(val || 0).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function buildDispatchChallanHtml({ dispatch, items, jcBalanceWeight, sitesetting, siteDetails }) {
  const vendorName = dispatch.vendor_name || 'Sub-Contractor';
  const vendorAddr = dispatch.vendor_address || '';
  const vendorGst = dispatch.vendor_gst || '';

  let parentName = '';
  let parentAddr = '';
  let parentGst = '';

  if (dispatch.dispatch_type === 'Other Company' && dispatch.target_company_name) {
    parentName = dispatch.target_company_name;
  } else {
    if (sitesetting?.first_name) {
      parentName = String(sitesetting.first_name).trim();
    } else if (siteDetails?.company_name) {
      parentName = String(siteDetails.company_name).trim();
    } else {
      parentName = 'Tirupati Plastomatics Pvt. Ltd.';
    }
    const addrParts = [];
    if (siteDetails?.address1) addrParts.push(String(siteDetails.address1).trim());
    if (siteDetails?.address2) addrParts.push(String(siteDetails.address2).trim());
    if (!addrParts.length && siteDetails?.address) addrParts.push(String(siteDetails.address).trim());
    parentAddr = addrParts.join(', ');
    if (siteDetails?.gst_no && siteDetails.gst_no !== '00') {
      parentGst = String(siteDetails.gst_no).trim();
    } else if (siteDetails?.gst && siteDetails.gst !== '00') {
      parentGst = String(siteDetails.gst).trim();
    }
  }

  const challanNo = dispatch.challan_no || `DC-${dispatch.id}`;
  const dispatchDate = formatDateSlash(dispatch.dispatch_date) || formatDateSlash(new Date());
  const hsnCode = dispatch.hsn_code || '-';
  const mainJcNo = dispatch.main_jc_no || '-';
  const mainJcDate = formatDateSlash(dispatch.main_jc_date);
  const poNo = dispatch.po_no || '';
  const poDate = formatDateSlash(dispatch.po_date);
  const natureProc = dispatch.nature_of_processing || '-';
  const vehicleNo = dispatch.vehicle_no || '-';

  let totalSpools = 0;
  let totalGross = 0;
  let totalTare = 0;
  let totalNet = 0;
  let scrapReturn = 0;
  const jwRate = Number(dispatch.job_work_rate || 0);
  let jwCharge = 0;
  const cgstPct = Number(dispatch.cgst_percent || 0);
  let cgstAmt = 0;
  const sgstPct = Number(dispatch.sgst_percent || 0);
  let sgstAmt = 0;
  const igstPct = Number(dispatch.igst_percent || 0);
  let igstAmt = 0;
  let gstTotal = 0;
  let totalAmt = 0;
  const itemNames = new Set();

  for (const it of items) {
    totalSpools += Number(it.no_of_spools || 0);
    totalGross += Number(it.gross_weight || 0);
    totalTare += Number(it.tare_weight || 0);
    totalNet += Number(it.qty || 0);
    scrapReturn += Number(it.scrap_return || 0);
    jwCharge += Number(it.job_work_charge || 0);
    cgstAmt += Number(it.cgst_amount || 0);
    sgstAmt += Number(it.sgst_amount || 0);
    igstAmt += Number(it.igst_amount || 0);
    gstTotal += Number(it.gst_amount || 0);
    totalAmt += Number(it.total_amount || 0);
    if (it.item_name) itemNames.add(it.item_name);
  }

  const poText = poNo ? `PO No. = ${escapeHtml(poNo)}${poDate ? ` Dt. ${escapeHtml(poDate)}` : ''}` : '';
  const mainJcText = `${mainJcNo !== '-' ? `JC No = ${escapeHtml(mainJcNo)}` : '-'}${mainJcDate ? ` = ${escapeHtml(mainJcDate)}` : ''}`;
  const balanceText =
    jcBalanceWeight !== null && jcBalanceWeight !== undefined
      ? `JC No = ${escapeHtml(mainJcNo)} = ${fmtNum(jcBalanceWeight, 3)}`
      : '-';
  const itemSummary = Array.from(itemNames).join(', ');

  const chargeLine =
    jwRate > 0
      ? `Rs. ${fmtNum(jwRate, 2)} per kg x ${fmtNum(totalNet, 3)} = ${fmtNum(jwCharge, 2)}/-`
      : `Rs. ${fmtNum(jwCharge, 2)}/-`;

  let tableRowsHtml = '';
  for (let idx = 0; idx < items.length; idx++) {
    const it = items[idx];
    const srVal = Number(it.no_of_spools || 0) > 0 ? Number(it.no_of_spools) : idx + 1;
    tableRowsHtml += `
      <tr>
        <td style="border:1px solid #222; height:20px; text-align:center;">${srVal}</td>
        <td style="border:1px solid #222; height:20px; text-align:center;">${fmtNum(it.gross_weight, 3)}</td>
        <td style="border:1px solid #222; height:20px; text-align:center;">${fmtNum(it.tare_weight, 3)}</td>
        <td style="border:1px solid #222; height:20px; text-align:center;">${fmtNum(it.qty, 3)}</td>
      </tr>`;
  }
  for (let k = items.length; k < 10; k++) {
    tableRowsHtml += `
      <tr>
        <td style="border:1px solid #222; height:20px;">&nbsp;</td>
        <td style="border:1px solid #222; height:20px;">&nbsp;</td>
        <td style="border:1px solid #222; height:20px;">&nbsp;</td>
        <td style="border:1px solid #222; height:20px;">&nbsp;</td>
      </tr>`;
  }

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    @page { size: A4 portrait; margin: 10mm 10mm 10mm 10mm; }
    body { font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; color: #111; margin: 0; padding: 0; }
    table { width: 100%; border-collapse: collapse; }
  </style>
</head>
<body>
  <table cellpadding="2" cellspacing="0" width="100%" style="font-size:10pt;">
    <tr>
      <td colspan="2" align="center" style="padding-bottom:8px;">
        <b style="font-size:13pt; text-decoration:underline;">JOB WORK CHALLAN</b><br>
        <span style="font-size:9pt;">Subsidiary Challan for return of Goods in piecemeals received</span>
      </td>
    </tr>
    <tr>
      <td width="64%" valign="top" style="line-height:1.4;">
        <b style="font-size:11.5pt;">${escapeHtml(vendorName.toUpperCase())}</b><br>
        ${vendorAddr ? `${escapeHtml(vendorAddr).replace(/\n/g, '<br>')}<br>` : ''}
        ${vendorGst ? `<b>GSTIN : ${escapeHtml(vendorGst)}</b><br>` : ''}
        <b>HSN/SAC Code :</b> ${escapeHtml(hsnCode)}
      </td>
      <td width="36%" valign="top" style="line-height:1.7;">
        <b>S. No.</b> &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <b>${escapeHtml(challanNo)}</b><br>
        <b>Date</b> &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: <b>${escapeHtml(dispatchDate)}</b>
      </td>
    </tr>
  </table>

  <table cellpadding="3" cellspacing="0" width="100%" style="font-size:9.5pt; margin-top:6px;">
    <tr>
      <td width="48%" valign="top" style="line-height:1.4;">
        <b>1. &nbsp;&nbsp;Name &amp; Address of Parent Factory</b><br>
        ${poText ? `&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;${poText}` : ''}
      </td>
      <td width="52%" valign="top" style="line-height:1.4;">
        <b style="font-size:10.5pt;">${escapeHtml(parentName)}</b><br>
        ${parentAddr ? `${escapeHtml(parentAddr)}<br>` : ''}
        ${parentGst ? `GSTIN : ${escapeHtml(parentGst)}` : ''}
      </td>
    </tr>
    <tr>
      <td style="padding-top:6px;"><b>2. &nbsp;&nbsp;Main Job Challan No. &amp; Date</b></td>
      <td style="padding-top:6px;">: ${mainJcText}</td>
    </tr>
    <tr>
      <td colspan="2" style="padding-top:6px;"><b>3. &nbsp;&nbsp;Quantity Despatched (in terms of Weight)</b></td>
    </tr>
    <tr>
      <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Gross Weight</td>
      <td>: ${fmtNum(totalGross, 3)}</td>
    </tr>
    <tr>
      <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Net Weight</td>
      <td>: ${fmtNum(totalNet, 3)}</td>
    </tr>
    <tr>
      <td style="padding-top:5px;"><b>4. &nbsp;&nbsp;Scrap Return</b></td>
      <td style="padding-top:5px;">: ${scrapReturn > 0 ? fmtNum(scrapReturn, 3) : '-'}</td>
    </tr>
    <tr>
      <td style="padding-top:5px;"><b>5. &nbsp;&nbsp;No. of Spools</b></td>
      <td style="padding-top:5px;">: ${totalSpools > 0 ? `${totalSpools} Spool` : '-'}</td>
    </tr>
    <tr>
      <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(A) Job Work Charge</td>
      <td>: ${chargeLine}</td>
    </tr>
    <tr>
      <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(A) CGST @ ${cgstPct > 0 ? fmtNum(cgstPct, 0) : '0'}%</td>
      <td>: ${cgstAmt > 0 ? `${fmtNum(cgstAmt, 0)}/-` : '-'}</td>
    </tr>
    <tr>
      <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(A) SGST @ ${sgstPct > 0 ? fmtNum(sgstPct, 0) : '0'}%</td>
      <td>: ${sgstAmt > 0 ? `${fmtNum(sgstAmt, 0)}/-` : '-'}</td>
    </tr>
    <tr>
      <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(A) IGST @ ${igstPct > 0 ? fmtNum(igstPct, 0) : '0'}%</td>
      <td>: ${igstAmt > 0 ? `${fmtNum(igstAmt, 0)}/-` : '-'}</td>
    </tr>
    <tr>
      <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(C) GST Amount</td>
      <td>: ${gstTotal > 0 ? `${fmtNum(gstTotal, 0)}/-` : '-'}</td>
    </tr>
    <tr>
      <td>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;<b>Total Amount (A+C)</b></td>
      <td>: <b>${totalAmt > 0 ? `${fmtNum(totalAmt, 0)}/-` : '-'}</b></td>
    </tr>
    <tr>
      <td style="padding-top:6px;"><b>6. &nbsp;&nbsp;Nature of Processing</b></td>
      <td style="padding-top:6px;">: ${escapeHtml(natureProc)}</td>
    </tr>
    <tr>
      <td style="padding-top:6px;"><b>7. &nbsp;&nbsp;Quantity left in Balance (Weight) :</b></td>
      <td style="padding-top:6px;">${balanceText}</td>
    </tr>
    ${itemSummary ? `<tr><td colspan="2" style="padding-left:18px;"><b>${escapeHtml(itemSummary)}</b></td></tr>` : ''}
  </table>

  <table cellpadding="3" cellspacing="0" width="100%" style="margin-top:8px;">
    <tr>
      <td width="64%" valign="top">
        <table cellpadding="3" cellspacing="0" width="100%" style="border-collapse:collapse; font-size:9pt;">
          <thead>
            <tr>
              <th width="18%" style="border:1px solid #222; text-align:center;"><b>Sr. No.</b></th>
              <th width="28%" style="border:1px solid #222; text-align:center;"><b>Gross Weight</b></th>
              <th width="27%" style="border:1px solid #222; text-align:center;"><b>Tare Weight</b></th>
              <th width="27%" style="border:1px solid #222; text-align:center;"><b>Net Weight</b></th>
            </tr>
          </thead>
          <tbody>
            ${tableRowsHtml}
            <tr>
              <td style="border:1px solid #222; text-align:center; font-weight:bold;">Total</td>
              <td style="border:1px solid #222; text-align:center; font-weight:bold;">${fmtNum(totalGross, 3)}</td>
              <td style="border:1px solid #222; text-align:center; font-weight:bold;">${fmtNum(totalTare, 3)}</td>
              <td style="border:1px solid #222; text-align:center; font-weight:bold;">${fmtNum(totalNet, 3)}</td>
            </tr>
          </tbody>
        </table>
      </td>
      <td width="36%" valign="bottom" align="center" style="font-size:9.5pt; line-height:1.6;">
        <b>Vehicle No.:</b> ${escapeHtml(vehicleNo)}<br><br><br><br><br>
        <b>For ${escapeHtml(vendorName.toUpperCase())}</b><br><br><br>
        (Authorised Signatory)
      </td>
    </tr>
  </table>
</body>
</html>`;
}

module.exports = {
  buildDispatchChallanHtml,
  generateDispatchPdf: (data) => render(buildDispatchChallanHtml(data)),
};
