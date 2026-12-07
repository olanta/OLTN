import type { JSX, RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { useSnapshot } from "valtio";
import type { Collection, Status } from "../../api/types";
import { t } from "../../i18n/pt-BR";
import { fullDate, languageName, timeAgo } from "../../lib/format";
import { canBoostStatus } from "../../lib/boost";
import { clientFor, hrefFor, localStatus, sourceInstanceFor } from "../../lib/identity";
import { back, navigate } from "../../lib/router";
import { statusShareLink } from "../../lib/share";
import { snapshotValue } from "../../lib/snapshot";
import { TRANSLATE_TARGETS } from "../../lib/translate";
import {
  currentAccount,
  putStatus,
  setCompose,
  statusKey as statusKeyOf,
  store,
  toast,
} from "../../state/store";
import {
  blockStatusAuthor,
  deleteStatus,
  muteStatusAuthor,
  toggleStatusAction,
  toggleStatusPin,
} from "../../state/status-actions";
import { useStatus } from "../../state/hooks";
import { Avatar } from "../ui/Avatar";
import { Icon } from "../ui/Icon";
import { Content } from "./Content";
import { EmojiText } from "./EmojiText";
import { MediaGrid } from "./Media";
import { PollView } from "./Poll";
import { ReportSheet } from "./ReportSheet";
import { StatusActionsBar, type ToggleKind } from "./StatusActionsBar";
import { useStatusTranslation, type StatusTranslationState } from "./useStatusTranslation";
import "./status.css";

interface StatusCardProps {
  statusKey: string;
  /** Status object kept by the view (notifications/feeds) when the global cache evicts it. */
  fallback?: Status;
  /** Instance where the fallback status id is valid. */
  fallbackInstance?: string;
  compact?: boolean;
  inThread?: boolean;
  showActions?: boolean;
  hideHeader?: boolean;
}

interface ActionMenuPos {
  top?: number;
  bottom?: number;
  right: number;
}

function hostOf(status: Status): string {
  try {
    return new URL(status.uri).host;
  } catch {
    return store.instance?.uri ?? "";
  }
}

function ReblogLine({ booster, href }: { booster: Status; href: string }): JSX.Element {
  return (
    <div class="reblog-line">
      <Icon name="repeat-line" size={14} />
      <a href={`#${href}`} onClick={(e) => e.stopPropagation()}>
        {booster.account.displayName ? (
          <EmojiText text={booster.account.displayName} emojis={booster.account.emojis} />
        ) : (
          booster.account.username
        )}
      </a>
      <span class="faint">{t.boosted}</span>
    </div>
  );
}

function Byline({
  target,
  host,
  compact,
  openHref,
  onAuthor,
}: {
  target: Status;
  host: string;
  compact: boolean;
  openHref: string;
  onAuthor: (e: MouseEvent) => void;
}): JSX.Element {
  return (
    <div class="byline" onClick={onAuthor}>
      <Avatar
        src={target.account.avatar}
        name={target.account.displayName || target.account.username}
        size={compact ? 34 : 42}
      />
      <div class="byline-text">
        <div class="display-name">
          <EmojiText
            text={target.account.displayName || target.account.username}
            emojis={target.account.emojis}
          />
        </div>
        <div class="handle">
          @{target.account.acct}
          {!target.account.acct.includes("@") && host !== (store.instance?.uri ?? "")
            ? `@${host}`
            : ""}
        </div>
      </div>
      <span class="status-meta">
        {(target.visibility === "private" || target.visibility === "direct") && (
          <span
            class="status-lock"
            title={target.visibility === "direct" ? t.visDirect : t.visPrivate}
            aria-label={target.visibility === "direct" ? t.visDirect : t.visPrivate}
          >
            <Icon name="lock-line" size={13} />
          </span>
        )}
        <time
          class="timestamp"
          dateTime={target.createdAt}
          title={fullDate(target.createdAt)}
          onClick={(e) => {
            e.stopPropagation();
            navigate(openHref);
          }}
        >
          {timeAgo(target.createdAt)}
        </time>
      </span>
    </div>
  );
}

function SpoilerNotice({
  text,
  open,
  onOpen,
}: {
  text: string;
  open: boolean;
  onOpen: () => void;
}): JSX.Element {
  return (
    <div class="spoiler">
      <div class="spoiler-label">
        <Icon name="eye-close-line" size={14} />
        {t.warningPrefix} {text}
      </div>
      {!open && (
        <button
          type="button"
          class="cw-toggle"
          onClick={(e) => {
            e.stopPropagation();
            onOpen();
          }}
        >
          {t.showMore}
        </button>
      )}
    </div>
  );
}

function LinkCard({ card }: { card: NonNullable<Status["card"]> }): JSX.Element {
  return (
    <a
      class="link-card"
      href={card.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
    >
      {card.image && (
        <img
          src={card.image}
          alt=""
          width={card.width ?? undefined}
          height={card.height ?? undefined}
          loading="lazy"
        />
      )}
      <span class="title">{card.title}</span>
      {card.description && <span class="desc clamp-2">{card.description}</span>}
      <span class="provider">{card.providerName}</span>
    </a>
  );
}

function StatusCollections({
  collections,
  sourceInstance,
}: {
  collections: readonly Collection[];
  sourceInstance: string;
}): JSX.Element | null {
  if (!collections.length) return null;
  return (
    <div class="status-collections" onClick={(e) => e.stopPropagation()}>
      <span class="status-collections-label">
        <Icon name="group-line" size={14} />
        {t.statusInCollection}
      </span>
      {collections.slice(0, 3).map((collection) => (
        <button
          key={collection.id}
          type="button"
          class="status-collection-link"
          onClick={() => navigate(hrefFor.collection(collection.id, sourceInstance))}
        >
          {collection.name}
        </button>
      ))}
    </div>
  );
}

function QuotedStatusCard({
  status,
  sourceInstance,
}: {
  status: Status;
  sourceInstance: string;
}): JSX.Element {
  const href = hrefFor.status(status.id, sourceInstance);
  const media = status.mediaAttachments.find(
    (attachment) => attachment.type === "image" || attachment.type === "gifv",
  );
  const open = (e: MouseEvent): void => {
    e.stopPropagation();
    navigate(href);
  };
  return (
    <div
      class="quote-card"
      role="link"
      tabIndex={0}
      aria-label={`${t.quotedPost}: ${status.account.displayName || status.account.username}`}
      onClick={open}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        e.stopPropagation();
        navigate(href);
      }}
    >
      <div class="quote-head">
        <Avatar
          src={status.account.avatar}
          name={status.account.displayName || status.account.username}
          size={20}
        />
        <span class="quote-head-text">
          <span class="quote-author">
            <EmojiText
              text={status.account.displayName || status.account.username}
              emojis={status.account.emojis}
            />
          </span>
          <span class="quote-handle">@{status.account.acct}</span>
        </span>
        <time dateTime={status.createdAt} title={fullDate(status.createdAt)}>
          {timeAgo(status.createdAt)}
        </time>
      </div>
      {status.spoilerText ? (
        <div class="quote-cw">
          <Icon name="eye-close-line" size={13} />
          {t.warningPrefix} {status.spoilerText}
        </div>
      ) : (
        <Content
          html={status.content}
          emojis={status.emojis}
          class="quote-content"
          hideQuoteInline={!!status.quote}
        />
      )}
      {media && !status.sensitive && !status.spoilerText && (
        <img
          class="quote-media"
          src={media.previewUrl ?? media.url ?? ""}
          alt={media.description ?? ""}
          loading="lazy"
        />
      )}
      {status.card && !status.mediaAttachments.length && <LinkCard card={status.card} />}
    </div>
  );
}

