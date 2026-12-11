const trophiesBalanceEl = document.querySelector("#trophies-balance");
const trophiesLockNoticeEl = document.querySelector("#trophies-lock-notice");
const trophiesTabsNav = document.querySelector("#trophies-tabs");
const trophiesFeedbackEl = document.querySelector("#trophies-feedback");
const inventoryTrophiesMode = Boolean(document.querySelector("#inventory-trophies-grid"));
const trophiesGridEl = document.querySelector("#trophies-grid, #inventory-trophies-grid");

const statClaimedEl = document.querySelector("#trophy-stat-claimed");
const statPercentEl = document.querySelector("#trophy-stat-percent");
const statReadyEl = document.querySelector("#trophy-stat-ready");
const statCoinsEl = document.querySelector("#trophy-stat-coins");
const statCoinsMaxEl = document.querySelector("#trophy-stat-coins-max");
const statTitlesEl = document.querySelector("#trophy-stat-titles");

const CATEGORY_LABELS = {
    fresque: "Fresque",
    boutique: "Boutique",
    evenements: "Évènements",
    communaute: "Communauté"
};

const TIER_RANK_CLASSES = {
    Bronze: "tier-bronze",
    Argent: "tier-silver",
    Or: "tier-gold",
    Diamant: "tier-diamond",
    Unique: "tier-unique"
};

let trophyUser = null;
let trophyCoins = 0;
let trophyStats = null;
let claimedSet = new Set();
let unlockedTitleIds = new Set();
let claimsBackendReady = true;
let activeTrophyFilter = "all";
let claimingId = "";

function getTitleInfo(titleId) {
    if (!titleId || typeof ACHIEVEMENT_TITLES === "undefined") return null;
    return ACHIEVEMENT_TITLES.find((t) => t.id === titleId) || null;
}

function showTrophyMessage(text, isError = false) {
    if (!trophiesFeedbackEl) return;
    trophiesFeedbackEl.textContent = text;
    trophiesFeedbackEl.classList.toggle("form-message-error", isError);
    trophiesFeedbackEl.hidden = false;
}

function getMetricValue(metric) {
    if (!trophyStats) return 0;
    return Number(trophyStats[metric] || 0);
}

function getNextClaimableTier(achievement) {
    const value = getMetricValue(achievement.metric);
    return achievement.tiers.find((tier) => value >= tier.target && !claimedSet.has(tier.id)) || null;
}

function getFocusTier(achievement) {
    const claimable = getNextClaimableTier(achievement);
    if (claimable) return claimable;
    const nextUnclaimed = achievement.tiers.find((tier) => !claimedSet.has(tier.id));
    if (nextUnclaimed) return nextUnclaimed;
    return achievement.tiers[achievement.tiers.length - 1];
}

function renderBalance() {
    if (!trophiesBalanceEl) return;
    trophiesBalanceEl.textContent = "";

    if (!trophyUser) {
        const link = document.createElement("a");
        link.href = "connection.html";
        link.className = "store-login-link";
        link.textContent = "Connectez-vous pour réclamer vos récompenses";
        trophiesBalanceEl.append(link);
        return;
    }

    const coinSquare = document.createElement("span");
    coinSquare.className = "coin-square";
    coinSquare.setAttribute("aria-hidden", "true");
    trophiesBalanceEl.append(`Pièces : ${trophyCoins} `, coinSquare);
}

function renderSummary() {
    const allTiers = getAllAchievementTiers();
    const totalTiers = allTiers.length;
    let claimedCount = 0;
    let readyCount = 0;
    let coinsEarned = 0;
    let coinsMax = 0;

    allTiers.forEach(({ achievement, tier }) => {
        coinsMax += Number(tier.coins || 0);
        const isClaimed = claimedSet.has(tier.id);
        if (isClaimed) {
            claimedCount += 1;
            coinsEarned += Number(tier.coins || 0);
        } else if (trophyUser && getMetricValue(achievement.metric) >= tier.target) {
            readyCount += 1;
        }
    });

    const pct = totalTiers > 0 ? Math.round((claimedCount / totalTiers) * 100) : 0;
    const totalTitles = typeof ACHIEVEMENT_TITLES !== "undefined" ? ACHIEVEMENT_TITLES.length : 0;

    if (statClaimedEl) statClaimedEl.textContent = `${claimedCount} / ${totalTiers}`;
    if (statPercentEl) statPercentEl.textContent = `${pct} % complété`;
    if (statReadyEl) statReadyEl.textContent = String(readyCount);
    if (statCoinsEl) statCoinsEl.textContent = String(coinsEarned);
    if (statCoinsMaxEl) statCoinsMaxEl.textContent = `sur ${coinsMax} pièces au total`;
    if (statTitlesEl) statTitlesEl.textContent = `${unlockedTitleIds.size} / ${totalTitles}`;

    const readyTabBtn = trophiesTabsNav?.querySelector('[data-trophy-filter="ready"]');
    if (readyTabBtn) {
        readyTabBtn.textContent = readyCount > 0 ? `Prêts à réclamer (${readyCount})` : "Prêts à réclamer";
    }
}

