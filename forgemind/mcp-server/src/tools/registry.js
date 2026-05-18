import { nginxStatusTool } from "./nginx-status.js";
import { nginxConfigGetTool } from "./nginx-config-get.js";
import { nginxConfigModifyTool } from "./nginx-config-modify.js";
import { nginxConfigListTool } from "./nginx-config-list.js";
import { reloadNginxTool } from "./reload-nginx.js";
import { restartNginxTool } from "./restart-nginx.js";
import { testNginxConfigTool } from "./test-nginx-config.js";
import { createReverseProxyTool } from "./create-reverse-proxy.js";
import { createUpstreamTool } from "./create-upstream.js";
import { listUpstreamsTool } from "./list-upstreams.js";
import { listCertificatesTool } from "./list-certificates.js";
import { provisionSSLTool } from "./provision-ssl.js";
import { createBlueGreenTool } from "./create-blue-green.js";
import { exposeServiceTool } from "./expose-service.js";

class ToolRegistry {
  constructor() {
    this.tools = new Map();
  }

  register(tool) {
    this.tools.set(tool.name, tool);
    return this;
  }

  get(name) {
    return this.tools.get(name);
  }

  list() {
    return Array.from(this.tools.values());
  }
}

export const toolRegistry = new ToolRegistry()
  .register(nginxStatusTool)
  .register(nginxConfigGetTool)
  .register(nginxConfigListTool)
  .register(nginxConfigModifyTool)
  .register(testNginxConfigTool)
  .register(reloadNginxTool)
  .register(restartNginxTool)
  .register(createReverseProxyTool)
  .register(createUpstreamTool)
  .register(listUpstreamsTool)
  .register(listCertificatesTool)
  .register(provisionSSLTool)
  .register(createBlueGreenTool)
  .register(exposeServiceTool);
