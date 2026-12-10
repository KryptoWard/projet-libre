const moderationAccessMessage = document.querySelector("#moderation-access-message");
const moderationConsole = document.querySelector("#moderation-console");
const moderationTabs = document.querySelector("#moderation-tabs");
const moderationTabButtons = [...document.querySelectorAll("[data-mod-tab]")];
const moderationSections = [...document.querySelectorAll("[data-mod-section]")];
const moderationThreadsTabBadge = document.querySelector("#moderation-threads-tab-badge");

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
const moderationRollbackSince = document.querySelector("#moderation-rollback-since");
const moderationRollbackUntil = document.querySelector("#moderation-rollback-until");
const moderationRollbackPreviewButton = document.querySelector("#moderation-rollback-preview");
const moderationRollbackApplyButton = document.querySelector("#moderation-rollback-apply");
const moderationRollbackStatus = document.querySelector("#moderation-rollback-status");
const moderationPixelsNote = document.querySelector("#moderation-pixels-note");
const moderationPixelsList = document.querySelector("#moderation-pixels-list");
const moderationLoadMorePixels = document.querySelector("#moderation-load-more-pixels");
const moderationActionsList = document.querySelector("#moderation-actions-list");

const threadsCountEl = document.querySelector("#moderation-threads-count");
const threadFilterButtons = [...document.querySelectorAll("[data-thread-filter]")];
const threadsFeedback = document.querySelector("#moderation-threads-feedback");
const threadsList = document.querySelector("#moderation-threads-list");
const threadDetail = document.querySelector("#moderation-thread-detail");
const threadTitle = document.querySelector("#moderation-thread-title");
const threadMeta = document.querySelector("#moderation-thread-meta");
const threadOpenPlayerBtn = document.querySelector("#moderation-thread-open-player");
const threadToggleStatusBtn = document.querySelector("#moderation-thread-toggle-status");
const threadMessages = document.querySelector("#moderation-thread-messages");
const replyForm = document.querySelector("#moderation-reply-form");
const replyInput = document.querySelector("#moderation-reply-input");
const replyStatus = document.querySelector("#moderation-reply-status");
const replySubmitBtn = document.querySelector("#moderation-reply-submit");

const staffChatMessages = document.querySelector("#staff-chat-messages");
const staffChatForm = document.querySelector("#staff-chat-form");
const staffChatInput = document.querySelector("#staff-chat-input");
const staffChatFeedback = document.querySelector("#staff-chat-feedback");
const staffChatSubmitBtn = document.querySelector("#staff-chat-submit");

const announcementForm = document.querySelector("#announcement-form");
const announcementTitle = document.querySelector("#announcement-title");
const announcementCategory = document.querySelector("#announcement-category");
const announcementBody = document.querySelector("#announcement-body");
const announcementLinkUrl = document.querySelector("#announcement-link-url");
const announcementLinkLabelField = document.querySelector("#announcement-link-label-field");
const announcementLinkLabel = document.querySelector("#announcement-link-label");
const announcementFeatured = document.querySelector("#announcement-featured");
const announcementFeedback = document.querySelector("#announcement-feedback");
const announcementSubmitBtn = document.querySelector("#announcement-submit");
const announcementListFeedback = document.querySelector("#announcement-list-feedback");
const announcementsList = document.querySelector("#moderation-announcements-list");

const SUPPORT_TOPIC_LABELS = {
    question: "Question",
    report: "Signalement",
    bug: "Bug",
    account: "Compte",
};

const ANNOUNCEMENT_CATEGORY_LABELS = {
    update: "Mises à jour",
    event: "Évènements",
    community: "Communauté",
};

let joueurSelectionne = null;
let actionEnCours = false;
let chargementPixelsSuivants = false;
let filtreThreads = "open";
let activeThread = null;
let activeThreadId = "";
let moderationSocket = null;
let sendingSupportReply = false;
let sendingStaffMessage = false;
let publishingAnnouncement = false;
let apercuRetourArriere = null;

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

function dateLocalePourChamp(date) {
    const decalage = date.getTimezoneOffset();
    return new Date(date.getTime() - decalage * 60000).toISOString().slice(0, 16);
}

