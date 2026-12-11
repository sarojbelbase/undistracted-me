export default {
  type: "pocket",
  title: "Pocket",
  category: "tools",
  icon: "PocketIcon",
  description: "Save text from anywhere",
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true, limitations: ["Context-menu save needs the extension"] },
    phone: { supported: false },
  },
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2], [2, 3]] },
};
