const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  platform: process.platform,
  printReceipt: (receiptHtml) => ipcRenderer.invoke('resto:print-receipt', receiptHtml),
  printQr: (qrHtml) => ipcRenderer.invoke('resto:print-qr', qrHtml),
  openExternal: (url) => ipcRenderer.invoke('resto:open-external', url),
})
