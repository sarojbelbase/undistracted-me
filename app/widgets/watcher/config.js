export default {
  type: "watcher",
  title: "Page Watcher",
  category: "tools",
  icon: "Clipboard2DataFill",
  description: "Watch pages and get notified on changes",
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true, limitations: ["Checks need the extension running"] },
    phone: { supported: false },
  },
  x: 0,
  y: 42,
  w: 8,
  h: 10,
  breakpoints: {
    md: { x: 12, y: 50, w: 12, h: 12 },
    sm: { x: 0, y: 80, w: 12, h: 14 },
    xs: { x: 0, y: 143, w: 8, h: 16 },
    xxs: { x: 0, y: 264, w: 8, h: 16 },
  },
};
