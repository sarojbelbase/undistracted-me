// Quick-pick services for the Add dialog. No prices on purpose: they differ by
// country and plan, so the user types what they actually pay.
export const PRESETS = [
  { id: 'netflix', name: 'Netflix', color: '#E50914' },
  { id: 'prime', name: 'Prime Video', color: '#00A8E1' },
  { id: 'deepseek', name: 'DeepSeek', color: '#4D6BFE' },
  { id: 'spotify', name: 'Spotify', color: '#1DB954' },
  { id: 'youtube', name: 'YouTube Premium', color: '#FF0033' },
  { id: 'chatgpt', name: 'ChatGPT', color: '#10A37F' },
  { id: 'claude', name: 'Claude', color: '#D97757' },
  { id: 'disney', name: 'Disney+', color: '#2F5BFF' },
];

export const PRESET_MAP = Object.freeze(Object.fromEntries(PRESETS.map((p) => [p.id, p])));
