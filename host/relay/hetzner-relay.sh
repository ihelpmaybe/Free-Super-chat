#!/usr/bin/env bash
# PulseTEXT tip relay — Hetzner / Ubuntu helper
# Run on the VPS as root:
#   bash hetzner-relay.sh install
#   bash hetzner-relay.sh status
#   bash hetzner-relay.sh logs
#   bash hetzner-relay.sh restart

set -euo pipefail

RELAY_DIR="${RELAY_DIR:-/root/Free-Super-chat/host/relay}"
SERVICE_NAME="pulsetext-relay"
SERVICE_FILE="/etc/systemd/system/${SERVICE_NAME}.service"

die() { echo "error: $*" >&2; exit 1; }

need_root() {
  [[ "$(id -u)" -eq 0 ]] || die "run as root"
}

need_relay() {
  [[ -d "$RELAY_DIR" ]] || die "relay dir missing: $RELAY_DIR"
  [[ -f "$RELAY_DIR/package.json" ]] || die "no package.json in $RELAY_DIR"
  [[ -f "$RELAY_DIR/.env" ]] || die "no .env in $RELAY_DIR — create it first"
  command -v node >/dev/null || die "node not installed"
  command -v npm >/dev/null || die "npm not installed"
}

write_unit() {
  local tsx_bin
  tsx_bin="${RELAY_DIR}/node_modules/.bin/tsx"
  [[ -x "$tsx_bin" ]] || die "tsx missing — run: cd $RELAY_DIR && npm install"

  cat >"$SERVICE_FILE" <<EOF
[Unit]
Description=PulseTEXT tip relay
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${RELAY_DIR}
Environment=NODE_ENV=production
ExecStart=${tsx_bin} src/index.ts
Restart=always
RestartSec=3
User=root
UMask=0077
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
}

cmd_install() {
  need_root
  need_relay

  echo "→ npm install in $RELAY_DIR"
  # tsx is required at runtime (npm start → tsx src/index.ts)
  (cd "$RELAY_DIR" && npm install)

  # Stop ad-hoc nohup processes if any
  pkill -f 'tsx src/index.ts' 2>/dev/null || true
  sleep 1

  echo "→ writing $SERVICE_FILE"
  write_unit
  systemctl daemon-reload
  systemctl enable "$SERVICE_NAME"
  systemctl restart "$SERVICE_NAME"
  sleep 1
  systemctl --no-pager --full status "$SERVICE_NAME" || true
  echo
  echo "OK · relay managed by systemd ($SERVICE_NAME)"
  echo "    status : bash $0 status"
  echo "    logs   : bash $0 logs"
}

cmd_status() {
  need_root
  systemctl --no-pager --full status "$SERVICE_NAME" || true
  echo
  ss -lntp | grep -E ':8790|:443|:80' || true
}

cmd_logs() {
  need_root
  journalctl -u "$SERVICE_NAME" -n 80 --no-pager -l
}

cmd_restart() {
  need_root
  systemctl restart "$SERVICE_NAME"
  sleep 1
  systemctl --no-pager --full status "$SERVICE_NAME" || true
}

cmd_stop() {
  need_root
  systemctl stop "$SERVICE_NAME"
  echo "stopped $SERVICE_NAME"
}

usage() {
  cat <<EOF
Usage: bash $0 <command>

Commands:
  install   Create systemd unit, enable on boot, start relay
  status    Show service + listening ports
  logs      Recent relay logs
  restart   Restart relay
  stop      Stop relay

Env:
  RELAY_DIR   Default: /root/PulseTEXT/relay
EOF
}

main() {
  local cmd="${1:-}"
  case "$cmd" in
    install) cmd_install ;;
    status)  cmd_status ;;
    logs)    cmd_logs ;;
    restart) cmd_restart ;;
    stop)    cmd_stop ;;
    ""|-h|--help|help) usage ;;
    *) die "unknown command: $cmd (try: help)" ;;
  esac
}

main "$@"
