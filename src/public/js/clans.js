const clansFeedbackEl = document.querySelector("#clans-feedback");
const myClanBodyEl = document.querySelector("#my-clan-body");
const createClanPanelEl = document.querySelector("#create-clan-panel");
const createClanFormEl = document.querySelector("#create-clan-form");
const clanNameInput = document.querySelector("#clan-name-input");
const clanTagInput = document.querySelector("#clan-tag-input");
const createClanBtn = document.querySelector("#create-clan-btn");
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
let clanLoadState = "loading";
let clanLoadError = "";
let clanActionPending = false;

function showClanMessage(text, isError = false) {
    if (!clansFeedbackEl) return;
    clansFeedbackEl.textContent = text;
    clansFeedbackEl.classList.toggle("form-message-error", isError);
    clansFeedbackEl.hidden = false;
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
        clanUser = result.currentUser || clanUser;
        if (url.endsWith("/create") && createClanFormEl) {
            createClanFormEl.reset();
        }
        showClanMessage(result.message || "Modification enregistrée.", false);
    } catch (_error) {
        showClanMessage("Le serveur ne répond pas. Réessaie dans un instant.", true);
    } finally {
        clanActionPending = false;
        renderClansPage();
    }
}

function renderMyClan() {
    if (!myClanBodyEl) return;
    myClanBodyEl.innerHTML = "";

    if (clanLoadState === "loading") {
        const p = document.createElement("p");
        p.className = "settings-desc";
        p.textContent = "Chargement de ton affiliation...";
        myClanBodyEl.append(p);
        return;
    }

    if (clanLoadState === "unavailable") {
        const p = document.createElement("p");
        p.className = "settings-desc";
        p.textContent = clanLoadError || "Le service des clans est momentanément indisponible.";
        myClanBodyEl.append(p);
        return;
    }

    if (!clanUser) {
        const notice = document.createElement("div");
        notice.className = "controls-lock-notice";
        const p = document.createElement("p");
        p.textContent = "Connecte-toi pour créer un clan ou rejoindre un groupe existant.";
        const link = document.createElement("a");
        link.href = "connection.html";
        link.className = "auth-continue";
        link.textContent = "Se connecter";
        notice.append(p, link);
        myClanBodyEl.append(notice);
        return;
    }

    if (!clanUser.clan) {
        const p = document.createElement("p");
        p.className = "settings-desc";
        p.textContent = `Tu joues actuellement en indépendant sous le pseudo ${clanUser.username}. Tu peux créer ton propre clan à droite ou rejoindre un clan actif ci-dessous.`;
        myClanBodyEl.append(p);
        return;
    }

    const myClanObj = clansData.find((c) => c.name.toLowerCase() === clanUser.clan.toLowerCase());

    const header = document.createElement("div");
    header.className = "my-clan-header";
    const nameEl = document.createElement("h3");
    nameEl.textContent = clanUser.clan;
    const roleBadge = document.createElement("span");
    roleBadge.className = `grade-badge ${clanUser.grade === "clan_leader" ? "grade-leader" : "grade-clan"}`;
    roleBadge.textContent = CLAN_GRADE_LABELS[clanUser.grade] || "Membre de clan";
    header.append(nameEl, roleBadge);

    const stats = document.createElement("dl");
    stats.className = "profile-meta-list";
    const items = [
        { label: "Membres", value: String(myClanObj?.membersCount || 1) },
        { label: "Cases actives", value: String(myClanObj?.ownedMuralPixels || 0) }
    ];
    items.forEach((entry) => {
        const box = document.createElement("div");
        box.className = "profile-meta-item";
        const dt = document.createElement("dt");
        dt.textContent = entry.label;
        const dd = document.createElement("dd");
        dd.textContent = entry.value;
        box.append(dt, dd);
        stats.append(box);
    });

    const actions = document.createElement("div");
    actions.className = "clan-actions-row";

    const profileLink = document.createElement("a");
    profileLink.href = "inventory.html";
    profileLink.className = "back-link";
    profileLink.textContent = "Voir mon profil";

    const leaveBtn = document.createElement("button");
    leaveBtn.type = "button";
    leaveBtn.className = "logout-button clan-leave-btn";
    leaveBtn.textContent = "Quitter le clan";
    leaveBtn.disabled = clanActionPending;
    leaveBtn.addEventListener("click", () => sendClanAction("/api/clans/leave"));

    actions.append(profileLink, leaveBtn);
    myClanBodyEl.append(header, stats, actions);
}

