#!/usr/bin/env bash
# P.E.R.F.E.C.T installer. Safe to re-run; backs up ~/.claude/settings.json first.
#
#   ./install.sh                     install / update everything
#   ./install.sh --with-superpowers  also install obra/superpowers (heavier, opinionated)
#   ./install.sh --core              only this repo's plugin + global setup, no third-party skills
#   ./install.sh --uninstall         remove (keeps your taste profile and buddy)
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN="$REPO/plugins/perfect"
CORE=0
SUPERPOWERS=0
UNINSTALL=0
for arg in "$@"; do
  case "$arg" in
    --core) CORE=1 ;;
    --with-superpowers) SUPERPOWERS=1 ;;
    --uninstall) UNINSTALL=1 ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "unknown option: $arg" >&2; exit 2 ;;
  esac
done

say() { printf '\033[38;2;255;90;0m▸\033[0m %s\n' "$*"; }
try() { "$@" >/dev/null 2>&1 || printf '  (skipped: %s)\n' "$*"; }

command -v node >/dev/null || { echo "Node 18+ is required." >&2; exit 1; }
command -v claude >/dev/null || { echo "Claude Code (claude) is required." >&2; exit 1; }
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 18 ] || { echo "Node 18+ is required." >&2; exit 1; }

BIN_DIR="$HOME/.local/bin"

if [ "$UNINSTALL" = 1 ]; then
  say "Removing P.E.R.F.E.C.T"
  node "$PLUGIN/scripts/install-settings.mjs" remove
  try claude plugin uninstall perfect@perfect
  try claude plugin uninstall perfect-desk@perfect
  try claude plugin marketplace remove perfect
  [ -L "$BIN_DIR/perfect" ] && rm "$BIN_DIR/perfect"
  say "Done. Third-party plugins (impeccable, context7, …) were left installed; remove them with: claude plugin uninstall <name>"
  exit 0
fi

say "Plugin: perfect (from $REPO)"
try claude plugin marketplace add "$REPO"
try claude plugin marketplace update perfect
for p in perfect perfect-desk; do
  claude plugin install "$p@perfect" >/dev/null 2>&1 || try claude plugin update "$p@perfect"
done

if [ "$CORE" = 0 ]; then
  say "Official plugins: context7 (live docs), playwright, typescript-lsp, frontend-design"
  try claude plugin marketplace add anthropics/claude-plugins-official
  for p in context7 playwright typescript-lsp frontend-design; do
    try claude plugin install "$p@claude-plugins-official"
  done

  say "Design skills: Impeccable, Taste, UI UX Pro Max"
  try claude plugin marketplace add pbakaus/impeccable
  try claude plugin install impeccable@impeccable
  try claude plugin marketplace add Leonxlnx/taste-skill
  try claude plugin install taste-skill@taste-skill
  try claude plugin marketplace add nextlevelbuilder/ui-ux-pro-max-skill
  try claude plugin install ui-ux-pro-max@ui-ux-pro-max-skill

  say "More skills: Ponytail, Unslop, Elephant-Goldfish, Claude Code Setup, Founder Skill"
  try claude plugin marketplace add dietrichgebert/ponytail
  try claude plugin install ponytail@ponytail
  try claude plugin marketplace add heydamir/unslop
  try claude plugin install unslop@heydamir
  try claude plugin marketplace add google/elephant-goldfish-model
  try claude plugin install egm@egm
  try claude plugin install claude-code-setup@claude-plugins-official
  try claude plugin marketplace add Jakeschincariol/founder-skill
  try claude plugin install founder-skill@founder-skill
  # Ponytail starts off; the CLAUDE.md block loads it only for code work.
  PT_CFG="${XDG_CONFIG_HOME:-$HOME/.config}/ponytail/config.json"
  [ -f "$PT_CFG" ] || { mkdir -p "$(dirname "$PT_CFG")" && printf '{\n  "defaultMode": "off"\n}\n' > "$PT_CFG"; }

  say "Napkin (repo lessons live in conventions.md) and the design library"
  CLAUDE_HOME="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
  [ -d "$CLAUDE_HOME/skills/napkin" ] || try git clone --depth 1 https://github.com/blader/napkin.git "$CLAUDE_HOME/skills/napkin"
  [ -d "$CLAUDE_HOME/skills/napkin" ] && cp "$PLUGIN/templates/napkin/SKILL.md" "$CLAUDE_HOME/skills/napkin/SKILL.md"
  [ -d "$CLAUDE_HOME/awesome-design-md" ] || try git clone --depth 1 https://github.com/VoltAgent/awesome-design-md.git "$CLAUDE_HOME/awesome-design-md"

  say "Official Angular skills (angular/skills)"
  try npx -y skills add https://github.com/angular/skills -g -a claude-code -y

  if [ "$SUPERPOWERS" = 1 ]; then
    say "Superpowers"
    try claude plugin install superpowers@claude-plugins-official
  fi
fi

say "Global setup: status line, rules, agents, dynamic mode"
node "$PLUGIN/scripts/install-settings.mjs" apply "$REPO"

mkdir -p "$BIN_DIR"
ln -sfn "$PLUGIN/bin/perfect" "$BIN_DIR/perfect"
case ":$PATH:" in *":$BIN_DIR:"*) ;; *) say "Add $BIN_DIR to your PATH to use 'perfect' in your terminal." ;; esac

say "Check"
"$PLUGIN/bin/perfect" doctor || true
cat <<'EOF'

  Next:
    1. Restart Claude Code.
    2. /theme → pick Launch, Panther, Midnight Neon, Desert, Paper or Mono Pro.
    3. In a project: /perfect   (the menu)  →  /perfect learn
    4. Tutorial: open docs/index.html
EOF
