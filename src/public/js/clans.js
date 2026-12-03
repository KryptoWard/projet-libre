const clansBalanceEl = document.querySelector("#clans-balance");
const clansTabsNav = document.querySelector("#clans-tabs");
const tabMyClanBtn = document.querySelector("#tab-my-clan");
const tabExploreBtn = document.querySelector("#tab-explore");
const panelMyClanEl = document.querySelector("#panel-my-clan");
const panelExploreEl = document.querySelector("#panel-explore");
const alreadyInClanBannerEl = document.querySelector("#already-in-clan-banner");

const clansFeedbackEl = document.querySelector("#clans-feedback");
const myClanBodyEl = document.querySelector("#my-clan-body");
const createClanPanelEl = document.querySelector("#create-clan-panel");
const createClanCostBadgeEl = document.querySelector("#create-clan-cost-badge");
const createClanHintEl = document.querySelector("#create-clan-hint");
const createClanFormEl = document.querySelector("#create-clan-form");
const clanNameInput = document.querySelector("#clan-name-input");
const clanTagInput = document.querySelector("#clan-tag-input");
const createClanBtn = document.querySelector("#create-clan-btn");
const createClanConfirmEl = document.querySelector("#create-clan-confirm");
const clansListEl = document.querySelector("#clans-list");
const clansCountSubEl = document.querySelector("#clans-count-sub");
const clanSearchInput = document.querySelector("#clan-search-input");

const CLAN_GRADE_LABELS = {
    staff: "Staff",
    clan_leader: "Chef de clan",
    clan_member: "Membre de clan",
    builder: "Bâtisseur",
    collector: "Collectionneur",
    member: "Membre"
};

let clansData = [];
let clanUser = null;
let clanCreationCost = typeof CLAN_CREATION_COST !== "undefined" ? CLAN_CREATION_COST : 1000;
let clanLoadState = "loading";
let clanLoadError = "";
let clanActionPending = false;
let activeClanTab = "explore";
let hasInitializedTab = false;
let pendingMyClanAction = null;
let pendingJoinClanName = null;
let pendingCreateData = null;

function showClanMessage(text, isError = false) {
    if (!clansFeedbackEl) return;
    clansFeedbackEl.textContent = text;
    clansFeedbackEl.classList.toggle("form-message-error", isError);
    clansFeedbackEl.hidden = false;
}

function clearPendingConfirmations() {
    pendingMyClanAction = null;
    pendingJoinClanName = null;
    pendingCreateData = null;
}

function setActiveClanTab(tabName) {
    activeClanTab = tabName === "my-clan" ? "my-clan" : "explore";
    clearPendingConfirmations();
    renderClansPage();
}

function sanitizeClanTag(raw) {
    return String(raw || "")
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, "")
        .slice(0, 4);
}

