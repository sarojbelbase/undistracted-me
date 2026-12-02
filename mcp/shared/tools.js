/**
 * Tool manifest: the single source of truth for every MCP tool.
 *
 * This module is dependency-free by design. It is imported by the Cloudflare
 * Worker (M1-03), the local bridge (M2-01), the extension Settings UI and the
 * landing docs, so it must never pull in the MCP SDK, dayjs, DOM or storage.
 *
 * Seam note: the `TOOLS` export and the `getTool` lookup below are the seam
 * where the Worker and the local handlers register against this manifest. A
 * later cross-check asserts that every tool has a handler and every handler
 * has a tool. Do not move tool definitions out of this file.
 *
 * @since 4.12.0
 */

const SCOPE_VALUES = ['remote', 'local'];
const TIER_VALUES = ['read', 'write'];
const RUNS_IN_VALUES = ['worker', 'sw', 'page'];

/**
 * Ordered list of every MCP tool. Each entry:
 *
 *   { name, scope: 'remote'|'local', tier: 'read'|'write',
 *     runsIn: 'worker'|'sw'|'page', title, description, inputSchema,
 *     annotations: { readOnlyHint, destructiveHint, idempotentHint,
 *                    openWorldHint } }
 *
 * `inputSchema` is a JSON Schema object. `additionalProperties: false` marks a
 * tool that rejects unknown arguments.
 *
 * @since 4.12.0
 */
