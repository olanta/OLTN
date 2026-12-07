import type { Dispatch, StateUpdater } from "preact/hooks";
import type {
  ComposeIntent,
  ComposeVisibility,
  MediaAttachment,
  Poll,
  Status,
} from "../../api/types";
import { htmlToPlainText } from "../../lib/format";
import type { PublishPoll, QuotePolicy } from "../../lib/publish-plan";

export interface ComposeContextSetters {
  setReplyTo: Dispatch<StateUpdater<{ id: string; acct: string } | null>>;
  setQuoteId: Dispatch<StateUpdater<string | null>>;
  setText: Dispatch<StateUpdater<string>>;
  setSpoiler: Dispatch<StateUpdater<string>>;
  setShowCw: Dispatch<StateUpdater<boolean>>;
  setVisibility: Dispatch<StateUpdater<ComposeVisibility>>;
  setSensitive: Dispatch<StateUpdater<boolean>>;
  setMedia: Dispatch<StateUpdater<MediaAttachment[]>>;
  setPoll: Dispatch<StateUpdater<PublishPoll | null>>;
  setQuotePolicy: Dispatch<StateUpdater<QuotePolicy>>;
}

/** Falls back to "public" for missing or unsupported quote policies. */
export function normalizeQuotePolicy(value: string | null | undefined): QuotePolicy {
  return value === "public" || value === "followers" || value === "nobody" ? value : "public";
}

const PRIVACY_ORDER: ComposeVisibility[] = ["public", "unlisted", "private", "direct"];

/** Most restrictive of the parent visibility and the user's default privacy
    (same rule as Mastodon's composer, so direct replies stay direct). */
export function replyVisibility(
  parent: string | null | undefined,
  userDefault: ComposeVisibility = "public",
): ComposeVisibility {
  const rank = (value: string | null | undefined): number => {
    const index = value ? PRIVACY_ORDER.indexOf(value as ComposeVisibility) : -1;
    return index >= 0 ? index : 0;
  };
  return PRIVACY_ORDER[Math.max(rank(parent), rank(userDefault))] ?? "public";
}

/** Normalizes the account's default post privacy (`source.privacy`). */
export function defaultComposeVisibility(value: string | null | undefined): ComposeVisibility {
  return value === "unlisted" || value === "private" || value === "direct" ? value : "public";
}

/** Reads the quote policy back from a status' quote approval summary. */
function quotePolicyFrom(automatic: readonly string[]): QuotePolicy {
  if (automatic.includes("public")) return "public";
  if (automatic.includes("followers")) return "followers";
  return "nobody";
}

/** Rebuilds the `PublishPoll` draft from an existing status poll. */
function editPoll(poll: Poll | null | undefined): PublishPoll | null {
  if (!poll) return null;
  return {
    options: poll.options.map((option) => option.title),
    expiresIn: poll.expiresAt
      ? Math.max(300, Math.ceil((Date.parse(poll.expiresAt) - Date.now()) / 1000))
      : 86400,
    multiple: poll.multiple,
  };
}

function normalizedAcct(acct: string, instance: string): string {
  const clean = acct.toLowerCase();
  return clean.includes("@") ? clean : `${clean}@${instance.toLowerCase()}`;
}

function replyMentionHandles(status: Status, instance: string, viewerAcct?: string): string[] {
  const viewer = viewerAcct?.toLowerCase();
  const seen = new Set<string>();
  const handles: string[] = [];
  const add = (acct: string): void => {
    const normalized = normalizedAcct(acct, instance);
    if (normalized === viewer || seen.has(normalized)) return;
    seen.add(normalized);
    handles.push(acct);
  };
  add(status.account.acct);
  for (const mention of status.mentions ?? []) add(mention.acct);
  return handles;
}

function prependMissingMentions(previous: string, mentions: readonly string[]): string {
  const typed = previous.trimStart();
  if (!typed) return `${mentions.join(" ")} `;
  const lower = typed.toLowerCase();
  const missing = mentions.filter((mention) => !lower.includes(mention.toLowerCase()));
  return missing.length ? `${missing.join(" ")} ${previous}` : previous;
}

/** Loads the status behind a reply/quote/edit intent into the composer. */
export function applyComposeContext(
  status: Status,
  mode: ComposeIntent["mode"],
  instance: string,
  set: ComposeContextSetters,
  options: { defaultVisibility?: ComposeVisibility; viewerAcct?: string } = {},
): void {
  if (mode === "reply") {
    const acct = status.account.acct.includes("@")
      ? status.account.acct
      : `${status.account.acct}@${instance}`;
    set.setReplyTo({ id: status.id, acct });
    set.setVisibility(replyVisibility(status.visibility, options.defaultVisibility));
    // Remote accounts only become a mention with the full user@domain;
    // a bare @username would be posted as plain text.
    const mentions = replyMentionHandles(status, instance, options.viewerAcct).map(
      (acct) => `@${acct}`,
    );
    // Keep text typed before the status finished loading, but make sure every
    // participant already mentioned in the post is also addressed.
    set.setText((prev) => prependMissingMentions(prev, mentions));
    return;
  }
  if (mode === "quote") {
    set.setQuoteId(status.id);
    return;
  }
  if (mode !== "edit") return;
  set.setText(() => htmlToPlainText(status.content, status.mentions ?? []));
  set.setSpoiler(status.spoilerText);
  set.setShowCw(!!status.spoilerText);
  set.setVisibility(status.visibility);
  set.setSensitive(status.sensitive);
  set.setMedia(status.mediaAttachments);
  set.setPoll(editPoll(status.poll));
  const approval = status.quoteApproval;
  if (approval) set.setQuotePolicy(quotePolicyFrom(approval.automatic));
}
