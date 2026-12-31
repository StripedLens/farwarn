// server/src/users.js
// Multi-user workspace ownership, role normalization, per-user preference isolation,
// consolidated USERS_REGISTRY sync, and tree-based group silence computation.

import { bumpAlertsCacheWorkspaceVersion } from "./alerts-cache.js";
import { runWithConcurrency } from "./concurrency.js";
import { DEFAULT_CONFIG, DEFAULT_MOBILE_ALERT_PROFILE, sanitizeMobileAlertProfile } from "./config.js";
import { KV_KEYS } from "./pipeline-metadata.js";

/**
 * Normalizes legacy roles ("viewer", "operator", etc.) to the 2-role model ("admin" | "user").
 */
export function normalizeUserRole(role) {
  const r = String(role || "")
    .toLowerCase()
    .trim();
  if (r === "admin") return "admin";
  if (r === "none" || r === "pending_approval") return "none";
  return "user";
}

/**
 * Returns default per-user notification & map preferences, optionally seeded
 * from global config (for bootstrap Admin migration only).
 */
export function createDefaultUserPrefs(systemConfig = DEFAULT_CONFIG, user = null, inheritSystemPrefs = false) {
  const src = inheritSystemPrefs ? { ...DEFAULT_CONFIG, ...systemConfig } : DEFAULT_CONFIG;
  const clone = (v) => JSON.parse(JSON.stringify(v));

  const prefs = {
    feeds: {
      nws: { enabled: src.feeds?.nws?.enabled !== false },
      usgs: { enabled: src.feeds?.usgs?.enabled !== false },
      nhc: { enabled: src.feeds?.nhc?.enabled !== false },
      nifc: { enabled: src.feeds?.nifc?.enabled !== false },
      spc: { enabled: src.feeds?.spc?.enabled !== false },
      airnow: { enabled: src.feeds?.airnow?.enabled !== false },
      space: { enabled: src.feeds?.space?.enabled !== false },
      ipaws: { enabled: src.feeds?.ipaws?.enabled !== false },
      wpc: { enabled: src.feeds?.wpc?.enabled !== false },
      tsunami: { enabled: src.feeds?.tsunami?.enabled !== false },
      iem: { enabled: Boolean(src.feeds?.iem?.enabled) }
    },
    earthquakes: clone(src.earthquakes || DEFAULT_CONFIG.earthquakes),
    wildfires: clone(src.wildfires || DEFAULT_CONFIG.wildfires),
    nhc: clone(src.nhc || DEFAULT_CONFIG.nhc),
    spc: clone(src.spc || DEFAULT_CONFIG.spc),
    wpc: clone(src.wpc || DEFAULT_CONFIG.wpc),
    tsunami: clone(src.tsunami || DEFAULT_CONFIG.tsunami),
    airnow: {
      enabled: src.feeds?.airnow?.enabled !== false,
      maxRadiusMiles: Number(src.airnow?.maxRadiusMiles ?? 25.0),
      minAqi: Number(src.airnow?.minAqi ?? 101)
    },
    ipaws: {
      enabled: src.feeds?.ipaws?.enabled !== false,
      includeOpenFema: src.ipaws?.includeOpenFema !== false,
      bufferMiles: Number(src.ipaws?.bufferMiles ?? 2.0)
    },
    nws: {
      bufferMiles: Number(src.nws?.bufferMiles ?? 2.0)
    },
    facilities: {
      radiusMiles: Number(src.facilities?.radiusMiles ?? 1.0)
    },
    iem: clone(src.iem || DEFAULT_CONFIG.iem),
    repeatIntervalHours: Number(src.repeatIntervalHours ?? 4),
    reminderWindow: clone(src.reminderWindow || DEFAULT_CONFIG.reminderWindow),
    notifyOnAlertEnded: src.notifyOnAlertEnded !== false,
    timeZone: src.timeZone || "America/New_York",
    disabledAlertTypes: clone(src.disabledAlertTypes || {}),
    notificationRules: clone(src.notificationRules || {}),
    mobileAlertProfile: sanitizeMobileAlertProfile(src.mobileAlertProfile, DEFAULT_MOBILE_ALERT_PROFILE),
    silencedGroupIds: [],
    enabledExternalGroupIds: [],
    mapSettings: null,
    channels: {
      push: {
        enabled: inheritSystemPrefs ? src.channels?.push?.enabled !== false : true,
        topic: inheritSystemPrefs
          ? src.channels?.push?.topic || "alerts-all"
          : user?.uid
            ? `alerts-user-${user.uid}`
            : "",
        devices: []
      },
      email: {
        enabled: inheritSystemPrefs ? Boolean(src.channels?.email?.enabled) : false,
        recipients: inheritSystemPrefs
          ? src.channels?.email?.recipients || user?.email || ""
          : String(user?.email || "").trim()
      },
      telegram: {
        enabled: inheritSystemPrefs ? Boolean(src.channels?.telegram?.enabled) : false,
        chatId: inheritSystemPrefs ? src.channels?.telegram?.chatId || "" : ""
      },
      whatsapp: {
        enabled: inheritSystemPrefs ? Boolean(src.channels?.whatsapp?.enabled) : false,
        recipientPhone: inheritSystemPrefs ? src.channels?.whatsapp?.recipientPhone || "" : ""
      },
      signal: {
        enabled: inheritSystemPrefs ? Boolean(src.channels?.signal?.enabled) : false,
        recipientNumber: inheritSystemPrefs ? src.channels?.signal?.recipientNumber || "" : ""
      }
    }
  };

  return prefs;
}

