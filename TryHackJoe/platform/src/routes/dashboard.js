const express = require('express');
const { requireAuth } = require('../middleware/auth');
const db = require('../models/db');
const router = express.Router();

router.use(requireAuth);

router.get('/', (req, res) => {
  const userId = req.session.user.id;
  db.all(
    'SELECT lab_id FROM flags WHERE user_id = ?',
    [userId],
    (err, completedLabs) => {
      const completed = (completedLabs || []).map(r => r.lab_id);
      res.render('dashboard/index.html', {
        user: req.session.user,
        completed,
        paths: LEARNING_PATHS,
        recentLabs: RECENT_LABS,
      });
    }
  );
});

router.get('/profile', (req, res) => {
  db.get('SELECT * FROM users WHERE id = ?', [req.session.user.id], (err, user) => {
    res.render('dashboard/profile.html', { user });
  });
});

// ── Static data ──────────────────────────────────────────────────────
const LEARNING_PATHS = [
  {
    id: 'web-fundamentals',
    title: 'Web Fundamentals',
    icon: '🌐',
    description: 'Master HTTP, cookies, sessions and the basics of web hacking.',
    labs: 8,
    difficulty: 'Beginner',
    color: '#00d4aa',
  },
  {
    id: 'cve-research',
    title: 'CVE Research',
    icon: '🔬',
    description: 'Deep-dive into real-world CVEs and understand their impact.',
    labs: 5,
    difficulty: 'Intermediate',
    color: '#ff6b35',
  },
  {
    id: 'reverse-engineering',
    title: 'Reverse Engineering',
    icon: '⚙️',
    description: 'Disassemble binaries and understand compiled code.',
    labs: 6,
    difficulty: 'Advanced',
    color: '#a855f7',
  },
  {
    id: 'osint',
    title: 'OSINT & Recon',
    icon: '🕵️',
    description: 'Find information that was never meant to be found.',
    labs: 4,
    difficulty: 'Beginner',
    color: '#3b82f6',
  },
];

const RECENT_LABS = [
  { id: 'react2shell', title: 'REACT2SHELL — CVE Deep Dive', category: 'CVE Research', difficulty: 'Medium', points: 500 },
  { id: 'sqli-basics', title: 'SQL Injection 101', category: 'Web Fundamentals', difficulty: 'Easy', points: 150 },
  { id: 'xss-dom', title: 'DOM XSS Hunter', category: 'Web Fundamentals', difficulty: 'Easy', points: 200 },
  { id: 'log4shell', title: 'Log4Shell Autopsy', category: 'CVE Research', difficulty: 'Hard', points: 750 },
];

module.exports = router;
