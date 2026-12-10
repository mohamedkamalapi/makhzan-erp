const { app, BrowserWindow, shell, Menu, session } = require("electron");
const path = require("path");

const APP_URL = "https://mohamedkamalapi.github.io/makhzan-erp/";

const OFFLINE_HTML = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<style>html,body{margin:0;height:100%;background:#fff;font-family:Segoe UI,Tahoma,sans-serif;color:#0F172A;display:flex;align-items:center;justify-content:center}
.box{text-align:center;padding:40px}h1{font-size:20px;margin:0 0 10px}p{color:#64748B;font-size:14px;margin:0 0 18px}
button{font:inherit;font-size:14px;font-weight:700;padding:10px 22px;border:0;border-radius:10px;background:#0A6BFF;color:#fff;cursor:pointer}</style>
</head><body><div class="box"><h1>مفيش اتصال بالإنترنت</h1>
<p>البرنامج محتاج نت عشان يجيب بيانات المخزن.</p>
<button onclick="location.href='${APP_URL}'">حاول تاني</button></div></body></html>`;

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: "#FFFFFF",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "build", "icon.ico"),
    title: "Makhzan ERP",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });

  Menu.setApplicationMenu(null);
  /* F5 / Ctrl+R must reload the page itself, not a cached copy */
  win.webContents.on("before-input-event", function (e, input) {
    if (input.type !== "keyDown") return;
    var k = String(input.key || "").toLowerCase();
    if (k === "f5" || (input.control && k === "r")) {
      e.preventDefault();
      win.webContents.reloadIgnoringCache();
    }
  });
  win.once("ready-to-show", () => win.show());
  win.loadURL(APP_URL + "?t=" + Date.now());

  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("did-fail-load", (e, code, desc, url, isMainFrame) => {
    if (isMainFrame) win.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(OFFLINE_HTML));
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(() => {
    app.setAppUserModelId("com.gsp.makhzan");
    /* never start on a cached copy of the app */
    try { session.defaultSession.clearCache(); } catch (e) {}
    createWindow();
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}
