// server/src/mobile-release.js
// The newest published Android app. GitHub allows 60 lookups an hour from an address that FarWarn shares with others,
// so the last good answer is remembered and used when GitHub refuses.

import { FETCH_TIMEOUTS, fetchWithTimeout } from "./http.js";
import { KV_KEYS } from "./pipeline-metadata.js";

const ASK_AGAIN_MS = 10 * 60_000;
const ASK_AGAIN_WITHOUT_ANSWER_MS = 60_000;

/** What this process last learned, for each app storage. */
const remembered = new WeakMap();

async function askGitHub(repo) {
  const res = await fetchWithTimeout(
    `https://api.github.com/repos/${repo}/releases/latest`,
    { headers: { "User-Agent": "RegionAlertsMissionControl/2.0", Accept: "application/vnd.github+json" } },
    FETCH_TIMEOUTS.githubApi
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub answered HTTP ${res.status}`);
  const latest = await res.json();
  const apk = (latest.assets || []).find((asset) => /\.apk$/i.test(String(asset.name || "")));
  const version = String(latest.tag_name || "").replace(/^v/i, "");
  if (!version || !apk) return null;
  return {
    version,
    buildNumber: 0,
    downloadUrl: apk.browser_download_url,
    releaseNotes: String(latest.body || latest.name || "").slice(0, 600),
    publishedAt: latest.published_at || null
  };
}

/**
 * Returns `{ release }`, where `release` is null if nothing has been published, or `{ failed: true }` if GitHub can't
 * be asked and no earlier answer is known.
 */
export async function latestAppRelease(storage, storageKey, repo) {
  const known = remembered.get(storageKey);
  if (known?.repo === repo && Date.now() < known.askAgainAt) return known.answer;

  const saved = await storage.get(KV_KEYS.MOBILE_RELEASE, "json").catch(() => null);
  const last = saved?.repo === repo ? saved.release : null;
  let answer;
  try {
    const release = await askGitHub(repo);
    // A release can be public for a few minutes before its app file is attached
    answer = { release: release || last };
  } catch (err) {
    console.warn("[MOBILE_RELEASE] Couldn't look up the newest app:", err?.message || err);
    answer = last ? { release: last } : { failed: true };
  }
  if (answer.release && JSON.stringify(answer.release) !== JSON.stringify(last)) {
    try {
      await storage.put(KV_KEYS.MOBILE_RELEASE, JSON.stringify({ repo, release: answer.release }));
    } catch (err) {
      console.warn("[MOBILE_RELEASE] Couldn't save the newest app:", err?.message || err);
    }
  }
  const wait = answer.release ? ASK_AGAIN_MS : ASK_AGAIN_WITHOUT_ANSWER_MS;
  remembered.set(storageKey, { repo, answer, askAgainAt: Date.now() + wait });
  return answer;
}
