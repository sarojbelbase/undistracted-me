export default {
  type: "tasks",
  title: "Tasks",
  category: "planning",
  icon: "CheckCircleFill",
  description: "Google and local tasks in one list",
  enabled: true,
  x: 8, y: 28, w: 8, h: 10,
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [2, 3], [3, 3]] },
  breakpoints: {
    md: { x: 0, y: 50, w: 12, h: 12 },
    sm: { x: 0, y: 80, w: 12, h: 14 },
    xs: { x: 0, y: 127, w: 8, h: 16 },
    xxs: { x: 0, y: 248, w: 8, h: 16 },
  },
};
