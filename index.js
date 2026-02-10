// Load environment variables
require('dotenv').config();

const express = require('express');
const expressLayouts = require('express-ejs-layouts');
const session = require('express-session');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;

// ============================================
// View Engine Configuration
// ============================================
app.use(expressLayouts);
app.set('view engine', 'ejs');
app.set('views', './views');
app.set('layout', 'layouts/layout');

// ============================================
// Middleware Setup
// ============================================
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Session Middleware
app.use(session({
  secret: process.env.SESSION_SECRET || 'your-secret-key-change-in-production',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 24 // 24 hours
  }
}));

// Static Files
app.use(express.static('public'));

// ============================================
// Routes
// ============================================
// Serve translations.json for language switching
app.get('/translations.json', (req, res) => {
  res.sendFile('./public/translations.json', { root: __dirname });
});

// Serve location JSON data
app.get('/location/:filename', (req, res) => {
  res.sendFile('./public/location/' + req.params.filename, { root: __dirname });
});

// Home page
app.get('/', (req, res) => {
  res.render('index', {
    title: 'RMAS - Home',
    message: 'Welcome to Rashtriya Manav Adhikar Sangathan'
  });
});

// Join/Registration page
const joinRoutes = require('./routes/join');
app.use('/', joinRoutes);

// Auth Routes
const authRoutes = require('./routes/auth');
app.use('/', authRoutes);

// Admin Routes
const adminRoutes = require('./routes/admin');
app.use('/admin', adminRoutes);

// ============================================
// Error Handling
// ============================================
app.use((req, res) => {
  res.status(404).render('error', {
    title: 'Page Not Found',
    message: 'Page not found',
    error: { status: 404 }
  });
});

// ============================================
// Start Server
// ============================================
app.listen(PORT, () => {
  console.log(`🚀 RMAS Server is running on http://localhost:${PORT}`);
  console.log(`✓ Visit http://localhost:${PORT}/login to start`);
  console.log(`✓ Visit http://localhost:${PORT}/join to register`);
});
