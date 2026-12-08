#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUTBOX_POST = join(ROOT, "outbox", "instagram-post.json");
const POSTS_PATH = join(ROOT, "data", "instagram-posts.json");
const version = process.env.INSTAGRAM_API_VERSION || "v27.0";
const accountId = process.env.INSTAGRAM_ACCOUNT_ID?.trim();
const token = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();

if (!accountId || !token) {
  throw new Error("INSTAGRAM_ACCOUNT_ID and INSTAGRAM_ACCESS_TOKEN must be set.");
}

const post = JSON.parse(await readFile(OUTBOX_POST, "utf8"));
const registry = JSON.parse(await readFile(POSTS_PATH, "utf8").catch(() => '{"posts":{}}'));
registry.posts ??= {};

if (registry.posts[post.id]) {
  console.log(`Instagram post ${post.id} already published as ${registry.posts[post.id].mediaId}.`);
  process.exit(0);
}

async function graph(path, options = {}) {
  const method = options.method ?? "GET";
  const url = new URL(`https://graph.facebook.com/${version}/${path}`);
  const params = new URLSearchParams(options.body ?? {});
  params.set("access_token", token);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    url.searchParams.set(key, value);
  }
  let body;
  if (method === "GET" || method === "HEAD") {
    for (const [key, value] of params) url.searchParams.set(key, value);
  } else {
    body = params;
  }
  const response = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/x-www-form-urlencoded" } : undefined,
    body,
  });
  const data = await response.json();
  if (!response.ok || data.error) {
    const e = data.error ?? {};
    throw new Error([e.message || `Graph API error ${response.status}`, e.type && `type=${e.type}`, e.code && `code=${e.code}`, e.error_subcode && `subcode=${e.error_subcode}`, e.fbtrace_id && `trace=${e.fbtrace_id}`].filter(Boolean).join(' | '));
  }
  return data;
}

const container = await graph(`${accountId}/media`, {
  method: "POST",
  body: {
    image_url: post.imageUrl,
    caption: post.caption,
  },
});
console.log(`Media container created: ${container.id}`);

let status = "IN_PROGRESS";
for (let attempt = 0; attempt < 20 && status !== "FINISHED"; attempt += 1) {
  await new Promise((resolve) => setTimeout(resolve, 3000));
  const result = await graph(container.id, { query: { fields: "status_code" } });
  status = result.status_code ?? "IN_PROGRESS";
  console.log(`Container status: ${status}`);
  if (status === "ERROR") throw new Error("Instagram media container failed.");
}
if (status !== "FINISHED") throw new Error(`Instagram container did not finish (last status: ${status}).`);

const published = await graph(`${accountId}/media_publish`, {
  method: "POST",
  body: { creation_id: container.id },
});
console.log(`Published Instagram media: ${published.id}`);

registry.posts[post.id] = {
  mediaId: published.id,
  imageUrl: post.imageUrl,
  postedAt: new Date().toISOString(),
};
await writeFile(POSTS_PATH, `${JSON.stringify(registry, null, 2)}\n`);
