export default {
  type: "tasks",
  title: "Tasks",
  category: "planning",
  icon: "CheckCircleFill",
  description: "Google and local tasks in one list",
  enabled: true,
  x: 8,
  y: 28,
  size: { default: [2, 2], min: [1, 1], max: [6, 6] },
  breakpoints: {
    md: { x: 0, y: 50 },
    sm: { x: 0, y: 80 },
    xs: { x: 0, y: 127 },
    xxs: { x: 0, y: 248 },
  },
};
