const moderationAccessMessage = document.querySelector("#moderation-access-message");
const moderationConsole = document.querySelector("#moderation-console");
const moderationSearchForm = document.querySelector("#moderation-search-form");
const moderationSearchInput = document.querySelector("#moderation-search-input");
const moderationSearchResults = document.querySelector("#moderation-search-results");
const moderationFeedback = document.querySelector("#moderation-feedback");
const moderationTarget = document.querySelector("#moderation-target");
const moderationTargetIdentity = document.querySelector("#moderation-target-identity");
const moderationTargetStatus = document.querySelector("#moderation-target-status");
const moderationReason = document.querySelector("#moderation-reason");
const moderationBanButton = document.querySelector("#moderation-ban");
const moderationClearButton = document.querySelector("#moderation-clear-pixels");
const moderationUnbanButton = document.querySelector("#moderation-unban");
const moderationPixelsNote = document.querySelector("#moderation-pixels-note");
const moderationPixelsList = document.querySelector("#moderation-pixels-list");
const moderationLoadMorePixels = document.querySelector("#moderation-load-more-pixels");
const moderationActionsList = document.querySelector("#moderation-actions-list");

let joueurSelectionne = null;
let actionEnCours = false;
let chargementPixelsSuivants = false;

async function appelerApi(url, options = {}) {
    const entetes = { ...(options.headers || {}) };
    if (options.body) entetes["Content-Type"] = "application/json";

    const reponse = await fetch(url, {
        ...options,
        headers: entetes,
        credentials: "same-origin",
        cache: "no-store",
    });
    const resultat = await reponse.json().catch(() => null);

    if (!reponse.ok) {
        throw new Error(resultat?.message || "La demande n'a pas abouti.");
    }
    return resultat;
}

function afficherMessage(element, texte, erreur = false) {
	// les pseudos et les motifs restent du texte, jamais du html.
    if (!element) return;
    element.textContent = texte;
    element.classList.toggle("form-message-error", erreur);
    element.hidden = !texte;
}

function formaterDate(date) {
    if (!date) return "Date inconnue";
    const valeur = new Date(date);
    if (Number.isNaN(valeur.getTime())) return "Date inconnue";
    return new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "short",
        timeStyle: "short",
    }).format(valeur);
}

function afficherResultats(utilisateurs) {
    moderationSearchResults.textContent = "";
    if (!utilisateurs.length) {
        const vide = document.createElement("li");
        vide.className = "moderation-empty-state";
        vide.textContent = "Aucun joueur trouvé avec ce début de pseudo.";
        moderationSearchResults.append(vide);
        return;
    }

    utilisateurs.forEach((utilisateur) => {
        const item = document.createElement("li");
        item.className = "moderation-user-result";

        const details = document.createElement("span");
        details.className = "moderation-user-result-details";
        const pseudo = document.createElement("strong");
        pseudo.textContent = utilisateur.username;
        const statut = document.createElement("span");
        statut.textContent = `${utilisateur.clan || "Sans clan"} · ${utilisateur.currentPixels} pixel(s) actif(s)${utilisateur.isBanned ? " · banni" : ""}`;
        details.append(pseudo, statut);

        const choisir = document.createElement("button");
        choisir.type = "button";
        choisir.className = "back-link moderation-select-button";
        choisir.textContent = "Ouvrir";
        choisir.addEventListener("click", () => chargerDossier(utilisateur.id));
        item.append(details, choisir);
        moderationSearchResults.append(item);
    });
}

function afficherPixels(pixels, nombreTotal, ajouter = false) {
    if (!ajouter) moderationPixelsList.textContent = "";
    moderationPixelsNote.textContent = nombreTotal > pixels.length
        ? `Affichage de ${pixels.length} sur ${nombreTotal} pixels actifs.`
        : `${nombreTotal} pixel(s) encore présent(s).`;

    if (!pixels.length && !ajouter) {
        const vide = document.createElement("li");
        vide.className = "moderation-empty-state";
        vide.textContent = "Ce joueur n'a aucun pixel actif sur les fresques.";
        moderationPixelsList.append(vide);
    }

    pixels.forEach((pixel) => {
        const ligne = document.createElement("li");
        const position = document.createElement("strong");
        position.textContent = `${pixel.muralName} · ${pixel.x}, ${pixel.y}`;
        const couleur = document.createElement("span");
        couleur.textContent = `${pixel.color} · solidité ${pixel.strength}`;
        const date = document.createElement("time");
        date.dateTime = pixel.placedAt;
        date.textContent = formaterDate(pixel.placedAt);
        ligne.append(position, couleur, date);
        moderationPixelsList.append(ligne);
    });

    moderationLoadMorePixels.hidden = !joueurSelectionne?.hasMore;
    moderationLoadMorePixels.disabled = chargementPixelsSuivants || actionEnCours;
}

