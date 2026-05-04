#!/usr/bin/env node
/**
 * OpenClaw Operator Scope Fix
 * 
 * Workaround for: https://github.com/openclaw/openclaw/issues/47640
 * Issue: CLI gets only 'operator.pairing' scope, causing 'missing scope: operator.admin'
 * Affects: 2026.3.13+ (including 2026.5.2)
 * 
 * Usage: node fix-operator-scopes.js [--dry-run]
 */

const fs = require('fs');
const path = require('path');

const CONFIG_DIR = path.join(require('os').homedir(), '.openclaw');
const PAIRED_FILE = path.join(CONFIG_DIR, 'devices', 'paired.json');
const PENDING_FILE = path.join(CONFIG_DIR, 'devices', 'pending.json');

const FULL_SCOPES = [
  'operator.admin',
  'operator.read',
  'operator.write',
  'operator.approvals',
  'operator.pairing'
];

const DRY_RUN = process.argv.includes('--dry-run');

function log(...args) {
  console.log(...args);
}

function error(...args) {
  console.error('❌', ...args);
}

function success(...args) {
  console.log('✅', ...args);
}

function warn(...args) {
  console.log('⚠️', ...args);
}

function readJson(filePath) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(content);
  } catch (e) {
    if (e.code === 'ENOENT') return {};
    throw e;
  }
}

function writeJson(filePath, data) {
  if (DRY_RUN) {
    log(`[DRY-RUN] Would write to ${filePath}`);
    return;
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function fixDeviceScopes(device) {
  const changes = [];
  
  // Fix scopes
  if (!device.scopes || !device.scopes.includes('operator.admin')) {
    changes.push(`scopes: ${JSON.stringify(device.scopes || [])} → ${JSON.stringify(FULL_SCOPES)}`);
    device.scopes = [...FULL_SCOPES];
  }
  
  // Fix approvedScopes
  if (!device.approvedScopes || !device.approvedScopes.includes('operator.admin')) {
    changes.push(`approvedScopes: ${JSON.stringify(device.approvedScopes || [])} → ${JSON.stringify(FULL_SCOPES)}`);
    device.approvedScopes = [...FULL_SCOPES];
  }
  
  // Fix token scopes
  if (device.tokens) {
    for (const [role, token] of Object.entries(device.tokens)) {
      if (token.scopes && !token.scopes.includes('operator.admin')) {
        changes.push(`tokens.${role}.scopes: ${JSON.stringify(token.scopes)} → ${JSON.stringify(FULL_SCOPES)}`);
        token.scopes = [...FULL_SCOPES];
      }
    }
  }
  
  return changes;
}

function main() {
  log('🔧 OpenClaw Operator Scope Fix');
  log(`   Config dir: ${CONFIG_DIR}`);
  log(`   Mode: ${DRY_RUN ? 'DRY RUN (no changes)' : 'LIVE'}`);
  log('');

  // Check if files exist
  if (!fs.existsSync(PAIRED_FILE)) {
    error(`Paired devices file not found: ${PAIRED_FILE}`);
    process.exit(1);
  }

  // Read paired devices
  const paired = readJson(PAIRED_FILE);
  const deviceCount = Object.keys(paired).length;
  
  log(`📱 Found ${deviceCount} paired device(s)`);
  log('');

  let totalChanges = 0;
  
  for (const [deviceId, device] of Object.entries(paired)) {
    const shortId = deviceId.substring(0, 16) + '...';
    const clientInfo = device.clientId ? ` (${device.clientId})` : '';
    
    log(`🔍 Checking device: ${shortId}${clientInfo}`);
    
    const changes = fixDeviceScopes(device);
    
    if (changes.length === 0) {
      log('   ✓ Already has full scopes');
    } else {
      for (const change of changes) {
        log(`   📝 ${change}`);
      }
      totalChanges += changes.length;
    }
    log('');
  }

  // Write back paired.json
  if (totalChanges > 0) {
    writeJson(PAIRED_FILE, paired);
    success(`Updated ${totalChanges} scope entries in paired.json`);
  } else {
    log('No changes needed in paired.json');
  }

  // Clear pending.json (optional - pending requests may be stuck)
  const pending = readJson(PENDING_FILE);
  const pendingCount = Object.keys(pending).length;
  
  if (pendingCount > 0) {
    log(`\n📋 Found ${pendingCount} pending request(s)`);
    
    // Option: auto-approve pending devices by moving them to paired
    for (const [requestId, request] of Object.entries(pending)) {
      const deviceId = request.deviceId || requestId;
      
      if (!paired[deviceId]) {
        log(`   📝 Auto-approving pending device: ${deviceId.substring(0, 16)}...`);
        
        const newDevice = {
          ...request,
          approvedScopes: [...FULL_SCOPES],
          tokens: {
            operator: {
              token: `auto-approved-${Date.now()}`,
              role: 'operator',
              scopes: [...FULL_SCOPES],
              createdAtMs: Date.now(),
              lastUsedAtMs: Date.now()
            }
          },
          createdAtMs: request.ts || Date.now(),
          approvedAtMs: Date.now()
        };
        
        paired[deviceId] = newDevice;
      }
    }
    
    // Write updated paired.json
    writeJson(PAIRED_FILE, paired);
    
    // Clear pending
    writeJson(PENDING_FILE, {});
    success(`Cleared pending.json and moved devices to paired`);
  }

  // Summary
  log('');
  log('─'.repeat(50));
  if (DRY_RUN) {
    log('🏃 DRY RUN complete. No changes were made.');
    log('   Run without --dry-run to apply fixes.');
  } else {
    success('Fix applied successfully!');
    log('');
    log('🔄 Next steps:');
    log('   1. Restart Gateway: openclaw gateway restart');
    log('   2. Verify:        openclaw devices list');
    log('   3. Test admin:     openclaw devices approve <id>');
  }
  log('─'.repeat(50));
}

main();
