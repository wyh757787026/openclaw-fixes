#!/bin/bash
# OpenClaw Operator Scope Fix - Shell Version
# Quick workaround for missing operator.admin scope in 2026.3.13+
# Usage: bash fix-operator-scopes.sh

set -e

PAIRED_FILE="$HOME/.openclaw/devices/paired.json"
PENDING_FILE="$HOME/.openclaw/devices/pending.json"
BACKUP_DIR="$HOME/.openclaw/backups"

echo "🔧 OpenClaw Operator Scope Fix"
echo ""

# Check if paired.json exists
if [ ! -f "$PAIRED_FILE" ]; then
    echo "❌ Error: $PAIRED_FILE not found"
    exit 1
fi

# Create backup
mkdir -p "$BACKUP_DIR"
BACKUP_FILE="$BACKUP_DIR/paired-$(date +%Y%m%d-%H%M%S).json"
cp "$PAIRED_FILE" "$BACKUP_FILE"
echo "📦 Backup created: $BACKUP_FILE"

# Use Node.js to safely modify JSON
node -e "
const fs = require('fs');
const FULL_SCOPES = [
  'operator.admin',
  'operator.read', 
  'operator.write',
  'operator.approvals',
  'operator.pairing'
];

const paired = JSON.parse(fs.readFileSync('$PAIRED_FILE', 'utf8'));
let changed = 0;

for (const [id, device] of Object.entries(paired)) {
  const needsFix = !device.scopes?.includes('operator.admin');
  
  if (needsFix) {
    console.log('📝 Fixing device:', id.substring(0, 16) + '...', device.clientId ? '(' + device.clientId + ')' : '');
    
    device.scopes = [...FULL_SCOPES];
    device.approvedScopes = [...FULL_SCOPES];
    
    if (device.tokens) {
      for (const token of Object.values(device.tokens)) {
        token.scopes = [...FULL_SCOPES];
      }
    }
    changed++;
  } else {
    console.log('✓ Device already fixed:', id.substring(0, 16) + '...');
  }
}

fs.writeFileSync('$PAIRED_FILE', JSON.stringify(paired, null, 2) + '\n');
console.log('');
console.log('✅ Updated', changed, 'device(s)');
"

# Clear pending.json if it exists
if [ -f "$PENDING_FILE" ]; then
    echo "{}" > "$PENDING_FILE"
    echo "🧹 Cleared pending.json"
fi

echo ""
echo "─────────────────────────────────────────"
echo "✅ Fix complete!"
echo ""
echo "🔄 Next steps:"
echo "   1. Restart Gateway:  openclaw gateway restart"
echo "   2. Verify devices:   openclaw devices list"
echo "   3. Test admin cmd:   openclaw devices approve <id>"
echo ""
echo "📝 If something goes wrong, restore backup:"
echo "   cp $BACKUP_FILE ~/.openclaw/devices/paired.json"
echo "─────────────────────────────────────────"
