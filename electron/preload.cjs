/* global process */

const { contextBridge } = require('electron');

const backendUrlArg = process.argv.find(arg => arg.startsWith('--backend-url='));
const backendUrl = backendUrlArg ? backendUrlArg.replace('--backend-url=', '') : '';

contextBridge.exposeInMainWorld('electronAPI', {
  backendUrl,
});
