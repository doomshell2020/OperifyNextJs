const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const cookieParser = require('cookie-parser');
const { CORS_ORIGINS } = require('./config/environment');

const authRoutes = require('./modules/auth/auth.routes');
const dashboardRoutes = require('./modules/dashboard/dashboard.routes');
const purchaseOrderRoutes = require('./modules/purchaseOrder/purchaseOrder.routes');
const vendorRoutes = require('./modules/vendor/vendor.routes');
const contractRoutes = require('./modules/contract/contract.routes');
const emdRoutes = require('./modules/emd/emd.routes');
const paymentRoutes = require('./modules/payment/payment.routes');
const quotationRoutes = require('./modules/quotation/quotation.routes');
const settingsRoutes = require('./modules/settings/settings.routes');
const indentRoutes = require('./modules/indent/indent.routes');
const indentpoRoutes = require('./modules/indentpo/indentpo.routes');
const designsheetRoutes = require('./modules/designsheet/designsheet.routes');
const grnInspectionRoutes = require('./modules/grnInspection/grnInspection.routes');
const grnRoutes = require('./modules/grn/grn.routes');
const stockRegisterRoutes = require('./modules/stockRegister/stockRegister.routes');
const jobChallanRoutes = require('./modules/jobChallan/jobChallan.routes');
const tenantMiddleware = require('./middleware/tenant');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// Standard Security & Utility Middlewares
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(cors({
  origin: CORS_ORIGINS,
  credentials: true,
  exposedHeaders: ['Content-Disposition']
}));
app.use(morgan('dev'));
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
// Static Files (for uploads like logos)
const path = require('path');
app.use('/public/designsheet', (req,res)=>res.status(404).json({message:'Use the authenticated Design Sheet download action.'}));
app.use('/public', express.static(path.join(__dirname, '../public')));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/purchase-orders', purchaseOrderRoutes);
app.use('/api/reports/po-raw-material-pending', require('./modules/purchaseOrder/pendingReport.routes'));
app.use('/api/reports/jc-material', require('./modules/jcReport/jcMaterial.routes'));
app.use('/api/reports/raw-material-tracking', require('./modules/jcReport/rawMaterialTracking.routes'));
app.use('/api/vendors', vendorRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/emd', emdRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/quotations', quotationRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/indents', indentRoutes);
app.use('/api/indentpo', indentpoRoutes);
app.use('/api/designsheets', designsheetRoutes);
app.use('/api/grn-inspection', grnInspectionRoutes);
app.use('/api/grn', grnRoutes);
app.use('/api/stock-register', stockRegisterRoutes);
app.use('/api/job-challan', jobChallanRoutes);
app.use('/api/jc-receive', require('./modules/jobReceive/jobReceive.routes'));
app.use('/api/job-work', require('./modules/jobWork/jobWork.routes'));
app.use('/api/gatepass', require('./modules/gatepass/gatepass.routes'));
app.use('/api/reverse-indent', require('./modules/reverseIndent/reverseIndent.routes'));
app.use('/api/production-orders', require('./modules/productionOrder/productionOrder.routes'));
app.use('/api/daily-sheets', require('./modules/dailySheet/dailySheet.routes'));
app.use('/api/maintenance', require('./modules/maintenance/maintenance.routes'));
app.use('/api/permission', require('./modules/permission/permission.routes'));

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date()
  });
});

// Centralized error boundary
app.use(errorHandler);

module.exports = app;
