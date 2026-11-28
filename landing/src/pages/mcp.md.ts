import type { APIRoute } from "astro";
import { renderMarkdownAlternate } from "@jdevalk/astro-seo-graph";
import { site } from "../data/site.js";
import { mcpUrl, remoteTools, localTools, promptRecipes } from "../data/mcp.js";

/**
 * Markdown alternate of the /mcp page, served at /mcp.md, so agent crawlers
 * can read the tool list and connect instructions without parsing HTML. The
 * tool table is generated from the shared manifest, never hand-copied.
 */
export const GET: APIRoute = () => {
  const body = [
    `# ${site.name} MCP server`,
    "",
    `A free, read-only MCP server at ${mcpUrl} that gives AI assistants Nepali calendar and NEPSE tools, plus an opt-in local bridge for focus tools.`,
    "",
    "## Connect",
    "",
    "Add the endpoint to any Model Context Protocol client (Claude, Claude Code, Cursor). No account, no API key.",
    "",
    "```json",
    JSON.stringify(
      { mcpServers: { "undistracted-me": { url: mcpUrl } } },
      null,
      2,
    ),
    "```",
    "",
    "## Tools available today (remote, read-only)",
    "",
    ...remoteTools.map((t) => `- **${t.name}**: ${t.description}`),
    "",
    "## Local bridge tools (Beta)",
    "",
    ...localTools.map((t) => `- **${t.name}**: ${t.description}`),
    "",
    "## Prompt recipes",
    "",
    ...promptRecipes.map(
      (r) => `- ${r.prompt} (${r.available ? (r.beta ? "beta" : "live") : "coming soon"})`,
    ),
    "",
    "## Project",
    "",
    `- [Source code (GitHub)](${site.githubUrl})`,
    `- [Changelog](${site.url}${site.changelogUrl})`,
    `- [Privacy policy & terms](${site.url}${site.privacyUrl})`,
  ].join("\n");

  const { markdown, canonicalHref } = renderMarkdownAlternate({
    frontmatter: {
      title: "Undistracted Me MCP: Nepali Calendar, NEPSE and Focus Tools for AI",
      canonical: `${site.url}/mcp/`,
      description:
        "Connect Claude, Cursor and other AI apps to Undistracted Me. A free MCP server for Bikram Sambat dates, Nepali holidays and NEPSE prices, plus an opt-in local bridge for focus tools.",
      author: site.author.name,
      tags: [
        "mcp",
        "model context protocol",
        "nepali calendar",
        "nepse",
        "ai",
        "focus",
        "browser extension",
      ],
    },
    body,
  });

  return new Response(markdown, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "max-age=300",
      "X-Robots-Tag": "noindex, follow",
      Link: `<${canonicalHref}>; rel="canonical"`,
    },
  });
};
