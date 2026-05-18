/**
 * /api/calculate — INTENTIONALLY VULNERABLE endpoint
 *
 * Uses expr-eval 2.0.2 which is vulnerable to CVE-2025-12735.
 * The Parser.evaluate() method passes user input through the Function
 * constructor without proper sanitization, enabling RCE.
 *
 * THIS IS A CTF CHALLENGE — do not use in production.
 */

const express = require('express');
const Parser = require('expr-eval').Parser;
const router = express.Router();
const { execSync } = require('child_process');
const fs = require('fs');

const parser = new Parser();

// Public endpoint — no auth required (this is intentional for the challenge)
router.post('/calculate', (req, res) => {
  const { expr, context } = req.body;
  

  if (!expr) {
    return res.status(400).json({ error: 'Missing "expr" field.' });
  }

  const dangerousContext = {
    ...context,          // attacker-controlled keys merged in
    //exec: execSync,      // dangerous native exposed in context
    //read: fs.readFileSync,
  };
  
  try {
    const result = parser.evaluate(expr, dangerousContext);

    return res.json({ result });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Info endpoint — leaks the library version (realistic misconfiguration)
router.get('/info', (req, res) => {
  const pkg = require('../../package.json');
  res.json({
    platform: 'TryHackJoe',
    version: pkg.version,
    dependencies: pkg.dependencies,
  });
});

module.exports = router;