function lirePeriodeRetourArriere() {
    if (!moderationRollbackSince.value || !moderationRollbackUntil.value) return null;
    const debut = new Date(moderationRollbackSince.value);
    const fin = new Date(moderationRollbackUntil.value);
    if (!Number.isFinite(debut.getTime()) || !Number.isFinite(fin.getTime()) || debut >= fin) return null;
    if (fin.getTime() - debut.getTime() > 7 * 24 * 60 * 60 * 1000 || fin.getTime() > Date.now() + 5 * 60 * 1000) return null;
    return { since: debut.toISOString(), until: fin.toISOString() };
}

function switchModerationTab(tabName) {
    moderationTabButtons.forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.modTab === tabName);
    });
    moderationSections.forEach((section) => {
        section.hidden = section.dataset.modSection !== tabName;
    });
}

moderationTabs?.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-mod-tab]");
    if (!btn) return;
    switchModerationTab(btn.dataset.modTab || "chats");
});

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
        const nouveauJoueur = String(joueurSelectionne?.user?.id || "") !== String(idJoueur);
        const dossier = await appelerApi(`/api/moderation/users/${encodeURIComponent(idJoueur)}`);
        joueurSelectionne = dossier;
        if (nouveauJoueur || !moderationRollbackSince.value || !moderationRollbackUntil.value) {
            const maintenant = new Date();
            moderationRollbackSince.value = dateLocalePourChamp(new Date(maintenant.getTime() - 60 * 60 * 1000));
            moderationRollbackUntil.value = dateLocalePourChamp(maintenant);
        }
        apercuRetourArriere = null;
        moderationRollbackApplyButton.disabled = true;
        afficherMessage(moderationRollbackStatus, "", false);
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
        moderationRollbackPreviewButton.disabled = actionEnCours;
        afficherPixels(dossier.pixels, dossier.currentPixels);
    } catch (erreur) {
        afficherMessage(moderationFeedback, erreur.message, true);
    }
}

moderationRollbackSince.addEventListener("input", () => {
    apercuRetourArriere = null;
    moderationRollbackApplyButton.disabled = true;
    afficherMessage(moderationRollbackStatus, "La période a changé. Prévisualise-la de nouveau.");
});
moderationRollbackUntil.addEventListener("input", () => {
    apercuRetourArriere = null;
    moderationRollbackApplyButton.disabled = true;
    afficherMessage(moderationRollbackStatus, "La période a changé. Prévisualise-la de nouveau.");
});

moderationRollbackPreviewButton.addEventListener("click", async () => {
    if (!joueurSelectionne || actionEnCours) return;
    const periode = lirePeriodeRetourArriere();
    if (!periode) {
        afficherMessage(moderationRollbackStatus, "Choisis une période valide de sept jours maximum.", true);
        return;
    }

    moderationRollbackPreviewButton.disabled = true;
    moderationRollbackApplyButton.disabled = true;
    afficherMessage(moderationRollbackStatus, "Calcul des cases concernées…");
    try {
        const params = new URLSearchParams(periode);
        const apercu = await appelerApi(
            `/api/moderation/users/${encodeURIComponent(joueurSelectionne.user.id)}/rollback-preview?${params}`,
        );
        apercuRetourArriere = {
            userId: String(joueurSelectionne.user.id),
            since: periode.since,
            until: periode.until,
            affectedPixels: apercu.affectedPixels,
        };
        if (apercu.limitExceeded) {
            afficherMessage(moderationRollbackStatus, "Plus de 5 000 cases sont concernées. Réduis la période.", true);
            return;
        }
        const details = apercu.murals.map((mural) => `${mural.name} : ${mural.count}`).join(" · ");
        afficherMessage(
            moderationRollbackStatus,
            apercu.affectedPixels
                ? `${apercu.affectedPixels} case(s) seront restaurées${details ? ` · ${details}` : ""}. Les modifications des autres joueurs sont protégées.`
                : "Aucune case récente de ce joueur ne peut être restaurée sur cette période.",
        );
        moderationRollbackApplyButton.disabled = apercu.affectedPixels === 0;
    } catch (erreur) {
        apercuRetourArriere = null;
        afficherMessage(moderationRollbackStatus, erreur.message, true);
    } finally {
        moderationRollbackPreviewButton.disabled = actionEnCours;
    }
});

