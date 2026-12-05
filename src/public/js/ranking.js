const rankingStatus = document.querySelector("#ranking-status");
const rankingWrapper = document.querySelector(".ranking-table-wrapper");
const rankingBody = document.querySelector("#ranking-body");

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
            tdRank.textContent = rank === 1 ? "🥇 #1" : rank === 2 ? "🥈 #2" : rank === 3 ? "🥉 #3" : `#${rank}`;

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
            tdClan.textContent = entry.clan || "—";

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