/**
 * Strips any Admin-only credential/system keys from incoming user preference updates.
 */
export function sanitizeIncomingUserPrefs(rawPrefs = {}, existingPrefs = {}, user = null) {
  const isAdmin = Boolean(user?.isSysAdmin) || normalizeUserRole(user?.role) === "admin";
  const pinnedPushTopic = user?.uid ? `alerts-user-${user.uid}` : "";
  const pinnedEmailRecipients = String(user?.email || "").trim();

  const merged = {
    ...existingPrefs,
    ...rawPrefs
  };

  // Never allow users to store Admin-only fields in personal prefs
  if (merged.nws) {
    merged.nws = { bufferMiles: Number(merged.nws.bufferMiles ?? existingPrefs.nws?.bufferMiles ?? 2.0) };
  }
  if (merged.airnow) {
    merged.airnow = {
      enabled: merged.airnow.enabled !== false,
      maxRadiusMiles: Number(merged.airnow.maxRadiusMiles ?? existingPrefs.airnow?.maxRadiusMiles ?? 25.0),
      minAqi: Number(merged.airnow.minAqi ?? existingPrefs.airnow?.minAqi ?? 101)
    };
  }
  if (merged.feeds?.airnow) {
    merged.feeds.airnow = { enabled: merged.feeds.airnow.enabled !== false };
  }
  if (merged.ipaws) {
    merged.ipaws = {
      enabled: merged.ipaws.enabled !== false,
      includeOpenFema: merged.ipaws.includeOpenFema !== false,
      bufferMiles: Number(merged.ipaws.bufferMiles ?? existingPrefs.ipaws?.bufferMiles ?? 2.0)
    };
  }
  delete merged.auth;
  delete merged.feedStaleThresholdMinutes;

  // Keep only destination fields in personal channels
  const inCh = rawPrefs.channels || {};
  const exCh = existingPrefs.channels || {};
  merged.channels = {
    push: {
      enabled: inCh.push?.enabled !== undefined ? Boolean(inCh.push.enabled) : exCh.push?.enabled !== false,
      topic: isAdmin ? String(inCh.push?.topic ?? exCh.push?.topic ?? "").trim() : pinnedPushTopic,
      devices: Array.isArray(exCh.push?.devices) ? exCh.push.devices.slice(0, 10) : []
    },
    email: {
      enabled: inCh.email?.enabled !== undefined ? Boolean(inCh.email.enabled) : Boolean(exCh.email?.enabled),
      recipients: isAdmin
        ? String(inCh.email?.recipients ?? exCh.email?.recipients ?? "").trim()
        : pinnedEmailRecipients
    },
    telegram: {
      enabled: inCh.telegram?.enabled !== undefined ? Boolean(inCh.telegram.enabled) : Boolean(exCh.telegram?.enabled),
      chatId: String(inCh.telegram?.chatId ?? exCh.telegram?.chatId ?? "").trim()
    },
    whatsapp: {
      enabled: inCh.whatsapp?.enabled !== undefined ? Boolean(inCh.whatsapp.enabled) : Boolean(exCh.whatsapp?.enabled),
      recipientPhone: String(inCh.whatsapp?.recipientPhone ?? exCh.whatsapp?.recipientPhone ?? "").trim()
    },
    signal: {
      enabled: inCh.signal?.enabled !== undefined ? Boolean(inCh.signal.enabled) : Boolean(exCh.signal?.enabled),
      recipientNumber: String(inCh.signal?.recipientNumber ?? exCh.signal?.recipientNumber ?? "").trim()
    }
  };

  if (Array.isArray(rawPrefs.silencedGroupIds)) {
    merged.silencedGroupIds = Array.from(new Set(rawPrefs.silencedGroupIds.map(String).filter(Boolean)));
  } else if (!Array.isArray(merged.silencedGroupIds)) {
    merged.silencedGroupIds = [];
  }

  if (Array.isArray(rawPrefs.enabledExternalGroupIds)) {
    merged.enabledExternalGroupIds = Array.from(new Set(rawPrefs.enabledExternalGroupIds.map(String).filter(Boolean)));
  } else if (!Array.isArray(merged.enabledExternalGroupIds)) {
    merged.enabledExternalGroupIds = [];
  }

  if (rawPrefs.mobileAlertProfile !== undefined) {
    merged.mobileAlertProfile = sanitizeMobileAlertProfile(
      rawPrefs.mobileAlertProfile,
      existingPrefs.mobileAlertProfile || DEFAULT_MOBILE_ALERT_PROFILE
    );
  } else if (!merged.mobileAlertProfile) {
    merged.mobileAlertProfile = sanitizeMobileAlertProfile(
      existingPrefs.mobileAlertProfile,
      DEFAULT_MOBILE_ALERT_PROFILE
    );
  }

  return merged;
}