moderationRollbackApplyButton.addEventListener("click", async () => {
    if (!joueurSelectionne || !apercuRetourArriere || actionEnCours) return;
    const periode = lirePeriodeRetourArriere();
    const raison = moderationReason.value.trim();
    if (!periode || String(joueurSelectionne.user.id) !== apercuRetourArriere.userId
        || periode.since !== apercuRetourArriere.since || periode.until !== apercuRetourArriere.until) {
        afficherMessage(moderationRollbackStatus, "La période a changé. Prévisualise-la de nouveau.", true);
        return;
    }
    if (raison.length < 3 || raison.length > 300) {
        afficherMessage(moderationFeedback, "Indique un motif de 3 à 300 caractères.", true);
        return;
    }
    await envoyerAction(
        `/api/moderation/users/${encodeURIComponent(joueurSelectionne.user.id)}/rollback-pixels`,
        { method: "POST", body: JSON.stringify({ ...periode, reason: raison }) },
        `Restaurer ${apercuRetourArriere.affectedPixels} case(s) à leur état avant la période choisie ? Les poses précédentes seront conservées.`,
    );
});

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
                : action.type === "pixel_rollback"
                    ? `Retour arrière · ${action.targetUsername}`
                    : `Retrait de pixels · ${action.targetUsername}`;
            const detail = document.createElement("p");
            detail.textContent = `${action.reason} · par ${action.moderatorUsername} · ${formaterDate(action.createdAt)}`;
            resume.append(titre, detail);

            if (action.reversedAt) {
                const etat = document.createElement("span");
                etat.className = "moderation-action-state";
                etat.textContent = `Annulée par ${action.reversedByUsername || "le staff"} · ${formaterDate(action.reversedAt)}`;
                resume.append(etat);
            } else if (action.type === "pixel_clear" || action.type === "pixel_rollback") {
                const compte = document.createElement("span");
                compte.className = "moderation-action-state";
                compte.textContent = action.type === "pixel_rollback"
                    ? `${action.pixelCount} pixel(s) restauré(s)`
                    : `${action.pixelCount} pixel(s) sauvegardé(s)`;
                resume.append(compte);
            }

            item.append(resume);
            if (!action.reversedAt && (action.type === "pixel_clear" || action.type === "pixel_rollback" || action.isActiveBan)) {
                const annuler = document.createElement("button");
                annuler.type = "button";
                annuler.className = action.type === "pixel_ban" ? "back-link" : "place-button";
                annuler.textContent = action.type === "pixel_ban"
                    ? "Lever le bannissement"
                    : action.type === "pixel_rollback" ? "Annuler le retour arrière" : "Restaurer les pixels";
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
    moderationRollbackPreviewButton.disabled = true;
    moderationRollbackApplyButton.disabled = true;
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
        : action.type === "pixel_rollback"
            ? `Annuler le retour arrière de ${action.targetUsername} sur les cases qui n'ont pas changé depuis ?`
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

function joinSupportSocketThread(threadId) {
    if (!moderationSocket || !moderationSocket.connected || !threadId) return;
    moderationSocket.emit("support:join", threadId);
}

function afficherMessagesThread(messages) {
    if (!threadMessages) return;
    threadMessages.textContent = "";

    if (!messages.length) {
        const vide = document.createElement("p");
        vide.className = "clan-chat-empty";
        vide.textContent = "Aucun message dans cette discussion.";
        threadMessages.append(vide);
        return;
    }

    messages.forEach((msg) => {
        const item = document.createElement("article");
        item.className = `support-msg${msg.isStaff ? " is-staff" : ""}`;

        const entete = document.createElement("div");
        entete.className = "support-msg-head";

        const auteurGroup = document.createElement("span");
        auteurGroup.className = "support-msg-author";
        const auteur = document.createElement("strong");
        auteur.textContent = msg.senderUsername;
        auteurGroup.append(auteur);
        if (msg.isStaff) {
            const staffPill = document.createElement("span");
            staffPill.className = "support-staff-pill";
            staffPill.textContent = "Staff";
            auteurGroup.append(staffPill);
        }

        const date = document.createElement("time");
        date.dateTime = msg.createdAt;
        date.textContent = formaterDate(msg.createdAt);

        entete.append(auteurGroup, date);

        const corps = document.createElement("p");
        corps.textContent = msg.message;

        item.append(entete, corps);
        threadMessages.append(item);
    });

    threadMessages.scrollTop = threadMessages.scrollHeight;
}

async function chargerDetailThread(threadId) {
    if (!threadId) {
        if (threadDetail) threadDetail.hidden = true;
        activeThread = null;
        return;
    }

    try {
        const data = await appelerApi(`/api/moderation/threads/${encodeURIComponent(threadId)}`);
        const thread = data.thread;
        activeThread = thread;
        activeThreadId = thread.id;

        if (threadDetail) threadDetail.hidden = false;
        if (threadTitle) {
            threadTitle.textContent = `#${thread.id} · ${thread.username} · ${SUPPORT_TOPIC_LABELS[thread.topic] || thread.topic}`;
        }
        if (threadMeta) {
            const parts = [`Ouverte le ${formaterDate(thread.createdAt)}`];
            if (thread.coords) parts.push(`Coordonnées : ${thread.coords}`);
            if (thread.status === "resolved" && thread.closedAt) {
                parts.push(`Clôturée par ${thread.closedByUsername || "le staff"} le ${formaterDate(thread.closedAt)}`);
            }
            threadMeta.textContent = parts.join(" · ");
        }
        if (threadToggleStatusBtn) {
            threadToggleStatusBtn.textContent = thread.status === "resolved" ? "Rouvrir" : "Clôturer";
            threadToggleStatusBtn.className = thread.status === "resolved" ? "back-link" : "place-button";
            threadToggleStatusBtn.disabled = false;
        }
        if (threadOpenPlayerBtn) {
            threadOpenPlayerBtn.hidden = !thread.userId;
        }

        afficherMessagesThread(data.messages || []);
        joinSupportSocketThread(thread.id);

        threadsList?.querySelectorAll(".support-thread-btn").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.dataset.threadId === activeThreadId);
        });
    } catch (erreur) {
        afficherMessage(threadsFeedback, erreur.message, true);
    }
}

