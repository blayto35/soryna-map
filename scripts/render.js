// Rend une page HTML ou un SVG en PNG avec Electron, sans fenêtre visible.
// npx electron scripts/render.js <entrée.html|svg> <sortie.png> [largeur] [hauteur]
// Sert à produire build/icon.png depuis brand/soryna-map-icon.svg.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const [input, output, w = '512', h] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const width = Number(w);
const height = Number(h || w);

app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width, height, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
  const file = path.resolve(input);
  if (file.endsWith('.svg')) {
    const svg = fs.readFileSync(file, 'utf8');
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(`<html><body style="margin:0;background:transparent"><img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" style="width:${width}px;height:${height}px;display:block"></body></html>`)}`);
  } else {
    await win.loadURL("file://" + file + (process.env.HASH ? "#" + process.env.HASH : ""));
  }
  await new Promise((r) => setTimeout(r, 700));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width, height });
  fs.writeFileSync(path.resolve(output), img.toPNG());
  app.quit();
});