let usersRegistryMutationVersion = 0;

/**
 * Returns a monotonic counter incremented whenever USERS_REGISTRY metadata changes
 * in this isolate, allowing auth caches to invalidate immediately.
 */
export function getUsersRegistryMutationVersion() {
  return usersRegistryMutationVersion;
}

/**
 * Projects a full user record down to compact identity & lifecycle metadata for USERS_REGISTRY.
 * Mutable preferences, silenced groups, alert profiles, and device tokens live exclusively in USER:<uid>.
 */
export function toUsersRegistryEntry(userRecord) {
  if (!userRecord?.uid) return null;
  const entry = {
    uid: userRecord.uid,
    email: userRecord.email ?? "",
    name: userRecord.name ?? "",
    role: normalizeUserRole(userRecord.role),
    status: userRecord.status ?? "approved",
    picture: userRecord.picture ?? null,
    createdAt: userRecord.createdAt ?? null,
    approvedAt: userRecord.approvedAt ?? null,
    approvedBy: userRecord.approvedBy ?? null
  };
  if (userRecord.systemAdminMerged !== undefined) {
    entry.systemAdminMerged = Boolean(userRecord.systemAdminMerged);
  }
  return entry;
}

const USERS_REGISTRY_FALLBACK_CONCURRENCY = 8;

/**
 * Loads consolidated USERS_REGISTRY (1 KV read), migrating standalone USER:* keys if absent.
 */
export async function getUsersRegistry(storage) {
  const reg = await storage.get(KV_KEYS.USERS_REGISTRY, "json");
  if (reg && typeof reg === "object" && !Array.isArray(reg)) {
    return reg;
  }

  // Fallback migration from individual USER:* keys
  const migrated = {};
  const keys = [];
  let cursor;
  let listComplete = true;
  const seenCursors = new Set();

  while (true) {
    const listOpts = cursor ? { prefix: KV_KEYS.USER_PREFIX, cursor } : { prefix: KV_KEYS.USER_PREFIX };
    const page = await storage.list(listOpts);
    if (Array.isArray(page?.keys)) {
      for (const k of page.keys) {
        if (k?.name) keys.push(k);
      }
    }
    if (page?.list_complete === false) {
      if (!page.cursor || seenCursors.has(page.cursor)) {
        listComplete = false;
        break;
      }
      seenCursors.add(page.cursor);
      cursor = page.cursor;
      continue;
    }
    break;
  }

  const results = await runWithConcurrency(keys, USERS_REGISTRY_FALLBACK_CONCURRENCY, (k) =>
    storage.get(k.name, "json")
  );
  let hasReadError = false;
  for (const res of results) {
    if (res.status === "rejected") {
      hasReadError = true;
      continue;
    }
    const u = res.value;
    if (u?.uid) {
      migrated[u.uid] = toUsersRegistryEntry(u);
    }
  }

  if (!hasReadError && listComplete) {
    await storage.put(KV_KEYS.USERS_REGISTRY, JSON.stringify(migrated));
    bumpAlertsCacheWorkspaceVersion();
    usersRegistryMutationVersion++;
  }
  return migrated;
}

/**
 * Persists a user record to USER:<uid> and optionally syncs compact metadata to USERS_REGISTRY.
 * Pass `{ syncRegistry: false }` for preference/silence/device mutations that do not alter registry metadata.
 */
export async function saveUserRecord(storage, userRecord, { syncRegistry = true } = {}) {
  if (!userRecord?.uid) return userRecord;
  const normalized = {
    ...userRecord,
    role: normalizeUserRole(userRecord.role)
  };
  await storage.put(`${KV_KEYS.USER_PREFIX}${normalized.uid}`, JSON.stringify(normalized));

  if (syncRegistry !== false) {
    const registry = await getUsersRegistry(storage);
    registry[normalized.uid] = toUsersRegistryEntry(normalized);
    await storage.put(KV_KEYS.USERS_REGISTRY, JSON.stringify(registry));
    usersRegistryMutationVersion++;
  }
  bumpAlertsCacheWorkspaceVersion();
  return normalized;
}

/**
 * Deletes a user record from both USER:<uid> and USERS_REGISTRY.
 */
