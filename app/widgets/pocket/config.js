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
  x: 40,
  y: 18,
  size: { default: [2, 2], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 12, y: 38 },
    sm: { x: 12, y: 66 },
    xs: { x: 0, y: 111 },
    xxs: { x: 0, y: 232 },
  },
};