function renderCreateFormState() {
    const canInteract = clanLoadState === "ready" && Boolean(clanUser) && !clanActionPending;
    if (createClanPanelEl) {
        createClanPanelEl.classList.toggle("is-locked", !clanUser);
    }
    if (clanNameInput) clanNameInput.disabled = !canInteract;
    if (clanTagInput) clanTagInput.disabled = !canInteract;
    if (createClanBtn) {
        createClanBtn.disabled = !canInteract;
        if (clanLoadState === "loading") {
            createClanBtn.textContent = "Chargement...";
        } else if (!clanUser) {
            createClanBtn.textContent = "Connexion requise";
        } else {
            createClanBtn.textContent = "Créer le clan";
        }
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
            : "Aucun clan actif pour le moment. Crée le premier clan ci-dessus.";
        clansListEl.append(empty);
        return;
    }

    filtered.forEach((clan, index) => {
        const isMyClan = Boolean(clanUser?.clan && clanUser.clan.toLowerCase() === clan.name.toLowerCase());

        const card = document.createElement("article");
        card.className = "clan-card";
        if (isMyClan) card.classList.add("is-my-clan");

        const top = document.createElement("div");
        top.className = "clan-card-top";
        const titleWrap = document.createElement("div");
        titleWrap.className = "clan-card-title-wrap";

        const rank = document.createElement("span");
        rank.className = "clan-rank-badge";
        rank.textContent = `#${index + 1}`;

        const title = document.createElement("h3");
        title.textContent = clan.name;
        titleWrap.append(rank, title);

        const membersBadge = document.createElement("span");
        membersBadge.className = "clan-members-count";
        membersBadge.textContent = `${clan.membersCount} membre${clan.membersCount > 1 ? "s" : ""}`;

        top.append(titleWrap, membersBadge);

        const meta = document.createElement("div");
        meta.className = "clan-card-stats";
        meta.innerHTML = "";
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
            if (member.grade === "clan_leader") {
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

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "grade-select-btn";

        if (!clanUser) {
            btn.textContent = "Connecte-toi pour rejoindre";
            btn.disabled = true;
        } else if (isMyClan) {
            btn.textContent = "Ton clan actuel";
            btn.classList.add("is-active");
            btn.disabled = true;
        } else {
            btn.textContent = "Rejoindre ce clan";
            btn.disabled = clanActionPending;
            btn.addEventListener("click", () => sendClanAction("/api/clans/join", { name: clan.name }));
        }

        card.append(top, meta, roster, btn);
        clansListEl.append(card);
    });
}

function renderClansPage() {
    renderMyClan();
    renderCreateFormState();
    renderDirectory();
}

clanTagInput?.addEventListener("input", () => {
    const clean = sanitizeClanTag(clanTagInput.value);
    if (clanTagInput.value !== clean) clanTagInput.value = clean;
});

clanSearchInput?.addEventListener("input", renderDirectory);

createClanFormEl?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!clanUser || clanActionPending) return;
    const name = (clanNameInput?.value || "").trim();
    const tag = sanitizeClanTag(clanTagInput?.value || "");
    if (name.length < 3) {
        showClanMessage("Le nom du clan doit contenir au moins 3 caractères.", true);
        return;
    }
    sendClanAction("/api/clans/create", { name, tag });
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
        clanUser = data.currentUser || null;
        clanLoadState = "ready";
    } catch (_error) {
        clanLoadState = "unavailable";
        clanLoadError = "Impossible de joindre le serveur pour le moment.";
    }
}

renderClansPage();
chargerClans().finally(renderClansPage);
