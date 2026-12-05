const path = require('node:path')
const { app, BrowserWindow, ipcMain, shell } = require('electron')

let mainWindow = null

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1040,
    minHeight: 700,
    title: 'Resto — Operations Center',
    backgroundColor: '#F8F6F2',
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    trafficLightPosition: process.platform === 'darwin' ? { x: 16, y: 16 } : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  })

  const startUrl = process.env.ELECTRON_START_URL
  if (startUrl) {
    mainWindow.loadURL(startUrl)
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'))
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

async function printHtmlDocument(htmlContent, pageWidthMicrons = 80000, pageHeightMicrons = 240000) {
  return new Promise((resolve) => {
    const printWindow = new BrowserWindow({
      show: false,
      width: 340,
      height: 680,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
      },
    })

    const cleanup = () => {
      if (!printWindow.isDestroyed()) {
        printWindow.close()
      }
    }

    printWindow.webContents.once('did-finish-load', () => {
      setTimeout(() => {
        const runPrint = (useCustomPageSize) => {
          try {
            const options = {
              silent: false,
              printBackground: true,
              margins: { marginType: 'none' },
            }
            if (useCustomPageSize) {
              options.pageSize = {
                width: pageWidthMicrons,
                height: pageHeightMicrons,
              }
            }
            printWindow.webContents.print(options, (success, failureReason) => {
              if (!success && useCustomPageSize && failureReason && /page\s*size|invalid/i.test(failureReason)) {
                runPrint(false)
                return
              }
              cleanup()
              resolve({
                success: Boolean(success),
                reason: failureReason || (success ? null : 'cancelled'),
              })
            })
          } catch (err) {
            if (useCustomPageSize) {
              runPrint(false)
              return
            }
            cleanup()
            resolve({
              success: false,
              reason: err instanceof Error ? err.message : 'Print failed',
            })
          }
        }
        runPrint(true)
      }, 120)
    })

    printWindow.webContents.once('did-fail-load', (_event, _code, desc) => {
      cleanup()
      resolve({ success: false, reason: desc || 'Failed to render print view' })
    })

    printWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`)
  })
}

ipcMain.handle('resto:print-receipt', async (_event, receiptHtml) => {
  return printHtmlDocument(receiptHtml, 80000, 260000)
})

ipcMain.handle('resto:print-qr', async (_event, qrHtml) => {
  return printHtmlDocument(qrHtml, 100000, 140000)
})

ipcMain.handle('resto:open-external', async (_event, targetUrl) => {
  if (typeof targetUrl === 'string' && /^https?:\/\//i.test(targetUrl)) {
    await shell.openExternal(targetUrl)
    return { success: true }
  }
  return { success: false }
})

app.whenReady().then(() => {
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