export async function deleteUserRecord(storage, uid) {
  if (!uid) return;
  await storage.delete(`${KV_KEYS.USER_PREFIX}${uid}`);
  const registry = await getUsersRegistry(storage);
  if (registry[uid]) {
    delete registry[uid];
    await storage.put(KV_KEYS.USERS_REGISTRY, JSON.stringify(registry));
    usersRegistryMutationVersion++;
  }
  bumpAlertsCacheWorkspaceVersion();
}

export function getRootGroupIdForUser(uid) {
  return `root:${uid}`;
}

export function getDefaultGroupIdForUser(uid) {
  return `default:${uid}`;
}

/**
 * Ensures a user has a hidden root:<uid> master group and a default:<uid> group ("My Locations").
 * Also migrates any unowned legacy groups/facilities to the bootstrap admin workspace.
 */
export function ensureWorkspaceIntegrity(groups = [], facilities = [], user = null, allUsersRegistry = {}) {
  let groupList = Array.isArray(groups) ? groups : [];
  let facList = Array.isArray(facilities) ? facilities : [];
  let groupsCloned = !Array.isArray(groups);
  let facsCloned = !Array.isArray(facilities);
  let changedGroups = false;
  let changedFacs = false;

  const ensureGroupListCloned = () => {
    if (!groupsCloned) {
      groupList = groupList.slice();
      groupsCloned = true;
    }
  };
  const ensureFacListCloned = () => {
    if (!facsCloned) {
      facList = facList.slice();
      facsCloned = true;
    }
  };

  // Single O(U) pass: discover first approved admin and collect all approved workspace owners
  let adminFromReg = null;
  const workspaceOwners = new Map();
  for (const u of Object.values(allUsersRegistry || {})) {
    if (u && u.status === "approved") {
      if (!adminFromReg && normalizeUserRole(u.role) === "admin") {
        adminFromReg = u;
      }
      if (u.uid) workspaceOwners.set(u.uid, u);
    }
  }

  // Determine legacy owner for any unowned records (prefer current admin user or first admin in registry)
  const legacyOwnerUid =
    (user && normalizeUserRole(user.role) === "admin" ? user.uid : null) || adminFromReg?.uid || user?.uid || null;

  if (user?.uid && user.uid !== "system_admin") {
    workspaceOwners.set(user.uid, user);
  }
  if (legacyOwnerUid && !workspaceOwners.has(legacyOwnerUid)) {
    workspaceOwners.set(legacyOwnerUid, { uid: legacyOwnerUid, name: "Administrator", email: "" });
  }

  // Single O(G) pre-index pass: groupMap, per-owner non-root counts, and first non-root index
  const groupMap = new Map();
  const nonRootCountByOwner = new Map();
  const firstNonRootIndexByOwner = new Map();
  for (let i = 0; i < groupList.length; i++) {
    const g = groupList[i];
    const ownerUid = g.ownerUid;
    groupMap.set(g.id, g);
    if (!g.isUserRoot && ownerUid) {
      nonRootCountByOwner.set(ownerUid, (nonRootCountByOwner.get(ownerUid) || 0) + 1);
      if (!firstNonRootIndexByOwner.has(ownerUid)) {
        firstNonRootIndexByOwner.set(ownerUid, i);
      }
    }
  }

  // Ensure root + default group exist for each workspace owner in O(U)
  for (const [uid, u] of workspaceOwners.entries()) {
    const rootId = getRootGroupIdForUser(uid);
    const defaultId = getDefaultGroupIdForUser(uid);
    const ownerLabel = u.name || u.email || uid;

    if (!groupMap.has(rootId)) {
      ensureGroupListCloned();
      const rootGrp = {
        id: rootId,
        name: `${ownerLabel} — Master Group`,
        ownerUid: uid,
        ownerName: ownerLabel,
        parentId: null,
        isUserRoot: true
      };
      groupList.push(rootGrp);
      groupMap.set(rootId, rootGrp);
      changedGroups = true;
    }

    const ownerNonRootCount = nonRootCountByOwner.get(uid) || 0;
    if (!groupMap.has(defaultId) && ownerNonRootCount === 0) {
      ensureGroupListCloned();
      const defGrp = {
        id: defaultId,
        name: "My Locations",
        ownerUid: uid,
        ownerName: ownerLabel,
        parentId: rootId,
        isDefaultGroup: true
      };
      const idx = groupList.length;
      groupList.push(defGrp);
      groupMap.set(defaultId, defGrp);
      nonRootCountByOwner.set(uid, 1);
      firstNonRootIndexByOwner.set(uid, idx);
      changedGroups = true;
    }
  }

  // Stamp unowned legacy groups with legacyOwnerUid and parent under root:<legacyOwnerUid>
  if (legacyOwnerUid) {
    const legacyDefaultId = getDefaultGroupIdForUser(legacyOwnerUid);
    const legacyOwnerName = workspaceOwners.get(legacyOwnerUid)?.name || "Administrator";

    for (let i = 0; i < groupList.length; i++) {
      const g = groupList[i];
      const needsOwner = !g.ownerUid;
      const nextOwnerUid = needsOwner ? legacyOwnerUid : g.ownerUid;
      const needsParent = !g.isUserRoot && !g.parentId;
      if (needsOwner || needsParent) {
        ensureGroupListCloned();
        const next = { ...g };
        if (needsOwner) {
          next.ownerUid = legacyOwnerUid;
          next.ownerName = next.ownerName || legacyOwnerName;
        }
        if (needsParent) {
          next.parentId = getRootGroupIdForUser(nextOwnerUid);
        }
        groupList[i] = next;
        groupMap.set(next.id, next);
        changedGroups = true;
        if (needsOwner && !next.isUserRoot) {
          nonRootCountByOwner.set(legacyOwnerUid, (nonRootCountByOwner.get(legacyOwnerUid) || 0) + 1);
          const existingIdx = firstNonRootIndexByOwner.get(legacyOwnerUid);
          if (existingIdx === undefined || i < existingIdx) {
            firstNonRootIndexByOwner.set(legacyOwnerUid, i);
          }
        }
      }
    }

    // Stamp unowned legacy facilities & assign ungrouped facilities to owner's first non-root group
    let legacyDefaultUsed = false;
    for (let i = 0; i < facList.length; i++) {
      const f = facList[i];
      const needsOwner = !f.ownerUid;
      const ownerUid = needsOwner ? legacyOwnerUid : f.ownerUid;
      const needsGroup = !f.groupId || !groupMap.has(f.groupId);
      let finalGroupId = f.groupId;

      if (needsOwner || needsGroup) {
        ensureFacListCloned();
        const next = { ...f };
        if (needsOwner) {
          next.ownerUid = legacyOwnerUid;
        }
        if (needsGroup) {
          const firstIdx = firstNonRootIndexByOwner.get(ownerUid);
          const ownerFirstGroup = firstIdx !== undefined ? groupList[firstIdx] : null;
          if (ownerFirstGroup) {
            next.groupId = ownerFirstGroup.id;
          } else {
            // Create default group for this owner on demand
            ensureGroupListCloned();
            const ownerRootId = getRootGroupIdForUser(ownerUid);
            const defGrp = {
              id: getDefaultGroupIdForUser(ownerUid),
              name: "My Locations",
              ownerUid,
              parentId: ownerRootId,
              isDefaultGroup: true
            };
            const idx = groupList.length;
            groupList.push(defGrp);
            groupMap.set(defGrp.id, defGrp);
            nonRootCountByOwner.set(ownerUid, (nonRootCountByOwner.get(ownerUid) || 0) + 1);
            firstNonRootIndexByOwner.set(ownerUid, idx);
            next.groupId = defGrp.id;
            changedGroups = true;
          }
        }
        facList[i] = next;
        changedFacs = true;
        finalGroupId = next.groupId;
      }

      if (finalGroupId === legacyDefaultId) {
        legacyDefaultUsed = true;
      }
    }

    // Remove legacy empty default group if owner already had real groups and nothing points to defaultId
    if (!legacyDefaultUsed && groupMap.has(legacyDefaultId)) {
      const candidate = groupMap.get(legacyDefaultId);
      const candidateOwnerCount = nonRootCountByOwner.get(candidate.ownerUid) || 0;
      const candidateSiblingCount = candidate.isUserRoot ? candidateOwnerCount : candidateOwnerCount - 1;
      if (candidateSiblingCount > 0) {
        for (let i = groupList.length - 1; i >= 0; i--) {
          const g = groupList[i];
          if (g.id === legacyDefaultId) {
            const totalForOwner = nonRootCountByOwner.get(g.ownerUid) || 0;
            const siblingCount = g.isUserRoot ? totalForOwner : totalForOwner - 1;
            if (siblingCount > 0) {
              ensureGroupListCloned();
              groupList.splice(i, 1);
              if (!g.isUserRoot && g.ownerUid) {
                nonRootCountByOwner.set(g.ownerUid, totalForOwner - 1);
              }
              changedGroups = true;
            }
          }
        }
      }
    }
  }

  return { groups: groupList, facilities: facList, changedGroups, changedFacs };
}

