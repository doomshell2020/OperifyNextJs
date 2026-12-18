const ExcelJS = require('exceljs');
const {formatQuantityColumns}=require('../../utils/quantityExcel');
const { QueryTypes } = require('sequelize');
const { logoSrc, date } = require('../../utils/legacyPdf');

async function workbookFor(db, name, columns, dailyDate) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns.map(([header,key,width])=>({header,key,width}));
  sheet.spliceRows(1,0,[],...(dailyDate ? [[]] : []));
  sheet.mergeCells(1,1,1,columns.length);
  const [site] = await db.query("SELECT * FROM sitesettings_details WHERE status='Y' LIMIT 1", {type:QueryTypes.SELECT});
  sheet.getCell('A1').value = site?.ac_holder || '';
  sheet.getCell('A1').font = {bold:true,size:14};
  sheet.getCell('A1').alignment = {horizontal:'center',vertical:'middle'};
  sheet.getRow(1).height = 50;
  const logo = logoSrc(site || {});
  if (logo) {
    const extension = logo.match(/^data:image\/(\w+)/)?.[1];
    if (['png','jpeg','gif'].includes(extension)) {
      const image = workbook.addImage({base64:logo,extension});
      sheet.addImage(image,{tl:{col:0,row:0},ext:{width:80,height:40}});
    }
  }
  sheet.getRow(dailyDate ? 3 : 2).font = {bold:true};
  if(dailyDate) {
    sheet.getCell('B2').value = `Date:${date(dailyDate)}`;
    sheet.getCell('B2').font = {bold:true};
    sheet.views = [{state:'frozen',ySplit:3}];
  }
  formatQuantityColumns(sheet,sheet.columns.filter(column=>['opening','received','issued','reverse','return_qty','dispatched','purchase_return','closing'].includes(column.key)).map(column=>column.key));
  return {workbook,sheet};
}
async function send(workbook,res,filename) {
  res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition',`attachment; filename="${filename}"`);
  res.setHeader('Cache-Control','max-age=0');
  await workbook.xlsx.write(res);
  res.end();
}
async function detailed(db,filters,rows,res) {
  const columns=[['#','sno',5],['Item ID','item_id',15],[filters.product_id ? 'DATE' : 'Date','date',15],
    ...(!filters.product_id ? [['Product Name','item_name',30],['Category','category_name',20]] : []),
    ['Opening Stock','opening',15],['Received Stock','received',15],['Dispatched Stock','dispatched',15],['Purchase Return','purchase_return',15],['Closing Stock','closing',15],
    ...(!filters.product_id ? [['Physical Stock','physical',15]] : [])];
  const {workbook,sheet}=await workbookFor(db,'Stock Register',columns);
  for (const key of ['opening','received','dispatched','purchase_return','closing']) {
    sheet.getColumn(key).numFmt = '0.00';
    sheet.getColumn(key).alignment = {horizontal:'left'};
  }
  rows.forEach((row,index)=>sheet.addRow({sno:index+1,item_id:row.item_id,date:date(row.date_range).replace(/\d{4}$/, year => year.slice(-2)),item_name:row.item_name,category_name:row.category_name,opening:Number(row.opening_stock),received:Number(row.received_stock),dispatched:Number(row.dispatched_stock),purchase_return:Number(row.purchase_return || 0),closing:Number(row.closing_stock),physical:''}));
  let filename = 'Export_Consolidated_Stock_Register.xlsx';
  if (filters.product_id) {
    const [product] = await db.query(`SELECT p.item_name,p.size_id,s.size_name FROM st_additem p
      LEFT JOIN st_sizemanager s ON s.id=p.size_id WHERE p.id=:id`, {
      replacements:{id:filters.product_id},type:QueryTypes.SELECT
    });
    const name = product ? product.item_name + (Number(product.size_id)!==6 && product.size_name ? ` (${product.size_name})` : '') : '';
    // Header-safe filename while preserving the legacy product-specific name.
    filename = `Export_Summary_Stock_Item${name ? '-'+name : ''}.xlsx`.replace(/[^\x20-\x7e]|["\\/]/g,'_');
  }
  await send(workbook,res,filename);
}
async function daily(db,filters,rows,res) {
  // PHP's export helpers use created < midnight for reverse/return, unlike its daily page.
  const extras = rows.length ? await db.query(`SELECT item_id,
    ROUND(SUM(CASE WHEN store_type='3' THEN quantity ELSE 0 END),2) AS reverse_qty,
    ROUND(SUM(CASE WHEN store_type='4' AND status!='N' THEN quantity ELSE 0 END),2) AS return_qty
    FROM st_stock_register WHERE created < :date AND item_id IN (:ids) GROUP BY item_id`,{replacements:{date:filters.date,ids:rows.map(row=>row.item_id)},type:QueryTypes.SELECT}) : [];
  const lookup=new Map(extras.map(row=>[String(row.item_id),row]));
  const columns=[['ID','item_id',8],['Product Name','item_name',50],['Category','category_name',15],['Opening Stock','opening',15],['Received Stock','received',15],['Issued Stock','issued',15],['Reverse Stock','reverse',15],['Return Stock','return_qty',15],['Closing Stock','closing',15]];
  const {workbook,sheet}=await workbookFor(db,'Daily Stock',columns,filters.date);
  for (const key of ['opening','received','issued','reverse','return_qty','closing']) {
    sheet.getColumn(key).numFmt = '0.00';
  }
  const sortedRows = [...rows].sort((a, b) =>
    String(a.category_name || '').localeCompare(String(b.category_name || '')) ||
    String(a.item_name || '').localeCompare(String(b.item_name || ''))
  );
  const hasCategories = (filters.category_ids || []).some(id => id && String(id).toLowerCase() !== 'all');
  for(const row of sortedRows) {
    const extra=lookup.get(String(row.item_id)) || {};
    const received=Number(row.received_stock),issued=Number(row.issued_stock),reverse=Number(extra.reverse_qty)||0,returned=Number(extra.return_qty)||0;
    if(!hasCategories && received===0 && issued===0 && reverse===0 && returned===0)continue;
    sheet.addRow({item_id:row.item_id,item_name:row.item_name,category_name:row.category_name,opening:received-issued,received,issued,reverse,return_qty:returned,closing:received-issued});
  }
  await send(workbook,res,`Stock_report-${filters.date}.xlsx`);
}
function monthLabel(value) {
  const [year,month] = value.split('-').map(Number);
  const start = new Date(Date.UTC(year,month-1,1));
  return `${start.toLocaleString('en-US',{month:'short',timeZone:'UTC'})}(1-${new Date(Date.UTC(year,month,0)).getUTCDate()})`;
}
async function monthly(db,filters,rows,res) {
  const columns=[['#','sno',5],['Item ID','item_id',15],['Month','month',15],['Product Name','item_name',30],['Category','category_name',20],
    ['Opening Stock','opening',15],['Received Stock','received',15],['Dispatched Stock','dispatched',15],['Closing Stock','closing',15],['Physical Stock','physical',15]];
  const {workbook,sheet}=await workbookFor(db,'Stock Register',columns);
  for (const key of ['opening','received','dispatched','closing']) {
    sheet.getColumn(key).numFmt = '0.00';
  }
  sheet.getCell('A1').font = {name:'Calibri',...sheet.getCell('A1').font};
  sheet.getRow(2).font = {name:'Calibri',size:11,bold:true};
  rows.forEach((row,index) => {
    const added=sheet.addRow({sno:index+1,item_id:row.item_id,month:monthLabel(row.month),item_name:row.item_name,category_name:row.category_name,
      opening:Number(row.opening_stock),received:Number(row.received_stock),dispatched:Number(row.dispatched_stock),closing:Number(row.closing_stock),physical:null});
    added.font={name:'Calibri',size:11};
  });
  sheet.autoFilter={from:'A2',to:`J${Math.max(2,sheet.rowCount)}`};
  sheet.views=[{state:'frozen',ySplit:2}];
  await send(workbook,res,`Month_wise_Stock_Register_${filters.year}${filters.month ? '_'+String(filters.month).padStart(2,'0') : ''}.xlsx`);
}
module.exports={detailed,daily,monthly,monthLabel};