async function claimAchievement(tierId) {
    if (!trophyUser || !claimsBackendReady || claimingId) return;
    claimingId = tierId;
    renderTrophiesPage();

    try {
        const response = await fetch("/api/progression/achievements/claim", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ achievementId: tierId })
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result) {
            showTrophyMessage(result?.message || "Impossible de réclamer cette récompense pour le moment.", true);
            return;
        }

        trophyCoins = Number(result.coins ?? trophyCoins);
        if (result.stats) trophyStats = result.stats;
        if (Array.isArray(result.claimed)) claimedSet = new Set(result.claimed);
        if (Array.isArray(result.unlockedTitles)) unlockedTitleIds = new Set(result.unlockedTitles);
        const inventoryCoinsEl = document.querySelector("#stat-coins");
        if (inventoryCoinsEl) inventoryCoinsEl.textContent = String(trophyCoins);

        showTrophyMessage(result.message || "Récompense réclamée.", false);
    } catch (_error) {
        showTrophyMessage("Le serveur ne répond pas. Réessaie dans un instant.", true);
    } finally {
        claimingId = "";
        renderTrophiesPage();
    }
}

function matchesFilter(achievement) {
    if (activeTrophyFilter === "all") return true;
    if (activeTrophyFilter === "ready") return Boolean(trophyUser && getNextClaimableTier(achievement));
    if (activeTrophyFilter === "evolving") return achievement.kind === "evolving";
    if (activeTrophyFilter === "single") return achievement.kind === "single";
    return achievement.category === activeTrophyFilter;
}

