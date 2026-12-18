const ExcelJS = require('exceljs');

function formatDateDash(value) {
  if (!value) return '';
  const str = value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  const m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return `${m[3]}-${m[2]}-${m[1]}`;
}

async function buildJobWorkWorkbook({ rows, rmStock, fgStock }) {
  const workbook = new ExcelJS.Workbook();

  // Sheet 1: Job Work Report
  const sheet = workbook.addWorksheet('Job Work Report');
  const headers = [
    'Sr. No.', 'Production No', 'Date', 'Vendor', 'JC No',
    'Input Raw Materials', 'Total Consumed', 'Total Scrap',
    'Produced Items', 'Total Produced', 'Remarks'
  ];
  const headerRow = sheet.addRow(headers);
  headerRow.font = { bold: true };

  rows.forEach((r, idx) => {
    sheet.addRow([
      idx + 1,
      r.production_no,
      formatDateDash(r.production_date),
      r.vendor_name || '',
      r.jc_no || 'General',
      r.input_details || '',
      Number(r.total_consumed || 0),
      Number(r.total_scrap || 0),
      r.output_details || '',
      Number(r.total_produced || 0),
      r.remarks || '',
    ]);
  });

  sheet.columns.forEach((col) => {
    col.width = 20;
  });

  // Sheet 2: Stock Summary
  const s2 = workbook.addWorksheet('Stock Summary');
  const t1 = s2.addRow(['Raw Material Stock at Vendor']);
  t1.font = { bold: true };

  const rmHeader = s2.addRow(['Raw Material', 'Unit', 'Received', 'Consumed', 'Scrap', 'Pending']);
  rmHeader.font = { bold: true };

  for (const rm of rmStock) {
    s2.addRow([
      rm.item_name,
      rm.unit_name,
      Number(rm.sent_qty || 0),
      Number(rm.consumed_qty || 0),
      Number(rm.scrap_qty || 0),
      Number(rm.balance_qty || 0),
    ]);
  }

  s2.addRow([]);
  s2.addRow([]);
  const t2 = s2.addRow(['Produced Items Stock at Vendor']);
  t2.font = { bold: true };

  const fgHeader = s2.addRow(['Produced Item', 'Unit', 'Total Produced', 'Returned to Self', 'Sent to Other Company', 'Ready Stock']);
  fgHeader.font = { bold: true };

  for (const fg of fgStock) {
    s2.addRow([
      fg.item_name,
      fg.unit_name,
      Number(fg.produced_qty || 0),
      Number(fg.returned_self_qty || 0),
      Number(fg.sent_other_qty || 0),
      Number(fg.balance_qty || 0),
    ]);
  }

  s2.columns.forEach((col) => {
    col.width = 22;
  });

  return workbook.xlsx.writeBuffer();
}

async function buildDispatchWorkbook({ rows }) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Dispatch Report');

  const headers = [
    'Sr. No.', 'Dispatch Date', 'From Vendor', 'Dispatch Type', 'Target Company',
    'Challan No', 'Main JC No', 'Main JC Date', 'PO No', 'PO Date', 'HSN/SAC Code',
    'Nature of Processing', 'Vehicle No', 'Item Name', 'Unit', 'No. of Spools',
    'Gross Weight', 'Tare Weight', 'Net Weight', 'Scrap Return',
    'Rate/Kg', 'Job Work Charge', 'CGST %', 'CGST Amt', 'SGST %', 'SGST Amt',
    'IGST %', 'IGST Amt', 'Total GST', 'Total Amount', 'Remarks'
  ];
  const headerRow = sheet.addRow(headers);
  headerRow.font = { bold: true };

  rows.forEach((r, idx) => {
    sheet.addRow([
      idx + 1,
      formatDateDash(r.dispatch_date),
      r.vendor_name || '',
      r.dispatch_type || '',
      r.target_company_name || '',
      r.challan_no || '',
      r.main_jc_no || '',
      formatDateDash(r.main_jc_date),
      r.po_no || '',
      formatDateDash(r.po_date),
      r.hsn_code || '',
      r.nature_of_processing || '',
      r.vehicle_no || '',
      r.item_name || '',
      r.unit_name || '',
      Number(r.no_of_spools || 0),
      Number(r.gross_weight || 0),
      Number(r.tare_weight || 0),
      Number(r.net_weight || 0),
      Number(r.scrap_return || 0),
      Number(r.job_work_rate || 0),
      Number(r.job_work_charge || 0),
      Number(r.cgst_percent || 0),
      Number(r.cgst_amount || 0),
      Number(r.sgst_percent || 0),
      Number(r.sgst_amount || 0),
      Number(r.igst_percent || 0),
      Number(r.igst_amount || 0),
      Number(r.gst_amount || 0),
      Number(r.total_amount || 0),
      r.remarks || '',
    ]);
  });

  sheet.columns.forEach((col) => {
    col.width = 18;
  });

  return workbook.xlsx.writeBuffer();
}

module.exports = { buildJobWorkWorkbook, buildDispatchWorkbook };
