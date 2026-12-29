// Tiny bridge: lets the CRM page know it runs inside the desktop app.
const { contextBridge } = require("electron");
contextBridge.exposeInMainWorld("crmDesktop", { isDesktop: true, platform: process.platform });