function renderTrophiesGrid() {
    if (!trophiesGridEl || typeof ACHIEVEMENTS_CATALOG === "undefined") return;
    trophiesGridEl.innerHTML = "";

    const filtered = ACHIEVEMENTS_CATALOG
        .filter(matchesFilter)
        .filter((achievement) => !inventoryTrophiesMode || Boolean(trophyUser && getNextClaimableTier(achievement)));

    if (filtered.length === 0) {
        const empty = document.createElement("article");
        empty.className = "page-content archive-empty";
        const p = document.createElement("p");
        p.className = "settings-desc";
        p.textContent = inventoryTrophiesMode || activeTrophyFilter === "ready"
            ? "Aucune récompense prête à réclamer pour le moment. Continue à jouer pour franchir le prochain palier."
            : "Aucun trophée dans cette catégorie.";
        empty.append(p);
        trophiesGridEl.append(empty);
        return;
    }

    filtered.forEach((achievement) => {
        const value = getMetricValue(achievement.metric);
        const claimableTier = trophyUser ? getNextClaimableTier(achievement) : null;
        const focusTier = getFocusTier(achievement);
        const allClaimed = achievement.tiers.every((t) => claimedSet.has(t.id));
        const highestClaimed = [...achievement.tiers].reverse().find((t) => claimedSet.has(t.id)) || null;

        const card = document.createElement("article");
        card.className = "page-content trophy-card";
        if (claimableTier) card.classList.add("is-claimable");
        else if (allClaimed) card.classList.add("is-completed");

        const topRow = document.createElement("div");
        topRow.className = "trophy-card-top";

        const badgesWrap = document.createElement("div");
        badgesWrap.className = "trophy-badges-wrap";

        const catBadge = document.createElement("span");
        catBadge.className = "trophy-cat-badge";
        catBadge.textContent = CATEGORY_LABELS[achievement.category] || achievement.category;

        const rankBadge = document.createElement("span");
        const displayedRank = allClaimed
            ? focusTier.rankLabel
            : (highestClaimed ? highestClaimed.rankLabel : focusTier.rankLabel);
        rankBadge.className = `trophy-rank-badge ${TIER_RANK_CLASSES[displayedRank] || ""}`;
        if (allClaimed) {
            rankBadge.textContent = achievement.kind === "evolving" ? `${focusTier.rankLabel} (Max)` : "Validé";
        } else if (claimableTier) {
            rankBadge.textContent = achievement.kind === "evolving" ? `${claimableTier.rankLabel} prêt` : "Prêt";
        } else if (highestClaimed) {
            rankBadge.textContent = `${highestClaimed.rankLabel} atteint`;
        } else {
            rankBadge.textContent = achievement.kind === "evolving" ? "Évolutif" : "Unique";
        }

        badgesWrap.append(catBadge, rankBadge);
        topRow.append(badgesWrap);

        const title = document.createElement("h2");
        title.textContent = achievement.name;

        const desc = document.createElement("p");
        desc.className = "settings-desc trophy-desc";
        desc.textContent = achievement.description;

        if (achievement.mystery && !allClaimed && value < focusTier.target) {
            const icon = document.createElement("img");
            icon.src = "public/assets/trophee-mystere.svg";
            icon.width = 32;
            icon.height = 32;
            icon.alt = "";
            catBadge.textContent = "Mystère";
            title.textContent = "???";
            desc.textContent = "Ce trophée garde son secret.";
            topRow.append(icon);
            card.append(topRow, title, desc);
            trophiesGridEl.append(card);
            return;
        }

        card.append(topRow, title, desc);

        if (achievement.kind === "evolving") {
            const pipsRow = document.createElement("div");
            pipsRow.className = "trophy-tiers-row";
            achievement.tiers.forEach((tier) => {
                const pip = document.createElement("div");
                pip.className = "trophy-tier-pip";
                if (claimedSet.has(tier.id)) pip.classList.add("is-claimed");
                else if (trophyUser && value >= tier.target) pip.classList.add("is-ready");

                const pipRank = document.createElement("span");
                pipRank.className = "trophy-pip-rank";
                pipRank.textContent = tier.rankLabel;

                const pipTarget = document.createElement("strong");
                pipTarget.className = "trophy-pip-target";
                pipTarget.textContent = String(tier.target);

                pip.append(pipRank, pipTarget);
                pipsRow.append(pip);
            });
            card.append(pipsRow);
        }

        const clampedVal = Math.min(value, focusTier.target);
        const pct = focusTier.target > 0 ? Math.min(100, Math.round((clampedVal / focusTier.target) * 100)) : 0;

        const progressWrap = document.createElement("div");
        progressWrap.className = "trophy-progress-block";

        const progressMeta = document.createElement("div");
        progressMeta.className = "trophy-progress-meta";
        const labelSpan = document.createElement("span");
        labelSpan.textContent = allClaimed
            ? `Objectif final atteint (${value} ${achievement.unit})`
            : `Progression ${achievement.kind === "evolving" ? focusTier.rankLabel : ""} : ${clampedVal} / ${focusTier.target} ${achievement.unit}`;
        const pctSpan = document.createElement("strong");
        pctSpan.textContent = `${pct} %`;
        progressMeta.append(labelSpan, pctSpan);

        const track = document.createElement("div");
        track.className = "trophy-progress-track";
        track.setAttribute("role", "progressbar");
        track.setAttribute("aria-valuenow", String(pct));
        track.setAttribute("aria-valuemin", "0");
        track.setAttribute("aria-valuemax", "100");
        const fill = document.createElement("div");
        fill.className = "trophy-progress-fill";
        if (allClaimed) fill.classList.add("is-done");
        else if (claimableTier) fill.classList.add("is-ready");
        fill.style.width = `${pct}%`;
        track.append(fill);

        progressWrap.append(progressMeta, track);
        card.append(progressWrap);

        const rewardsBox = document.createElement("div");
        rewardsBox.className = "trophy-rewards-list";
        const rewardHeader = document.createElement("span");
        rewardHeader.className = "trophy-reward-kicker";
        rewardHeader.textContent = allClaimed ? "Récompenses obtenues :" : `Récompense (${focusTier.rankLabel}) :`;

        const rewardItems = document.createElement("div");
        rewardItems.className = "trophy-reward-tags";

        const coinsTag = document.createElement("span");
        coinsTag.className = "trophy-reward-pill";
        coinsTag.textContent = `+${focusTier.coins} pièces`;
        if (focusTier.coins > 0) rewardItems.append(coinsTag);

        const focusTitle = getTitleInfo(focusTier.titleId);
        if (focusTitle) {
            const titleTag = document.createElement("span");
            titleTag.className = "trophy-reward-pill is-title-pill";
            titleTag.textContent = `Titre : ${focusTitle.label}`;
            rewardItems.append(titleTag);
        }

        rewardsBox.append(rewardHeader, rewardItems);

        if (achievement.kind === "evolving") {
            const titleMilestones = achievement.tiers
                .map((t) => ({ tier: t, title: getTitleInfo(t.titleId) }))
                .filter((entry) => entry.title && entry.tier.id !== focusTier.id);

            if (titleMilestones.length > 0) {
                const futureLine = document.createElement("p");
                futureLine.className = "trophy-title-preview";
                futureLine.textContent = titleMilestones
                    .map((m) => `${m.tier.rankLabel} (${m.tier.target}) : Titre « ${m.title.label} »`)
                    .join(" · ");
                rewardsBox.append(futureLine);
            }
        }

        if (rewardItems.childElementCount > 0) card.append(rewardsBox);

        const actionBtn = document.createElement("button");
        actionBtn.type = "button";
        actionBtn.className = "place-button trophy-claim-btn";

        if (!trophyUser) {
            actionBtn.textContent = "Connexion requise";
            actionBtn.disabled = true;
        } else if (claimableTier) {
            if (!claimsBackendReady) {
                actionBtn.textContent = "Mise à jour serveur requise";
                actionBtn.disabled = true;
            } else {
                const tierLabel = achievement.kind === "evolving" ? ` ${claimableTier.rankLabel}` : "";
                actionBtn.textContent = claimingId === claimableTier.id
                    ? "Validation..."
                    : (claimableTier.coins > 0
                        ? `Réclamer${tierLabel} (+${claimableTier.coins} pièces)`
                        : "Valider le trophée");
                actionBtn.disabled = Boolean(claimingId);
                actionBtn.addEventListener("click", () => claimAchievement(claimableTier.id));
            }
        } else if (allClaimed) {
            actionBtn.textContent = "Trophée complété";
            actionBtn.classList.add("is-completed-btn");
            actionBtn.disabled = true;
        } else {
            const remaining = Math.max(0, focusTier.target - value);
            actionBtn.textContent = `Encore ${remaining} ${achievement.unit}`;
            actionBtn.disabled = true;
        }

        card.append(actionBtn);
        trophiesGridEl.append(card);
    });
}

