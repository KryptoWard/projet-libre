const storeGrid = document.querySelector("#store-grid");
const storeCoinsEl = document.querySelector("#store-coins");
const storeMessage = document.querySelector("#store-message");

// solde temporaire en localStorage (à relier à la BDD plus tard)
let coins = Number(localStorage.getItem("fd_coins") ?? 1000);
let unlocked = JSON.parse(localStorage.getItem("fd_unlocked_packs") || "[]");

function renderStore() {
    if (!storeGrid) return;
    storeCoinsEl.textContent = coins;
    storeGrid.innerHTML = "";

    STORE_PACKS.forEach((pack) => {
        const isOwned = unlocked.includes(pack.id);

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

        if (isOwned) {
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