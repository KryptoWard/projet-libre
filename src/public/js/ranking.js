const rankingStatus = document.querySelector("#ranking-status");
const rankingWrapper = document.querySelector(".ranking-table-wrapper");
const rankingBody = document.querySelector("#ranking-body");

const PODIUM_BADGES = {
    1: {
        className: "is-gold",
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" shape-rendering="crispEdges"><path fill="#151c24" d="M1 3h2v2h1V4h2V2h2v2h2v1h1V3h2v9H1z"/><path fill="#fff3a1" d="M2 5h1v2h2V5h1V3h2v2h1v2h2V5h1v5H2z"/><path fill="#f5d328" d="M2 8h10v2H2z"/><path fill="#ff6b4a" d="M6 6h2v2H6z"/></svg>'
    },
    2: {
        className: "is-silver",
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" shape-rendering="crispEdges"><path fill="#151c24" d="M3 1h8v3h1v6h-2v2H8v1H6v-1H4v-2H2V4h1z"/><path fill="#ffffff" d="M4 2h6v2h1v5H9v2H5V9H3V4h1z"/><path fill="#a9b7c6" d="M4 7h6v2H9v2H5V9H4z"/><path fill="#151c24" d="M6 5h2v2H6z"/></svg>'
    },
    3: {
        className: "is-bronze",
        svg: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 14 14" shape-rendering="crispEdges"><path fill="#151c24" d="M2 2h10v6h-1v2H9v2H5v-2H3V8H2z"/><path fill="#f5c191" d="M3 3h8v4h-1v2H8v2H6V9H4V7H3z"/><path fill="#b8652e" d="M3 6h8v1h-1v2H8v2H6V9H4V7H3z"/><path fill="#151c24" d="M6 5h2v2H6z"/></svg>'
    }
};

function creerBadgeRang(rank) {
    const badge = document.createElement("span");
    const podium = PODIUM_BADGES[rank];
    badge.className = podium ? `rank-badge ${podium.className}` : "rank-badge is-standard";

    if (podium) {
        const icon = document.createElement("span");
        icon.className = "rank-badge-icon";
        icon.setAttribute("aria-hidden", "true");
        icon.innerHTML = podium.svg;
        badge.append(icon);
    }

    const label = document.createElement("span");
    label.textContent = `#${rank}`;
    badge.append(label);
    return badge;
}

async function chargerClassement() {
    if (!rankingBody || !rankingStatus) return;

    try {
        const currentUser = await (window.fdAuthReady || Promise.resolve(null));
        const response = await fetch("/api/progression/ranking", { credentials: "same-origin" });
        const data = await response.json();

        if (!response.ok) {
            rankingStatus.textContent = data.message || "Erreur lors du chargement du classement.";
            return;
        }

        rankingStatus.hidden = true;
        rankingWrapper.hidden = false;
        rankingBody.innerHTML = "";

        data.ranking.forEach((entry, index) => {
            const rank = index + 1;
            const tr = document.createElement("tr");

            if (rank === 1) tr.classList.add("rank-gold");
            else if (rank === 2) tr.classList.add("rank-silver");
            else if (rank === 3) tr.classList.add("rank-bronze");

            if (currentUser && currentUser.username === entry.username) {
                tr.classList.add("is-current-user");
            }

            // Colonne Rang
            const tdRank = document.createElement("td");
            tdRank.className = "rank-col";
            tdRank.append(creerBadgeRang(rank));

            // Colonne Joueur ([TAG] + pseudo avec couleurs personnalisées)
            const tdPlayer = document.createElement("td");
            const tagSpan = document.createElement("strong");
            tagSpan.className = "player-tag";
            tagSpan.textContent = `[${(entry.tag || "JOUE").toUpperCase()}] `;
            if (typeof TAG_COLORS !== "undefined" && typeof getCatalogThemeHex === "function") {
                const tagHex = getCatalogThemeHex(TAG_COLORS, entry.tagColor);
                if (tagHex) tagSpan.style.color = tagHex;
            }

            const nameSpan = document.createElement("span");
            nameSpan.textContent = entry.username;
            if (typeof NAME_COLORS !== "undefined" && typeof getCatalogThemeHex === "function") {
                const nameHex = getCatalogThemeHex(NAME_COLORS, entry.nameColor);
                if (nameHex) nameSpan.style.color = nameHex;
            }

            tdPlayer.append(tagSpan, nameSpan);

            // Colonne Clan
            const tdClan = document.createElement("td");
            tdClan.textContent = entry.clan || "Aucun";

            // Colonne Grade
            const tdGrade = document.createElement("td");
            tdGrade.textContent = (typeof GRADE_LABELS !== "undefined" && GRADE_LABELS[entry.grade]) || "Membre";

            // Colonne Pixels posés
            const tdPixels = document.createElement("td");
            tdPixels.className = "pixels-col";
            tdPixels.textContent = `${entry.pixels} px`;

            tr.append(tdRank, tdPlayer, tdClan, tdGrade, tdPixels);
            rankingBody.append(tr);
        });
    } catch (_error) {
        rankingStatus.textContent = "Impossible de joindre le serveur pour afficher le classement";
    }
}

chargerClassement();
