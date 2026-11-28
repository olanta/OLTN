import type { Account, RestClient } from "../api/types";
import type { Backup } from "./backup";
import { httpStatusOf } from "./errors";

export type ImportPhase = "following" | "lists" | "filters" | "mutes" | "blocks" | "domains";

export interface ImportProgress {
  phase: ImportPhase;
  done: number;
  total: number;
}

export interface ImportSummary {
  followed: number;
  lists: number;
  filters: number;
  mutes: number;
  blocks: number;
  domains: number;
  skipped: number;
}

export interface ImportOptions {
  onProgress?: (progress: ImportProgress) => void;
  isCancelled?: () => boolean;
}

/** Small pause between mutations to stay friendly with instance rate limits. */
const STEP_DELAY = 300;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** Runs a request, waiting once for a 429 reset window; null on failure. */
async function attempt<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    if (httpStatusOf(err) !== 429) return null;
    await sleep(15_000);
    try {
      return await fn();
    } catch {
      return null;
    }
  }
}

async function resolveAccount(client: RestClient, handle: string): Promise<Account | null> {
  return attempt(async () => {
    const result = await client.v2.search.list({
      q: handle,
      resolve: true,
      type: "accounts",
      limit: 5,
    });
    return result.accounts.find((account) => account.acct.toLowerCase() === handle) ?? null;
  });
}

type AccountFinder = (handle: string) => Promise<Account | null>;

interface ImportContext {
  client: RestClient;
  backup: Backup;
  summary: ImportSummary;
  find: AccountFinder;
  onProgress?: ImportOptions["onProgress"];
  cancelled: () => boolean;
}

function report(ctx: ImportContext, phase: ImportPhase, done: number, total: number): void {
  ctx.onProgress?.({ phase, done, total });
}

async function importFollowing(ctx: ImportContext): Promise<boolean> {
  const { backup, client, summary, find } = ctx;
  for (const [index, handle] of backup.following.entries()) {
    if (ctx.cancelled()) return false;
    const account = await find(handle);
    if (!account) {
      summary.skipped++;
    } else {
      const followed = await attempt(() => client.v1.accounts.$select(account.id).follow());
      if (followed) summary.followed++;
      else summary.skipped++;
    }
    report(ctx, "following", index + 1, backup.following.length);
    await sleep(STEP_DELAY);
  }
  return true;
}

async function listAccountIds(
  ctx: ImportContext,
  handles: readonly string[],
): Promise<string[] | null> {
  const ids: string[] = [];
  for (const handle of handles) {
    if (ctx.cancelled()) return null;
    const account = await ctx.find(handle);
    if (account) ids.push(account.id);
    else ctx.summary.skipped++;
    await sleep(STEP_DELAY);
  }
  return ids;
}

async function importList(ctx: ImportContext, list: Backup["lists"][number]): Promise<boolean> {
  const created = await attempt(() => ctx.client.v1.lists.create({ title: list.title }));
  if (!created) {
    ctx.summary.skipped++;
    return true;
  }
  const ids = await listAccountIds(ctx, list.accounts);
  if (!ids) return false;
  const added = ids.length
    ? await attempt(() =>
        ctx.client.v1.lists.$select(created.id).accounts.create({ accountIds: ids }),
      )
    : true;
  if (added) ctx.summary.lists++;
  else ctx.summary.skipped += ids.length;
  return true;
}

async function importLists(ctx: ImportContext): Promise<boolean> {
  const { backup } = ctx;
  for (const [index, list] of backup.lists.entries()) {
    if (ctx.cancelled()) return false;
    if (!(await importList(ctx, list))) return false;
    report(ctx, "lists", index + 1, backup.lists.length);
    await sleep(STEP_DELAY);
  }
  return true;
}

async function importFilters(ctx: ImportContext): Promise<boolean> {
  const { backup, client, summary } = ctx;
  for (const [index, filter] of backup.filters.entries()) {
    if (ctx.cancelled()) return false;
    const created = await attempt(() =>
      client.v2.filters.create({
        title: filter.title,
        context: filter.context.length ? filter.context : ["home"],
        filterAction: filter.action,
        keywordsAttributes: filter.keywords.length ? filter.keywords : null,
      }),
    );
    if (created) summary.filters++;
    else summary.skipped++;
    report(ctx, "filters", index + 1, backup.filters.length);
    await sleep(STEP_DELAY);
  }
  return true;
}

async function importMutes(ctx: ImportContext): Promise<boolean> {
  const { backup, client, summary, find } = ctx;
  for (const [index, handle] of backup.mutes.entries()) {
    if (ctx.cancelled()) return false;
    const account = await find(handle);
    const muted = account
      ? await attempt(() => client.v1.accounts.$select(account.id).mute())
      : null;
    if (muted) summary.mutes++;
    else summary.skipped++;
    report(ctx, "mutes", index + 1, backup.mutes.length);
    await sleep(STEP_DELAY);
  }
  return true;
}

async function importBlocks(ctx: ImportContext): Promise<boolean> {
  const { backup, client, summary, find } = ctx;
  for (const [index, handle] of backup.blocks.entries()) {
    if (ctx.cancelled()) return false;
    const account = await find(handle);
    const blocked = account
      ? await attempt(() => client.v1.accounts.$select(account.id).block())
      : null;
    if (blocked) summary.blocks++;
    else summary.skipped++;
    report(ctx, "blocks", index + 1, backup.blocks.length);
    await sleep(STEP_DELAY);
  }
  return true;
}

async function importDomains(ctx: ImportContext): Promise<boolean> {
  const { backup, client, summary } = ctx;
  for (const [index, domain] of backup.domainBlocks.entries()) {
    if (ctx.cancelled()) return false;
    const blocked = await attempt(() => client.v1.domainBlocks.create({ domain }));
    if (blocked === null) summary.skipped++;
    else summary.domains++;
    report(ctx, "domains", index + 1, backup.domainBlocks.length);
    await sleep(STEP_DELAY);
  }
  return true;
}

/** Recreates the portable account data from an OLTN backup on the current instance. */
export async function importAccountData(
  client: RestClient,
  backup: Backup,
  options: ImportOptions = {},
): Promise<ImportSummary> {
  const { onProgress, isCancelled } = options;
  const summary: ImportSummary = {
    followed: 0,
    lists: 0,
    filters: 0,
    mutes: 0,
    blocks: 0,
    domains: 0,
    skipped: 0,
  };
  const resolved = new Map<string, Account>();
  const find: AccountFinder = async (handle) => {
    const cached = resolved.get(handle);
    if (cached) return cached;
    const account = await resolveAccount(client, handle);
    if (account) resolved.set(handle, account);
    return account;
  };
  const ctx: ImportContext = {
    client,
    backup,
    summary,
    find,
    onProgress,
    cancelled: () => isCancelled?.() === true,
  };

  const phases = [
    importFollowing,
    importLists,
    importFilters,
    importMutes,
    importBlocks,
    importDomains,
  ];
  for (const phase of phases) {
    if (!(await phase(ctx))) return summary;
  }
  return summary;
}
