#!/usr/bin/env node
import { rmSync } from 'fs';

rmSync('.nyc_output', { recursive: true, force: true });
rmSync('coverage/e2e', { recursive: true, force: true });
