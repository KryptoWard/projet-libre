const storeGrid = document.querySelector("#store-grid");
const storeBalanceEl = document.querySelector("#store-balance");
const storeMessage = document.querySelector("#store-message");

// solde temporaire en localStorage (à relier à la BDD plus tard)
let coins = Number(localStorage.getItem("fd_coins") ?? 1000);
let unlocked = JSON.parse(localStorage.getItem("fd_unlocked_packs") || "[]");
let utilisateurConnecte = null;

function renderBalance() {
    if (!storeBalanceEl) return;

    if (!utilisateurConnecte) {
        storeBalanceEl.innerHTML = '<a href="connection.html" class="store-login-link">Connectez-vous pour voir vos pièces</a>';
        return;
    }

    storeBalanceEl.innerHTML = `Tes pièces : <strong id="store-coins">${coins}</strong> 🪙`;
}

function renderStore() {
    if (!storeGrid) return;
    renderBalance();
    storeGrid.innerHTML = "";

    STORE_PACKS.forEach((pack) => {
        const isOwned = Boolean(utilisateurConnecte) && unlocked.includes(pack.id);

        const card = document.createElement("article");
        card.className = "page-content store-card";

        // Aperçu des pastilles de couleur du pack
        const swatches = document.createElement("div");
        swatches.className = "pack-swatches";
        pack.colors.forEach((c) => {
            const dot = document.createElement("span");
            dot.className = "swatch-dot";
            if (c.startsWith("special:") && SPECIAL_STYLES[c]) {
                dot.style.background = SPECIAL_STYLES[c].css;
            } else {
                dot.style.backgroundColor = c;
            }
            swatches.append(dot);
        });

        const title = document.createElement("h2");
        title.textContent = pack.name;

        const desc = document.createElement("p");
        desc.className = "settings-desc";
        desc.textContent = pack.description;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "auth-submit";

        if (!utilisateurConnecte) {
            btn.textContent = `Connexion requise (${pack.price} pièces)`;
            btn.disabled = true;
        } else if (isOwned) {
            btn.textContent = "Débloqué ✓";
            btn.disabled = true;
        } else {
            btn.textContent = `Acheter (${pack.price} pièces)`;
            btn.addEventListener("click", () => {
                if (coins < pack.price) {
                    storeMessage.textContent = "Tu n'as pas assez de pièces pour ce pack.";
                    storeMessage.classList.add("form-message-error");
                    storeMessage.hidden = false;
                    return;
                }

                coins -= pack.price;
                unlocked.push(pack.id);
                localStorage.setItem("fd_coins", String(coins));
                localStorage.setItem("fd_unlocked_packs", JSON.stringify(unlocked));

                storeMessage.textContent = `Pack « ${pack.name} » débloqué ! Va sur la fresque pour l'utiliser.`;
                storeMessage.classList.remove("form-message-error");
                storeMessage.hidden = false;
                renderStore();
            });
        }

        card.append(swatches, title, desc, btn);
        storeGrid.append(card);
    });
}

renderStore();

const authPromise = window.fdAuthReady || fetch("/api/auth/me", { credentials: "same-origin" })
    .then((reponse) => reponse.ok ? reponse.json() : null)
    .then((resultat) => resultat?.user || null)
    .catch(() => null);

authPromise.then((user) => {
    utilisateurConnecte = user;
    renderStore();
});