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
  size: { default: [2, 2], allowed: [[1, 1], [2, 1], [2, 2], [2, 3]] },
};
