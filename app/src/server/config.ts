import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const dataDir = () => resolve(APP_DIR, process.env.DATA_DIR || 'datos');