async function sendClanAction(url, body = {}) {
    if (clanActionPending) return;
    clanActionPending = true;
    clearPendingConfirmations();
    renderClansPage();

    try {
        const response = await fetch(url, {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result) {
            showClanMessage(result?.message || "L'action n'a pas pu être enregistrée.", true);
            return;
        }

        clansData = Array.isArray(result.clans) ? result.clans : clansData;
        if (typeof result.clanCreationCost === "number") {
            clanCreationCost = result.clanCreationCost;
        }
        clanUser = result.currentUser || clanUser;

        if (url.endsWith("/create")) {
            createClanFormEl?.reset();
            activeClanTab = "my-clan";
        } else if (url.endsWith("/join")) {
            activeClanTab = "my-clan";
        } else if (url.endsWith("/leave") || url.endsWith("/delete")) {
            activeClanTab = "explore";
        }

        showClanMessage(result.message || "Modification enregistrée.", false);
    } catch (_error) {
        showClanMessage("Le serveur ne répond pas. Réessaie dans un instant.", true);
    } finally {
        clanActionPending = false;
        renderClansPage();
    }
}

function renderBalanceHeader() {
    if (!clansBalanceEl) return;
    clansBalanceEl.textContent = "";

    if (clanLoadState === "loading") {
        clansBalanceEl.textContent = "Chargement...";
        return;
    }

    if (!clanUser) {
        const link = document.createElement("a");
        link.href = "connection.html";
        link.className = "store-login-link";
        link.textContent = "Connectez-vous pour gérer votre clan";
        clansBalanceEl.append(link);
        return;
    }

    const coinSquare = document.createElement("span");
    coinSquare.className = "coin-square";
    coinSquare.setAttribute("aria-hidden", "true");
    clansBalanceEl.append(`Pièces : ${clanUser.coins} `, coinSquare);
}

function renderTabs() {
    if (tabMyClanBtn) {
        tabMyClanBtn.classList.toggle("is-active", activeClanTab === "my-clan");
        tabMyClanBtn.textContent = clanUser?.clan ? `Mon clan (${clanUser.clan})` : "Mon clan";
    }
    if (tabExploreBtn) {
        tabExploreBtn.classList.toggle("is-active", activeClanTab === "explore");
    }
    if (panelMyClanEl) {
        panelMyClanEl.hidden = activeClanTab !== "my-clan";
    }
    if (panelExploreEl) {
        panelExploreEl.hidden = activeClanTab !== "explore";
    }
}

function renderAlreadyInClanBanner() {
    if (!alreadyInClanBannerEl) return;
    alreadyInClanBannerEl.innerHTML = "";

    if (clanLoadState !== "ready" || !clanUser?.clan) {
        alreadyInClanBannerEl.hidden = true;
        return;
    }

    alreadyInClanBannerEl.hidden = false;
    const text = document.createElement("p");
    text.textContent = clanUser.isLeader
        ? `Tu es chef du clan « ${clanUser.clan} ». Supprime-le depuis l'onglet Mon clan avant d'en rejoindre ou d'en créer un autre.`
        : `Tu appartiens déjà au clan « ${clanUser.clan} ». Quitte-le depuis l'onglet Mon clan avant d'en rejoindre ou d'en créer un autre.`;

    const goMyClanBtn = document.createElement("button");
    goMyClanBtn.type = "button";
    goMyClanBtn.className = "back-link clan-switch-btn";
    goMyClanBtn.textContent = "Aller sur Mon clan";
    goMyClanBtn.addEventListener("click", () => setActiveClanTab("my-clan"));

    alreadyInClanBannerEl.append(text, goMyClanBtn);
}

function renderMyClan() {
    if (!myClanBodyEl) return;
    myClanBodyEl.innerHTML = "";

    if (clanLoadState === "loading") {
        const card = document.createElement("section");
        card.className = "page-content clan-hero-card";
        const p = document.createElement("p");
        p.className = "settings-desc";
        p.textContent = "Chargement de ton clan...";
        card.append(p);
        myClanBodyEl.append(card);
        return;
    }

    if (clanLoadState === "unavailable") {
        const card = document.createElement("section");
        card.className = "page-content clan-hero-card";
        const p = document.createElement("p");
        p.className = "settings-desc";
        p.textContent = clanLoadError || "Le service des clans est momentanément indisponible.";
        card.append(p);
        myClanBodyEl.append(card);
        return;
    }

    if (!clanUser) {
        const card = document.createElement("section");
        card.className = "page-content clan-hero-card";
        const notice = document.createElement("div");
        notice.className = "controls-lock-notice";
        const p = document.createElement("p");
        p.textContent = "Connecte-toi pour accéder à ton clan, en rejoindre un ou fonder le tien.";
        const link = document.createElement("a");
        link.href = "connection.html";
        link.className = "auth-continue";
        link.textContent = "Se connecter";
        notice.append(p, link);
        card.append(notice);
        myClanBodyEl.append(card);
        return;
    }

    if (!clanUser.clan) {
        const card = document.createElement("section");
        card.className = "page-content clan-hero-card";
        const kicker = document.createElement("p");
        kicker.className = "section-kicker";
        kicker.textContent = "Mon affiliation";
        const title = document.createElement("h2");
        title.textContent = "Aucun clan pour le moment";
        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = `Tu joues actuellement en indépendant sous le pseudo ${clanUser.username}. Consulte l'annuaire pour rejoindre un clan ou fonde le tien pour ${clanCreationCost} pièces.`;
        const exploreBtn = document.createElement("button");
        exploreBtn.type = "button";
        exploreBtn.className = "place-button profile-save-btn";
        exploreBtn.textContent = "Explorer ou créer un clan";
        exploreBtn.addEventListener("click", () => setActiveClanTab("explore"));
        card.append(kicker, title, desc, exploreBtn);
        myClanBodyEl.append(card);
        return;
    }

    const clanIndex = clansData.findIndex((c) => c.name.toLowerCase() === clanUser.clan.toLowerCase());
    const myClanObj = clanIndex >= 0 ? clansData[clanIndex] : null;
    const rankNum = clanIndex >= 0 ? clanIndex + 1 : 1;

    const heroCard = document.createElement("section");
    heroCard.className = "page-content clan-hero-card is-active-clan";

    const topRow = document.createElement("div");
    topRow.className = "my-clan-header";

    const titleGroup = document.createElement("div");
    titleGroup.className = "clan-hero-title-group";
    const kicker = document.createElement("p");
    kicker.className = "section-kicker";
    kicker.textContent = `Mon clan actif · Rang #${rankNum}`;
    const nameRow = document.createElement("div");
    nameRow.className = "clan-card-title-wrap";
    const rankBadge = document.createElement("span");
    rankBadge.className = "clan-rank-badge";
    rankBadge.textContent = `#${rankNum}`;
    const nameEl = document.createElement("h2");
    nameEl.textContent = clanUser.clan;
    nameRow.append(rankBadge, nameEl);
    titleGroup.append(kicker, nameRow);

    const roleBadge = document.createElement("span");
    roleBadge.className = `grade-badge ${clanUser.isLeader ? "grade-leader" : "grade-clan"}`;
    roleBadge.textContent = clanUser.isLeader ? "Chef de clan" : (CLAN_GRADE_LABELS[clanUser.grade] || "Membre de clan");

    topRow.append(titleGroup, roleBadge);

    const statsGrid = document.createElement("div");
    statsGrid.className = "stats-grid clan-hero-stats";
    const statItems = [
        { label: "Membres", value: String(myClanObj?.membersCount || 1), sub: "Joueurs dans ce clan", accent: true },
        { label: "Cases actives", value: String(myClanObj?.ownedMuralPixels || 0), sub: "Sur la fresque principale", accent: true },
        { label: "Total posés", value: String(myClanObj?.totalPixelsPlaced || 0), sub: "Cumul de tous les membres", accent: false },
        { label: "Chef du clan", value: myClanObj?.leader || clanUser.username, sub: clanUser.isLeader ? "C'est toi" : "Dirigeant actuel", accent: false }
    ];
    statItems.forEach((item) => {
        const tile = document.createElement("article");
        tile.className = item.accent ? "stat-tile stat-tile-accent" : "stat-tile";
        const label = document.createElement("span");
        label.className = "stat-label";
        label.textContent = item.label;
        const val = document.createElement("strong");
        val.className = "stat-value clan-stat-value";
        val.textContent = item.value;
        const sub = document.createElement("span");
        sub.className = "stat-sub";
        sub.textContent = item.sub;
        tile.append(label, val, sub);
        statsGrid.append(tile);
    });

    const rosterSection = document.createElement("div");
    rosterSection.className = "clan-hero-roster";
    const rosterTitle = document.createElement("h3");
    rosterTitle.textContent = `Membres du clan (${myClanObj?.membersCount || 1})`;
    const rosterList = document.createElement("ul");
    rosterList.className = "clan-member-list clan-hero-member-list";

    const members = myClanObj?.members || [{
        username: clanUser.username,
        tag: "JOUE",
        grade: clanUser.grade,
        pixelsPlacedTotal: 0,
        ownedPixels: 0
    }];

    members.forEach((member) => {
        const li = document.createElement("li");
        li.className = "clan-hero-member-row";

        const left = document.createElement("span");
        left.className = "clan-member-identity";
        const tag = document.createElement("strong");
        tag.className = "player-tag";
        tag.textContent = `[${member.tag}]`;
        left.append(tag, ` ${member.username}`);
        if (member.username === myClanObj?.leader || member.grade === "clan_leader") {
            const crown = document.createElement("span");
            crown.className = "clan-role-tag";
            crown.textContent = "Chef";
            left.append(" ", crown);
        }
        if (member.username === clanUser.username) {
            const you = document.createElement("span");
            you.className = "clan-you-tag";
            you.textContent = "Toi";
            left.append(" ", you);
        }

        const right = document.createElement("span");
        right.className = "clan-member-stats";
        right.textContent = `${member.ownedPixels} actives · ${member.pixelsPlacedTotal} posés`;

        li.append(left, right);
        rosterList.append(li);
    });
    rosterSection.append(rosterTitle, rosterList);

    const actions = document.createElement("div");
    actions.className = "clan-actions-row";

    const profileLink = document.createElement("a");
    profileLink.href = "inventory.html";
    profileLink.className = "back-link";
    profileLink.textContent = "Voir mon profil";

    const otherClansBtn = document.createElement("button");
    otherClansBtn.type = "button";
    otherClansBtn.className = "back-link clan-switch-btn";
    otherClansBtn.textContent = "Voir les autres clans";
    otherClansBtn.addEventListener("click", () => setActiveClanTab("explore"));

    const dangerBtn = document.createElement("button");
    dangerBtn.type = "button";
    dangerBtn.className = "logout-button clan-leave-btn";
    dangerBtn.textContent = clanUser.isLeader ? "Supprimer le clan" : "Quitter le clan";
    dangerBtn.disabled = clanActionPending;
    dangerBtn.addEventListener("click", () => {
        pendingMyClanAction = clanUser.isLeader ? "delete" : "leave";
        renderMyClan();
    });

    actions.append(profileLink, otherClansBtn, dangerBtn);
    heroCard.append(topRow, statsGrid, rosterSection, actions);

    if (pendingMyClanAction) {
        const confirmBox = document.createElement("div");
        confirmBox.className = "clan-confirm-box";

        const confirmText = document.createElement("p");
        confirmText.textContent = pendingMyClanAction === "delete"
            ? `Confirmer la suppression définitive du clan « ${clanUser.clan} » ? Tous les membres seront retirés et les ${clanCreationCost} pièces de création ne seront pas remboursées.`
            : `Confirmer ton départ du clan « ${clanUser.clan} » ? Tu pourras ensuite rejoindre ou créer un autre clan.`;

        const confirmActions = document.createElement("div");
        confirmActions.className = "clan-confirm-actions";

        const confirmSubmit = document.createElement("button");
        confirmSubmit.type = "button";
        confirmSubmit.className = "logout-button clan-leave-btn";
        confirmSubmit.disabled = clanActionPending;
        confirmSubmit.textContent = pendingMyClanAction === "delete"
            ? "Confirmer la suppression"
            : "Confirmer le départ";
        confirmSubmit.addEventListener("click", () => {
            sendClanAction(pendingMyClanAction === "delete" ? "/api/clans/delete" : "/api/clans/leave");
        });

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "back-link clan-switch-btn";
        cancelBtn.disabled = clanActionPending;
        cancelBtn.textContent = "Annuler";
        cancelBtn.addEventListener("click", () => {
            pendingMyClanAction = null;
            renderMyClan();
        });

        confirmActions.append(confirmSubmit, cancelBtn);
        confirmBox.append(confirmText, confirmActions);
        heroCard.append(confirmBox);
    }

    myClanBodyEl.append(heroCard);
}

function renderCreateFormState() {
    const isConnected = clanLoadState === "ready" && Boolean(clanUser);
    const alreadyInClan = Boolean(clanUser?.clan);
    const hasEnoughCoins = isConnected && Number(clanUser.coins || 0) >= clanCreationCost;
    const canInteract = isConnected && !alreadyInClan && hasEnoughCoins && !clanActionPending;

    if (createClanCostBadgeEl) {
        createClanCostBadgeEl.textContent = `Coût : ${clanCreationCost} pièces`;
    }
    if (createClanHintEl) {
        if (alreadyInClan) {
            createClanHintEl.textContent = clanUser.isLeader
                ? `Tu diriges déjà « ${clanUser.clan} ». Supprime-le d'abord dans Mon clan pour en fonder un autre.`
                : `Tu es déjà membre de « ${clanUser.clan} ». Quitte-le d'abord dans Mon clan pour fonder ton propre clan.`;
        } else if (isConnected && !hasEnoughCoins) {
            const missing = clanCreationCost - Number(clanUser.coins || 0);
            createClanHintEl.textContent = `Il te manque ${missing} pièce${missing > 1 ? "s" : ""} (solde : ${clanUser.coins} / ${clanCreationCost}). Pose des pixels sur la fresque pour gagner +100 pièces tous les 500 pixels.`;
        } else {
            createClanHintEl.textContent = `Fonder un clan coûte ${clanCreationCost} pièces afin d'éviter le spam. Tu reçois automatiquement le grade Chef de clan.`;
        }
    }

    if (createClanPanelEl) {
        createClanPanelEl.classList.toggle("is-locked", !isConnected || alreadyInClan);
    }
    if (clanNameInput) clanNameInput.disabled = !canInteract;
    if (clanTagInput) clanTagInput.disabled = !canInteract;

    if (createClanBtn) {
        createClanBtn.disabled = !canInteract;
        if (clanLoadState === "loading") {
            createClanBtn.textContent = "Chargement...";
        } else if (!clanUser) {
            createClanBtn.textContent = "Connexion requise";
        } else if (alreadyInClan) {
            createClanBtn.textContent = clanUser.isLeader ? "Supprime ton clan actuel d'abord" : "Quitte ton clan actuel d'abord";
        } else if (!hasEnoughCoins) {
            createClanBtn.textContent = `${clanCreationCost} pièces requises (${clanUser.coins} dispo)`;
        } else {
            createClanBtn.textContent = `Créer le clan (${clanCreationCost} pièces)`;
        }
    }

    if (createClanConfirmEl) {
        createClanConfirmEl.innerHTML = "";
        if (!pendingCreateData || !canInteract) {
            createClanConfirmEl.hidden = true;
            return;
        }

        createClanConfirmEl.hidden = false;
        const msg = document.createElement("p");
        msg.textContent = `Confirmer la création du clan « ${pendingCreateData.name} » pour ${clanCreationCost} pièces ?`;

        const row = document.createElement("div");
        row.className = "clan-confirm-actions";

        const confirmBtn = document.createElement("button");
        confirmBtn.type = "button";
        confirmBtn.className = "place-button clan-confirm-submit";
        confirmBtn.disabled = clanActionPending;
        confirmBtn.textContent = `Payer ${clanCreationCost} pièces et créer`;
        confirmBtn.addEventListener("click", () => {
            const payload = pendingCreateData;
            sendClanAction("/api/clans/create", payload);
        });

        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "back-link clan-switch-btn";
        cancelBtn.disabled = clanActionPending;
        cancelBtn.textContent = "Annuler";
        cancelBtn.addEventListener("click", () => {
            pendingCreateData = null;
            renderCreateFormState();
        });

        row.append(confirmBtn, cancelBtn);
        createClanConfirmEl.append(msg, row);
    }
}

function renderDirectory() {
    if (!clansListEl) return;
    clansListEl.innerHTML = "";

    if (clanLoadState === "loading") {
        if (clansCountSubEl) clansCountSubEl.textContent = "Chargement des clans...";
        return;
    }

    if (clanLoadState === "unavailable") {
        if (clansCountSubEl) clansCountSubEl.textContent = "Annuaire indisponible";
        const msg = document.createElement("p");
        msg.className = "settings-desc";
        msg.textContent = clanLoadError || "Impossible de joindre le serveur pour afficher les clans.";
        clansListEl.append(msg);
        return;
    }

    const query = (clanSearchInput?.value || "").trim().toLowerCase();
    const filtered = clansData.filter((clan) => {
        if (!query) return true;
        if (clan.name.toLowerCase().includes(query)) return true;
        return clan.members.some((m) => m.username.toLowerCase().includes(query) || m.tag.toLowerCase().includes(query));
    });

    if (clansCountSubEl) {
        const total = clansData.length;
        clansCountSubEl.textContent = total === 0
            ? "Aucun clan créé pour le moment"
            : `${filtered.length} clan${filtered.length > 1 ? "s" : ""} affiché${filtered.length > 1 ? "s" : ""} sur ${total}`;
    }

    if (filtered.length === 0) {
        const empty = document.createElement("p");
        empty.className = "settings-desc";
        empty.textContent = query
            ? "Aucun clan ne correspond à cette recherche."
            : "Aucun clan actif pour le moment. Fonde le premier clan ci-dessous.";
        clansListEl.append(empty);
        return;
    }

    filtered.forEach((clan) => {
        const rankIndex = clansData.indexOf(clan);
        const isMyClan = Boolean(clanUser?.clan && clanUser.clan.toLowerCase() === clan.name.toLowerCase());
        const hasAnotherClan = Boolean(clanUser?.clan && !isMyClan);

        const card = document.createElement("article");
        card.className = "clan-card";
        if (isMyClan) card.classList.add("is-my-clan");

        const top = document.createElement("div");
        top.className = "clan-card-top";
        const titleWrap = document.createElement("div");
        titleWrap.className = "clan-card-title-wrap";

        const rank = document.createElement("span");
        rank.className = "clan-rank-badge";
        rank.textContent = `#${rankIndex + 1}`;

        const title = document.createElement("h3");
        title.textContent = clan.name;
        titleWrap.append(rank, title);

        const membersBadge = document.createElement("span");
        membersBadge.className = "clan-members-count";
        membersBadge.textContent = `${clan.membersCount} membre${clan.membersCount > 1 ? "s" : ""}`;

        top.append(titleWrap, membersBadge);

        const meta = document.createElement("div");
        meta.className = "clan-card-stats";
        const leaderLine = document.createElement("span");
        leaderLine.textContent = `Chef : ${clan.leader}`;
        const activeLine = document.createElement("span");
        activeLine.textContent = `Cases actives : ${clan.ownedMuralPixels}`;
        const totalLine = document.createElement("span");
        totalLine.textContent = `Total posés : ${clan.totalPixelsPlaced}`;
        meta.append(leaderLine, activeLine, totalLine);

        const roster = document.createElement("ul");
        roster.className = "clan-member-list";
        clan.members.slice(0, 6).forEach((member) => {
            const li = document.createElement("li");
            const tag = document.createElement("strong");
            tag.className = "player-tag";
            tag.textContent = `[${member.tag}]`;
            li.append(tag, ` ${member.username}`);
            if (member.username === clan.leader || member.grade === "clan_leader") {
                const crown = document.createElement("span");
                crown.className = "clan-role-tag";
                crown.textContent = "Chef";
                li.append(" ", crown);
            }
            roster.append(li);
        });
        if (clan.members.length > 6) {
            const more = document.createElement("li");
            more.className = "clan-more-members";
            more.textContent = `+ ${clan.members.length - 6} autre(s) membre(s)`;
            roster.append(more);
        }

        const isConfirmingJoin = pendingJoinClanName && pendingJoinClanName.toLowerCase() === clan.name.toLowerCase();

        if (isConfirmingJoin && clanUser && !clanUser.clan) {
            const confirmBox = document.createElement("div");
            confirmBox.className = "clan-confirm-box clan-confirm-compact";
            const msg = document.createElement("p");
            msg.textContent = `Rejoindre « ${clan.name} » ?`;
            const row = document.createElement("div");
            row.className = "clan-confirm-actions";

            const okBtn = document.createElement("button");
            okBtn.type = "button";
            okBtn.className = "place-button clan-confirm-submit";
            okBtn.disabled = clanActionPending;
            okBtn.textContent = "Confirmer";
            okBtn.addEventListener("click", () => sendClanAction("/api/clans/join", { name: clan.name }));

            const cancelBtn = document.createElement("button");
            cancelBtn.type = "button";
            cancelBtn.className = "back-link clan-switch-btn";
            cancelBtn.disabled = clanActionPending;
            cancelBtn.textContent = "Annuler";
            cancelBtn.addEventListener("click", () => {
                pendingJoinClanName = null;
                renderDirectory();
            });

            row.append(okBtn, cancelBtn);
            confirmBox.append(msg, row);
            card.append(top, meta, roster, confirmBox);
        } else {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "grade-select-btn";

            if (!clanUser) {
                btn.textContent = "Connecte-toi pour rejoindre";
                btn.disabled = true;
            } else if (isMyClan) {
                btn.textContent = "Voir mon clan";
                btn.classList.add("is-active");
                btn.addEventListener("click", () => setActiveClanTab("my-clan"));
            } else if (hasAnotherClan) {
                btn.textContent = clanUser.isLeader ? "Supprime ton clan actuel d'abord" : "Quitte ton clan actuel d'abord";
                btn.disabled = true;
            } else {
                btn.textContent = "Rejoindre ce clan";
                btn.disabled = clanActionPending;
                btn.addEventListener("click", () => {
                    pendingJoinClanName = clan.name;
                    renderDirectory();
                });
            }

            card.append(top, meta, roster, btn);
        }

        clansListEl.append(card);
    });
}

function renderClansPage() {
    renderBalanceHeader();
    renderTabs();
    renderAlreadyInClanBanner();
    renderMyClan();
    renderCreateFormState();
    renderDirectory();
}

clansTabsNav?.addEventListener("click", (event) => {
    const btn = event.target.closest(".store-tab[data-clan-tab]");
    if (!btn) return;
    setActiveClanTab(btn.dataset.clanTab);
});

clanTagInput?.addEventListener("input", () => {
    const clean = sanitizeClanTag(clanTagInput.value);
    if (clanTagInput.value !== clean) clanTagInput.value = clean;
    if (pendingCreateData) {
        pendingCreateData = null;
        renderCreateFormState();
    }
});

clanNameInput?.addEventListener("input", () => {
    if (pendingCreateData) {
        pendingCreateData = null;
        renderCreateFormState();
    }
});

clanSearchInput?.addEventListener("input", renderDirectory);

createClanFormEl?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!clanUser || clanUser.clan || clanActionPending) return;
    if (Number(clanUser.coins || 0) < clanCreationCost) {
        showClanMessage(`Il faut ${clanCreationCost} pièces pour créer un clan.`, true);
        return;
    }
    const name = (clanNameInput?.value || "").trim();
    const tag = sanitizeClanTag(clanTagInput?.value || "");
    if (name.length < 3) {
        showClanMessage("Le nom du clan doit contenir au moins 3 caractères.", true);
        return;
    }
    pendingCreateData = { name, tag };
    renderCreateFormState();
});

async function chargerClans() {
    try {
        const response = await fetch("/api/clans", { credentials: "same-origin", cache: "no-store" });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) {
            clanLoadState = "unavailable";
            clanLoadError = data?.message || "La page des clans attend la mise à jour du serveur.";
            return;
        }
        clansData = Array.isArray(data.clans) ? data.clans : [];
        if (typeof data.clanCreationCost === "number") {
            clanCreationCost = data.clanCreationCost;
        }
        clanUser = data.currentUser || null;
        clanLoadState = "ready";

        if (!hasInitializedTab) {
            hasInitializedTab = true;
            activeClanTab = clanUser?.clan ? "my-clan" : "explore";
        }
    } catch (_error) {
        clanLoadState = "unavailable";
        clanLoadError = "Impossible de joindre le serveur pour le moment.";
    }
}

renderClansPage();
chargerClans().finally(renderClansPage);
