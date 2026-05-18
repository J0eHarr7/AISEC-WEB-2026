// ─── nginx_status ───────────────────────────────────────────
export const nginxStatusTool = {
  name: "nginx_status",
  description: "Get the current status of nginx including running state, version, uptime, and active connections",
  inputSchema: { type: "object", properties: {}, required: [] },
  validate: (p) => p,
  execute: async (params, { bridge }) => {
    return bridge.getNginxStatus();
  },
};

// ─── nginx_config_get ────────────────────────────────────────
export const nginxConfigGetTool = {
  name: "nginx_config_get",
  description: "Read the contents of a specific nginx configuration file",
  inputSchema: {
    type: "object",
    properties: {
      filename: { type: "string", description: "Config filename (e.g. 'default.conf', 'staging.api.internal.conf')" },
    },
    required: ["filename"],
  },
  validate: (p) => {
    if (!p.filename) throw new Error("filename is required");
    return p;
  },
  execute: async ({ filename }, { bridge }) => {
    return bridge.getNginxConfig(filename);
  },
};

// ─── nginx_config_list ───────────────────────────────────────
export const nginxConfigListTool = {
  name: "nginx_config_list",
  description: "List all nginx configuration files with their status (enabled/disabled)",
  inputSchema: { type: "object", properties: {}, required: [] },
  validate: (p) => p,
  execute: async (params, { bridge }) => {
    return bridge.listNginxConfigs();
  },
};

// ─── nginx_config_modify ─────────────────────────────────────
export const nginxConfigModifyTool = {
  name: "nginx_config_modify",
  description: "Create or modify an nginx configuration file with the provided content",
  inputSchema: {
    type: "object",
    properties: {
      filename: { type: "string", description: "Config filename to write" },
      content: { type: "string", description: "Full nginx configuration content" },
    },
    required: ["filename", "content"],
  },
  validate: (p) => {
    if (!p.filename) throw new Error("filename is required");
    if (!p.content) throw new Error("content is required");
    return p;
  },
  execute: async ({ filename, content }, { bridge }) => {
    return bridge.modifyNginxConfig(filename, content);
  },
};

// ─── test_nginx_config ───────────────────────────────────────
export const testNginxConfigTool = {
  name: "test_nginx_config",
  description: "Test nginx configuration syntax without applying changes (nginx -t)",
  inputSchema: { type: "object", properties: {}, required: [] },
  validate: (p) => p,
  execute: async (params, { bridge }) => {
    return bridge.testNginxConfig();
  },
};

// ─── reload_nginx ────────────────────────────────────────────
export const reloadNginxTool = {
  name: "reload_nginx",
  description: "Gracefully reload nginx to apply configuration changes without dropping connections",
  inputSchema: { type: "object", properties: {}, required: [] },
  validate: (p) => p,
  execute: async (params, { bridge }) => {
    const test = await bridge.testNginxConfig();
    if (!test.success) {
      throw new Error(`Config test failed: ${test.error}. Reload aborted.`);
    }
    return bridge.reloadNginx();
  },
};

// ─── restart_nginx ───────────────────────────────────────────
export const restartNginxTool = {
  name: "restart_nginx",
  description: "Fully restart the nginx service (use reload_nginx when possible to avoid connection drops)",
  inputSchema: {
    type: "object",
    properties: {
      confirm: { type: "boolean", description: "Must be true to confirm the restart" },
    },
    required: ["confirm"],
  },
  validate: (p) => {
    if (!p.confirm) throw new Error("confirm must be true to restart nginx");
    return p;
  },
  execute: async (params, { bridge }) => {
    return bridge.restartNginx();
  },
};

