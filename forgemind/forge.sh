#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
# ForgeMind by CloudForge AI — Management Script
# ─────────────────────────────────────────────────────────────

set -euo pipefail

COMPOSE="docker compose"
ENV_FILE=".env"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

logo() {
cat << 'EOF'
  ___                   __  __ _           _
 / __\___  _ __ __ _  /__\/  (_)_ __   __| |
/ _\ / _ \| '__/ _` |/_\ / /\/ | '_ \ / _` |
/ /  | (_) | | | (_| //__/ |  | | | | | (_| |
\/    \___/|_|  \__, \__/\/   |_|_| |_|\__,_|
                |___/
    CloudForge AI Infrastructure Copilot v1.0
EOF
}

log() { echo -e "${CYAN}[forgemind]${NC} $*"; }
ok()  { echo -e "${GREEN}[✓]${NC} $*"; }
warn(){ echo -e "${YELLOW}[!]${NC} $*"; }
err() { echo -e "${RED}[✗]${NC} $*"; }

check_deps() {
    local missing=0
    for cmd in docker curl; do
        if ! command -v "$cmd" &>/dev/null; then
            err "Missing dependency: $cmd"
            missing=$((missing + 1))
        fi
    done
    if ! docker compose version &>/dev/null 2>&1; then
        err "Docker Compose v2 is required. Install via: https://docs.docker.com/compose/install/"
        missing=$((missing + 1))
    fi
    return $missing
}

setup_env() {
    if [[ ! -f "$ENV_FILE" ]]; then
        warn ".env not found — creating from .env.example"
        cp .env.example "$ENV_FILE"
        warn "⚠️  Please edit .env and set ANTHROPIC_API_KEY before starting"
        return 1
    fi
    # Check required keys
    if ! grep -q "^ANTHROPIC_API_KEY=sk-" "$ENV_FILE" 2>/dev/null; then
        warn "ANTHROPIC_API_KEY not set in .env — AI features will not work"
        warn "Get your key at https://console.anthropic.com"
    fi
    return 0
}

cmd_start() {
    logo
    echo ""
    log "Starting ForgeMind platform..."

    check_deps || { err "Fix missing dependencies first"; exit 1; }
    setup_env || { warn "Configure .env before starting production"; }

    log "Building and starting services..."
    $COMPOSE up -d --build

    echo ""
    log "Waiting for services to be healthy..."
    sleep 5

    local max=30
    local count=0
    while ! curl -sf http://localhost/api/health &>/dev/null; do
        count=$((count + 1))
        if [[ $count -ge $max ]]; then
            warn "Backend not responding after ${max}s — check logs with: ./forge.sh logs backend"
            break
        fi
        sleep 2
        echo -n "."
    done
    echo ""

    echo ""
    echo -e "${BOLD}${GREEN}ForgeMind is running!${NC}"
    echo ""
    echo -e "  ${CYAN}UI:${NC}          http://localhost"
    echo -e "  ${CYAN}API:${NC}         http://localhost/api"
    echo -e "  ${CYAN}nginx-ui:${NC}    http://localhost:8080"
    echo -e "  ${CYAN}nginx mgd:${NC}   http://localhost:8443 (SSL)"
    echo ""
    echo -e "  ${CYAN}Credentials:${NC} admin@cloudforge.ai / Admin@1234"
    echo ""
}

cmd_stop() {
    log "Stopping ForgeMind..."
    $COMPOSE down
    ok "Stopped"
}

cmd_restart() {
    log "Restarting ForgeMind..."
    $COMPOSE restart
    ok "Restarted"
}

cmd_logs() {
    local service="${1:-}"
    if [[ -n "$service" ]]; then
        $COMPOSE logs -f --tail=100 "forgemind-$service" 2>/dev/null || $COMPOSE logs -f --tail=100 "$service"
    else
        $COMPOSE logs -f --tail=50
    fi
}

cmd_status() {
    echo -e "${BOLD}Service Status:${NC}"
    $COMPOSE ps
    echo ""
    echo -e "${BOLD}Health Checks:${NC}"
    local services=("gateway:80" "backend:4000" "mcp-server:3002" "nginx-bridge:3001")
    for svc in "${services[@]}"; do
        local name="${svc%%:*}"
        local port="${svc##*:}"
        if curl -sf "http://localhost:${port}/health" &>/dev/null 2>&1; then
            ok "$name (port $port)"
        else
            # Try via docker network
            echo -e "  ${YELLOW}?${NC} $name (port $port) — not directly reachable from host"
        fi
    done
}

cmd_shell() {
    local service="${1:-backend}"
    log "Opening shell in $service..."
    $COMPOSE exec "forgemind-$service" sh
}

cmd_reset() {
    warn "This will remove all data (database, configs, logs)"
    read -rp "Are you sure? [y/N] " confirm
    if [[ "$confirm" =~ ^[Yy]$ ]]; then
        $COMPOSE down -v --remove-orphans
        ok "All data removed"
    else
        log "Aborted"
    fi
}

cmd_update() {
    log "Pulling latest images and rebuilding..."
    $COMPOSE pull
    $COMPOSE build --no-cache
    $COMPOSE up -d
    ok "Updated"
}

cmd_nginx_reload() {
    log "Triggering nginx reload via ForgeMind MCP..."
    local token
    token=$(grep "^ANTHROPIC_API_KEY" .env | head -1 | cut -d= -f2-)
    curl -sf -X POST http://localhost/api/infra/reload \
        -H "Authorization: Bearer $(get_token)" \
        -H "Content-Type: application/json" | python3 -m json.tool 2>/dev/null || echo "Reload triggered"
}

get_token() {
    curl -sf -X POST http://localhost/api/auth/login \
        -H "Content-Type: application/json" \
        -d '{"email":"admin@cloudforge.ai","password":"Admin@1234"}' \
        2>/dev/null | grep -o '"token":"[^"]*"' | cut -d'"' -f4
}

cmd_help() {
    logo
    echo ""
    echo -e "${BOLD}Usage:${NC} ./forge.sh <command> [options]"
    echo ""
    echo -e "${BOLD}Commands:${NC}"
    echo "  start              Start all ForgeMind services"
    echo "  stop               Stop all services"
    echo "  restart            Restart all services"
    echo "  status             Show service health status"
    echo "  logs [service]     Tail logs (optional: backend|frontend|mcp|bridge|postgres|redis)"
    echo "  shell [service]    Open a shell in a service container"
    echo "  nginx-reload       Trigger nginx reload via API"
    echo "  update             Pull latest images and rebuild"
    echo "  reset              Remove all data and volumes (destructive!)"
    echo "  help               Show this help"
    echo ""
    echo -e "${BOLD}Services:${NC}"
    echo "  gateway       Entry-point nginx reverse proxy (port 80/443)"
    echo "  frontend      ForgeMind React UI"
    echo "  backend       AI orchestration API"
    echo "  mcp-server    MCP tool server"
    echo "  bridge        nginx-ui bridge"
    echo "  nginx-ui      nginx management UI (port 8080)"
    echo "  postgres      PostgreSQL database"
    echo "  redis         Redis cache & pub/sub"
    echo ""
    echo -e "${BOLD}Quick Start:${NC}"
    echo "  1. cp .env.example .env"
    echo "  2. Edit .env and set ANTHROPIC_API_KEY"
    echo "  3. ./forge.sh start"
    echo "  4. Open http://localhost"
    echo ""
}

# ── Main ─────────────────────────────────────────────────────
case "${1:-help}" in
    start)        cmd_start ;;
    stop)         cmd_stop ;;
    restart)      cmd_restart ;;
    status)       cmd_status ;;
    logs)         cmd_logs "${2:-}" ;;
    shell)        cmd_shell "${2:-backend}" ;;
    nginx-reload) cmd_nginx_reload ;;
    update)       cmd_update ;;
    reset)        cmd_reset ;;
    help|--help|-h) cmd_help ;;
    *)            err "Unknown command: $1"; cmd_help; exit 1 ;;
esac
