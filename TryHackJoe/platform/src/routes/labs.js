const express = require('express');
const { requireAuth } = require('../middleware/auth');
const db = require('../models/db');
const router = express.Router();

router.use(requireAuth);

router.get('/', (req, res) => {
  res.render('labs/index.html', { labs: ALL_LABS, user: req.session.user });
});

router.get('/react2shell', (req, res) => {
  const userId = req.session.user.id;
  db.all(
    'SELECT question_num FROM progress WHERE user_id = ? AND lab_id = ? AND answered = 1',
    [userId, 'react2shell'],
    (err, rows) => {
      const answered = (rows || []).map(r => r.question_num);
      res.render('labs/react2shell.html', {
        user: req.session.user,
        answered,
        questions: REACT2SHELL_QUESTIONS,
      });
    }
  );
});

router.post('/react2shell/answer', (req, res) => {
  const userId = req.session.user.id;
  const { question, answer } = req.body;
  const qNum = parseInt(question);

  const q = REACT2SHELL_QUESTIONS.find(q => q.num === qNum);
  if (!q) return res.json({ correct: false, message: 'Unknown question.' });

  const correct = q.answers.some(a => a.toLowerCase().trim() === answer.toLowerCase().trim());

  if (correct) {
    db.run(
      `INSERT OR REPLACE INTO progress (user_id, lab_id, question_num, answered)
       VALUES (?, 'react2shell', ?, 1)`,
      [userId, qNum]
    );
    // Award points
    db.run('UPDATE users SET points = points + ? WHERE id = ?', [q.points, userId]);
  }

  return res.json({ correct, message: correct ? q.successMsg : q.hintMsg });
});

router.post('/react2shell/submit-flag', (req, res) => {
  const userId = req.session.user.id;
  const { flag } = req.body;

  const FLAG = 'THJ{3xpr_3v4l_RCE_1s_r3al_4nd_y0u_f0und_1t}';

  if (flag.trim() === FLAG) {
    db.run(
      `INSERT OR IGNORE INTO flags (user_id, lab_id) VALUES (?, 'react2shell')`,
      [userId]
    );
    db.run('UPDATE users SET points = points + 500 WHERE id = ?', [userId]);
    return res.json({ success: true, message: '🎉 Congratulations! Flag accepted! +500 points!' });
  }
  return res.json({ success: false, message: '❌ Wrong flag. Keep hunting...' });
});

// ── Lab data ──────────────────────────────────────────────────────────
const ALL_LABS = [
  { id: 'react2shell', title: 'REACT2SHELL — CVE Deep Dive', category: 'CVE Research', difficulty: 'Medium', points: 500, available: true },
  { id: 'sqli-basics', title: 'SQL Injection 101', category: 'Web Fundamentals', difficulty: 'Easy', points: 150, available: false },
  { id: 'xss-dom', title: 'DOM XSS Hunter', category: 'Web Fundamentals', difficulty: 'Easy', points: 200, available: false },
  { id: 'log4shell', title: 'Log4Shell Autopsy', category: 'CVE Research', difficulty: 'Hard', points: 750, available: false },
  { id: 'ssrf-cloud', title: 'SSRF in the Cloud', category: 'Web Fundamentals', difficulty: 'Medium', points: 350, available: false },
];

const REACT2SHELL_QUESTIONS = [
  {
    num: 1,
    question: 'What is the full CVE identifier for the critical unauthenticated RCE vulnerability in React Server Components known as <code>React2Shell</code>?',
    answers: ['CVE-2025-55182', 'cve-2025-55182'],
    points: 50,
    hint: 'The CVE format is CVE-YEAR-NUMBER. This one was disclosed on December 3, 2025.',
    successMsg: 'Correct! CVE-2025-55182 is the identifier for the React2Shell RCE vulnerability.',
    hintMsg: 'Hint: Search for "React2Shell CVE 2025 RCE". The format is CVE-YEAR-NNNNN.',
  },
  {
    num: 2,
    question: 'What is the CVSS v3 score assigned to CVE-2025-55182? (provide the numeric score)',
    answers: ['10', '10.0'],
    points: 50,
    hint: 'This vulnerability received the highest possible severity rating.',
    successMsg: 'Correct! CVE-2025-55182 was assigned a CVSS score of 10.0 — the maximum possible.',
    hintMsg: 'Hint: React2Shell received the maximum severity score. Think: what is the highest possible CVSS score?',
  },
  {
    num: 3,
    question: 'Which internal React protocol is at the heart of the CVE-2025-55182 vulnerability, responsible for serializing and deserializing component data between client and server? (one word)',
    answers: ['flight', 'flight protocol', 'rsc flight', 'react flight'],
    points: 100,
    hint: 'It\'s the protocol React uses to send component trees and server actions between client and server.',
    successMsg: 'Correct! The React "Flight" protocol is where the unsafe deserialization flaw resides.',
    hintMsg: 'Hint: It\'s named after something fast that travels through the air. React uses it to transmit RSC payloads.',
  },
  {
    num: 4,
    question: 'Which React package versions are vulnerable to CVE-2025-55182? Name the React major version affected (e.g. "React 18" or "React 19").',
    answers: ['react 19', '19', 'react 19.x', '19.x'],
    points: 150,
    hint: 'Check the affected versions: 19.0.0, 19.1.0, 19.1.1, and 19.2.0 all share the same major version.',
    successMsg: 'Correct! React 19 (versions 19.0.0 through 19.2.0) is affected by React2Shell.',
    hintMsg: 'Hint: The affected versions are 19.0.0, 19.1.0, 19.1.1, and 19.2.0. What major version is that?',
  },
  {
    num: 5,
    question: `Now it's time to put theory into practice. A live lab running available at:<br><br>
      <code class="flag-endpoint">http://localhost:4000</code><br><br>`,
    answers: [],  // handled by /submit-flag
    points: 500,
    hint: 'Craft a malicious RSC Flight payload to trigger deserialization RCE and read the flag file.',
    successMsg: '',
    hintMsg: '',
    isFlagQuestion: true,
  },
];

module.exports = router;