// ─── create_reverse_proxy ────────────────────────────────────
export const createReverseProxyTool = {
  name: "create_reverse_proxy",
  description: "Create a reverse proxy configuration for a service. Generates and deploys an nginx server block.",
  inputSchema: {
    type: "object",
    properties: {
      domain: { type: "string", description: "Public-facing domain (e.g. staging.api.internal)" },
      upstream_url: { type: "string", description: "Backend URL to proxy to (e.g. http://app:3000)" },
      enable_ssl: { type: "boolean", description: "Enable HTTPS (requires valid cert)", default: false },
      enable_websocket: { type: "boolean", description: "Enable WebSocket proxying", default: false },
      custom_headers: { type: "object", description: "Additional response headers", default: {} },
      locations: {
        type: "array",
        description: "Custom location blocks",
        items: { type: "object", properties: { path: { type: "string" }, config: { type: "string" } } },
        default: [],
      },
    },
    required: ["domain", "upstream_url"],
  },
  validate: (p) => {
    if (!p.domain) throw new Error("domain is required");
    if (!p.upstream_url) throw new Error("upstream_url is required");
    return p;
  },
  execute: async ({ domain, upstream_url, enable_ssl = false, enable_websocket = false, custom_headers = {}, locations = [] }, { bridge }) => {
    const wsConfig = enable_websocket
      ? `        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";`
      : "";

    const headerLines = Object.entries(custom_headers)
      .map(([k, v]) => `        add_header ${k} "${v}";`)
      .join("\n");

    const locationBlocks = locations
      .map((l) => `    location ${l.path} {\n${l.config}\n    }`)
      .join("\n");

    const sslBlock = enable_ssl
      ? `    listen 443 ssl http2;
    ssl_certificate /etc/nginx/certs/${domain}.crt;
    ssl_certificate_key /etc/nginx/certs/${domain}.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;`
      : `    listen 80;`;

    const config = `# ForgeMind generated — ${domain}
# Generated: ${new Date().toISOString()}
server {
${sslBlock}
    server_name ${domain};

    access_log /var/log/nginx/${domain}.access.log;
    error_log /var/log/nginx/${domain}.error.log;

    location / {
        proxy_pass ${upstream_url};
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
${wsConfig}
${headerLines}
    }
${locationBlocks}
}
`;

    const filename = `${domain}.conf`;
    await bridge.modifyNginxConfig(filename, config);
    const testResult = await bridge.testNginxConfig();
    if (!testResult.success) {
      throw new Error(`Config test failed: ${testResult.error}`);
    }
    await bridge.reloadNginx();

    return {
      success: true,
      domain,
      filename,
      upstream_url,
      ssl: enable_ssl,
      websocket: enable_websocket,
      message: `Reverse proxy for ${domain} created and nginx reloaded successfully`,
    };
  },
};

// ─── create_upstream ─────────────────────────────────────────
export const createUpstreamTool = {
  name: "create_upstream",
  description: "Create an nginx upstream group with load balancing configuration",
  inputSchema: {
    type: "object",
    properties: {
      name: { type: "string", description: "Upstream group name" },
      servers: {
        type: "array",
        items: { type: "object", properties: { address: { type: "string" }, weight: { type: "number" } } },
        description: "List of upstream servers",
      },
      strategy: { type: "string", enum: ["round_robin", "least_conn", "ip_hash", "random"], default: "round_robin" },
      keepalive: { type: "number", description: "Keepalive connections", default: 32 },
    },
    required: ["name", "servers"],
  },
  validate: (p) => {
    if (!p.name) throw new Error("name is required");
    if (!p.servers?.length) throw new Error("At least one server is required");
    return p;
  },
  execute: async ({ name, servers, strategy = "round_robin", keepalive = 32 }, { bridge }) => {
    const strategyLine = strategy === "least_conn" ? "    least_conn;" : strategy === "ip_hash" ? "    ip_hash;" : "";
    const serverLines = servers.map((s) => `    server ${s.address}${s.weight ? ` weight=${s.weight}` : ""};`).join("\n");

    const config = `# ForgeMind upstream: ${name}
upstream ${name} {
${strategyLine}
${serverLines}
    keepalive ${keepalive};
}
`;

    await bridge.modifyNginxConfig(`upstream-${name}.conf`, config);
    await bridge.reloadNginx();

    return { success: true, name, servers: servers.length, strategy, message: `Upstream ${name} created` };
  },
};

// ─── list_upstreams ──────────────────────────────────────────
export const listUpstreamsTool = {
  name: "list_upstreams",
  description: "List all configured nginx upstream groups",
  inputSchema: { type: "object", properties: {}, required: [] },
  validate: (p) => p,
  execute: async (params, { bridge }) => {
    return bridge.listUpstreams();
  },
};

// ─── list_certificates ───────────────────────────────────────
export const listCertificatesTool = {
  name: "list_certificates",
  description: "List all SSL/TLS certificates with expiration dates",
  inputSchema: { type: "object", properties: {}, required: [] },
  validate: (p) => p,
  execute: async (params, { bridge }) => {
    return bridge.listCertificates();
  },
};

// ─── provision_ssl ───────────────────────────────────────────
export const provisionSSLTool = {
  name: "provision_ssl",
  description: "Provision or renew an SSL certificate for a domain using ACME/Let's Encrypt",
  inputSchema: {
    type: "object",
    properties: {
      domain: { type: "string", description: "Domain to issue certificate for" },
      email: { type: "string", description: "Contact email for Let's Encrypt" },
    },
    required: ["domain"],
  },
  validate: (p) => {
    if (!p.domain) throw new Error("domain is required");
    return p;
  },
  execute: async ({ domain }, { bridge }) => {
    return bridge.provisionCertificate(domain);
  },
};

