const { QueryTypes } = require('sequelize');
const { getTenantSequelize } = require('../../config/sequelize');
const { select, insert, positiveId, date, today, fail } = require('../jobChallan/legacyStore');

const round = (val, decimals = 3) => {
  const factor = Math.pow(10, decimals);
  return Math.round((Number(val || 0) + Number.EPSILON) * factor) / factor;
};

const ensuredDbs = new Set();

async function ensureDispatchColumns(db) {
  try {
    const cols = await select(db, 'SHOW COLUMNS FROM `job_work_dispatches`');
    const existing = new Set(cols.map((c) => c.Field));
    const needed = [
      ['challan_id', 'INT NULL AFTER `sub_contractors_id`'],
      ['main_jc_no', 'VARCHAR(100) NULL AFTER `challan_id`'],
      ['main_jc_date', 'DATE NULL AFTER `main_jc_no`'],
      ['po_no', 'VARCHAR(100) NULL AFTER `main_jc_date`'],
      ['po_date', 'DATE NULL AFTER `po_no`'],
      ['hsn_code', 'VARCHAR(50) NULL AFTER `po_date`'],
      ['nature_of_processing', 'VARCHAR(255) NULL AFTER `hsn_code`'],
      ['no_of_spools', 'INT NOT NULL DEFAULT 0 AFTER `item_id`'],
      ['gross_weight', 'DECIMAL(12,3) NOT NULL DEFAULT 0 AFTER `no_of_spools`'],
      ['tare_weight', 'DECIMAL(12,3) NOT NULL DEFAULT 0 AFTER `gross_weight`'],
      ['scrap_return', 'DECIMAL(12,3) NOT NULL DEFAULT 0 AFTER `qty`'],
      ['job_work_rate', 'DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER `scrap_return`'],
      ['job_work_charge', 'DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER `job_work_rate`'],
      ['cgst_percent', 'DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER `job_work_charge`'],
      ['cgst_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER `cgst_percent`'],
      ['sgst_percent', 'DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER `cgst_amount`'],
      ['sgst_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER `sgst_percent`'],
      ['igst_percent', 'DECIMAL(5,2) NOT NULL DEFAULT 0 AFTER `sgst_amount`'],
      ['igst_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER `igst_percent`'],
      ['gst_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER `igst_amount`'],
      ['total_amount', 'DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER `gst_amount`'],
    ];
    for (const [colName, definition] of needed) {
      if (!existing.has(colName)) {
        await db.query(`ALTER TABLE \`job_work_dispatches\` ADD COLUMN \`${colName}\` ${definition}`);
      }
    }
  } catch {
    // Ignore if table doesn't exist yet
  }
}

