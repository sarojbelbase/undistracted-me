export default {
  type: "watcher",
  title: "Page Watcher",
  category: "tools",
  icon: "WatcherIcon",
  description: "Watch pages and get notified on changes",
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true, limitations: ["Checks need the extension running"] },
    phone: { supported: false },
  },
  x: 0,
  y: 28,
  size: { default: [2, 2], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 12, y: 50 },
    sm: { x: 0, y: 80 },
    xs: { x: 0, y: 143 },
    xxs: { x: 0, y: 264 },
  },
};
