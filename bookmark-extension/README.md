# Fuerte Bookmarks (Chrome extension)

Saves the website you are on to **Universal Bookmarks** in your company CRM.

## Install (once)
1. In the CRM open **Universal Bookmarks → Connect extension → Download** and unzip the file.
2. In Chrome open `chrome://extensions`, switch on **Developer mode** (top right).
3. Click **Load unpacked** and choose the unzipped `fuerte-bookmarks` folder.
4. Pin it: puzzle icon → pin **Fuerte Bookmarks**.

## Connect (once per browser)
1. In the CRM: **Universal Bookmarks → Connect extension → Make connect key** → **Copy**.
2. Click the extension icon, paste the key, **Connect**. The key works once, for 10 minutes.

## Use
Open any website → click the icon (or **Alt+Shift+S**) → choose category, who can see it,
tags, notes → **Save Bookmark**. It shows in the CRM at once.

## Privacy and security
- Your CRM password and login are never stored in the extension.
- It reads only the page you are on, and only when you click the icon (Chrome "activeTab").
- It keeps a connection token that the CRM can cut off at any time
  (**Disconnect** here, or in the CRM under Connect extension).
- Permissions: `activeTab` (title, address and icon of the current tab when you click),
  `storage` (the connection). No history, no other tabs, no page content.
