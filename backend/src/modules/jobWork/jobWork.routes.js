const express = require('express');
const authenticate = require('../../middleware/auth');
const tenantMiddleware = require('../../middleware/tenant');
const service = require('./jobWork.service');
const { generateDispatchPdf } = require('./jobWork.pdf');
const { buildJobWorkWorkbook, buildDispatchWorkbook } = require('./jobWork.excel');

const router = express.Router();
router.use(authenticate, tenantMiddleware);

const handle = (fn) => async (req, res, next) => {
  try {
    const data = await fn(req);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
};

router.get('/dashboard', handle((req) => service.getDashboard(req.dbName, req.query)));

router.get('/production/options', handle((req) => service.getProductionOptions(req.dbName, req.query)));
router.post('/production', handle((req) => service.createProduction(req.dbName, req.body)));
router.delete('/production/:id', handle((req) => service.deleteProduction(req.dbName, req.params.id)));

router.get('/dispatch/options', handle((req) => service.getDispatchOptions(req.dbName, req.query)));
router.post('/dispatch', handle((req) => service.createDispatch(req.dbName, req.body)));
router.delete('/dispatch/:id', handle((req) => service.deleteDispatch(req.dbName, req.params.id)));

router.get('/dispatch/:id/pdf', async (req, res, next) => {
  try {
    const data = await service.getDispatchPdfData(req.dbName, req.params.id);
    const pdf = await generateDispatchPdf(data);
    const challanNo = String(data.dispatch.challan_no || `DC-${data.dispatch.id}`).replace(/[^A-Za-z0-9\-_]/g, '-');
    const disposition = req.query.download ? 'attachment' : 'inline';
    res
      .type('pdf')
      .set('Content-Disposition', `${disposition}; filename="Job-Work-DC-${challanNo}.pdf"`)
      .end(pdf);
  } catch (err) {
    next(err);
  }
});

router.get('/export/job-work', async (req, res, next) => {
  try {
    const data = await service.getJobWorkExportData(req.dbName, req.query);
    const buf = await buildJobWorkWorkbook(data);
    res
      .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .set('Content-Disposition', 'attachment; filename="job-work-report.xlsx"')
      .end(Buffer.from(buf));
  } catch (err) {
    next(err);
  }
});

router.get('/export/dispatch', async (req, res, next) => {
  try {
    const data = await service.getDispatchExportData(req.dbName, req.query);
    const buf = await buildDispatchWorkbook(data);
    res
      .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .set('Content-Disposition', 'attachment; filename="job-work-dispatch-report.xlsx"')
      .end(Buffer.from(buf));
  } catch (err) {
    next(err);
  }
});

module.exports = router;