/**
 * Merges any legacy/API-key `system_admin` user record, groups, and facilities
 * into the Bootstrap Admin's real Firebase OAuth account so both sign-in methods
 * resolve to a single unified workspace.
 */
export async function reconcileBootstrapAdminWorkspace(storage, targetUid, targetEmail = "", targetName = "") {
  if (!storage || !targetUid || targetUid === "system_admin") {
    return { merged: false, sysPrefs: null };
  }

  const sysUser = await storage.get(`${KV_KEYS.USER_PREFIX}system_admin`, "json");
  const rawGroups = await storage.get(KV_KEYS.GROUPS, "json");
  const rawFacs = await storage.get(KV_KEYS.FACILITY_REGISTRY, "json");
  const groups = Array.isArray(rawGroups) ? rawGroups : [];
  const facs = Array.isArray(rawFacs) ? rawFacs : [];

  const hasSysGroup = groups.some(
    (g) =>
      g.id === "root:system_admin" ||
      g.id === "default:system_admin" ||
      g.ownerUid === "system_admin" ||
      g.parentId === "root:system_admin" ||
      g.parentId === "default:system_admin"
  );
  const hasSysFac = facs.some((f) => f.ownerUid === "system_admin");

  if (!sysUser && !hasSysGroup && !hasSysFac) {
    return { merged: false, sysPrefs: null };
  }

  const targetRootId = getRootGroupIdForUser(targetUid);
  const targetDefaultId = getDefaultGroupIdForUser(targetUid);
  const ownerLabel = targetName || targetEmail || targetUid;
  const hasTargetRoot = groups.some((g) => g.id === targetRootId);
  const hasTargetDefault = groups.some((g) => g.id === targetDefaultId);
  const targetFirstGroup = groups.find((g) => !g.isUserRoot && g.ownerUid === targetUid);
  const fallbackGroupId = hasTargetDefault ? targetDefaultId : targetFirstGroup?.id || targetDefaultId;

  let groupsChanged = false;
  let facsChanged = false;

  if (hasSysGroup) {
    const nextGroups = [];
    for (const g of groups) {
      if (g.id === "root:system_admin") {
        groupsChanged = true;
        if (hasTargetRoot) continue;
        nextGroups.push({
          ...g,
          id: targetRootId,
          name: `${ownerLabel} — Master Group`,
          ownerUid: targetUid,
          ownerName: ownerLabel,
          parentId: null
        });
        continue;
      }
      if (g.id === "default:system_admin") {
        groupsChanged = true;
        if (hasTargetDefault || targetFirstGroup) continue;
        nextGroups.push({
          ...g,
          id: targetDefaultId,
          ownerUid: targetUid,
          ownerName: ownerLabel,
          parentId: targetRootId
        });
        continue;
      }
      if (
        g.ownerUid === "system_admin" ||
        g.parentId === "root:system_admin" ||
        g.parentId === "default:system_admin"
      ) {
        groupsChanged = true;
        const nextParent =
          g.parentId === "root:system_admin"
            ? targetRootId
            : g.parentId === "default:system_admin"
              ? fallbackGroupId
              : g.parentId;
        nextGroups.push({
          ...g,
          ownerUid: g.ownerUid === "system_admin" ? targetUid : g.ownerUid,
          ownerName: g.ownerUid === "system_admin" ? ownerLabel : g.ownerName,
          parentId: nextParent
        });
        continue;
      }
      nextGroups.push(g);
    }
    if (groupsChanged) {
      await storage.put(KV_KEYS.GROUPS, JSON.stringify(nextGroups));
      bumpAlertsCacheWorkspaceVersion();
    }
  }

  if (hasSysFac || hasSysGroup) {
    const nextFacs = facs.map((f) => {
      const isSysOwner = f.ownerUid === "system_admin";
      const isSysGroup = f.groupId === "default:system_admin" || f.groupId === "root:system_admin";
      if (!isSysOwner && !isSysGroup) return f;
      facsChanged = true;
      return {
        ...f,
        ownerUid: isSysOwner ? targetUid : f.ownerUid,
        ownerName: isSysOwner ? ownerLabel : f.ownerName,
        groupId: isSysGroup ? fallbackGroupId : f.groupId
      };
    });
    if (facsChanged) {
      await storage.put(KV_KEYS.FACILITY_REGISTRY, JSON.stringify(nextFacs));
      bumpAlertsCacheWorkspaceVersion();
    }
  }

  let sysPrefs = null;
  if (sysUser) {
    if (sysUser.prefs) {
      const remapId = (id) =>
        id === "root:system_admin" ? targetRootId : id === "default:system_admin" ? fallbackGroupId : id;
      sysPrefs = {
        ...sysUser.prefs,
        silencedGroupIds: Array.from(new Set((sysUser.prefs.silencedGroupIds || []).map(remapId))),
        enabledExternalGroupIds: Array.from(new Set((sysUser.prefs.enabledExternalGroupIds || []).map(remapId)))
      };
    }
    await deleteUserRecord(storage, "system_admin");
  }

  return { merged: true, sysPrefs };
}