async function chargerDossier(idJoueur) {
    moderationFeedback.hidden = true;
    try {
        const dossier = await appelerApi(`/api/moderation/users/${encodeURIComponent(idJoueur)}`);
        joueurSelectionne = dossier;
        moderationTarget.hidden = false;
        moderationTargetIdentity.textContent = `${dossier.user.username} · ${dossier.user.clan || "Sans clan"} · ${dossier.currentPixels} pixel(s) actif(s)`;

        if (dossier.activeBan) {
            moderationTargetStatus.textContent = `Banni de la pose depuis le ${formaterDate(dossier.activeBan.createdAt)}. Motif : ${dossier.activeBan.reason}`;
            moderationBanButton.hidden = true;
            moderationUnbanButton.hidden = false;
            moderationUnbanButton.dataset.actionId = dossier.activeBan.id;
        } else {
            moderationTargetStatus.textContent = "Ce joueur peut poser des pixels.";
            moderationBanButton.hidden = false;
            moderationUnbanButton.hidden = true;
            delete moderationUnbanButton.dataset.actionId;
        }

        moderationBanButton.disabled = actionEnCours || Boolean(dossier.activeBan);
        moderationClearButton.disabled = actionEnCours || dossier.currentPixels === 0;
        afficherPixels(dossier.pixels, dossier.currentPixels);
    } catch (erreur) {
        afficherMessage(moderationFeedback, erreur.message, true);
    }
}

async function chargerPixelsSuivants() {
    if (!joueurSelectionne?.hasMore || !joueurSelectionne.nextCursor || chargementPixelsSuivants) return;

    const dossierCourant = joueurSelectionne;
    chargementPixelsSuivants = true;
    moderationLoadMorePixels.disabled = true;
    try {
        const url = `/api/moderation/users/${encodeURIComponent(dossierCourant.user.id)}?before=${encodeURIComponent(dossierCourant.nextCursor)}`;
        const page = await appelerApi(url);
        if (joueurSelectionne !== dossierCourant) return;
        joueurSelectionne.pixels.push(...page.pixels);
        joueurSelectionne.hasMore = page.hasMore;
        joueurSelectionne.nextCursor = page.nextCursor;
        afficherPixels(joueurSelectionne.pixels, joueurSelectionne.currentPixels, true);
    } catch (erreur) {
        afficherMessage(moderationFeedback, erreur.message, true);
    } finally {
        chargementPixelsSuivants = false;
        moderationLoadMorePixels.disabled = actionEnCours || !joueurSelectionne?.hasMore;
    }
}

async function chargerActions() {
    try {
        const resultat = await appelerApi("/api/moderation/actions");
        moderationActionsList.textContent = "";

        if (!resultat.actions.length) {
            const vide = document.createElement("li");
            vide.className = "moderation-empty-state";
            vide.textContent = "Aucune action enregistrée.";
            moderationActionsList.append(vide);
            return;
        }

        resultat.actions.forEach((action) => {
            const item = document.createElement("li");
            item.className = "moderation-action-item";
            const resume = document.createElement("div");
            resume.className = "moderation-action-summary";
            const titre = document.createElement("strong");
            titre.textContent = action.type === "pixel_ban"
                ? `Bannissement · ${action.targetUsername}`
                : `Retrait de pixels · ${action.targetUsername}`;
            const detail = document.createElement("p");
            detail.textContent = `${action.reason} · par ${action.moderatorUsername} · ${formaterDate(action.createdAt)}`;
            resume.append(titre, detail);

            if (action.reversedAt) {
                const etat = document.createElement("span");
                etat.className = "moderation-action-state";
                etat.textContent = `Annulée par ${action.reversedByUsername || "le staff"} · ${formaterDate(action.reversedAt)}`;
                resume.append(etat);
            } else if (action.type === "pixel_clear") {
                const compte = document.createElement("span");
                compte.className = "moderation-action-state";
                compte.textContent = `${action.pixelCount} pixel(s) sauvegardé(s)`;
                resume.append(compte);
            }

            item.append(resume);
            if (!action.reversedAt && (action.type === "pixel_clear" || action.isActiveBan)) {
                const annuler = document.createElement("button");
                annuler.type = "button";
                annuler.className = action.type === "pixel_ban" ? "back-link" : "place-button";
                annuler.textContent = action.type === "pixel_ban" ? "Lever le bannissement" : "Restaurer les pixels";
                annuler.disabled = actionEnCours;
                annuler.addEventListener("click", () => annulerAction(action));
                item.append(annuler);
            }
            moderationActionsList.append(item);
        });
    } catch (erreur) {
        afficherMessage(moderationFeedback, erreur.message, true);
    }
}