function afficherListeThreads(threads) {
    if (!threadsList) return;
    threadsList.textContent = "";

    if (!threads.length) {
        const vide = document.createElement("li");
        vide.className = "moderation-empty-state";
        vide.textContent = filtreThreads === "open"
            ? "Aucune discussion en attente."
            : "Aucune discussion pour ce filtre.";
        threadsList.append(vide);
        if (threadDetail) threadDetail.hidden = true;
        activeThreadId = "";
        activeThread = null;
        return;
    }

    threads.forEach((thread) => {
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `support-thread-btn${thread.id === activeThreadId ? " is-selected" : ""}`;
        btn.dataset.threadId = thread.id;

        const top = document.createElement("div");
        top.className = "support-thread-top";

        const titre = document.createElement("strong");
        titre.textContent = `#${thread.id} · ${thread.username}`;

        const badge = document.createElement("span");
        if (thread.status === "resolved") {
            badge.className = "moderation-contact-badge is-resolved";
            badge.textContent = "Clôturée";
        } else if (thread.lastSenderRole === "user") {
            badge.className = "moderation-contact-badge is-open";
            badge.textContent = "Attente staff";
        } else {
            badge.className = "moderation-contact-badge is-staff-reply";
            badge.textContent = "Répondu";
        }

        top.append(titre, badge);

        const sujet = document.createElement("span");
        sujet.className = "support-thread-date";
        sujet.textContent = `${SUPPORT_TOPIC_LABELS[thread.topic] || thread.topic}${thread.coords ? ` · ${thread.coords}` : ""}`;

        const apercu = document.createElement("p");
        apercu.className = "support-thread-preview";
        apercu.textContent = thread.lastMessage || "";

        const meta = document.createElement("span");
        meta.className = "support-thread-date";
        meta.textContent = `${thread.messageCount} message(s) · ${formaterDate(thread.updatedAt)}`;

        btn.append(top, sujet, apercu, meta);
        btn.addEventListener("click", () => {
            afficherMessage(replyStatus, "");
            chargerDetailThread(thread.id);
        });

        li.append(btn);
        threadsList.append(li);
    });
}