/**
 * Checks if a group (or any of its ancestors) is silenced for a user.
 */
function collectGroupDescendants(allGroups = [], startId) {
  const childrenMap = new Map();
  for (const g of allGroups || []) {
    if (g.parentId) {
      if (!childrenMap.has(g.parentId)) childrenMap.set(g.parentId, []);
      childrenMap.get(g.parentId).push(g.id);
    }
  }
  const out = [];
  const stack = [startId];
  const seen = new Set();
  while (stack.length > 0) {
    const id = stack.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    for (const cid of childrenMap.get(id) || []) {
      stack.push(cid);
    }
  }
  return out;
}

export function isGroupEffectivelySilenced(
  groupId,
  allGroups = [],
  silencedSet = new Set(),
  viewerUser = null,
  enabledExternalSet = null,
  groupMap = null,
  memo = null
) {
  if (!groupId) return false;
  if (memo?.has(groupId)) return memo.get(groupId);
  const byId = groupMap || new Map((allGroups || []).map((g) => [g.id, g]));
  const targetGroup = byId.get(groupId);

  // Groups owned by another user default to silenced unless explicitly opted in via enabledExternalSet
  if (
    targetGroup &&
    viewerUser?.uid &&
    !viewerUser.isSysAdmin &&
    targetGroup.ownerUid &&
    targetGroup.ownerUid !== viewerUser.uid
  ) {
    const result = !enabledExternalSet?.has(groupId);
    if (memo) memo.set(groupId, result);
    return result;
  }

  if (silencedSet.size === 0) {
    if (memo) memo.set(groupId, false);
    return false;
  }
  let currId = groupId;
  const visited = new Set();

  while (currId && !visited.has(currId)) {
    if (silencedSet.has(currId)) {
      if (memo) memo.set(groupId, true);
      return true;
    }
    visited.add(currId);
    const node = byId.get(currId);
    currId = node ? node.parentId : null;
  }
  if (memo) memo.set(groupId, false);
  return false;
}

