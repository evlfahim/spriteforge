#!/usr/bin/env node
import { CORE_VERSION } from 'sprite-forge-core';

const args = process.argv.slice(2);
if (args.includes('--version') || args.includes('-v')) {
  console.log(`sprite-forge ${CORE_VERSION}`);
  process.exit(0);
}
console.log('Usage: sprite-forge <command> [options]');
console.log('Commands: build <project.json>');
process.exit(args.length === 0 ? 0 : 1);