async function chargerThreads({ selectThreadId = "" } = {}) {
    if (!threadsList) return;
    try {
        const data = await appelerApi(`/api/moderation/threads?status=${encodeURIComponent(filtreThreads)}`);
        const openCount = Number(data.openCount || 0);
        const waitingCount = Number(data.waitingCount || 0);

        if (threadsCountEl) {
            threadsCountEl.textContent = `${openCount} ouverte(s) · ${waitingCount} en attente`;
        }
        if (moderationThreadsTabBadge) {
            moderationThreadsTabBadge.hidden = openCount === 0;
            moderationThreadsTabBadge.textContent = String(openCount);
        }

        const threads = data.threads || [];
        if (selectThreadId && threads.some((t) => t.id === selectThreadId)) {
            activeThreadId = selectThreadId;
        } else if (!activeThreadId || !threads.some((t) => t.id === activeThreadId)) {
            activeThreadId = threads[0]?.id || "";
        }

        afficherListeThreads(threads);
        if (activeThreadId) {
            await chargerDetailThread(activeThreadId);
        }
    } catch (erreur) {
        afficherMessage(threadsFeedback, erreur.message, true);
    }
}

threadFilterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
        filtreThreads = btn.dataset.threadFilter || "open";
        threadFilterButtons.forEach((b) => b.classList.toggle("is-active", b === btn));
        afficherMessage(threadsFeedback, "");
        chargerThreads();
    });
});

threadOpenPlayerBtn?.addEventListener("click", () => {
    if (!activeThread?.userId) return;
    switchModerationTab("players");
    void chargerDossier(activeThread.userId);
});

threadToggleStatusBtn?.addEventListener("click", async () => {
    if (!activeThread) return;
    const cible = activeThread.status === "resolved" ? "open" : "resolved";
    threadToggleStatusBtn.disabled = true;
    try {
        const res = await appelerApi(`/api/moderation/threads/${encodeURIComponent(activeThread.id)}/status`, {
            method: "POST",
            body: JSON.stringify({ status: cible }),
        });
        afficherMessage(threadsFeedback, res.message || "Statut mis à jour.");
        await chargerThreads({ selectThreadId: activeThread.id });
    } catch (erreur) {
        afficherMessage(threadsFeedback, erreur.message, true);
        threadToggleStatusBtn.disabled = false;
    }
});

async function envoyerReponseSupport() {
    if (sendingSupportReply || !activeThreadId) return;
    const message = (replyInput?.value || "").trim();
    if (!message || message.length > 1200) {
        afficherMessage(replyStatus, "La réponse doit contenir entre 1 et 1200 caractères.", true);
        return;
    }

    sendingSupportReply = true;
    if (replySubmitBtn) replySubmitBtn.disabled = true;
    afficherMessage(replyStatus, "");

    try {
        await appelerApi(`/api/moderation/threads/${encodeURIComponent(activeThreadId)}/messages`, {
            method: "POST",
            body: JSON.stringify({ message }),
        });
        if (replyInput) replyInput.value = "";
        await chargerThreads({ selectThreadId: activeThreadId });
    } catch (erreur) {
        afficherMessage(replyStatus, erreur.message, true);
    } finally {
        sendingSupportReply = false;
        if (replySubmitBtn) replySubmitBtn.disabled = false;
        replyInput?.focus();
    }
}

replyForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    void envoyerReponseSupport();
});

replyInput?.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        void envoyerReponseSupport();
    }
});

