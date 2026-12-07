(() => {
    const coffres = Array.from(document.querySelectorAll("coffre-pirate[data-coffre-id]"));
    if (coffres.length === 0) return;

    const requetesEnCours = new Set();
    let messageTimer = 0;

    function afficherMessage(texte, estErreur = false, lienConnexion = false) {
        let message = document.querySelector("#coffre-pirate-message");
        if (!message) {
            message = document.createElement("p");
            message.id = "coffre-pirate-message";
            message.setAttribute("role", "status");
            message.setAttribute("aria-live", "polite");
            document.body.append(message);
        }

        message.replaceChildren(document.createTextNode(texte));
        message.classList.toggle("is-error", estErreur);
        if (lienConnexion) {
            const lien = document.createElement("a");
            lien.href = "connection.html";
            lien.textContent = " Se connecter";
            message.append(lien);
        }

        window.clearTimeout(messageTimer);
        messageTimer = window.setTimeout(() => message.remove(), 7000);
    }

    function verrouillerCoffre(coffre) {
        coffre.dataset.tresorTrouve = "true";
        const bouton = coffre.shadowRoot?.querySelector("button");
        if (!bouton) return;
        bouton.setAttribute("aria-pressed", "true");
        bouton.setAttribute("aria-label", "Coffre déjà trouvé");
        bouton.disabled = true;
    }

    function actualiserSolde(pieces) {
        const solde = String(Number(pieces));
        document.querySelectorAll("#store-coins, #stat-coins, .currency-box .amount").forEach((element) => {
            element.textContent = solde;
        });

        ["#clans-balance", "#trophies-balance"].forEach((selecteur) => {
            const element = document.querySelector(selecteur);
            if (!element || !element.textContent.includes("Pièces")) return;
            const texte = Array.from(element.childNodes).find((noeud) => noeud.nodeType === Node.TEXT_NODE);
            if (texte) texte.textContent = `Pièces : ${solde} `;
        });

        window.dispatchEvent(new CustomEvent("fd:coins-updated", { detail: { coins: Number(solde) } }));
    }

    function masquerCoffres() {
        coffres.forEach((coffre) => { coffre.hidden = true; });
    }

    function appliquerPeriode(data) {
        const maintenantServeur = Number(data.serverNow || Date.now());
        const debut = data.opensAt ? Date.parse(data.opensAt) : null;
        const fin = data.closesAt ? Date.parse(data.closesAt) : null;

        if (data.isOpen) {
            coffres.forEach((coffre) => { coffre.hidden = false; });
        } else {
            masquerCoffres();
            if (data.isScheduled && Number.isFinite(debut)) {
                const attente = Math.max(0, debut - maintenantServeur) + 1000;
                window.setTimeout(chargerEtat, Math.min(attente, 2147483647));
            }
        }

        if (Number.isFinite(fin)) {
            const attenteFermeture = fin - maintenantServeur;
            if (attenteFermeture <= 0) masquerCoffres();
            else window.setTimeout(masquerCoffres, Math.min(attenteFermeture, 2147483647));
        }

        if (Array.isArray(data.claimedIds)) {
            const coffresTrouves = new Set(data.claimedIds);
            coffres.forEach((coffre) => {
                if (coffresTrouves.has(coffre.dataset.coffreId)) verrouillerCoffre(coffre);
            });
        }
    }

    async function chargerEtat() {
        try {
            const reponse = await fetch("/api/progression/treasures", {
                credentials: "same-origin",
                cache: "no-store"
            });
            const data = await reponse.json().catch(() => null);
            if (reponse.ok && data) appliquerPeriode(data);
        } catch (_erreur) {
            // le serveur refusera quand même une récompense si la période est terminée.
        }
    }

    document.addEventListener("coffre-ouvert", async (evenement) => {
        const coffre = evenement.target.closest?.("coffre-pirate");
        const coffreId = coffre?.dataset.coffreId;
        if (!coffreId || coffre.dataset.tresorTrouve === "true" || requetesEnCours.has(coffreId)) return;

        requetesEnCours.add(coffreId);
        try {
            const reponse = await fetch("/api/progression/treasures/claim", {
                method: "POST",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ chestId: coffreId })
            });
            const resultat = await reponse.json().catch(() => null);

            if (reponse.status === 401) {
                afficherMessage("Connecte-toi pour récupérer les pièces de ce coffre.", true, true);
            } else if (reponse.status === 409 && resultat?.alreadyClaimed) {
                verrouillerCoffre(coffre);
                actualiserSolde(resultat.coins);
                afficherMessage("Tu as déjà trouvé ce coffre.", true);
            } else if (reponse.status === 410) {
                masquerCoffres();
                afficherMessage("La chasse aux coffres est terminée.", true);
            } else if (reponse.ok && resultat) {
                verrouillerCoffre(coffre);
                actualiserSolde(resultat.coins);
                afficherMessage(`Tu as trouvé ${resultat.rewardCoins} pièces d’or !`);
            } else {
                afficherMessage(resultat?.message || "La récompense n'a pas pu être enregistrée. Réessaie.", true);
            }
        } catch (_erreur) {
            afficherMessage("Le serveur ne répond pas. Réouvre le coffre pour réessayer.", true);
        } finally {
            requetesEnCours.delete(coffreId);
        }
    });

    chargerEtat();
})();
