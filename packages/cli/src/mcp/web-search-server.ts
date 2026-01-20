#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
    CallToolRequestSchema,
    ListToolsRequestSchema,
    Tool,
} from "@modelcontextprotocol/sdk/types.js";
import axios from "axios";
import * as cheerio from "cheerio";
import { Readability } from "@mozilla/readability";
import { JSDOM } from "jsdom";
import TurndownService from "turndown";

const server = new Server(
    {
        name: "super-code-web-search",
        version: "1.0.0",
    },
    {
        capabilities: {
            tools: {},
        },
    }
);

const WEB_SEARCH_TOOL: Tool = {
    name: "web_search",
    description: "Search the web for a query. Returns a list of results with titles, links, and snippets. Use this to find information, documentation, or solve problems.",
    inputSchema: {
        type: "object",
        properties: {
            query: {
                type: "string",
                description: "The object to search for",
            },
        },
        required: ["query"],
    },
};

const READ_PAGE_TOOL: Tool = {
    name: "read_page",
    description: "Read the main content of a webpage. Returns the content in Markdown format. Use this to read documentation, articles, or search results.",
    inputSchema: {
        type: "object",
        properties: {
            url: {
                type: "string",
                description: " The URL to read",
            },
        },
        required: ["url"],
    },
};

server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [WEB_SEARCH_TOOL, READ_PAGE_TOOL],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
    if (request.params.name === "web_search") {
        const { query } = request.params.arguments as { query: string };
        try {
            // DuckDuckGo HTML Scraper (No API Key required)
            // Note: This is a fallback/default mechanism. For production reliability, an API is better.
            const response = await axios.get(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                }
            });

            const $ = cheerio.load(response.data);
            const results: any[] = [];

            $('.result').each((i, element) => {
                if (i > 8) return; // Limit to ~8 results
                const title = $(element).find('.result__title a').text().trim();
                const link = $(element).find('.result__title a').attr('href');
                const snippet = $(element).find('.result__snippet').text().trim();

                if (title && link) {
                    results.push({ title, link, snippet });
                }
            });

            if (results.length === 0) {
                return {
                    content: [{ type: "text", text: "No results found." }],
                };
            }

            return {
                content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
            };

        } catch (error: any) {
            return {
                content: [{ type: "text", text: `Search error: ${error.message}` }],
                isError: true,
            };
        }
    }

    if (request.params.name === "read_page") {
        const { url } = request.params.arguments as { url: string };
        try {
            const response = await axios.get(url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
                },
                timeout: 10000
            });

            const dom = new JSDOM(response.data, { url });
            const reader = new Readability(dom.window.document);
            const article = reader.parse();

            if (!article) {
                return {
                    content: [{ type: "text", text: "Could not parse page content." }],
                    isError: true
                };
            }

            const turndownService = new TurndownService();
            const markdown = turndownService.turndown(article.content);

            return {
                content: [{
                    type: "text",
                    text: `Title: ${article.title}\nURL: ${url}\n\n${markdown}`
                }],
            };
        } catch (error: any) {
            return {
                content: [{ type: "text", text: `Error reading page: ${error.message}` }],
                isError: true,
            };
        }
    }

    throw new Error("Tool not found");
});

async function run() {
    const transport = new StdioServerTransport();
    await server.connect(transport);
    console.error("Web Search MCP Server running on stdio");
}

run().catch((error) => {
    console.error("Fatal error in main loop:", error);
    process.exit(1);
});
