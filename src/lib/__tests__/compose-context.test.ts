import { describe, expect, it } from "vitest";
import type { ComposeVisibility, Status } from "../../api/types";
import {
  applyComposeContext,
  defaultComposeVisibility,
  replyVisibility,
  type ComposeContextSetters,
} from "../../components/compose/compose-context";

function accountStatus(
  acct: string,
  username: string,
  visibility: Status["visibility"] = "public",
): Status {
  return { id: "1", account: { acct, username }, visibility } as unknown as Status;
}

function setters() {
  const calls = {
    replyTo: null as { id: string; acct: string } | null,
    text: "",
    visibility: "public" as ComposeVisibility,
  };
  const set: ComposeContextSetters = {
    setReplyTo: (value) => {
      calls.replyTo = typeof value === "function" ? value(calls.replyTo) : value;
    },
    setQuoteId: () => {},
    setText: (value) => {
      calls.text = typeof value === "function" ? value(calls.text) : value;
    },
    setSpoiler: () => {},
    setShowCw: () => {},
    setVisibility: (value) => {
      calls.visibility = typeof value === "function" ? value(calls.visibility) : value;
    },
    setSensitive: () => {},
    setMedia: () => {},
    setPoll: () => {},
    setQuotePolicy: () => {},
  };
  return { calls, set };
}

describe("applyComposeContext reply", () => {
  it("mentions remote accounts with their full acct", () => {
    const { calls, set } = setters();
    applyComposeContext(
      accountStatus("Luanaaaa@colorid.es", "Luanaaaa"),
      "reply",
      "my.instance",
      set,
    );
    expect(calls.replyTo).toEqual({ id: "1", acct: "Luanaaaa@colorid.es" });
    expect(calls.text).toBe("@Luanaaaa@colorid.es ");
  });

  it("prefills every participant mentioned in the replied post", () => {
    const { calls, set } = setters();
    const status = {
      ...accountStatus("carlosenog@hachyderm.io", "carlosenog"),
      mentions: [
        { acct: "fernandoike", username: "fernandoike" },
        { acct: "gutocarvalho@bolha.us", username: "gutocarvalho" },
        { acct: "carlosenog@hachyderm.io", username: "carlosenog" },
        { acct: "lobo@bolha.us", username: "lobo" },
      ],
    } as unknown as Status;
    applyComposeContext(status, "reply", "bolha.us", set, {
      viewerAcct: "lobo@bolha.us",
    });
    expect(calls.text).toBe("@carlosenog@hachyderm.io @fernandoike @gutocarvalho@bolha.us ");
  });

  it("keeps typed text while adding missing reply mentions", () => {
    const { calls, set } = setters();
    calls.text = "@fernandoike hello";
    const status = {
      ...accountStatus("carlosenog@hachyderm.io", "carlosenog"),
      mentions: [{ acct: "fernandoike", username: "fernandoike" }],
    } as unknown as Status;
    applyComposeContext(status, "reply", "bolha.us", set);
    expect(calls.text).toBe("@carlosenog@hachyderm.io @fernandoike hello");
  });

  it("mentions local accounts by username and keeps the pill acct complete", () => {
    const { calls, set } = setters();
    applyComposeContext(accountStatus("me", "me"), "reply", "my.instance", set);
    expect(calls.replyTo).toEqual({ id: "1", acct: "me@my.instance" });
    expect(calls.text).toBe("@me ");
  });

  it("prepends the mention to text typed before the status loads", () => {
    const { calls, set } = setters();
    calls.text = "draft";
    applyComposeContext(accountStatus("u@remote.example", "u"), "reply", "my.instance", set);
    expect(calls.text).toBe("@u@remote.example draft");
  });

  it("does not duplicate an existing mention", () => {
    const { calls, set } = setters();
    calls.text = "@u@remote.example hello";
    applyComposeContext(accountStatus("u@remote.example", "u"), "reply", "my.instance", set);
    expect(calls.text).toBe("@u@remote.example hello");
  });

  it("keeps a direct reply direct", () => {
    const { calls, set } = setters();
    applyComposeContext(
      accountStatus("u@remote.example", "u", "direct"),
      "reply",
      "my.instance",
      set,
    );
    expect(calls.visibility).toBe("direct");
  });

  it("does not widen followers-only and unlisted replies", () => {
    const followers = setters();
    applyComposeContext(
      accountStatus("u@remote.example", "u", "private"),
      "reply",
      "my.instance",
      followers.set,
    );
    expect(followers.calls.visibility).toBe("private");

    const unlisted = setters();
    applyComposeContext(
      accountStatus("u@remote.example", "u", "unlisted"),
      "reply",
      "my.instance",
      unlisted.set,
    );
    expect(unlisted.calls.visibility).toBe("unlisted");
  });

  it("uses the more restrictive of parent and default privacy", () => {
    const { calls, set } = setters();
    applyComposeContext(
      accountStatus("u@remote.example", "u", "public"),
      "reply",
      "my.instance",
      set,
      { defaultVisibility: "private" },
    );
    expect(calls.visibility).toBe("private");
  });
});

describe("applyComposeContext edit", () => {
  it("restores remote mentions with their domain", () => {
    const { calls, set } = setters();
    const status = {
      id: "1",
      account: { acct: "me", username: "me" },
      visibility: "public",
      content:
        '<p><span class="h-card"><a href="https://remote.example/@ana" class="u-url mention">@<span>ana</span></a></span> oi</p>',
      mentions: [
        { url: "https://remote.example/@ana", acct: "ana@remote.example", username: "ana" },
      ],
      spoilerText: "",
      mediaAttachments: [],
      poll: null,
    } as unknown as Status;
    applyComposeContext(status, "edit", "my.instance", set);
    expect(calls.text).toBe("@ana@remote.example oi");
  });
});

describe("replyVisibility", () => {
  it("never makes a reply more public than its parent", () => {
    expect(replyVisibility("direct")).toBe("direct");
    expect(replyVisibility("private")).toBe("private");
    expect(replyVisibility("unlisted")).toBe("unlisted");
    expect(replyVisibility("public")).toBe("public");
    expect(replyVisibility(undefined)).toBe("public");
  });

  it("respects a more restrictive account default", () => {
    expect(replyVisibility("public", "private")).toBe("private");
    expect(replyVisibility("unlisted", "direct")).toBe("direct");
  });
});

describe("defaultComposeVisibility", () => {
  it("normalizes Mastodon's source privacy", () => {
    expect(defaultComposeVisibility("private")).toBe("private");
    expect(defaultComposeVisibility("direct")).toBe("direct");
    expect(defaultComposeVisibility("unlisted")).toBe("unlisted");
    expect(defaultComposeVisibility("local")).toBe("public");
    expect(defaultComposeVisibility(null)).toBe("public");
  });
});
