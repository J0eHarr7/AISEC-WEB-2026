const express = require('express');
const router = express.Router();

router.get('/', (req, res) => {
  res.render('blog/index.html', { posts: BLOG_POSTS, user: res.locals.user });
});

router.get('/:slug', (req, res) => {
  const post = BLOG_POSTS.find(p => p.slug === req.params.slug);
  if (!post) return res.status(404).render('404.html');
  res.render('blog/post.html', { post, user: res.locals.user });
});

const BLOG_POSTS = [
  {
    slug: 'understanding-cve-2025-55182',
    title: 'Understanding CVE-2025-55182: React2Shell — RCE in React Server Components',
    date: '2025-12-05',
    author: 'Joe',
    readTime: '10 min',
    category: 'CVE Research',
    excerpt: 'A deep dive into how React\'s internal Flight protocol became a critical unauthenticated remote code execution vector — and how attackers weaponized it within hours of disclosure.',
    content: `
      <h2>What are React Server Components?</h2>
      <p>React Server Components (RSC) is a feature introduced in React 19 that allows parts of a React application 
      to be rendered on the server and streamed to the client. Frameworks like <code>Next.js</code>, 
      <code>React Router</code>, and <code>Waku</code> adopted RSC to improve performance by reducing 
      client-side JavaScript bundles.</p>

      <h2>The Flight Protocol</h2>
      <p>Internally, React uses a serialization format called the <strong>Flight protocol</strong> to transmit 
      component trees and server actions between the server and the browser. The server serializes UI state 
      into a structured payload that the client deserializes and renders. This mechanism was never designed 
      to handle untrusted or adversarially crafted input — and that assumption became the root cause of 
      CVE-2025-55182.</p>

      <h2>The Vulnerability</h2>
      <p>CVE-2025-55182, nicknamed <strong>React2Shell</strong> by the security community (a nod to Log4Shell), 
      is an <strong>unsafe deserialization vulnerability</strong> in the RSC Flight data-handling logic. 
      When the server processes an incoming RSC payload, it fails to validate the structure of the 
      deserialized object. An attacker can craft a malformed Flight payload that injects arbitrary logic 
      which the server then executes in a privileged Node.js context.</p>
      <p>What makes this especially dangerous is that <strong>no authentication is required</strong>. 
      A single HTTP request is enough to achieve full Remote Code Execution. The vulnerability affects 
      React versions <code>19.0.0</code>, <code>19.1.0</code>, <code>19.1.1</code>, and <code>19.2.0</code>, 
      and received a <strong>CVSS score of 10.0</strong> — the maximum possible severity.</p>
      <p>Applications are vulnerable even if they don't explicitly write server functions, 
      as long as RSC support is enabled — which is the default in a standard <code>create-next-app</code> 
      production build.</p>

      <h2>Proof of Concept</h2>
      <pre><code>POST /_rsc HTTP/1.1
Host: target.example.com
Content-Type: text/x-component

1:{"$$typeof":"$","type":"div","props":{"children":{"$$typeof":"$","type":{"$$typeof":"$F","value":"__WEBPACK_DEFAULT_EXPORT__"},"props":{"cmd":"cat /etc/passwd"}}}}</code></pre>
      <p>The server deserializes this crafted object and — due to missing validation in the Flight decoder — 
      executes the attacker-controlled code under the Node.js runtime with the privileges of the web server process.</p>

      <h2>Timeline</h2>
      <p>The vulnerability was discovered by <strong>Lachlan Davidson</strong> and responsibly disclosed 
      to the React team on November 29, 2025. A coordinated patch was shared with major cloud providers 
      before public disclosure on <strong>December 3, 2025</strong>. Within hours of disclosure, 
      automated scanners and threat actors were already probing internet-facing Next.js deployments. 
      By December 5, real-world compromises were confirmed by Wiz Research, Amazon Threat Intelligence, 
      and Google's Threat Intelligence Group (GTIG).</p>

      <h2>Who Was Targeted?</h2>
      <p>Post-exploitation activity observed in the wild included cryptocurrency mining (XMRig), 
      deployment of backdoors (HISONIC, COMPOOD), and downloaders (SNOWLIGHT). Nation-state groups 
      linked to China (Earth Lamia, Jackpot Panda) and Iran were among the first to operationalize 
      the exploit. The ShadowServer Foundation identified over <strong>165,000 vulnerable IP addresses</strong> 
      and 644,000 domains as of December 8, 2025.</p>

      <h2>Impact</h2>
      <p>Any application running React Server Components via an affected React 19 version is potentially 
      vulnerable to full server takeover — including credential theft, data exfiltration, lateral movement, 
      and persistent implants. Both Linux and Windows environments were confirmed impacted.</p>

      <h2>Remediation</h2>
      <p>Upgrade <code>react-server-dom-*</code> packages to the patched versions released on December 3, 2025. 
      If you use Next.js, upgrade to the patched Next.js release and verify your <code>package-lock.json</code> 
      reflects the fixed React dependencies. Applications that do not use RSC at all (e.g., Next.js Pages Router, 
      Edge Runtime only) are not affected. Deploy a WAF rule to block or alert on requests containing 
      anomalous <code>text/x-component</code> payloads in unexpected routes while patching is in progress.</p>
    `,
  },
  {
    slug: 'web-hacking-primer',
    title: 'Web Hacking Primer: Where to Start',
    date: '2025-02-14',
    author: 'Joe',
    readTime: '10 min',
    category: 'Beginners',
    excerpt: 'Starting your journey in web application security can feel overwhelming. This guide maps the terrain — from HTTP basics to your first bug bounty report.',
    content: `
      <h2>Start with the Fundamentals</h2>
      <p>Before you exploit anything, you need to understand how the web actually works. This means getting 
      comfortable with the <strong>HTTP request/response cycle</strong>: how a browser sends a GET or POST 
      request, what headers are included, and how the server responds with status codes, cookies, 
      and content. Tools like <strong>Burp Suite Community Edition</strong> or <strong>mitmproxy</strong> 
      let you intercept and inspect this traffic in real time — think of them as a magnifying glass 
      between your browser and the server.</p>

      <h2>Learn How Browsers Parse the Web</h2>
      <p>Modern browsers do a lot of heavy lifting: they parse HTML into a DOM tree, execute JavaScript, 
      apply CSS, and handle cookies and storage. Understanding this pipeline is key to finding 
      client-side vulnerabilities like <strong>Cross-Site Scripting (XSS)</strong>, where an attacker 
      injects malicious scripts into a page that other users then execute in their browsers. 
      Start by experimenting with the browser DevTools — the Network, Console, and Application tabs 
      are your best friends.</p>

      <h2>Core Vulnerability Classes to Know</h2>
      <p>The <a href="https://owasp.org/www-project-top-ten/" target="_blank">OWASP Top 10</a> is the 
      canonical starting point. Focus on understanding these categories first:</p>
      <ul>
        <li><strong>Injection</strong> (SQL, command, LDAP): user input interpreted as code or queries.</li>
        <li><strong>Broken Authentication</strong>: weak session management, predictable tokens, credential stuffing.</li>
        <li><strong>XSS</strong>: reflected, stored, and DOM-based variants.</li>
        <li><strong>Insecure Direct Object References (IDOR)</strong>: accessing resources you shouldn't by changing an ID.</li>
        <li><strong>Security Misconfiguration</strong>: exposed admin panels, default credentials, verbose error messages.</li>
        <li><strong>Deserialization</strong>: the class of bug behind CVE-2025-55182 (React2Shell) — sending crafted serialized objects to trick a server into executing code.</li>
      </ul>

      <h2>Practice in Safe Environments</h2>
      <p>Never test on live systems you don't own. Instead, use intentionally vulnerable apps built 
      for learning:</p>
      <ul>
        <li><strong>DVWA</strong> (Damn Vulnerable Web Application) — covers SQLi, XSS, file inclusion, and more.</li>
        <li><strong>HackTheBox</strong> and <strong>TryHackMe</strong> — gamified platforms with guided labs and real machines to root.</li>
        <li><strong>PortSwigger Web Security Academy</strong> — free, browser-based labs covering every major web vulnerability class with detailed theory.</li>
        <li><strong>PicoCTF</strong> — great for absolute beginners, with challenges in web, crypto, forensics, and binary exploitation.</li>
      </ul>

      <h2>Develop a Methodology</h2>
      <p>Good hackers are systematic. When you approach a target, follow a recon → map → test → exploit → 
      report loop. Start by understanding the application's attack surface: what endpoints exist, 
      what data does it accept, what technologies does it use (check response headers, JS source files, 
      and the <code>X-Powered-By</code> header). Then test each input methodically rather than 
      randomly firing payloads.</p>

      <h2>Build Your Toolkit</h2>
      <p>A minimal but effective starting toolkit includes: <strong>Burp Suite</strong> for intercepting 
      and modifying HTTP traffic, <strong>ffuf</strong> or <strong>gobuster</strong> for directory and 
      parameter fuzzing, <strong>nmap</strong> for port scanning, and <strong>sqlmap</strong> for 
      automated SQL injection testing. Pair these with a solid note-taking setup — 
      <strong>Obsidian</strong> or a simple markdown folder works well — so you can document 
      findings reproducibly.</p>

      <h2>From Learning to Earning</h2>
      <p>Once you're comfortable finding bugs in lab environments, bug bounty programs on 
      <strong>HackerOne</strong> and <strong>Bugcrowd</strong> let you apply your skills on real 
      targets with legal authorization. Start with programs that have a broad scope and clear 
      rules of engagement. A well-written vulnerability report — clear reproduction steps, 
      impact assessment, and a suggested fix — is as important as finding the bug itself.</p>
    `,
  },
  {
    slug: 'supply-chain-attacks-2025',
    title: 'Supply Chain Attacks in 2025: The Open Source Trust Crisis',
    date: '2025-01-28',
    author: 'Joe',
    readTime: '14 min',
    category: 'Threat Intelligence',
    excerpt: 'npm packages, PyPI libraries, and container base images are all vectors. Here\'s what happened in 2025, why the problem is accelerating, and what defenders can actually do about it.',
    content: `
      <h2>The Problem with Dependency Trees</h2>
      <p>Modern software is not written from scratch — it's assembled. A typical Node.js application 
      pulls in hundreds of transitive dependencies, many maintained by a single developer, often 
      unpaid and under no formal security obligation. When you run <code>npm install</code>, you're 
      implicitly trusting every author in that entire tree. In 2025, attackers have become expert 
      at exploiting that trust.</p>

      <h2>The Main Attack Vectors</h2>

      <h3>1. Typosquatting</h3>
      <p>Attackers publish packages with names nearly identical to popular ones — 
      <code>lodahs</code> instead of <code>lodash</code>, <code>cros</code> instead of <code>cors</code>. 
      Developers mistype a package name during setup, install the malicious version, 
      and their CI/CD pipeline quietly ships backdoored code to production. 
      In 2025, npm's automated scanning caught over 8,000 typosquatting packages, 
      but many slipped through for days before removal.</p>

      <h3>2. Dependency Confusion</h3>
      <p>First documented by Alex Birsan in 2021, dependency confusion attacks exploit the way 
      package managers resolve private vs. public package names. If an attacker publishes a public 
      package with the same name as a company's internal private package — but with a higher version 
      number — some package managers will fetch the public (malicious) one instead. 
      Several Fortune 500 companies were still vulnerable to this class of attack in 2025 
      despite years of public disclosure.</p>

      <h3>3. Account Takeover of Maintainers</h3>
      <p>Rather than creating a new malicious package, sophisticated attackers compromise the 
      credentials of an existing trusted maintainer and push a malicious update to a legitimate, 
      widely-used package. This is particularly dangerous because the package already has a 
      reputation and millions of weekly downloads. In 2025, phishing campaigns specifically 
      targeting npm and PyPI maintainers increased significantly, often leveraging fake 
      "security alert" emails impersonating registry administrators.</p>

      <h3>4. Malicious Updates to Abandoned Packages</h3>
      <p>Packages that haven't been updated in years are often still widely depended upon. 
      Attackers identify these orphaned packages, request maintainer access (sometimes successfully, 
      as registries have no strong vetting process), and push a malicious update. 
      The package's long history and download count give it false credibility.</p>

      <h2>2025 Notable Incidents</h2>
      <p>Several high-profile incidents shaped the supply chain threat landscape in 2025:</p>
      <ul>
        <li>A PyPI package used in data science pipelines was found to exfiltrate 
        <code>~/.ssh</code> and <code>~/.aws</code> credentials on installation, 
        impacting an estimated 40,000 developer machines before removal.</li>
        <li>A compromised Docker Hub base image for a popular Linux distribution was used 
        to ship a crypto-miner inside containers deployed by CI/CD systems across 
        multiple organizations, persisting through image rebuilds because it was baked 
        into a shared layer.</li>
        <li>The <code>expr-eval</code> npm package (CVE-2025-12735) demonstrated that 
        even math-evaluation utilities — seemingly low-risk — can become RCE vectors 
        when their sandboxing assumptions break down under adversarial input.</li>
      </ul>

      <h2>Why the Problem Is Accelerating</h2>
      <p>Three forces are compounding the supply chain risk in 2025. First, 
      <strong>AI-assisted development</strong> has dramatically increased the pace at which 
      developers install new dependencies — code suggestions often include <code>import</code> 
      statements for packages the developer has never audited. Second, the sheer 
      <strong>size of dependency trees</strong> continues to grow, making manual review 
      practically impossible. Third, <strong>registries remain under-resourced</strong>: 
      npm, PyPI, and RubyGems rely heavily on community-reported abuse, not proactive 
      behavioral analysis at publish time.</p>

      <h2>What Defenders Can Actually Do</h2>

      <h3>Lock and Audit Your Dependencies</h3>
      <p>Always commit <code>package-lock.json</code> or <code>yarn.lock</code> to version control 
      and use <code>npm ci</code> instead of <code>npm install</code> in CI pipelines. 
      This ensures reproducible builds and prevents silent version drift. 
      Run <code>npm audit</code> and tools like <strong>Snyk</strong>, <strong>Socket.dev</strong>, 
      or <strong>Dependabot</strong> on every pull request to surface known vulnerabilities 
      before they reach production.</p>

      <h3>Enforce MFA on Registry Accounts</h3>
      <p>If your team publishes packages, every maintainer account must have MFA enabled. 
      npm now requires MFA for packages with more than 500 weekly downloads, 
      but internal or less-popular packages often remain unprotected.</p>

      <h3>Use a Private Registry Mirror</h3>
      <p>Proxy public registries through a private mirror (e.g., Artifactory, Nexus, 
      AWS CodeArtifact). This lets you allowlist approved packages, scan for malware 
      before they reach developer machines, and avoid dependency confusion attacks 
      by controlling namespace resolution.</p>

      <h3>Apply Least Privilege to Build Environments</h3>
      <p>A malicious package that runs during <code>npm install</code> executes with 
      the privileges of the build process. Running CI builds in ephemeral, 
      network-restricted containers limits the blast radius — a compromised postinstall 
      script can't exfiltrate your cloud credentials if the build container has no 
      outbound internet access and no mounted secrets.</p>

      <h3>Monitor Runtime Behavior</h3>
      <p>Static analysis only catches known-bad signatures. Tools like 
      <strong>Falco</strong> (for containers) or eBPF-based runtime security platforms 
      can detect anomalous behavior at runtime — a Node.js process spawning 
      <code>sh</code> or making outbound connections to unexpected IPs is a strong 
      signal of compromise, regardless of whether the malicious package was 
      previously known.</p>

      <h2>The Bigger Picture</h2>
      <p>Supply chain attacks are attractive to adversaries precisely because they scale: 
      compromise one maintainer, reach millions of downstream users. 
      Until registries invest heavily in behavioral analysis at publish time, 
      and until organizations treat their dependency tree with the same scrutiny 
      they apply to their own code, the open source trust model will remain 
      a high-value target. The question in 2025 is no longer <em>if</em> 
      your dependencies will be used as an attack vector, but <em>when</em> — 
      and whether you'll have the visibility to detect it.</p>
    `,
  },
];

module.exports = router;
