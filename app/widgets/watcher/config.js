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
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [2, 3]] },
};
