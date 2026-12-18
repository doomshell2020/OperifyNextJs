const router = require('express').Router();
const rawMaterialTracking = require('./rawMaterialTracking.service');
const auth = require('../../middleware/auth');
const tenant = require('../../middleware/tenant');

router.use(auth);
router.use((req, res, next) => req.user?.db ? next() : res.status(400).json({ success: false, error: { message: 'Select a company.' } }));
router.use(tenant);

router.get('/options', async (req, res, next) => {
  try {
    const data = await rawMaterialTracking.getOptions(req.dbPool);
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(req.query.limit, 10) || 50));
    const result = await rawMaterialTracking.getTrackingReport(req.dbPool, req.query, page, limit);
    res.json({ success: true, ...result });
  } catch (error) {
    next(error);
  }
});

router.get('/export', async (req, res, next) => {
  try {
    await rawMaterialTracking.exportExcel(req.dbPool, req.query, res);
  } catch (error) {
    if (res.headersSent) res.destroy(error);
    else next(error);
  }
});

module.exports = router;