/**
 * Computes updated silencedGroupIds enforcing the strict tree invariant:
 * - Silencing G cascades downward to add G + all descendants.
 * - Unsilencing G cascades upward to remove G + all ancestors up to owner's root,
 *   and if G itself was silenced, re-enables G's descendants too (without affecting siblings).
 */
export function computeToggledSilencedGroups(allGroups = [], currentSilencedIds = [], targetGroupId, shouldSilence) {
  const byId = new Map((allGroups || []).map((g) => [g.id, g]));
  if (!byId.has(targetGroupId)) {
    return Array.from(new Set(currentSilencedIds || []));
  }

  const nextSet = new Set(currentSilencedIds || []);

  if (shouldSilence) {
    for (const id of collectGroupDescendants(allGroups, targetGroupId)) {
      nextSet.add(id);
    }
  } else {
    // Cascade upward: ensure all ancestors are enabled so nested subgroup stays reachable
    let currId = targetGroupId;
    const seen = new Set();
    while (currId && !seen.has(currId)) {
      seen.add(currId);
      nextSet.delete(currId);
      currId = byId.get(currId)?.parentId || null;
    }

    // Also un-silence descendants if user directly toggled an entire group subtree back on
    for (const id of collectGroupDescendants(allGroups, targetGroupId)) {
      nextSet.delete(id);
    }
  }

  return Array.from(nextSet);
}

/**
 * Computes updated enabledExternalGroupIds for foreign groups (default silenced, opt-in only):
 * - Enabling (shouldSilence === false) adds targetGroupId + all descendants.
 * - Silencing (shouldSilence === true) removes targetGroupId + all descendants.
 */
export function computeToggledExternalGroups(allGroups = [], currentEnabledIds = [], targetGroupId, shouldSilence) {
  const byId = new Map((allGroups || []).map((g) => [g.id, g]));
  if (!byId.has(targetGroupId)) {
    return Array.from(new Set(currentEnabledIds || []));
  }

  const nextSet = new Set(currentEnabledIds || []);
  const subtree = collectGroupDescendants(allGroups, targetGroupId);
  if (shouldSilence) {
    for (const id of subtree) nextSet.delete(id);
  } else {
    for (const id of subtree) nextSet.add(id);
  }
  return Array.from(nextSet);
}

/**
 * Returns visible facilities for a user, optionally filtering out facilities
 * in groups silenced by THAT user.
 */
export function getVisibleFacilitiesForUser(
  user,
  facilities = [],
  allGroups = [],
  { excludeSilenced = false, groupMap = null } = {}
) {
  if (!user) return [];
  const role = normalizeUserRole(user.role);
  const owned = role === "admin" ? facilities || [] : (facilities || []).filter((f) => f.ownerUid === user.uid);

  if (!excludeSilenced) return owned;

  const silencedSet = new Set(user.prefs?.silencedGroupIds || []);
  const enabledExternalSet = new Set(user.prefs?.enabledExternalGroupIds || []);
  const byId = groupMap || new Map((allGroups || []).map((g) => [g.id, g]));
  const silenceMemo = new Map();

  return owned.filter((f) => {
    const gid = f.groupId || getDefaultGroupIdForUser(f.ownerUid);
    return !isGroupEffectivelySilenced(gid, allGroups, silencedSet, user, enabledExternalSet, byId, silenceMemo);
  });
}

