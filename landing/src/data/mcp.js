import { toolsByScope } from "../../../mcp/shared/tools.js";
import { site } from "./site.js";

/**
 * MCP server data for the /mcp landing page.
 *
 * The tool table is generated from the single source of truth at
 * `mcp/shared/tools.js`, never hand-copied. The page reads tool names, titles
 * and descriptions straight from that manifest so the docs cannot drift from
 * what the Worker and the local bridge actually register.
 */

// The remote endpoint. Centralised in site.js alongside every other URL.
export const mcpUrl = site.mcpUrl;

const remote = toolsByScope("remote");
const local = toolsByScope("local");

// Remote read-only tools run today in the Worker.
export const remoteTools = remote;

// Local tools run through the opt-in local bridge (MCP-2), which shipped in
// v5.0.0 as a Beta, so the page marks them as read/write with a beta tag.
export const localReadTools = local.filter((t) => t.tier === "read");
export const localWriteTools = local.filter((t) => t.tier === "write");
export const localTools = local;

// NEPSE tools are gated behind a terms check and may be disabled at deploy time.
export const nepseToolNames = ["search_nepse_companies", "get_nepse_quote"];

/**
 * Flattens a tool's JSON Schema `inputSchema` into an ordered list of
 * `{ name, type, required }` so the page can show each tool's inputs.
 */
export function toolParams(tool) {
  const props = tool.inputSchema?.properties ?? {};
  const required = tool.inputSchema?.required ?? [];
  return Object.entries(props).map(([name, def]) => ({
    name,
    type: def.type ?? "string",
    required: required.includes(name),
  }));
}

/** Compact "a, b?, c" label for a tool's inputs, or "none" when it takes none. */
export function paramLabel(params) {
  if (params.length === 0) return "none";
  return params.map((p) => `${p.name}${p.required ? "" : "?"}`).join(", ");
}

/**
 * Concrete things to ask an assistant once the server is connected. The remote
 * recipes run today; the local recipes run through the local bridge (Beta).
 */
export const promptRecipes = [
  {
    prompt: "Which Nepali holidays fall next month and what weekday is each?",
    uses: ["list_nepali_holidays"],
    available: true,
  },
  {
    prompt: "What is today's date, and convert 2083 Baisakh 15 to Gregorian.",
    uses: ["get_nepali_date", "convert_date"],
    available: true,
  },
  {
    prompt: "What is NABIL trading at right now?",
    uses: ["search_nepse_companies", "get_nepse_quote"],
    available: true,
    note: "NEPSE tools are gated behind a terms check and may be disabled at deploy time.",
  },
  {
    prompt: "List my Profiles and switch to the Work one",
    uses: ["list_profiles", "activate_profile"],
    available: true,
    beta: true,
  },
  {
    prompt: "Block YouTube and Reddit for 90 minutes",
    uses: ["block_site"],
    available: true,
    beta: true,
  },
  {
    prompt: "Save this summary to my Research folder in Pocket",
    uses: ["save_to_pocket"],
    available: true,
    beta: true,
  },
];

/** The MCP questions shown on the /mcp page and folded into the global FAQ. */
export const mcpFaq = [
  {
    q: "What is the Undistracted Me MCP server?",
    a: `It is a Model Context Protocol endpoint that lets AI assistants such as Claude and Cursor call Undistracted Me tools: today's date, date conversion, a monthly calendar, holidays and NEPSE company search and quotes. Six tools run on our server, and eight focus tools run on your device through an opt-in local bridge (Beta): your blocked sites, Pocket, events and Profiles.`,
  },
  {
    q: "Is my data sent anywhere?",
    a: `The remote server logs only tool-call counts, never the arguments you send or the results you get back. When a tool needs data from an upstream provider, such as holiday data or NEPSE prices, the server calls that provider on your behalf. The local-bridge tools run on your own device and their data never leaves it.`,
  },
  {
    q: "Which apps can connect to it?",
    a: `Any client that speaks the Model Context Protocol over HTTP, including Claude, Claude Code and Cursor. Add ${site.mcpUrl} to your client's server list and the tools appear automatically.`,
  },
  {
    q: "How much does it cost?",
    a: `It is free. The remote tools need no account and no API key. The local bridge is opt-in and free, part of the same open-source extension.`,
  },
];
