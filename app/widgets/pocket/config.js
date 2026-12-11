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
  x: 40, y: 18, w: 8, h: 10,
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [3, 2], [2, 3]] },
  breakpoints: {
    md: { x: 12, y: 38, w: 12, h: 12 },
    sm: { x: 12, y: 66, w: 12, h: 14 },
    xs: { x: 0, y: 111, w: 8, h: 16 },
    xxs: { x: 0, y: 232, w: 8, h: 16 },
  },
};
