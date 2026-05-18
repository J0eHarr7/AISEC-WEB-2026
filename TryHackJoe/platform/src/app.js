const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const nunjucks = require('nunjucks');
const path = require('path');
const fs = require('fs');

const authRoutes = require('./routes/auth');
const dashboardRoutes = require('./routes/dashboard');
const labsRoutes = require('./routes/labs');
const blogRoutes = require('./routes/blog');
const apiRoutes = require('./routes/api');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Template engine ──────────────────────────────────────────────────
nunjucks.configure(path.join(__dirname, '../views'), {
  autoescape: true,
  express: app,
  noCache: true,
});
app.set('view engine', 'html');

// ── Middleware ───────────────────────────────────────────────────────
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, '../public')));
app.use(session({
  secret: process.env.SESSION_SECRET || 'dev-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 86400000 }
}));

// ── Auth middleware (attach user to res.locals) ──────────────────────
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

// ── Routes ───────────────────────────────────────────────────────────
app.use('/', authRoutes);
app.use('/dashboard', dashboardRoutes);
app.use('/labs', labsRoutes);
app.use('/blog', blogRoutes);
app.use('/api', apiRoutes);        // <-- VULNERABLE ENDPOINT

// ── Landing page ─────────────────────────────────────────────────────
app.get('/', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.render('index.html');
});

// ── 404 ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).render('404.html');
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[TryHackJoe] Platform running on http://0.0.0.0:${PORT}`);
});