function StatusTranslationBlock({
  target,
  canAct,
  translation,
}: {
  target: Status;
  canAct: boolean;
  translation: StatusTranslationState;
}): JSX.Element | null {
  if (translation.translated) {
    return (
      <div class="translation muted" onClick={(e) => e.stopPropagation()}>
        <span class="faint">
          {t.translated} Ã‚Â· {languageName(translation.transLang)}
        </span>{" "}
        <button
          type="button"
          class="cw-toggle"
          onClick={(e) => {
            e.stopPropagation();
            translation.showOriginal();
          }}
        >
          {t.showOriginal}
        </button>
      </div>
    );
  }
  if (!canAct) return null;
  return (
    <div class="translation" onClick={(e) => e.stopPropagation()} ref={translation.containerRef}>
      <button
        type="button"
        class="cw-toggle"
        disabled={translation.translating}
        aria-haspopup="listbox"
        aria-expanded={translation.menuOpen}
        onClick={() => translation.setMenuOpen(!translation.menuOpen)}
      >
        {translation.translating
          ? t.loading
          : `${t.translate}${target.language ? ` (${target.language})` : ""}`}
      </button>
      {translation.menuOpen && (
        <div class="translate-menu status-translate-menu" role="listbox" aria-label={t.translateTo}>
          {TRANSLATE_TARGETS.map((code) => (
            <button
              key={code}
              type="button"
              role="option"
              aria-selected={false}
              class="translate-option"
              onClick={() => void translation.translate(code)}
            >
              <span>{languageName(code)}</span>
              <span class="faint">{code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Report/block menu position, outside-click and anchoring. */
function useActionMenu() {
  const [menuPos, setMenuPos] = useState<ActionMenuPos | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuPos) return;
    const onDown = (e: PointerEvent): void => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuPos(null);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [menuPos]);

  const open = (e: MouseEvent): void => {
    e.stopPropagation();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const right = Math.max(8, window.innerWidth - rect.right);
    setMenuPos(
      window.innerHeight - rect.bottom < 150
        ? { bottom: window.innerHeight - rect.top + 6, right }
        : { top: rect.bottom + 6, right },
    );
  };

  const close = (): void => setMenuPos(null);

  return { menuPos, menuRef, open, close };
}

function StatusActionMenu({
  pos,
  menuRef,
  onReport,
  onBlock,
  onMute,
}: {
  pos: ActionMenuPos;
  menuRef: RefObject<HTMLDivElement | null>;
  onReport: (e: MouseEvent) => void;
  onBlock: (e: MouseEvent) => void;
  onMute: (e: MouseEvent) => void;
}): JSX.Element {
  return (
    <div
      ref={menuRef}
      class="action-menu"
      role="menu"
      style={{ top: pos.top, bottom: pos.bottom, right: pos.right }}
    >
      <button type="button" role="menuitem" class="action-menu-item" onClick={onReport}>
        <Icon name="report-line" size={15} />
        {t.reportPost}
      </button>
      <button type="button" role="menuitem" class="action-menu-item" onClick={onMute}>
        <Icon name="volume-line" size={15} />
        {t.muteUser}
      </button>
      <button type="button" role="menuitem" class="action-menu-item danger" onClick={onBlock}>
        <Icon name="user-forbid-line" size={15} />
        {t.blockUser}
      </button>
    </div>
  );
}

export function StatusCard({
  fallback,
  fallbackInstance,
  ...props
}: StatusCardProps): JSX.Element | null {
  const cached = useStatus(props.statusKey);

  useEffect(() => {
    if (cached || !fallback) return;
    console.warn("[oltn] status cache miss; restoring fallback", {
      statusKey: props.statusKey,
      totalStatuses: Object.keys(store.statuses).length,
    });
    putStatus(fallback, fallbackInstance);
  }, [cached, fallback, fallbackInstance, props.statusKey]);

  const outer = cached ?? fallback ?? null;
  if (!outer) return null;
  return <StatusCardView outer={outer} {...props} />;
}

function canQuoteStatus(target: Status, canAct: boolean): boolean {
  if (!canAct) return false;
  const approval = target.quoteApproval;
  if (!approval) return false;
  if (approval.currentUser === "denied" || approval.currentUser === "unknown") return false;
  return target.visibility !== "private" && target.visibility !== "direct";
}

function quoteParts(
  target: Status,
  sourceInstance: string,
): { quoted: Status | null; quoteHref: string | null } {
  const entity = target.quote;
  if (entity?.state !== "accepted") return { quoted: null, quoteHref: null };
  const quoted = "quotedStatus" in entity ? (entity.quotedStatus ?? null) : null;
  const id = "quotedStatusId" in entity ? entity.quotedStatusId : null;
  return { quoted, quoteHref: id ? hrefFor.status(id, sourceInstance) : null };
}

function collectionsOf(target: Status): Collection[] {
  return (
    target.taggedCollections ??
    (target as Status & { tagged_collections?: Collection[] }).tagged_collections ??
    []
  );
}

type StatusFilterResult = NonNullable<Status["filtered"]>[number];

function filterState(
  target: Status,
  host: string,
): { hidden: boolean; warned?: StatusFilterResult } {
  const filtered = (target.filtered ?? []).filter((entry) => entry.filter);
  return {
    hidden: filtered.some(
      (entry) => entry.filter.filterAction === "hide" && host !== (store.instance?.uri ?? ""),
    ),
    warned: filtered.find((entry) => entry.filter.filterAction !== "hide"),
  };
}

function actionVisibility(
  isSelf: boolean,
  canAct: boolean,
  sameInstance: boolean,
  hasPinned: boolean,
): { edit: boolean; remove: boolean; more: boolean; pin: boolean } {
  return {
    edit: isSelf && canAct && sameInstance,
    remove: isSelf && canAct,
    more: !isSelf && canAct,
    pin: isSelf && canAct && hasPinned,
  };
}

interface StatusContentProps {
  target: Status;
  targetKey: string;
  sourceInstance: string;
  canAct: boolean;
  accountInstance?: string;
  translation: StatusTranslationState;
  quoted: Status | null;
  quoteHref: string | null;
  collections: Collection[];
  host: string;
  cwHidden: boolean;
}

function StatusContent({
  target,
  targetKey,
  sourceInstance,
  canAct,
  accountInstance,
  translation,
  quoted,
  quoteHref,
  collections,
  host,
  cwHidden,
}: StatusContentProps): JSX.Element | null {
  if (cwHidden) return null;
  const displayContent = translation.translated ? translation.translated.content : target.content;
  return (
    <>
      <Content
        html={displayContent}
        emojis={target.emojis}
        class={translation.translated ? "translated" : ""}
        hideQuoteInline={!!quoted || !!quoteHref}
      />
      <StatusTranslationBlock target={target} canAct={canAct} translation={translation} />
      {quoted ? (
        <QuotedStatusCard status={quoted} sourceInstance={sourceInstance} />
      ) : (
        quoteHref && (
          <a
            class="quote-card quote-card-link"
            href={`#${quoteHref}`}
            onClick={(e) => e.stopPropagation()}
          >
            <Icon name="quote-left-line" size={15} />
            {t.quotedPost}
            <Icon name="arrow-right-line" size={14} />
          </a>
        )
      )}
      <StatusCollections collections={collections} sourceInstance={sourceInstance} />
      <MediaGrid
        attachments={target.mediaAttachments}
        instance={host}
        sensitive={target.sensitive}
      />
      {target.poll && (
        <PollView
          poll={target.poll}
          statusKey={targetKey}
          canVote={canAct && sourceInstance === accountInstance}
        />
      )}
      {target.card && !target.mediaAttachments.length && <LinkCard card={target.card} />}
    </>
  );
}
function statusCardClass(compact?: boolean, inThread?: boolean): string {
  return `status-card ${compact ? "compact" : ""} ${inThread ? "in-thread" : ""}`;
}

function openOnEnter(event: KeyboardEvent, href: string): void {
  if (event.key === "Enter") navigate(href);
}

function FilterWarning({ warned }: { warned: StatusFilterResult | undefined }): JSX.Element | null {
  if (!warned) return null;
  return (
    <div class="filter-warning" onClick={(e) => e.stopPropagation()}>
      <Icon name="filter-line" size={15} />
      {t.filterHiddenBy} {warned.filter.title}
    </div>
  );
}

function StatusCardHeader({
  booster,
  target,
  host,
  compact,
  openHref,
  onAuthor,
  hideHeader,
  cwOpen,
  onOpenCw,
}: {
  booster: Status | null;
  target: Status;
  host: string;
  compact?: boolean;
  openHref: string;
  onAuthor: (event: MouseEvent) => void;
  hideHeader?: boolean;
  cwOpen: boolean;
  onOpenCw: () => void;
}): JSX.Element {
  return (
    <>
      {booster && (
        <ReblogLine
          booster={booster}
          href={hrefFor.accountById(
            sourceInstanceFor(statusKeyOf(booster), booster),
            booster.account.id,
          )}
        />
      )}
      {!hideHeader && (
        <Byline
          target={target}
          host={host}
          compact={!!compact}
          openHref={openHref}
          onAuthor={onAuthor}
        />
      )}
      {target.spoilerText && (
        <SpoilerNotice text={target.spoilerText} open={cwOpen} onOpen={onOpenCw} />
      )}
    </>
  );
}

interface StatusCardViewProps extends StatusCardProps {
  outer: Status;
}

function resolveOuterStatus(
  outer: Status,
  statuses: Record<string, unknown>,
): { target: Status; booster: Status | null } {
  const innerKey = outer.reblog ? statusKeyOf(outer.reblog) : null;
  const cachedInner = innerKey
    ? snapshotValue<Status>(statuses[innerKey] as Status | undefined)
    : undefined;
  const target = cachedInner ?? snapshotValue<Status>(outer.reblog) ?? outer;
  return { target, booster: outer.reblog ? outer : null };
}

function StatusCardView({
  outer,
  compact,
  inThread,
  showActions = true,
  hideHeader,
}: StatusCardViewProps): JSX.Element | null {
  const appState = useSnapshot(store);
  const [cwOpen, setCwOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const menu = useActionMenu();

  // Boost cards display the inner status through its own cache entry (like
  // Phanpy's recursive <Status>), so stream/refetch/action updates reflect.
  const { target, booster } = resolveOuterStatus(outer, appState.statuses);
  const host = hostOf(target);
  const account = currentAccount();
  const canAct = appState.auth === "authenticated" && !!account;
  const isSelf = !!appState.me && appState.me.id === target.account.id;
  const canQuote = canQuoteStatus(target, canAct);
  const targetKey = statusKeyOf(target);
  // The `id` is only valid on the instance that originated the status Ã¢â‚¬â€ for
  // remote/boosted posts this is not the author's host.
  const sourceInstance = sourceInstanceFor(targetKey, target);
  const openHref = hrefFor.status(target.id, sourceInstance);
  const { quoted, quoteHref } = quoteParts(target, sourceInstance);
  const taggedCollections = collectionsOf(target);

  /** Status id on the account instance (resolves posts from other instances). */
  const resolveLocalId = async (): Promise<string | null> => {
    if (!account) return null;
    const local = await localStatus(
      clientFor(account.instance).client,
      account.instance,
      target,
      sourceInstance,
    );
    if (!local) return null;
    if (local !== target) putStatus(local, account.instance);
    return local.id;
  };

  const translation = useStatusTranslation(target, account, resolveLocalId);

  const blockUser = async (): Promise<void> => {
    if (!account) return;
    menu.close();
    if (!window.confirm(`${t.blockConfirm} @${target.account.acct}`)) return;
    await blockStatusAuthor(clientFor(account.instance), targetKey);
  };

  const muteUser = async (): Promise<void> => {
    if (!account) return;
    menu.close();
    await muteStatusAuthor(clientFor(account.instance), targetKey);
  };

  const removeStatus = async (e: MouseEvent): Promise<void> => {
    e.stopPropagation();
    if (!account) return;
    if (!window.confirm(t.deleteConfirm)) return;
    const removed = await deleteStatus(clientFor(account.instance), targetKey);
    // The focused card of a thread page has nothing left to show after it is
    // deleted; leave the now-empty page.
    if (removed && inThread) back();
  };

  const pinStatus = async (e: MouseEvent): Promise<void> => {
    e.stopPropagation();
    if (!account) return;
    await toggleStatusPin(clientFor(account.instance), targetKey);
  };

  const shareStatus = async (e: MouseEvent): Promise<void> => {
    e.stopPropagation();
    const fallback = `${location.origin}${location.pathname}#${hrefFor.status(
      target.id,
      sourceInstance,
    )}`;
    try {
      await navigator.clipboard.writeText(statusShareLink(target, fallback));
      toast(t.linkCopied, "ok");
    } catch (err) {
      console.warn("[oltn] share failed", err);
      toast(t.errorGeneric, "error");
    }
  };

  const { hidden, warned } = filterState(target, host);

  const openStatus = (e: MouseEvent): void => {
    const el = e.target as HTMLElement;
    // Links, buttons, media and polls have their own behavior
    if (el.closest("a, button, .media-grid, .poll")) return;
    // Do not navigate while the user is selecting text
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.toString().trim()) return;
    navigate(openHref);
  };

  const openAuthor = (e: MouseEvent): void => {
    e.stopPropagation();
    navigate(hrefFor.accountById(sourceInstance, target.account.id));
  };

  const act = (kind: ToggleKind, e: MouseEvent): void => {
    e.stopPropagation();
    if (!canAct || !account) return;
    void toggleStatusAction(clientFor(account.instance), targetKey, kind);
  };

  const reply = async (e: MouseEvent): Promise<void> => {
    e.stopPropagation();
    if (!canAct) return;
    const id = await resolveLocalId();
    if (!id) {
      toast(t.errorGeneric, "error");
      return;
    }
    setCompose({ mode: "reply", statusId: id });
  };

  const quote = async (e: MouseEvent): Promise<void> => {
    e.stopPropagation();
    if (!canAct || !canQuote) return;
    const id = await resolveLocalId();
    if (!id) {
      toast(t.errorGeneric, "error");
      return;
    }
    setCompose({ mode: "quote", statusId: id });
  };

  const cwHidden = !!target.spoilerText && !cwOpen;
  const blockedAccount = appState.blockedAccounts.includes(target.account.acct);
  const actions = actionVisibility(
    isSelf,
    canAct,
    sourceInstance === account?.instance,
    target.pinned != null,
  );

  if (hidden || blockedAccount) return null;

  return (
    <>
      <article
        class={statusCardClass(compact, inThread)}
        data-focusable
        onClick={openStatus}
        tabIndex={0}
        onKeyDown={(e) => openOnEnter(e, openHref)}
      >
        <StatusCardHeader
          booster={booster}
          target={target}
          host={host}
          compact={compact}
          openHref={openHref}
          onAuthor={openAuthor}
          hideHeader={hideHeader}
          cwOpen={cwOpen}
          onOpenCw={() => setCwOpen(true)}
        />

        <StatusContent
          target={target}
          targetKey={targetKey}
          sourceInstance={sourceInstance}
          canAct={canAct}
          accountInstance={account?.instance}
          translation={translation}
          quoted={quoted}
          quoteHref={quoteHref}
          collections={taggedCollections}
          host={host}
          cwHidden={cwHidden}
        />

        <FilterWarning warned={warned} />

        {showActions && (
          <StatusActionsBar
            target={target}
            canAct={canAct}
            showEdit={actions.edit}
            showDelete={actions.remove}
            showMore={actions.more}
            showBoost={canBoostStatus(target, appState.me?.id) || target.reblogged === true}
            showQuote={canQuote}
            showPin={actions.pin}
            pinned={target.pinned === true}
            menuOpen={!!menu.menuPos}
            onReply={reply}
            onQuote={(e) => void quote(e)}
            onAct={act}
            onPin={(e) => void pinStatus(e)}
            onEdit={(e) => {
              e.stopPropagation();
              setCompose({ mode: "edit", statusId: target.id });
            }}
            onDelete={(e) => void removeStatus(e)}
            onShare={(e) => void shareStatus(e)}
            onMore={menu.open}
          />
        )}
        {menu.menuPos && (
          <StatusActionMenu
            pos={menu.menuPos}
            menuRef={menu.menuRef}
            onReport={(e) => {
              e.stopPropagation();
              menu.close();
              setReportOpen(true);
            }}
            onBlock={(e) => {
              e.stopPropagation();
              void blockUser();
            }}
            onMute={(e) => {
              e.stopPropagation();
              void muteUser();
            }}
          />
        )}
      </article>
      {reportOpen && (
        <ReportSheet statusKey={targetKey} status={target} onClose={() => setReportOpen(false)} />
      )}
    </>
  );
}