export const TOOLS = [
  // ── Remote: read-only Nepal tools (run in the Worker) ────────────────────
  {
    name: 'get_nepali_date',
    scope: 'remote',
    tier: 'read',
    runsIn: 'worker',
    title: 'Nepali date today',
    description:
      'Returns today date in the Bikram Sambat (Nepali) calendar plus the weekday, using the timezone you pass in (default Asia/Kathmandu). Use it when you need the current Nepali date or day of week. This is a read-only lookup and it does not convert arbitrary dates.',
    inputSchema: {
      type: 'object',
      properties: {
        timezone: {
          type: 'string',
          description: 'IANA timezone name, for example Asia/Kathmandu.',
        },
      },
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: 'convert_date',
    scope: 'remote',
    tier: 'read',
    runsIn: 'worker',
    title: 'Convert date',
    description:
      'Converts a single date between the Bikram Sambat (BS) and Gregorian (AD) calendars. Use it when you need the equivalent date in the other system. Read only, and it converts one date at a time, not date ranges.',
    inputSchema: {
      type: 'object',
      properties: {
        from: {
          type: 'string',
          enum: ['bs', 'ad'],
          description: 'Calendar to convert from: bs (Bikram Sambat) or ad (Gregorian).',
        },
        year: { type: 'integer', description: 'Year in the from calendar.' },
        month: { type: 'integer', description: 'Month, 1 to 12.' },
        day: { type: 'integer', description: 'Day of the month.' },
      },
      required: ['from', 'year', 'month', 'day'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: 'get_nepali_month_calendar',
    scope: 'remote',
    tier: 'read',
    runsIn: 'worker',
    title: 'Nepali month calendar',
    description:
      'Returns the full day grid for one Bikram Sambat month, mapping each BS day to its Gregorian date. Use it to lay out or reason about a single Nepali month. Read only, and it returns one month per call.',
    inputSchema: {
      type: 'object',
      properties: {
        bsYear: { type: 'integer', description: 'Bikram Sambat year.' },
        bsMonth: { type: 'integer', description: 'Bikram Sambat month, 1 to 12.' },
      },
      required: ['bsYear', 'bsMonth'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: 'list_nepali_holidays',
    scope: 'remote',
    tier: 'read',
    runsIn: 'worker',
    title: 'Nepali holidays',
    description:
      'Lists Nepali public holidays, filtered by a Bikram Sambat year or month or by an AD date range. Use it to answer questions about upcoming or past holidays. Read only, and it returns holidays from a static dataset, not live government announcements.',
    inputSchema: {
      type: 'object',
      properties: {
        bsYear: { type: 'integer', description: 'Filter by Bikram Sambat year.' },
        bsMonth: { type: 'integer', description: 'Filter by Bikram Sambat month, 1 to 12.' },
        adStart: { type: 'string', description: 'AD range start, YYYY-MM-DD.' },
        adEnd: { type: 'string', description: 'AD range end, YYYY-MM-DD.' },
      },
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: 'search_nepse_companies',
    scope: 'remote',
    tier: 'read',
    runsIn: 'worker',
    title: 'Search NEPSE companies',
    description:
      'Searches companies listed on the Nepal Stock Exchange (NEPSE) by name or symbol. Use it to find the exact symbol you need before asking for a quote. Read only, and it returns matching company names and symbols, not prices.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Company name or symbol to search for.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },
  {
    name: 'get_nepse_quote',
    scope: 'remote',
    tier: 'read',
    runsIn: 'worker',
    title: 'NEPSE quote',
    description:
      'Returns the latest available quote for a NEPSE-listed company by symbol. Use it when you need a current price, open, high, low or change. Prices are delayed and this is not financial advice.',
    inputSchema: {
      type: 'object',
      properties: {
        symbol: { type: 'string', description: 'NEPSE stock symbol, for example NABIL.' },
      },
      required: ['symbol'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },

  // ── Local: read tools (run in the service worker) ────────────────────────
  {
    name: 'list_blocked_sites',
    scope: 'local',
    tier: 'read',
    runsIn: 'sw',
    title: 'Blocked sites',
    description:
      'Lists every site currently blocked by Undistracted Me, with the minutes remaining on each block and its owner (a profile rule or a manual block). Use it to see what is blocked and when each block lifts. Read only, and it never changes or removes a block.',
    inputSchema: { type: 'object', additionalProperties: false },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'list_pocket_folders',
    scope: 'local',
    tier: 'read',
    runsIn: 'sw',
    title: 'Pocket folders',
    description:
      'Lists your Pocket folders with their names and the number of saved items in each, without returning the items themselves. Use it to pick a folder before saving or searching. Read only, and it returns names and counts only, never article contents.',
    inputSchema: { type: 'object', additionalProperties: false },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'search_pocket',
    scope: 'local',
    tier: 'read',
    runsIn: 'sw',
    title: 'Search Pocket',
    description:
      'Searches your saved Pocket items for a query and returns the top matches. Use it to find a saved article by title or URL. Read only, and results are truncated and capped, so it may not return every match.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Text to search for in your saved Pocket items.' },
        limit: { type: 'integer', description: 'Maximum number of results to return.' },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'list_upcoming_events',
    scope: 'local',
    tier: 'read',
    runsIn: 'sw',
    title: 'Upcoming events',
    description:
      'Lists your upcoming calendar events for the next few days. Use it to see what is scheduled soon. Read only, and it never creates, edits or deletes events.',
    inputSchema: {
      type: 'object',
      properties: {
        days: { type: 'integer', description: 'Number of days ahead to include.' },
      },
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'list_profiles',
    scope: 'local',
    tier: 'read',
    runsIn: 'sw',
    title: 'Profiles',
    description:
      'Lists your Undistracted Me profiles with their names, colours, schedules and strict flag. Use it to see what profiles exist before switching. Read only, and it never switches or changes profiles.',
    inputSchema: { type: 'object', additionalProperties: false },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },

  // ── Local: write tools (run in the service worker) ───────────────────────
  {
    name: 'block_site',
    scope: 'local',
    tier: 'write',
    runsIn: 'sw',
    title: 'Block site',
    description:
      'Blocks a site for a number of minutes (default 30). Use it when you want to take a break from a distracting site. It only blocks sites; it cannot unblock them or lift existing blocks.',
    inputSchema: {
      type: 'object',
      properties: {
        site: { type: 'string', description: 'Domain to block, for example youtube.com.' },
        minutes: { type: 'integer', description: 'How long to block for. Defaults to 30.' },
      },
      required: ['site'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'save_to_pocket',
    scope: 'local',
    tier: 'write',
    runsIn: 'sw',
    title: 'Save to Pocket',
    description:
      'Saves text to your Pocket list, optionally into a specific folder. Use it to store a summary, snippet or note for later. It saves new items and cannot delete or modify existing ones.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Text to save to Pocket.' },
        folder: { type: 'string', description: 'Optional Pocket folder name to save into.' },
      },
      required: ['text'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: 'activate_profile',
    scope: 'local',
    tier: 'write',
    runsIn: 'sw',
    title: 'Switch profile',
    description:
      'Switches the active Undistracted Me profile. Use it to change which profile blocks, widgets and focus settings are active. It is refused when the current profile is strict or the target profile has allowAiSwitch set to false, and it cannot unblock sites outside the target profile rules.',
    inputSchema: {
      type: 'object',
      properties: {
        profile: { type: 'string', description: 'Profile name or id to switch to.' },
      },
      required: ['profile'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'list_subscriptions',
    scope: 'local',
    tier: 'read',
    runsIn: 'sw',
    title: 'Subscriptions',
    description:
      'Lists the subscriptions you track, with each name, amount, currency, billing cycle, next renewal date and paused state. Use it to see what bills are coming up. Read only, and it never creates, edits or deletes a subscription.',
    inputSchema: { type: 'object', additionalProperties: false },
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: 'add_subscription',
    scope: 'local',
    tier: 'write',
    runsIn: 'sw',
    title: 'Add subscription',
    description:
      'Adds a subscription you want to track. Provide a name, the amount you pay and how often it bills; the renewal reminder and monthly total pick it up automatically.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Name of the subscription, e.g. Netflix.' },
        amount: { type: 'number', description: 'Amount billed each cycle.' },
        currency: { type: 'string', enum: ['USD', 'NPR', 'INR', 'EUR', 'GBP'], description: 'Currency code.' },
        cycle: { type: 'string', enum: ['weekly', 'monthly', 'quarterly', 'yearly'], description: 'How often it bills.' },
        startDate: { type: 'string', description: 'Next billing date as YYYY-MM-DD.' },
      },
      required: ['name', 'amount'],
      additionalProperties: false,
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
];

/**
 * Returns the tool with the given name, or undefined when no tool matches.
 *
 * @param {string} name
 * @returns {object|undefined}
 * @since 4.12.0
 */
export function getTool(name) {
  return TOOLS.find((tool) => tool.name === name);
}

/**
 * Returns every tool whose `scope` equals the given value.
 *
 * @param {'remote'|'local'} scope
 * @returns {object[]}
 * @since 4.12.0
 */
export function toolsByScope(scope) {
  return TOOLS.filter((tool) => tool.scope === scope);
}

/**
 * Returns every tool whose `tier` equals the given value.
 *
 * @param {'read'|'write'} tier
 * @returns {object[]}
 * @since 4.12.0
 */
export function toolsByTier(tier) {
  return TOOLS.filter((tool) => tool.tier === tier);
}

/**
 * Validates a single tool definition and returns a list of error strings.
 * An empty list means the tool is valid.
 *
 * Pass `existingNames` (an array of the names of every other tool) to also
 * detect duplicate names. Omit it to skip the duplicate check.
 *
 * @param {object} tool
 * @param {string[]} [existingNames]
 * @returns {string[]}
 * @since 4.12.0
 */
export function validateTool(tool, existingNames = []) {
  const errors = [];

  if (!tool || typeof tool !== 'object' || Array.isArray(tool)) {
    return ['tool must be an object'];
  }

  if (typeof tool.name !== 'string' || tool.name.trim() === '') {
    errors.push('name is required and must be a non-empty string');
  } else if (existingNames.includes(tool.name)) {
    errors.push(`duplicate name "${tool.name}"`);
  }

  if (!SCOPE_VALUES.includes(tool.scope)) {
    errors.push(`scope must be one of ${SCOPE_VALUES.join(', ')}`);
  }

  if (!TIER_VALUES.includes(tool.tier)) {
    errors.push(`tier must be one of ${TIER_VALUES.join(', ')}`);
  }

  if (!RUNS_IN_VALUES.includes(tool.runsIn)) {
    errors.push(`runsIn must be one of ${RUNS_IN_VALUES.join(', ')}`);
  }

  if (typeof tool.title !== 'string' || tool.title.trim() === '') {
    errors.push('title is required and must be a non-empty string');
  }

  if (typeof tool.description !== 'string' || tool.description.trim() === '') {
    errors.push('description is required and must be a non-empty string');
  }

  if (!tool.inputSchema || typeof tool.inputSchema !== 'object' || Array.isArray(tool.inputSchema)) {
    errors.push('inputSchema must be an object');
  } else if (tool.inputSchema.type !== 'object') {
    errors.push('inputSchema must be a JSON Schema object (type "object")');
  }

  if (!tool.annotations || typeof tool.annotations !== 'object' || Array.isArray(tool.annotations)) {
    errors.push('annotations is required and must be an object');
  } else {
    for (const hint of ['readOnlyHint', 'destructiveHint', 'idempotentHint', 'openWorldHint']) {
      if (typeof tool.annotations[hint] !== 'boolean') {
        errors.push(`annotations.${hint} must be a boolean`);
      }
    }
  }

  return errors;
}