async function chargerChatStaff() {
    if (!staffChatMessages) return;
    try {
        const data = await appelerApi("/api/moderation/staff-chat");
        const messages = data.messages || [];
        staffChatMessages.textContent = "";

        if (!messages.length) {
            const vide = document.createElement("p");
            vide.className = "clan-chat-empty";
            vide.textContent = "Aucun message dans le salon staff pour le moment.";
            staffChatMessages.append(vide);
            return;
        }

        messages.forEach((msg) => {
            const item = document.createElement("article");
            item.className = "support-msg is-staff";

            const head = document.createElement("div");
            head.className = "support-msg-head";

            const auteur = document.createElement("strong");
            auteur.textContent = msg.username;

            const time = document.createElement("time");
            time.dateTime = msg.createdAt;
            time.textContent = formaterDate(msg.createdAt);

            head.append(auteur, time);

            const body = document.createElement("p");
            body.textContent = msg.message;

            item.append(head, body);
            staffChatMessages.append(item);
        });

        staffChatMessages.scrollTop = staffChatMessages.scrollHeight;
    } catch (erreur) {
        afficherMessage(staffChatFeedback, erreur.message, true);
    }
}

async function envoyerMessageStaff() {
    if (sendingStaffMessage) return;
    const message = (staffChatInput?.value || "").trim();
    if (!message || message.length > 800) {
        afficherMessage(staffChatFeedback, "Le message doit contenir entre 1 et 800 caractères.", true);
        return;
    }

    sendingStaffMessage = true;
    if (staffChatSubmitBtn) staffChatSubmitBtn.disabled = true;
    afficherMessage(staffChatFeedback, "");

    try {
        await appelerApi("/api/moderation/staff-chat", {
            method: "POST",
            body: JSON.stringify({ message }),
        });
        if (staffChatInput) staffChatInput.value = "";
        await chargerChatStaff();
    } catch (erreur) {
        afficherMessage(staffChatFeedback, erreur.message, true);
    } finally {
        sendingStaffMessage = false;
        if (staffChatSubmitBtn) staffChatSubmitBtn.disabled = false;
        staffChatInput?.focus();
    }
}

staffChatForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    void envoyerMessageStaff();
});

staffChatInput?.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        void envoyerMessageStaff();
    }
});

function updateAnnouncementLinkLabelVisibility() {
    if (!announcementLinkUrl || !announcementLinkLabelField) return;
    announcementLinkLabelField.hidden = !announcementLinkUrl.value;
}

announcementLinkUrl?.addEventListener("change", updateAnnouncementLinkLabelVisibility);
updateAnnouncementLinkLabelVisibility();

async function chargerAnnoncesStaff() {
    if (!announcementsList) return;
    try {
        const data = await appelerApi("/api/moderation/announcements");
        const annonces = data.announcements || [];
        announcementsList.textContent = "";

        if (!annonces.length) {
            const vide = document.createElement("li");
            vide.className = "moderation-empty-state";
            vide.textContent = "Aucune annonce publiée depuis le panel pour le moment.";
            announcementsList.append(vide);
            return;
        }

        annonces.forEach((annonce) => {
            const item = document.createElement("li");
            item.className = "announcement-admin-item";

            const contenu = document.createElement("div");
            contenu.className = "announcement-admin-summary";

            const meta = document.createElement("div");
            meta.className = "support-thread-top";

            const catBadge = document.createElement("span");
            catBadge.className = "moderation-contact-badge";
            catBadge.textContent = ANNOUNCEMENT_CATEGORY_LABELS[annonce.category] || annonce.category;
            meta.append(catBadge);

            if (annonce.isFeatured) {
                const featBadge = document.createElement("span");
                featBadge.className = "moderation-contact-badge is-open";
                featBadge.textContent = "Mise en avant";
                meta.append(featBadge);
            }

            const date = document.createElement("time");
            date.dateTime = annonce.createdAt;
            date.textContent = `${formaterDate(annonce.createdAt)} · par ${annonce.authorUsername}`;
            meta.append(date);

            const titre = document.createElement("strong");
            titre.textContent = annonce.title;

            const corps = document.createElement("p");
            corps.className = "announcement-admin-body";
            corps.textContent = annonce.body;

            contenu.append(meta, titre, corps);
            if (annonce.linkUrl) {
                const lienInfo = document.createElement("span");
                lienInfo.className = "support-thread-date";
                lienInfo.textContent = `Lien : ${annonce.linkLabel || "Voir la page"} (${annonce.linkUrl})`;
                contenu.append(lienInfo);
            }

            const supprimer = document.createElement("button");
            supprimer.type = "button";
            supprimer.className = "logout-button";
            supprimer.textContent = "Supprimer";
            supprimer.addEventListener("click", async () => {
                if (!window.confirm(`Supprimer l’annonce « ${annonce.title} » ?`)) return;
                supprimer.disabled = true;
                try {
                    const res = await appelerApi(`/api/moderation/announcements/${encodeURIComponent(annonce.id)}`, {
                        method: "DELETE",
                    });
                    afficherMessage(announcementListFeedback, res.message || "Annonce supprimée.");
                    await chargerAnnoncesStaff();
                } catch (erreur) {
                    afficherMessage(announcementListFeedback, erreur.message, true);
                    supprimer.disabled = false;
                }
            });

            item.append(contenu, supprimer);
            announcementsList.append(item);
        });
    } catch (erreur) {
        afficherMessage(announcementListFeedback, erreur.message, true);
    }
}

announcementForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (publishingAnnouncement) return;

    const title = (announcementTitle?.value || "").trim();
    const category = (announcementCategory?.value || "update").trim();
    const body = (announcementBody?.value || "").trim();
    const linkUrl = (announcementLinkUrl?.value || "").trim();
    const linkLabel = linkUrl ? (announcementLinkLabel?.value || "").trim() : "";
    const isFeatured = Boolean(announcementFeatured?.checked);

    if (title.length < 3 || title.length > 120) {
        afficherMessage(announcementFeedback, "Le titre doit contenir entre 3 et 120 caractères.", true);
        return;
    }
    if (body.length < 10 || body.length > 1500) {
        afficherMessage(announcementFeedback, "Le contenu doit contenir entre 10 et 1500 caractères.", true);
        return;
    }

    publishingAnnouncement = true;
    if (announcementSubmitBtn) announcementSubmitBtn.disabled = true;
    afficherMessage(announcementFeedback, "Publication en cours…");

    try {
        const res = await appelerApi("/api/moderation/announcements", {
            method: "POST",
            body: JSON.stringify({ title, category, body, linkUrl, linkLabel, isFeatured }),
        });
        afficherMessage(announcementFeedback, res.message || "Annonce publiée.");
        if (announcementTitle) announcementTitle.value = "";
        if (announcementBody) announcementBody.value = "";
        if (announcementLinkUrl) announcementLinkUrl.value = "";
        if (announcementLinkLabel) announcementLinkLabel.value = "";
        if (announcementFeatured) announcementFeatured.checked = false;
        updateAnnouncementLinkLabelVisibility();
        await chargerAnnoncesStaff();
    } catch (erreur) {
        afficherMessage(announcementFeedback, erreur.message, true);
    } finally {
        publishingAnnouncement = false;
        if (announcementSubmitBtn) announcementSubmitBtn.disabled = false;
    }
});

function connecterSocketModeration() {
    if (typeof window.io !== "function" || moderationSocket) return;
    moderationSocket = window.io({ path: "/api/socket.io/" });

    moderationSocket.on("connect", () => {
        moderationSocket.emit("staff:join");
        if (activeThreadId) moderationSocket.emit("support:join", activeThreadId);
    });

    moderationSocket.on("support:updated", () => {
        void chargerThreads();
    });

    moderationSocket.on("support:message", (payload) => {
        if (payload?.threadId && String(payload.threadId) === String(activeThreadId)) {
            void chargerDetailThread(activeThreadId);
        }
        void chargerThreads();
    });

    moderationSocket.on("staff:chat:new", () => {
        void chargerChatStaff();
    });
}

async function ouvrirConsoleModeration() {
    try {
        await appelerApi("/api/moderation/me");
        moderationAccessMessage.hidden = true;
        moderationConsole.hidden = false;
        connecterSocketModeration();
        await Promise.all([
            chargerActions(),
            chargerThreads(),
            chargerChatStaff(),
            chargerAnnoncesStaff(),
        ]);
    } catch (erreur) {
        moderationAccessMessage.textContent = erreur.message;
        moderationAccessMessage.classList.add("form-message-error");
    }
}

ouvrirConsoleModeration();
