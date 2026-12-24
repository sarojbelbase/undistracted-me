/**
 * What the app asks people for once in a while. Whole sentences to one person, so
 * the short limits for settings words (copy.js) do not hold here.
 */

/** Said to a screen reader after a link that leaves the app. */
export const NEW_TAB = 'Opens in a new tab';

/** Asked once in a while, when something is finished (components/SupportDialog.jsx). */
export const SUPPORT = {
  title: 'Help Undistracted Me keep growing',
  subtitle: 'It is free and has no ads',
  text: "If it helps, Buy Me a Momo is the only way to chip in, even a snack's worth.",
  plan: "I'm testing this support model for 3 months. If it can't cover hosting and servers, I'll need to switch to a paid model.",
  star: { title: 'A GitHub star', text: 'It is free and helps others find the app' },
  link: 'Support on Buy Me a Momo',
  no: 'Continue to Undistracted Me',
};

/** Asked once, after ten focus sessions (components/ReviewPrompt). */
export const REVIEW = {
  title: 'Enjoying Undistracted Me?',
  subtitle: (n) => `You finished ${n} focus sessions`,
  text: (store) => `A rating on the ${store} helps others find a calmer new tab. It takes a few seconds.`,
  link: (store) => `Rate on ${store}`,
  no: 'No thanks',
};
