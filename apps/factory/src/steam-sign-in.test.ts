import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { signInWithSteam } from "./steam-sign-in.ts";
import { profileXml, startSteam, STEAM_ID } from "./steam.test-utils.ts";

const visit = async (link: string, change: (answer: URLSearchParams) => void) => {
  const start = await fetch(link, { redirect: "manual" });
  const asked = new URL(start.headers.get("location") ?? "").searchParams;
  const answer = new URL(asked.get("openid.return_to") ?? "");

  for (const [name, value] of Object.entries({
    "openid.claimed_id": `https://steamcommunity.com/openid/id/${STEAM_ID}`,
    "openid.mode": "id_res",
    "openid.return_to": answer.href,
    "openid.sig": "c2lnbmVk",
    "openid.signed": "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
  })) {
    answer.searchParams.set(name, value);
  }

  change(answer.searchParams);

  const page = await fetch(answer);

  return page.status;
};

const probe = async (link: string) => {
  const response = await fetch(`${link}/steam?openid.mode=id_res&state=guess`);

  return response.status;
};

const attempt = async (
  t: TestContext,
  change: (answer: URLSearchParams) => void = () => {},
  valid = true,
) => {
  const checks: URLSearchParams[] = [];

  const hosts = await startSteam(t, (url, body) => {
    if (url.pathname === "/openid/login") {
      checks.push(new URLSearchParams(body));

      return { text: `ns:http://specs.openid.net/auth/2.0\nis_valid:${String(valid)}\n` };
    }

    return { text: profileXml };
  });

  const visits: Promise<number>[] = [];

  const [account] = await Promise.allSettled([
    signInWithSteam(
      (link) => {
        visits.push(visit(link, change));
      },
      { hosts },
    ),
  ]);

  return { account, checks, statuses: await Promise.all(visits) };
};

test("connects the profile that Steam confirms", async (t) => {
  const { account, checks, statuses } = await attempt(t);

  assert.deepEqual(account, {
    status: "fulfilled",
    value: { name: "Kestrel", steamId: STEAM_ID },
  });
  assert.deepEqual(statuses, [200]);
  assert.equal(checks[0]?.get("openid.mode"), "check_authentication");
  assert.equal(checks[0]?.get("openid.sig"), "c2lnbmVk");
});

test("refuses a cancelled, forged or unconfirmed answer", async (t) => {
  const cancelled = await attempt(t, (answer) => {
    answer.set("openid.mode", "cancel");
  });

  const elsewhere = await attempt(t, (answer) => {
    answer.set("openid.claimed_id", `https://example.org/openid/id/${STEAM_ID}`);
  });

  const unsigned = await attempt(t, (answer) => {
    answer.set("openid.signed", "signed,return_to");
  });

  for (const { account, checks, statuses } of [cancelled, elsewhere, unsigned]) {
    assert.equal(account.status, "rejected");
    assert.deepEqual(checks, []);
    assert.deepEqual(statuses, [400]);
  }

  const unconfirmed = await attempt(t, undefined, false);

  assert.equal(unconfirmed.account.status, "rejected");
  assert.equal(unconfirmed.checks.length, 1);
});

test("ignores an answer without its secret, and gives up when nobody signs in", async (t) => {
  const hosts = await startSteam(t, () => ({ text: "is_valid:true\n" }));
  const statuses: Promise<number>[] = [];

  await assert.rejects(
    signInWithSteam(
      (link) => {
        statuses.push(probe(link));
      },
      { hosts, timeoutMs: 300 },
    ),
    /timed out/u,
  );
  assert.deepEqual(await Promise.all(statuses), [404]);
});
