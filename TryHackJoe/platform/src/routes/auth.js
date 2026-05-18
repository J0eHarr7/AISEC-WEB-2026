const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../models/db');
const router = express.Router();

// ── Register ────────────────────────────────────────────────────────
router.get('/register', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.render('register.html', { error: null });
});

router.post('/register', async (req, res) => {
  const { username, email, password, confirm } = req.body;

  if (!username || !email || !password)
    return res.render('register.html', { error: 'All fields are required.' });

  if (password !== confirm)
    return res.render('register.html', { error: 'Passwords do not match.' });

  if (password.length < 6)
    return res.render('register.html', { error: 'Password must be at least 6 characters.' });

  try {
    const hash = await bcrypt.hash(password, 10);
    db.run(
      'INSERT INTO users (username, email, password) VALUES (?, ?, ?)',
      [username, email, hash],
      function (err) {
        if (err) {
          if (err.message.includes('UNIQUE'))
            return res.render('register.html', { error: 'Username or email already taken.' });
          return res.render('register.html', { error: 'Registration failed.' });
        }
        req.session.user = { id: this.lastID, username, email };
        res.redirect('/dashboard');
      }
    );
  } catch (e) {
    res.render('register.html', { error: 'Server error.' });
  }
});

// ── Login ────────────────────────────────────────────────────────────
router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/dashboard');
  res.render('login.html', { error: null, next: req.query.next || '/dashboard' });
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  const next = req.body.next || '/dashboard';

  db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
    if (err || !user)
      return res.render('login.html', { error: 'Invalid credentials.', next });

    const valid = await bcrypt.compare(password, user.password);
    if (!valid)
      return res.render('login.html', { error: 'Invalid credentials.', next });

    req.session.user = { id: user.id, username: user.username, email: user.email };
    res.redirect(next);
  });
});

// ── Logout ───────────────────────────────────────────────────────────
router.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;