async function ensureTables(db, dbName) {
  if (ensuredDbs.has(dbName)) return;

  await db.query(`
    CREATE TABLE IF NOT EXISTS job_work_productions (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sub_contractors_id INT NOT NULL,
      challan_id INT NULL,
      production_no VARCHAR(50) NOT NULL,
      production_date DATE NOT NULL,
      remarks TEXT NULL,
      created DATETIME NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS job_work_production_inputs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      production_id INT NOT NULL,
      item_id INT NOT NULL,
      consumed_qty DECIMAL(12,3) NOT NULL DEFAULT 0,
      scrap_qty DECIMAL(12,3) NOT NULL DEFAULT 0,
      INDEX idx_jwp_in_prod (production_id),
      INDEX idx_jwp_in_item (item_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS job_work_production_outputs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      production_id INT NOT NULL,
      item_id INT NOT NULL,
      produced_qty DECIMAL(12,3) NOT NULL DEFAULT 0,
      INDEX idx_jwp_out_prod (production_id),
      INDEX idx_jwp_out_item (item_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await db.query(`
    CREATE TABLE IF NOT EXISTS job_work_dispatches (
      id INT AUTO_INCREMENT PRIMARY KEY,
      sub_contractors_id INT NOT NULL,
      challan_id INT NULL,
      main_jc_no VARCHAR(100) NULL,
      main_jc_date DATE NULL,
      po_no VARCHAR(100) NULL,
      po_date DATE NULL,
      hsn_code VARCHAR(50) NULL,
      nature_of_processing VARCHAR(255) NULL,
      dispatch_type ENUM('Return to Self', 'Other Company') NOT NULL DEFAULT 'Return to Self',
      target_company_name VARCHAR(255) NULL,
      challan_no VARCHAR(100) NULL,
      vehicle_no VARCHAR(50) NULL,
      dispatch_date DATE NOT NULL,
      item_id INT NOT NULL,
      no_of_spools INT NOT NULL DEFAULT 0,
      gross_weight DECIMAL(12,3) NOT NULL DEFAULT 0,
      tare_weight DECIMAL(12,3) NOT NULL DEFAULT 0,
      qty DECIMAL(12,3) NOT NULL DEFAULT 0,
      scrap_return DECIMAL(12,3) NOT NULL DEFAULT 0,
      job_work_rate DECIMAL(12,2) NOT NULL DEFAULT 0,
      job_work_charge DECIMAL(12,2) NOT NULL DEFAULT 0,
      cgst_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
      cgst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
      sgst_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
      sgst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
      igst_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
      igst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
      gst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
      total_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
      stock_register_id INT NULL,
      remarks TEXT NULL,
      created DATETIME NULL,
      INDEX idx_jwd_sub (sub_contractors_id),
      INDEX idx_jwd_item (item_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

  await ensureDispatchColumns(db);
  ensuredDbs.add(dbName);
}

async function hasSitesettingsShowJobWorkCol(db) {
  try {
    const cols = await select(db, "SHOW COLUMNS FROM `sitesettings_details` LIKE 'show_job_work'");
    return cols.length > 0;
  } catch {
    return false;
  }
}

async function getShowJobWork(db) {
  try {
    if (await hasSitesettingsShowJobWorkCol(db)) {
      const [setting] = await select(db, 'SELECT show_job_work FROM sitesettings_details LIMIT 1');
      if (setting && setting.show_job_work === 'N') return 'N';
      return 'Y';
    }
    const tables = await select(db, "SHOW TABLES LIKE 'job_work_settings'");
    if (tables.length > 0) {
      const [row] = await select(db, 'SELECT show_job_work FROM job_work_settings WHERE id = 1 LIMIT 1');
      if (row && row.show_job_work === 'N') return 'N';
    }
  } catch {
    // Default to enabled
  }
  return 'Y';
}

async function setShowJobWork(db, value) {
  const val = value === 'N' ? 'N' : 'Y';
  if (await hasSitesettingsShowJobWorkCol(db)) {
    await db.query('UPDATE `sitesettings_details` SET `show_job_work` = :val WHERE `sitesettings_id` = 1', {
      replacements: { val },
      type: QueryTypes.UPDATE,
    });
    return val;
  }
  await db.query(`
    CREATE TABLE IF NOT EXISTS job_work_settings (
      id INT PRIMARY KEY,
      show_job_work ENUM('Y', 'N') NOT NULL DEFAULT 'Y'
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);
  await db.query(
    `INSERT INTO job_work_settings (id, show_job_work) VALUES (1, :val)
     ON DUPLICATE KEY UPDATE show_job_work = :val`,
    { replacements: { val }, type: QueryTypes.INSERT }
  );
  return val;
}

async function checkModuleEnabled(db) {
  const show = await getShowJobWork(db);
  if (show === 'N') {
    fail('Job Work module is currently hidden in Admin Profile settings.', 403);
  }
}

async function resolveSubContractorId(db, requestedId) {
  if (requestedId && Number(requestedId) > 0) {
    return Number(requestedId);
  }
  const [first] = await select(
    db,
    `SELECT s.id
     FROM sub_contractors s
     ORDER BY (
       (SELECT COUNT(*) FROM job_challan_receives r WHERE r.sub_contractors_id = s.id)
       + (SELECT COUNT(*) FROM job_challans j WHERE j.sub_contractors_id = s.id)
     ) DESC, s.name ASC, s.id ASC
     LIMIT 1`
  );
  return first ? Number(first.id) : 0;
}

async function getSubContractors(db) {
  return select(db, 'SELECT id, name FROM sub_contractors ORDER BY name ASC');
}

async function getVendorRmStock(db, subId) {
  if (subId <= 0) return [];

  const recvRows = await select(
    db,
    `SELECT r.item_id, a.item_name, COALESCE(u.unit_name, 'Unit') AS unit_name,
            SUM(r.received_qty) AS received_qty
     FROM job_challan_receives r
     LEFT JOIN job_challans j ON j.id = r.challan_id
     INNER JOIN st_additem a ON a.id = r.item_id
     LEFT JOIN st_measurementunits u ON u.id = a.uom
     WHERE COALESCE(NULLIF(r.sub_contractors_id, 0), j.sub_contractors_id) = :subId
     GROUP BY r.item_id, a.item_name, u.unit_name`,
    { subId }
  );

  const consumedRows = await select(
    db,
    `SELECT pi.item_id, a.item_name, COALESCE(u.unit_name, 'Unit') AS unit_name,
            SUM(pi.consumed_qty) AS consumed_qty,
            SUM(pi.scrap_qty) AS scrap_qty
     FROM job_work_production_inputs pi
     INNER JOIN job_work_productions p ON p.id = pi.production_id
     INNER JOIN st_additem a ON a.id = pi.item_id
     LEFT JOIN st_measurementunits u ON u.id = a.uom
     WHERE p.sub_contractors_id = :subId
     GROUP BY pi.item_id, a.item_name, u.unit_name`,
    { subId }
  );

  const consumedMap = new Map();
  for (const c of consumedRows) {
    consumedMap.set(Number(c.item_id), c);
  }

  const itemsMap = new Map();
  for (const r of recvRows) {
    const iid = Number(r.item_id);
    const received = Number(r.received_qty || 0);
    const c = consumedMap.get(iid);
    const consumed = c ? Number(c.consumed_qty || 0) : 0;
    const scrap = c ? Number(c.scrap_qty || 0) : 0;
    const balance = round(received - consumed - scrap, 3);

    itemsMap.set(iid, {
      item_id: iid,
      item_name: r.item_name,
      unit_name: r.unit_name,
      sent_qty: round(received, 3),
      returned_qty: 0,
      consumed_qty: round(consumed, 3),
      scrap_qty: round(scrap, 3),
      balance_qty: balance,
    });
  }

  for (const [iid, c] of consumedMap.entries()) {
    if (!itemsMap.has(iid)) {
      const consumed = Number(c.consumed_qty || 0);
      const scrap = Number(c.scrap_qty || 0);
      itemsMap.set(iid, {
        item_id: iid,
        item_name: c.item_name,
        unit_name: c.unit_name,
        sent_qty: 0,
        returned_qty: 0,
        consumed_qty: round(consumed, 3),
        scrap_qty: round(scrap, 3),
        balance_qty: round(0 - consumed - scrap, 3),
      });
    }
  }

  return Array.from(itemsMap.values());
}

async function getVendorProducedStock(db, subId) {
  if (subId <= 0) return [];

  const prodRows = await select(
    db,
    `SELECT po.item_id, a.item_name, COALESCE(u.unit_name, 'Unit') AS unit_name,
            SUM(po.produced_qty) AS produced_qty
     FROM job_work_production_outputs po
     INNER JOIN job_work_productions p ON p.id = po.production_id
     INNER JOIN st_additem a ON a.id = po.item_id
     LEFT JOIN st_measurementunits u ON u.id = a.uom
     WHERE p.sub_contractors_id = :subId
     GROUP BY po.item_id, a.item_name, u.unit_name`,
    { subId }
  );

  const dispRows = await select(
    db,
    `SELECT d.item_id,
            SUM(CASE WHEN d.dispatch_type = 'Return to Self' THEN d.qty ELSE 0 END) AS returned_self_qty,
            SUM(CASE WHEN d.dispatch_type = 'Other Company' THEN d.qty ELSE 0 END) AS sent_other_qty
     FROM job_work_dispatches d
     WHERE d.sub_contractors_id = :subId
     GROUP BY d.item_id`,
    { subId }
  );

  const dispMap = new Map();
  for (const d of dispRows) {
    dispMap.set(Number(d.item_id), {
      returned_self_qty: Number(d.returned_self_qty || 0),
      sent_other_qty: Number(d.sent_other_qty || 0),
    });
  }

  return prodRows.map((p) => {
    const iid = Number(p.item_id);
    const produced = Number(p.produced_qty || 0);
    const disp = dispMap.get(iid) || { returned_self_qty: 0, sent_other_qty: 0 };
    const balance = round(produced - disp.returned_self_qty - disp.sent_other_qty, 3);
    return {
      item_id: iid,
      item_name: p.item_name,
      unit_name: p.unit_name,
      produced_qty: round(produced, 3),
      returned_self_qty: round(disp.returned_self_qty, 3),
      sent_other_qty: round(disp.sent_other_qty, 3),
      balance_qty: balance,
    };
  });
}

async function getVendorJcWiseRmStock(db, subId) {
  if (subId <= 0) return [];

  const jcRows = await select(
    db,
    `SELECT j.id AS challan_id, j.challan_no, j.jc_date, j.processing_type, j.status,
            i.item_id, a.item_name, COALESCE(u.unit_name, 'Unit') AS unit_name,
            SUM(i.quantity) AS sent_qty
     FROM job_challan_items i
     INNER JOIN job_challans j ON j.id = i.challan_id
     INNER JOIN st_additem a ON a.id = i.item_id
     LEFT JOIN st_measurementunits u ON u.id = a.uom
     WHERE j.sub_contractors_id = :subId
       AND COALESCE(j.status, '') NOT IN ('Cancelled', 'Deleted')
     GROUP BY j.id, j.challan_no, j.jc_date, j.processing_type, j.status,
              i.item_id, a.item_name, u.unit_name
     ORDER BY j.jc_date DESC, j.id DESC`,
    { subId }
  );

  const recvRows = await select(
    db,
    `SELECT r.challan_id, r.item_id, SUM(r.received_qty) AS received_qty
     FROM job_challan_receives r
     INNER JOIN job_challans j ON j.id = r.challan_id
     WHERE j.sub_contractors_id = :subId
     GROUP BY r.challan_id, r.item_id`,
    { subId }
  );
  const recvMap = new Map();
  for (const r of recvRows) {
    recvMap.set(`${r.challan_id}:${r.item_id}`, Number(r.received_qty || 0));
  }

  const prodRows = await select(
    db,
    `SELECT p.challan_id, pi.item_id,
            SUM(pi.consumed_qty) AS consumed_qty,
            SUM(pi.scrap_qty) AS scrap_qty
     FROM job_work_production_inputs pi
     INNER JOIN job_work_productions p ON p.id = pi.production_id
     WHERE p.sub_contractors_id = :subId AND p.challan_id IS NOT NULL
     GROUP BY p.challan_id, pi.item_id`,
    { subId }
  );
  const prodMap = new Map();
  for (const pr of prodRows) {
    prodMap.set(`${pr.challan_id}:${pr.item_id}`, {
      consumed_qty: Number(pr.consumed_qty || 0),
      scrap_qty: Number(pr.scrap_qty || 0),
    });
  }

  return jcRows.map((row) => {
    const key = `${row.challan_id}:${row.item_id}`;
    const sent = Number(row.sent_qty || 0);
    const received = recvMap.get(key) || 0;
    const pendingReceive = Math.max(0, round(sent - received, 3));
    const p = prodMap.get(key) || { consumed_qty: 0, scrap_qty: 0 };
    const pendingProd = round(received - p.consumed_qty - p.scrap_qty, 3);
    return {
      challan_id: Number(row.challan_id),
      challan_no: row.challan_no,
      jc_date: row.jc_date,
      processing_type: row.processing_type,
      item_id: Number(row.item_id),
      item_name: row.item_name,
      unit_name: row.unit_name,
      sent_qty: round(sent, 3),
      received_qty: round(received, 3),
      pending_receive_qty: pendingReceive,
      returned_qty: 0,
      consumed_qty: round(p.consumed_qty, 3),
      scrap_qty: round(p.scrap_qty, 3),
      pending_qty: pendingProd,
    };
  });
}

async function getJcsForVendor(db, subId, onlyReceived = false) {
  if (subId <= 0) return [];
  const localJcs = onlyReceived
    ? await select(
        db,
        `SELECT DISTINCT j.id, j.challan_no, j.jc_date, j.processing_type
         FROM job_challans j
         INNER JOIN job_challan_receives r ON r.challan_id = j.id
         WHERE j.sub_contractors_id = :subId
           AND COALESCE(j.status, '') NOT IN ('Cancelled', 'Deleted')
         ORDER BY j.id DESC`,
        { subId }
      )
    : await select(
        db,
        `SELECT id, challan_no, jc_date, processing_type
         FROM job_challans
         WHERE sub_contractors_id = :subId
           AND COALESCE(status, '') NOT IN ('Cancelled', 'Deleted')
         ORDER BY jc_date DESC, id DESC`,
        { subId }
      );

  const inManualJcs = await select(
    db,
    `SELECT DISTINCT
        COALESCE(NULLIF(r.challan_id, 0), r.id) AS id,
        COALESCE(NULLIF(r.reference_jc_no, ''), NULLIF(r.manual_challan_no, ''), CONCAT('RCV-', r.id)) AS challan_no,
        COALESCE(r.challan_date, r.receive_date) AS jc_date,
        '' AS processing_type
     FROM job_challan_receives r
     WHERE r.jc_type = 'In JC' OR r.is_manual = 1
     ORDER BY r.id DESC`
  );

  const jcs = [];
  const seen = new Set();
  for (const row of [...localJcs, ...inManualJcs]) {
    const k = `${row.id}:${row.challan_no}`;
    if (!seen.has(k)) {
      seen.add(k);
      jcs.push(row);
    }
  }
  return jcs;
}

async function getDashboard(dbName, query = {}) {
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const subContractors = await getSubContractors(db);
  const selectedSubId = await resolveSubContractorId(db, query.sub_contractors_id);

  const [rmStock, producedStock, jcWiseStock, productions, dispatches] = await Promise.all([
    getVendorRmStock(db, selectedSubId),
    getVendorProducedStock(db, selectedSubId),
    getVendorJcWiseRmStock(db, selectedSubId),
    select(
      db,
      `SELECT p.*, s.name AS vendor_name, jc.challan_no AS jc_no,
              (SELECT GROUP_CONCAT(CONCAT(a.item_name, ' (', ROUND(pi.consumed_qty, 2), ')') SEPARATOR ', ')
               FROM job_work_production_inputs pi
               JOIN st_additem a ON a.id = pi.item_id
               WHERE pi.production_id = p.id) AS input_summary,
              (SELECT GROUP_CONCAT(CONCAT(a.item_name, ' (', ROUND(po.produced_qty, 2), ')') SEPARATOR ', ')
               FROM job_work_production_outputs po
               JOIN st_additem a ON a.id = po.item_id
               WHERE po.production_id = p.id) AS output_summary
       FROM job_work_productions p
       LEFT JOIN sub_contractors s ON s.id = p.sub_contractors_id
       LEFT JOIN job_challans jc ON jc.id = p.challan_id
       WHERE p.sub_contractors_id = :subId
       ORDER BY p.production_date DESC, p.id DESC
       LIMIT 25`,
      { subId: selectedSubId }
    ),
    select(
      db,
      `SELECT d.*, s.name AS vendor_name, a.item_name, COALESCE(u.unit_name, 'Unit') AS unit_name
       FROM job_work_dispatches d
       LEFT JOIN sub_contractors s ON s.id = d.sub_contractors_id
       LEFT JOIN st_additem a ON a.id = d.item_id
       LEFT JOIN st_measurementunits u ON u.id = a.uom
       WHERE d.sub_contractors_id = :subId
       ORDER BY d.dispatch_date DESC, d.id DESC
       LIMIT 25`,
      { subId: selectedSubId }
    ),
  ]);

  const summary = {
    rm_sent: 0,
    rm_consumed: 0,
    rm_scrap: 0,
    rm_balance: 0,
    fg_produced: 0,
    fg_returned_self: 0,
    fg_sent_other: 0,
    fg_balance: 0,
  };
  for (const r of rmStock) {
    summary.rm_sent = round(summary.rm_sent + r.sent_qty, 3);
    summary.rm_consumed = round(summary.rm_consumed + r.consumed_qty, 3);
    summary.rm_scrap = round(summary.rm_scrap + r.scrap_qty, 3);
    summary.rm_balance = round(summary.rm_balance + r.balance_qty, 3);
  }
  for (const p of producedStock) {
    summary.fg_produced = round(summary.fg_produced + p.produced_qty, 3);
    summary.fg_returned_self = round(summary.fg_returned_self + p.returned_self_qty, 3);
    summary.fg_sent_other = round(summary.fg_sent_other + p.sent_other_qty, 3);
    summary.fg_balance = round(summary.fg_balance + p.balance_qty, 3);
  }

  return {
    subContractors,
    selectedSubId,
    rmStock,
    producedStock,
    jcWiseStock,
    summary,
    productions,
    dispatches,
  };
}

async function getProductionOptions(dbName, query = {}) {
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const subContractors = await getSubContractors(db);
  const selectedSubId = await resolveSubContractorId(db, query.sub_contractors_id);
  const [rmStock, jcs, allItems, lastProdRows] = await Promise.all([
    getVendorRmStock(db, selectedSubId),
    getJcsForVendor(db, selectedSubId, true),
    select(
      db,
      `SELECT a.id, a.item_name, a.itemtype, COALESCE(u.unit_name, 'Unit') AS unit_name
       FROM st_additem a
       LEFT JOIN st_measurementunits u ON u.id = a.uom
       WHERE a.status = 'Y'
       ORDER BY a.item_name ASC`
    ),
    select(db, 'SELECT id FROM job_work_productions ORDER BY id DESC LIMIT 1'),
  ]);

  const nextId = lastProdRows.length ? Number(lastProdRows[0].id) + 1 : 1;
  const nextProdNo = `JWP-${String(nextId).padStart(4, '0')}`;

  return {
    subContractors,
    selectedSubId,
    rmStock,
    jcs,
    allItems,
    nextProdNo,
  };
}

async function createProduction(dbName, payload = {}) {
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const subId = Number(payload.sub_contractors_id || 0);
  const challanId = payload.challan_id ? Number(payload.challan_id) : null;
  const prodNo = String(payload.production_no || '').trim();
  const prodDate = date(payload.production_date || today(), 'Production Date');
  const remarks = String(payload.remarks || '').trim();

  const validInputs = (Array.isArray(payload.inputs) ? payload.inputs : [])
    .map((i) => ({
      item_id: Number(i.item_id || 0),
      consumed_qty: Number(i.consumed_qty || 0),
      scrap_qty: Number(i.scrap_qty || 0),
    }))
    .filter((i) => i.item_id > 0 && (i.consumed_qty > 0 || i.scrap_qty > 0));

  const validOutputs = (Array.isArray(payload.outputs) ? payload.outputs : [])
    .map((o) => ({
      item_id: Number(o.item_id || 0),
      produced_qty: Number(o.produced_qty || 0),
    }))
    .filter((o) => o.item_id > 0 && o.produced_qty > 0);

  if (subId <= 0 || !validInputs.length || !validOutputs.length) {
    fail('Please select a Sub-Contractor, at least one Input Raw Material, and at least one Produced Output Item.');
  }
  if (!prodNo) {
    fail('Production No. is required.');
  }

  const freshRm = await getVendorRmStock(db, subId);
  const freshMap = new Map(freshRm.map((r) => [r.item_id, r]));
  for (const vi of validInputs) {
    const avail = freshMap.has(vi.item_id) ? freshMap.get(vi.item_id).balance_qty : 0;
    const needed = vi.consumed_qty + vi.scrap_qty;
    if (needed > avail + 0.001) {
      const name = freshMap.get(vi.item_id)?.item_name || `Item #${vi.item_id}`;
      fail(`Insufficient Raw Material at vendor for ${name}. Available: ${avail}, Entered (Consumed+Scrap): ${needed}`);
    }
  }

  return db.transaction(async (transaction) => {
    const prodId = await insert(
      db,
      'job_work_productions',
      {
        sub_contractors_id: subId,
        challan_id: challanId,
        production_no: prodNo,
        production_date: prodDate,
        remarks,
        created: new Date(),
      },
      transaction
    );

    for (const vi of validInputs) {
      await insert(
        db,
        'job_work_production_inputs',
        {
          production_id: prodId,
          item_id: vi.item_id,
          consumed_qty: vi.consumed_qty,
          scrap_qty: vi.scrap_qty,
        },
        transaction
      );
    }

    for (const vo of validOutputs) {
      await insert(
        db,
        'job_work_production_outputs',
        {
          production_id: prodId,
          item_id: vo.item_id,
          produced_qty: vo.produced_qty,
        },
        transaction
      );
    }

    return { id: prodId, production_no: prodNo };
  });
}

async function deleteProduction(dbName, id) {
  const prodId = positiveId(id);
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const [row] = await select(db, 'SELECT id, sub_contractors_id FROM job_work_productions WHERE id = :id', { id: prodId });
  if (!row) fail('Production entry not found.', 404);

  await db.transaction(async (transaction) => {
    await db.query('DELETE FROM job_work_production_inputs WHERE production_id = :id', { replacements: { id: prodId }, transaction });
    await db.query('DELETE FROM job_work_production_outputs WHERE production_id = :id', { replacements: { id: prodId }, transaction });
    await db.query('DELETE FROM job_work_productions WHERE id = :id', { replacements: { id: prodId }, transaction });
  });

  return { deleted: true, sub_contractors_id: row.sub_contractors_id };
}

async function getDispatchOptions(dbName, query = {}) {
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const subContractors = await getSubContractors(db);
  const selectedSubId = await resolveSubContractorId(db, query.sub_contractors_id);

  const [producedStock, jcs, fgCatalog] = await Promise.all([
    getVendorProducedStock(db, selectedSubId),
    getJcsForVendor(db, selectedSubId, false),
    select(
      db,
      `SELECT a.id AS item_id, a.item_name, a.itemtype, COALESCE(u.unit_name, 'Unit') AS unit_name
       FROM st_additem a
       LEFT JOIN st_measurementunits u ON u.id = a.uom
       WHERE a.status = 'Y'
       ORDER BY a.item_name ASC`
    ),
  ]);

  const prodBalanceMap = new Set(producedStock.map((ps) => ps.item_id));
  const dispatchItems = [...producedStock];
  for (const fg of fgCatalog) {
    const iid = Number(fg.item_id);
    if (!prodBalanceMap.has(iid)) {
      dispatchItems.push({
        item_id: iid,
        item_name: fg.item_name,
        unit_name: fg.unit_name,
        balance_qty: 0,
      });
    }
  }

  return {
    subContractors,
    selectedSubId,
    producedStock,
    dispatchItems,
    jcs,
  };
}

async function createDispatch(dbName, payload = {}) {
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const subId = Number(payload.sub_contractors_id || 0);
  const dispatchType = payload.dispatch_type === 'Other Company' ? 'Other Company' : 'Return to Self';
  const targetCompany = dispatchType === 'Other Company' ? String(payload.target_company_name || '').trim() : 'Self (Inward Stock)';
  const challanId = payload.challan_id ? Number(payload.challan_id) : null;
  const mainJcNo = String(payload.main_jc_no || '').trim();
  const mainJcDate = payload.main_jc_date ? date(payload.main_jc_date, 'Main JC Date') : null;
  const poNo = String(payload.po_no || '').trim();
  const poDate = payload.po_date ? date(payload.po_date, 'PO Date') : null;
  const hsnCode = String(payload.hsn_code || '').trim();
  const natureOfProcessing = String(payload.nature_of_processing || '').trim();
  const challanNo = String(payload.challan_no || '').trim();
  const vehicleNo = String(payload.vehicle_no || '').trim();
  const dispatchDate = date(payload.dispatch_date || today(), 'Dispatch Date');
  const scrapReturn = round(Math.max(0, Number(payload.scrap_return || 0)), 3);
  const jobWorkRate = round(Math.max(0, Number(payload.job_work_rate || 0)), 2);
  const jobWorkCharge = round(Math.max(0, Number(payload.job_work_charge || 0)), 2);
  const cgstPercent = round(Math.max(0, Number(payload.cgst_percent || 0)), 2);
  const cgstAmount = round(Math.max(0, Number(payload.cgst_amount || 0)), 2);
  const sgstPercent = round(Math.max(0, Number(payload.sgst_percent || 0)), 2);
  const sgstAmount = round(Math.max(0, Number(payload.sgst_amount || 0)), 2);
  const igstPercent = round(Math.max(0, Number(payload.igst_percent || 0)), 2);
  const igstAmount = round(Math.max(0, Number(payload.igst_amount || 0)), 2);
  const gstAmount = round(cgstAmount + sgstAmount + igstAmount, 2);
  const totalAmount = round(jobWorkCharge + gstAmount, 2);
  const remarks = String(payload.remarks || '').trim();

  if (dispatchType === 'Other Company' && !targetCompany) {
    fail('Please enter Target Company Name for Other Company dispatch.');
  }

  const validItems = [];
  for (const it of Array.isArray(payload.items) ? payload.items : []) {
    const iid = Number(it.item_id || 0);
    const gross = Number(it.gross_weight || 0);
    const tare = Number(it.tare_weight || 0);
    const net = round(gross - tare, 3);
    if (iid > 0 && gross > 0) {
      if (tare < 0 || net <= 0) {
        fail('Net Weight (Gross Weight - Tare Weight) must be greater than 0.');
      }
      validItems.push({
        item_id: iid,
        no_of_spools: Math.max(0, parseInt(it.no_of_spools || 0, 10) || 0),
        gross_weight: round(gross, 3),
        tare_weight: round(tare, 3),
        qty: net,
      });
    }
  }

  if (subId <= 0 || !validItems.length) {
    fail('Please select a Sub-Contractor and at least one Produced Item with Gross Weight > 0.');
  }

  const freshProd = await getVendorProducedStock(db, subId);
  const prodMap = new Map(freshProd.map((p) => [p.item_id, p]));

  for (const vi of validItems) {
    const iid = vi.item_id;
    let avail = prodMap.has(iid) ? prodMap.get(iid).balance_qty : 0;

    if (vi.qty > avail + 0.001 && challanId) {
      const [jcProdRow] = await select(
        db,
        `SELECT COALESCE(SUM(po.produced_qty), 0) AS qty
         FROM job_work_production_outputs po
         INNER JOIN job_work_productions p ON p.id = po.production_id
         WHERE p.challan_id = :cid AND po.item_id = :iid`,
        { cid: challanId, iid }
      );
      const [jcDispRow] = await select(
        db,
        `SELECT COALESCE(SUM(d.qty), 0) AS qty
         FROM job_work_dispatches d
         WHERE d.challan_id = :cid AND d.item_id = :iid`,
        { cid: challanId, iid }
      );
      avail = Math.max(avail, round(Number(jcProdRow?.qty || 0) - Number(jcDispRow?.qty || 0), 3));
    }

    if (vi.qty > avail + 0.001) {
      const [allProdRow] = await select(
        db,
        `SELECT COALESCE(SUM(po.produced_qty), 0) AS qty
         FROM job_work_production_outputs po
         WHERE po.item_id = :iid`,
        { iid }
      );
      const [allDispRow] = await select(
        db,
        `SELECT COALESCE(SUM(d.qty), 0) AS qty
         FROM job_work_dispatches d
         WHERE d.item_id = :iid`,
        { iid }
      );
      avail = Math.max(avail, round(Number(allProdRow?.qty || 0) - Number(allDispRow?.qty || 0), 3));
    }

    if (vi.qty > avail + 0.001) {
      let name = prodMap.get(iid)?.item_name;
      if (!name) {
        const [itemRow] = await select(db, 'SELECT item_name FROM st_additem WHERE id = :iid LIMIT 1', { iid });
        name = itemRow ? itemRow.item_name : `Item #${iid}`;
      }
      fail(`Insufficient Produced Stock at vendor for ${name}. Available: ${avail}, Requested: ${vi.qty}`);
    }
  }

  return db.transaction(async (transaction) => {
    const createdAt = new Date();
    const insertedIds = [];
    for (let idx = 0; idx < validItems.length; idx++) {
      const vi = validItems[idx];
      const isFirst = idx === 0;
      let stockRegId = null;

      if (dispatchType === 'Return to Self') {
        stockRegId = await insert(
          db,
          'st_stock_register',
          {
            indent_id: 0,
            contract_id: 0,
            item_id: vi.item_id,
            quantity: vi.qty,
            finishedproduct_id: 0,
            issue_date: dispatchDate,
            store_type: '1',
            sub_contractors_id: subId,
            added_time: createdAt,
            status: 'Y',
          },
          transaction
        );
      }

      const id = await insert(
        db,
        'job_work_dispatches',
        {
          sub_contractors_id: subId,
          challan_id: challanId,
          main_jc_no: mainJcNo || null,
          main_jc_date: mainJcDate,
          po_no: poNo || null,
          po_date: poDate,
          hsn_code: hsnCode || null,
          nature_of_processing: natureOfProcessing || null,
          dispatch_type: dispatchType,
          target_company_name: targetCompany,
          challan_no: challanNo || null,
          vehicle_no: vehicleNo || null,
          dispatch_date: dispatchDate,
          item_id: vi.item_id,
          no_of_spools: vi.no_of_spools,
          gross_weight: vi.gross_weight,
          tare_weight: vi.tare_weight,
          qty: vi.qty,
          scrap_return: isFirst ? scrapReturn : 0,
          job_work_rate: jobWorkRate,
          job_work_charge: isFirst ? jobWorkCharge : 0,
          cgst_percent: cgstPercent,
          cgst_amount: isFirst ? cgstAmount : 0,
          sgst_percent: sgstPercent,
          sgst_amount: isFirst ? sgstAmount : 0,
          igst_percent: igstPercent,
          igst_amount: isFirst ? igstAmount : 0,
          gst_amount: isFirst ? gstAmount : 0,
          total_amount: isFirst ? totalAmount : 0,
          stock_register_id: stockRegId,
          remarks,
          created: createdAt,
        },
        transaction
      );
      insertedIds.push(id);
    }

    return { ids: insertedIds };
  });
}

async function deleteDispatch(dbName, id) {
  const dispId = positiveId(id);
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const [row] = await select(
    db,
    'SELECT id, sub_contractors_id, stock_register_id FROM job_work_dispatches WHERE id = :id',
    { id: dispId }
  );
  if (!row) fail('Dispatch entry not found.', 404);

  await db.transaction(async (transaction) => {
    if (row.stock_register_id) {
      await db.query('DELETE FROM st_stock_register WHERE id = :sid', {
        replacements: { sid: Number(row.stock_register_id) },
        transaction,
      });
    }
    await db.query('DELETE FROM job_work_dispatches WHERE id = :id', {
      replacements: { id: dispId },
      transaction,
    });
  });

  return { deleted: true, sub_contractors_id: row.sub_contractors_id };
}

async function getDispatchPdfData(dbName, id) {
  const dispId = positiveId(id);
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const [dispatch] = await select(
    db,
    `SELECT d.*,
            s.name AS vendor_name,
            s.address AS vendor_address,
            s.gst_no AS vendor_gst,
            a.item_name,
            COALESCE(u.unit_name, 'Kg') AS unit_name
     FROM job_work_dispatches d
     LEFT JOIN sub_contractors s ON s.id = d.sub_contractors_id
     LEFT JOIN st_additem a ON a.id = d.item_id
     LEFT JOIN st_measurementunits u ON u.id = a.uom
     WHERE d.id = :id
     LIMIT 1`,
    { id: dispId }
  );
  if (!dispatch) fail('Dispatch entry not found.', 404);

  let items;
  if (dispatch.challan_no) {
    items = await select(
      db,
      `SELECT d.*, a.item_name, COALESCE(u.unit_name, 'Kg') AS unit_name
       FROM job_work_dispatches d
       LEFT JOIN st_additem a ON a.id = d.item_id
       LEFT JOIN st_measurementunits u ON u.id = a.uom
       WHERE d.sub_contractors_id = :subId
         AND d.challan_no = :cno
         AND d.dispatch_date = :ddate
       ORDER BY d.id ASC`,
      {
        subId: dispatch.sub_contractors_id,
        cno: dispatch.challan_no,
        ddate: dispatch.dispatch_date,
      }
    );
  } else if (dispatch.created) {
    items = await select(
      db,
      `SELECT d.*, a.item_name, COALESCE(u.unit_name, 'Kg') AS unit_name
       FROM job_work_dispatches d
       LEFT JOIN st_additem a ON a.id = d.item_id
       LEFT JOIN st_measurementunits u ON u.id = a.uom
       WHERE d.sub_contractors_id = :subId
         AND d.dispatch_date = :ddate
         AND d.created = :createdAt
       ORDER BY d.id ASC`,
      {
        subId: dispatch.sub_contractors_id,
        ddate: dispatch.dispatch_date,
        createdAt: dispatch.created,
      }
    );
  } else {
    items = [dispatch];
  }

  let jcBalanceWeight = null;
  if (dispatch.challan_id) {
    const jcStock = await getVendorJcWiseRmStock(db, Number(dispatch.sub_contractors_id));
    let balSum = 0;
    let foundJc = false;
    for (const jcRow of jcStock) {
      if (Number(jcRow.challan_id) === Number(dispatch.challan_id)) {
        balSum += Number(jcRow.pending_qty || 0);
        foundJc = true;
      }
    }
    if (foundJc) {
      jcBalanceWeight = round(balSum, 3);
    }
  }

  const [sitesetting] = await select(db, 'SELECT * FROM sitesettings LIMIT 1');
  const [siteDetails] = await select(db, "SELECT * FROM sitesettings_details WHERE status = 'Y' LIMIT 1");

  return { dispatch, items, jcBalanceWeight, sitesetting, siteDetails };
}

async function getJobWorkExportData(dbName, query = {}) {
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const subId = await resolveSubContractorId(db, query.sub_contractors_id);
  const [rows, rmStock, fgStock] = await Promise.all([
    select(
      db,
      `SELECT p.production_no, p.production_date, s.name AS vendor_name, jc.challan_no AS jc_no,
              (SELECT GROUP_CONCAT(CONCAT(a.item_name, ' (Consumed: ', ROUND(pi.consumed_qty, 3), ', Scrap: ', ROUND(pi.scrap_qty, 3), ')') SEPARATOR '; ')
               FROM job_work_production_inputs pi
               JOIN st_additem a ON a.id = pi.item_id
               WHERE pi.production_id = p.id) AS input_details,
              (SELECT COALESCE(SUM(pi.consumed_qty), 0) FROM job_work_production_inputs pi WHERE pi.production_id = p.id) AS total_consumed,
              (SELECT COALESCE(SUM(pi.scrap_qty), 0) FROM job_work_production_inputs pi WHERE pi.production_id = p.id) AS total_scrap,
              (SELECT GROUP_CONCAT(CONCAT(a.item_name, ' (', ROUND(po.produced_qty, 3), ')') SEPARATOR '; ')
               FROM job_work_production_outputs po
               JOIN st_additem a ON a.id = po.item_id
               WHERE po.production_id = p.id) AS output_details,
              (SELECT COALESCE(SUM(po.produced_qty), 0) FROM job_work_production_outputs po WHERE po.production_id = p.id) AS total_produced,
              p.remarks
       FROM job_work_productions p
       LEFT JOIN sub_contractors s ON s.id = p.sub_contractors_id
       LEFT JOIN job_challans jc ON jc.id = p.challan_id
       WHERE p.sub_contractors_id = :subId
       ORDER BY p.production_date DESC, p.id DESC`,
      { subId }
    ),
    getVendorRmStock(db, subId),
    getVendorProducedStock(db, subId),
  ]);

  return { rows, rmStock, fgStock };
}

async function getDispatchExportData(dbName, query = {}) {
  const db = await getTenantSequelize(dbName);
  await checkModuleEnabled(db);
  await ensureTables(db, dbName);

  const subId = await resolveSubContractorId(db, query.sub_contractors_id);
  const rows = await select(
    db,
    `SELECT d.dispatch_date, s.name AS vendor_name, d.dispatch_type, d.target_company_name,
            d.challan_no, d.main_jc_no, d.main_jc_date, d.po_no, d.po_date, d.hsn_code,
            d.nature_of_processing, d.vehicle_no, a.item_name, COALESCE(u.unit_name, 'Unit') AS unit_name,
            d.no_of_spools, d.gross_weight, d.tare_weight, d.qty AS net_weight, d.scrap_return,
            d.job_work_rate, d.job_work_charge, d.cgst_percent, d.cgst_amount,
            d.sgst_percent, d.sgst_amount, d.igst_percent, d.igst_amount,
            d.gst_amount, d.total_amount, d.remarks
     FROM job_work_dispatches d
     LEFT JOIN sub_contractors s ON s.id = d.sub_contractors_id
     LEFT JOIN st_additem a ON a.id = d.item_id
     LEFT JOIN st_measurementunits u ON u.id = a.uom
     WHERE d.sub_contractors_id = :subId
     ORDER BY d.dispatch_date DESC, d.id DESC`,
    { subId }
  );
  return { rows };
}

module.exports = {
  getShowJobWork,
  setShowJobWork,
  getDashboard,
  getProductionOptions,
  createProduction,
  deleteProduction,
  getDispatchOptions,
  createDispatch,
  deleteDispatch,
  getDispatchPdfData,
  getJobWorkExportData,
  getDispatchExportData,
};