async function envoyerAction(url, options, confirmation) {
	// la confirmation évite de lancer un bannissement ou un retrait par erreur.
    if (actionEnCours || !window.confirm(confirmation)) return;
    actionEnCours = true;
    let message = "";
    let erreurAction = false;
    moderationBanButton.disabled = true;
    moderationClearButton.disabled = true;
    moderationUnbanButton.disabled = true;
    moderationLoadMorePixels.disabled = true;
    afficherMessage(moderationFeedback, "Action en cours…");

    try {
        const resultat = await appelerApi(url, options);
        message = resultat.message || "Action enregistrée.";
        moderationReason.value = "";
    } catch (erreur) {
        message = erreur.message;
        erreurAction = true;
    } finally {
        actionEnCours = false;
        if (joueurSelectionne) await chargerDossier(joueurSelectionne.user.id);
        await chargerActions();
        afficherMessage(moderationFeedback, message, erreurAction);
    }
}

async function annulerAction(action) {
    const confirmation = action.type === "pixel_ban"
        ? `Lever le bannissement de ${action.targetUsername} ?`
        : `Restaurer les pixels de ${action.targetUsername} qui n'ont pas été remplacés depuis leur retrait ?`;
    await envoyerAction(
        `/api/moderation/actions/${encodeURIComponent(action.id)}/reverse`,
        { method: "POST" },
        confirmation,
    );
}

moderationSearchForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const recherche = moderationSearchInput.value.trim();
    if (recherche.length < 2) {
        afficherMessage(moderationFeedback, "Saisis au moins deux caractères du pseudo.", true);
        return;
    }

    afficherMessage(moderationFeedback, "Recherche en cours…");
    try {
        const resultat = await appelerApi(`/api/moderation/users?q=${encodeURIComponent(recherche)}`);
        afficherResultats(resultat.users);
        afficherMessage(moderationFeedback, `${resultat.users.length} résultat(s).`);
    } catch (erreur) {
        afficherMessage(moderationFeedback, erreur.message, true);
    }
});

moderationBanButton.addEventListener("click", async () => {
    if (!joueurSelectionne) return;
    const raison = moderationReason.value.trim();
    if (raison.length < 3 || raison.length > 300) {
        afficherMessage(moderationFeedback, "Indique un motif de 3 à 300 caractères.", true);
        return;
    }
    await envoyerAction(
        `/api/moderation/users/${encodeURIComponent(joueurSelectionne.user.id)}/ban`,
        { method: "POST", body: JSON.stringify({ reason: raison }) },
        `Bannir ${joueurSelectionne.user.username} de la pose de pixels ?`,
    );
});

moderationClearButton.addEventListener("click", async () => {
    if (!joueurSelectionne) return;
    const raison = moderationReason.value.trim();
    if (raison.length < 3 || raison.length > 300) {
        afficherMessage(moderationFeedback, "Indique un motif de 3 à 300 caractères.", true);
        return;
    }
    await envoyerAction(
        `/api/moderation/users/${encodeURIComponent(joueurSelectionne.user.id)}/clear-pixels`,
        { method: "POST", body: JSON.stringify({ reason: raison }) },
        `Retirer les ${joueurSelectionne.currentPixels} pixels actifs de ${joueurSelectionne.user.username} ? Tu pourras annuler depuis le journal.`,
    );
});

moderationUnbanButton.addEventListener("click", async () => {
    const idAction = moderationUnbanButton.dataset.actionId;
    if (!idAction || !joueurSelectionne) return;
    await annulerAction({
        id: idAction,
        type: "pixel_ban",
        targetUsername: joueurSelectionne.user.username,
    });
});

moderationLoadMorePixels.addEventListener("click", chargerPixelsSuivants);

async function ouvrirConsoleModeration() {
    try {
        await appelerApi("/api/moderation/me");
        moderationAccessMessage.hidden = true;
        moderationConsole.hidden = false;
        await chargerActions();
    } catch (erreur) {
        moderationAccessMessage.textContent = erreur.message;
        moderationAccessMessage.classList.add("form-message-error");
    }
}

ouvrirConsoleModeration();
