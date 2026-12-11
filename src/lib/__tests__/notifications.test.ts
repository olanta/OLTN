import { beforeEach, describe, expect, it } from "vitest";
import type { Notification } from "../../api/types";
import {
  bumpFeedRevision,
  clearDirectMessageUnread,
  clearHomeQueue,
  pushHomeQueue,
  pushNotification,
  store,
} from "../../state/store";

function notif(id: string, type = "favourite"): Notification {
  return { id, type, createdAt: "2026-01-01T00:00:00.000Z" } as unknown as Notification;
}

describe("pushNotification", () => {
  beforeEach(() => {
    store.notifQueue = [];
    store.notifBadge = 0;
    store.dmUnread = false;
  });

  it("queues the notification and increments the badge", () => {
    pushNotification(notif("1"));
    expect(store.notifQueue.map((n) => n.id)).toEqual(["1"]);
    expect(store.notifBadge).toBe(1);
  });

  it("does not duplicate the same notification", () => {
    pushNotification(notif("1"));
    pushNotification(notif("1"));
    expect(store.notifQueue).toHaveLength(1);
    expect(store.notifBadge).toBe(1);
  });

  it("keeps at most 40 items in the queue", () => {
    for (let i = 0; i < 45; i++) pushNotification(notif(String(i)));
    expect(store.notifQueue).toHaveLength(40);
    expect(store.notifQueue[0].id).toBe("44");
    expect(store.notifBadge).toBe(45);
  });
});

describe("feed refresh scopes", () => {
  beforeEach(() => {
    store.ui.feedRevisions = {};
    store.homeQueue = [];
  });

  it("bumps only the requested column revision", () => {
    bumpFeedRevision("home");
    bumpFeedRevision("local");
    bumpFeedRevision("home");
    expect(store.ui.feedRevisions).toEqual({ home: 2, local: 1 });
  });

  it("clears pending home updates on manual refresh", () => {
    pushHomeQueue("a");
    pushHomeQueue("b");
    clearHomeQueue();
    expect(store.homeQueue).toEqual([]);
  });
});

describe("direct message unread state", () => {
  beforeEach(() => {
    store.notifQueue = [];
    store.notifBadge = 0;
    store.dmUnread = false;
  });

  it("flags a direct mention notification", () => {
    pushNotification({
      ...notif("dm-1", "mention"),
      status: { visibility: "direct" },
    } as unknown as Notification);
    expect(store.dmUnread).toBe(true);
  });

  it("ignores public mentions and clears when messages are opened", () => {
    pushNotification({
      ...notif("mention-1", "mention"),
      status: { visibility: "public" },
    } as unknown as Notification);
    expect(store.dmUnread).toBe(false);

    store.dmUnread = true;
    clearDirectMessageUnread();
    expect(store.dmUnread).toBe(false);
  });
});
