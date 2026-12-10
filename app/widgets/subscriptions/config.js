export default {
  type: "subscriptions",
  title: "Subscriptions",
  category: "planning",
  icon: "CreditCard2FrontFill",
  description: "Track recurring subscriptions and their renewals",
  enabled: true,
  platforms: {
    extension: { supported: true },
    web: { supported: true },
    phone: { supported: true },
  },
  x: 16,
  y: 8,
  size: { default: [2, 2], min: [1, 1], max: [4, 4] },
  breakpoints: {
    md: { x: 0, y: 18 },
    sm: { x: 12, y: 44 },
    xs: { x: 0, y: 97 },
    xxs: { x: 0, y: 134 },
  },
};
