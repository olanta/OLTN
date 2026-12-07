import type { JSX } from "preact";
import type { Status } from "../../api/types";
import { t } from "../../i18n/pt-BR";
import { canBoostStatus } from "../../lib/boost";
import { clientFor, hrefFor, localStatus, sourceInstanceFor } from "../../lib/identity";
import { statusShareLink } from "../../lib/share";
import { useAppState } from "../../state/hooks";
import { currentAccount, putStatus, setCompose, store, toast } from "../../state/store";
import { toggleStatusAction, type ToggleAction } from "../../state/status-actions";
import { StatusActionsBar } from "../status/StatusActionsBar";

/** Runs one of the standard status toggles against the account instance. */
export function toggleTimeseriesAction(targetKey: string, kind: ToggleAction): void {
  const account = currentAccount();
  if (!account) return;
  void toggleStatusAction(clientFor(account.instance), targetKey, kind);
}

/** Resolves the local id (when needed) and opens the reply composer. */
export async function replyToTimeseriesStatus(targetKey: string): Promise<void> {
  const account = currentAccount();
  const status = store.statuses[targetKey];
  if (!account || !status) return;
  const source = sourceInstanceFor(targetKey, status);
  const local = await localStatus(
    clientFor(account.instance).client,
    account.instance,
    status,
    source,
  );
  if (!local) {
    toast(t.errorGeneric, "error");
    return;
  }
  if (local !== status) putStatus(local, account.instance);
  setCompose({ mode: "reply", statusId: local.id });
}

async function shareStatus(target: Status, sourceInstance: string): Promise<void> {
  const fallback = `${location.origin}${location.pathname}#${hrefFor.status(
    target.id,
    sourceInstance,
  )}`;
  try {
    await navigator.clipboard.writeText(statusShareLink(target, fallback));
    toast(t.linkCopied, "ok");
  } catch (err) {
    console.warn("[oltn] timeseries share failed", err);
    toast(t.errorGeneric, "error");
  }
}

/** Compact reply/boost/fav/bookmark/share rail shown on a focused row. */
export function TimeseriesQuickActions({
  target,
  targetKey,
}: {
  target: Status;
  targetKey: string;
}): JSX.Element {
  const appState = useAppState();
  const account = currentAccount();
  const canAct = appState.auth === "authenticated" && !!account;
  const sourceInstance = sourceInstanceFor(targetKey, target);

  const act = (kind: ToggleAction, event: MouseEvent): void => {
    event.stopPropagation();
    if (!canAct) return;
    toggleTimeseriesAction(targetKey, kind);
  };

  const reply = (event: MouseEvent): void => {
    event.stopPropagation();
    if (!canAct) return;
    void replyToTimeseriesStatus(targetKey);
  };

  const share = (event: MouseEvent): void => {
    event.stopPropagation();
    void shareStatus(target, sourceInstance);
  };

  return (
    <div class="timeseries-actions" onClick={(event) => event.stopPropagation()}>
      <StatusActionsBar
        target={target}
        canAct={canAct}
        showEdit={false}
        showDelete={false}
        showMore={false}
        showBoost={canBoostStatus(target, appState.me?.id) || target.reblogged === true}
        showQuote={false}
        showPin={false}
        pinned={false}
        menuOpen={false}
        onReply={reply}
        onQuote={() => undefined}
        onAct={act}
        onEdit={() => undefined}
        onDelete={() => undefined}
        onShare={share}
        onMore={() => undefined}
        onPin={() => undefined}
      />
    </div>
  );
}
