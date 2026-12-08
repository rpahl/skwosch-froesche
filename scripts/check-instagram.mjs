#!/usr/bin/env node
const version = process.env.INSTAGRAM_API_VERSION || "v27.0";
const accountId = process.env.INSTAGRAM_ACCOUNT_ID?.trim();
const token = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();

if (!accountId || !token) {
  throw new Error("INSTAGRAM_ACCOUNT_ID and INSTAGRAM_ACCESS_TOKEN must be set.");
}

function graphUrl(path, params = {}) {
  const url = new URL(`https://graph.facebook.com/${version}/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set("access_token", token);
  return url;
}

async function get(path, params) {
  const response = await fetch(graphUrl(path, params));
  const data = await response.json();
  if (!response.ok || data.error) {
    const e = data.error ?? {};
    throw new Error([e.message || `Graph API error ${response.status}`, e.type && `type=${e.type}`, e.code && `code=${e.code}`, e.error_subcode && `subcode=${e.error_subcode}`, e.fbtrace_id && `trace=${e.fbtrace_id}`].filter(Boolean).join(' | '));
  }
  return data;
}

const account = await get(accountId, { fields: "id,username" });
console.log(`Instagram account: @${account.username}`);

const quota = await get(`${accountId}/content_publishing_limit`, { fields: "quota_usage,config" });
console.log(`Publishing quota: ${JSON.stringify(quota.data?.[0] ?? quota)}`);