/**
 * Filters alerts for GET /api/alerts strictly to a specific user's visible unsilenced
 * facilities and personal notification preferences.
 */
export function filterAlertsForUser(
  alerts = [],
  user,
  facilities = [],
  allGroups = [],
  userEffectiveConfig = DEFAULT_CONFIG,
  isDisabledFn,
  groupMap = null,
  visibleFacilityIds = null
) {
  const visibleSet =
    visibleFacilityIds instanceof Set
      ? visibleFacilityIds
      : visibleFacilityIds != null
        ? new Set(visibleFacilityIds)
        : new Set(
            getVisibleFacilitiesForUser(user, facilities, allGroups, {
              excludeSilenced: true,
              groupMap
            }).map((f) => f.id)
          );

  const out = [];
  for (const alert of alerts || []) {
    if (isDisabledFn?.(alert, userEffectiveConfig)) continue;

    // Enterprise / ocean-wide alerts (disturbances, global quakes, space weather)
    if (alert.isDisturbance || alert.isGlobal || alert.isBasinWide) {
      const matched = (alert.affectedFacilityIds || []).filter((fid) => visibleSet.has(fid));
      const scoped = { ...alert, affectedFacilityIds: matched };
      if (Array.isArray(alert.affectedFacilities)) {
        scoped.affectedFacilities = alert.affectedFacilities.filter((f) => f && visibleSet.has(f.facilityId ?? f.id));
      }
      if (alert.matchReasonsByFacility && typeof alert.matchReasonsByFacility === "object") {
        const scopedReasons = {};
        for (const fid of Object.keys(alert.matchReasonsByFacility)) {
          if (visibleSet.has(fid)) scopedReasons[fid] = alert.matchReasonsByFacility[fid];
        }
        scoped.matchReasonsByFacility = scopedReasons;
      }
      out.push(scoped);
      continue;
    }

    const intersected = (alert.affectedFacilityIds || []).filter((fid) => visibleSet.has(fid));
    if (intersected.length === 0) continue;
    const scoped = { ...alert, affectedFacilityIds: intersected };
    if (Array.isArray(alert.affectedFacilities)) {
      scoped.affectedFacilities = alert.affectedFacilities.filter((f) => f && visibleSet.has(f.facilityId ?? f.id));
    }
    if (alert.matchReasonsByFacility && typeof alert.matchReasonsByFacility === "object") {
      const scopedReasons = {};
      for (const fid of Object.keys(alert.matchReasonsByFacility)) {
        if (visibleSet.has(fid)) scopedReasons[fid] = alert.matchReasonsByFacility[fid];
      }
      scoped.matchReasonsByFacility = scopedReasons;
    }
    out.push(scoped);
  }
  return out;
}

/**
 * Filters facility ID arrays on tropical storm records to those present in visibleSet,
 * preserving basin-wide storm objects even when facility arrays become empty.
 */
export function filterTropicalStormsForVisibleFacilities(storms = [], visibleSet = new Set()) {
  if (!Array.isArray(storms)) return [];
  const allowed = visibleSet instanceof Set ? visibleSet : new Set(visibleSet || []);
  return storms.map((storm) => {
    if (!storm || typeof storm !== "object") return storm;
    const sanitized = { ...storm };
    if (Array.isArray(sanitized.affectedFacilityIds)) {
      sanitized.affectedFacilityIds = sanitized.affectedFacilityIds.filter((fid) => allowed.has(fid));
    }
    if (Array.isArray(sanitized.threatenedFacilityIds)) {
      sanitized.threatenedFacilityIds = sanitized.threatenedFacilityIds.filter((fid) => allowed.has(fid));
    }
    if (Array.isArray(sanitized.affectedFacilities)) {
      sanitized.affectedFacilities = sanitized.affectedFacilities.filter((f) => f && allowed.has(f.facilityId ?? f.id));
    }
    if (sanitized.matchReasonsByFacility && typeof sanitized.matchReasonsByFacility === "object") {
      const scopedReasons = {};
      for (const fid of Object.keys(sanitized.matchReasonsByFacility)) {
        if (allowed.has(fid)) scopedReasons[fid] = sanitized.matchReasonsByFacility[fid];
      }
      sanitized.matchReasonsByFacility = scopedReasons;
    }
    return sanitized;
  });
}

/** Combines a person's list entry with their full saved record. */
export async function hydrateUserFromStorage(storage, registryEntry) {
  if (!registryEntry?.uid) return registryEntry;
  const fullRecord = await storage.get(`${KV_KEYS.USER_PREFIX}${registryEntry.uid}`, "json");
  if (fullRecord && typeof fullRecord === "object") {
    return {
      ...registryEntry,
      ...fullRecord,
      role: normalizeUserRole(fullRecord.role ?? registryEntry.role),
      status: fullRecord.status ?? registryEntry.status,
      prefs: fullRecord.prefs ?? registryEntry.prefs
    };
  }
  return registryEntry;
}