function renderTrophiesPage() {
    if (trophiesLockNoticeEl) {
        trophiesLockNoticeEl.hidden = Boolean(trophyUser);
    }
    renderBalance();
    renderSummary();
    renderTrophiesGrid();
}

trophiesTabsNav?.addEventListener("click", (event) => {
    const btn = event.target.closest(".store-tab[data-trophy-filter]");
    if (!btn) return;
    activeTrophyFilter = btn.dataset.trophyFilter || "all";
    trophiesTabsNav.querySelectorAll(".store-tab").forEach((tab) => {
        tab.classList.toggle("is-active", tab === btn);
    });
    renderTrophiesGrid();
});

async function chargerTrophees() {
    try {
        const response = await fetch("/api/progression/achievements", {
            credentials: "same-origin",
            cache: "no-store"
        });
        const data = await response.json().catch(() => null);

        if (response.ok && data) {
            trophyUser = data.user || null;
            trophyCoins = Number(data.coins || 0);
            trophyStats = data.stats || null;
            claimedSet = new Set(Array.isArray(data.claimed) ? data.claimed : []);
            unlockedTitleIds = new Set(Array.isArray(data.unlockedTitles) ? data.unlockedTitles : []);
            claimsBackendReady = data.claimsReady !== false;
            return;
        }
    } catch (_error) {}

    claimsBackendReady = false;
    const progData = window.fdProgressionReady ? await window.fdProgressionReady.catch(() => null) : null;
    if (progData?.user && progData?.progression) {
        const p = progData.progression;
        const purchases = Array.isArray(p.purchases) ? p.purchases : [];
        const packsCount = typeof STORE_PACKS !== "undefined"
            ? STORE_PACKS.filter((pack) => purchases.includes(pack.id)).length
            : 0;
        trophyUser = progData.user;
        trophyCoins = Number(p.coins || 0);
        trophyStats = {
            pixelsPlacedTotal: Number(p.pixelsPlacedTotal || 0),
            ownedMainPixels: Number(p.muralStats?.ownedPixels || 0),
            purchasesCount: purchases.length,
            packsCount,
            stockLevel: Number(p.stockLevel || 0),
            upgradesTotal: Number(p.regenLevel || 0) + Number(p.solidifyLevel || 0) + Number(p.stockLevel || 0),
            solidifiedOwned: 0,
            eventPixelsOwned: 0,
            bombsClaimed: 0,
            clanMessagesCount: 0,
            hasClan: p.profile?.clan ? 1 : 0,
            isClanLeader: p.profile?.clan && p.profile?.grade === "clan_leader" ? 1 : 0
        };
    }
}

renderTrophiesPage();
chargerTrophees().finally(renderTrophiesPage);