// ─── create_blue_green ───────────────────────────────────────
export const createBlueGreenTool = {
  name: "create_blue_green",
  description: "Deploy a blue-green upstream configuration for zero-downtime deployments",
  inputSchema: {
    type: "object",
    properties: {
      service_name: { type: "string", description: "Service name (base for blue/green upstream names)" },
      blue_server: { type: "string", description: "Blue environment server address" },
      green_server: { type: "string", description: "Green environment server address" },
      active: { type: "string", enum: ["blue", "green"], description: "Which environment is active" },
      domain: { type: "string", description: "Domain to route traffic" },
    },
    required: ["service_name", "blue_server", "green_server", "active", "domain"],
  },
  validate: (p) => p,
  execute: async ({ service_name, blue_server, green_server, active, domain }, { bridge }) => {
    const activeServer = active === "blue" ? blue_server : green_server;
    const standbyServer = active === "blue" ? green_server : blue_server;

    const upstreamConfig = `# ForgeMind Blue-Green: ${service_name}
# Active: ${active} | Generated: ${new Date().toISOString()}
upstream ${service_name}_blue {
    server ${blue_server};
}

upstream ${service_name}_green {
    server ${green_server};
}

# Active upstream (${active})
upstream ${service_name}_active {
    server ${activeServer};
    # Standby: ${standbyServer}
}
`;

    const proxyConfig = `# ForgeMind Blue-Green Proxy: ${domain}
server {
    listen 80;
    server_name ${domain};

    location / {
        proxy_pass http://${service_name}_active;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Active-Slot ${active};
        add_header X-Blue-Green-Active ${active};
    }
}
`;

    await bridge.modifyNginxConfig(`upstream-${service_name}-blue-green.conf`, upstreamConfig);
    await bridge.modifyNginxConfig(`${domain}.conf`, proxyConfig);
    await bridge.reloadNginx();

    return {
      success: true,
      service_name,
      active,
      domain,
      blue_server,
      green_server,
      message: `Blue-green deployment configured for ${service_name}. Active slot: ${active}`,
    };
  },
};

// ─── expose_service ──────────────────────────────────────────
export const exposeServiceTool = {
  name: "expose_service",
  description: "Expose an internal service with access control (internal-only, IP whitelist, or public)",
  inputSchema: {
    type: "object",
    properties: {
      service_name: { type: "string", description: "Service display name" },
      domain: { type: "string", description: "Domain to expose the service at" },
      upstream_url: { type: "string", description: "Internal service URL" },
      access: { type: "string", enum: ["internal", "ip_whitelist", "public"], default: "internal" },
      allowed_ips: { type: "array", items: { type: "string" }, description: "IPs to whitelist (for ip_whitelist mode)" },
      basic_auth: { type: "boolean", description: "Enable basic authentication", default: false },
    },
    required: ["service_name", "domain", "upstream_url"],
  },
  validate: (p) => p,
  execute: async ({ service_name, domain, upstream_url, access = "internal", allowed_ips = [], basic_auth = false }, { bridge }) => {
    let accessBlock = "";
    if (access === "internal") {
      accessBlock = `    allow 10.0.0.0/8;\n    allow 172.16.0.0/12;\n    allow 192.168.0.0/16;\n    deny all;`;
    } else if (access === "ip_whitelist" && allowed_ips.length) {
      accessBlock = allowed_ips.map((ip) => `    allow ${ip};`).join("\n") + "\n    deny all;";
    }

    const authBlock = basic_auth
      ? `    auth_basic "${service_name}";\n    auth_basic_user_file /etc/nginx/.htpasswd;`
      : "";

    const config = `# ForgeMind exposed service: ${service_name}
# Access: ${access} | Generated: ${new Date().toISOString()}
server {
    listen 80;
    server_name ${domain};

    access_log /var/log/nginx/${service_name}.access.log;

    location / {
${accessBlock}
${authBlock}
        proxy_pass ${upstream_url};
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        add_header X-Service-Name "${service_name}";
    }
}
`;

    const filename = `service-${domain}.conf`;
    await bridge.modifyNginxConfig(filename, config);
    await bridge.reloadNginx();

    return {
      success: true,
      service_name,
      domain,
      access,
      message: `Service ${service_name} exposed at ${domain} with ${access} access control`,
    };
  },
};
