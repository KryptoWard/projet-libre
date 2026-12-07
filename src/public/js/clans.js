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
const clanChatSectionEl = document.querySelector("#clan-chat-section");
const clanChatTitleEl = document.querySelector("#clan-chat-title");
const clanChatStatusEl = document.querySelector("#clan-chat-status");
const clanChatOlderBtn = document.querySelector("#clan-chat-older");
const clanChatMessagesEl = document.querySelector("#clan-chat-messages");
const clanChatFormEl = document.querySelector("#clan-chat-form");
const clanChatInputEl = document.querySelector("#clan-chat-input");
const clanChatSendBtn = document.querySelector("#clan-chat-send");

const CLAN_GRADE_LABELS = {
    staff: "Staff",
    clan_leader: "Chef de clan",
    clan_member: "Membre de clan",
    builder: "Bâtisseur",
    collector: "Collectionneur",
    member: "Membre"
};

if (typeof ACHIEVEMENT_TITLES !== "undefined") {
    ACHIEVEMENT_TITLES.forEach((title) => {
        CLAN_GRADE_LABELS[title.id] = title.label;
    });
}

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
let pendingJoinUseClanTag = false;
let pendingCreateData = null;
let clanSocket = null;
let clanChatActiveName = "";
let clanChatMessageIds = new Set();
let clanChatOldestId = "";
let clanChatNewestId = "";
let clanChatHasMore = false;
let clanChatHistoryReady = false;
let clanChatHistoryPending = false;
let clanChatOlderPending = false;
let clanChatSyncPending = false;
let clanChatSyncAgain = false;
let clanChatSendPending = false;
let clanChatGeneration = 0;

function showClanChatStatus(text, isError = false) {
    if (!clanChatStatusEl) return;
    clanChatStatusEl.textContent = text;
    clanChatStatusEl.classList.toggle("is-error", isError);
}

function compareMessageIds(firstId, secondId) {
    // les identifiants sql restent des chaînes pour garder toute leur précision.
    const first = String(firstId || "").replace(/^0+(?=\d)/, "");
    const second = String(secondId || "").replace(/^0+(?=\d)/, "");
    if (first.length !== second.length) return first.length - second.length;
    return first.localeCompare(second);
}

function createClanMessageElement(message) {
    const item = document.createElement("li");
    item.className = "clan-chat-message";
    item.dataset.messageId = String(message.id);

    const heading = document.createElement("p");
    heading.className = "clan-chat-message-heading";
    const username = document.createElement("strong");
    username.textContent = message.username || "Membre du clan";
    const time = document.createElement("time");
    time.dateTime = message.createdAt || "";
    const date = new Date(message.createdAt);
    time.textContent = Number.isNaN(date.getTime())
        ? ""
        : new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(date);
    heading.append(username, time);

    const isOwnMessage = Boolean(clanUser && message.username === clanUser.username);
    const canDelete = isOwnMessage || Boolean(clanUser?.isLeader);

    if (isOwnMessage || canDelete) {
        const actions = document.createElement("span");
        actions.className = "clan-message-actions";

        if (isOwnMessage) {
            const editBtn = document.createElement("button");
            editBtn.type = "button";
            editBtn.className = "clan-msg-action-btn";
            editBtn.textContent = "Modifier";
            editBtn.addEventListener("click", () => startEditingClanMessage(item, String(message.id)));
            actions.append(editBtn);
        }

        if (canDelete) {
            const deleteBtn = document.createElement("button");
            deleteBtn.type = "button";
            deleteBtn.className = "clan-msg-action-btn is-danger";
            deleteBtn.textContent = "Supprimer";
            deleteBtn.addEventListener("click", () => deleteClanMessage(String(message.id), deleteBtn));
            actions.append(deleteBtn);
        }

        heading.append(actions);
    }

    const content = document.createElement("p");
    content.className = "clan-chat-message-text";
    content.textContent = message.message || "";
    item.append(heading, content);
    return item;
}

function startEditingClanMessage(item, messageId) {
    if (item.querySelector(".clan-msg-edit-form")) return;
    const textEl = item.querySelector(".clan-chat-message-text");
    if (!textEl) return;

    const currentText = textEl.textContent;
    textEl.hidden = true;

    const form = document.createElement("form");
    form.className = "clan-msg-edit-form";

    const textarea = document.createElement("textarea");
    textarea.rows = 2;
    textarea.maxLength = 500;
    textarea.value = currentText;
    textarea.required = true;

    const btnRow = document.createElement("div");
    btnRow.className = "clan-msg-edit-buttons";

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "clan-msg-action-btn is-save";
    saveBtn.textContent = "Enregistrer";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "clan-msg-action-btn";
    cancelBtn.textContent = "Annuler";
    cancelBtn.addEventListener("click", () => {
        form.remove();
        textEl.hidden = false;
    });

    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const updatedText = textarea.value.trim();
        if (!updatedText || updatedText === currentText) {
            form.remove();
            textEl.hidden = false;
            return;
        }

        saveBtn.disabled = true;
        try {
            const response = await fetch(`/api/clans/messages/${encodeURIComponent(messageId)}`, {
                method: "PUT",
                credentials: "same-origin",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: updatedText })
            });
            const result = await response.json().catch(() => null);
            if (!response.ok) {
                showClanChatStatus(result?.message || "Impossible de modifier le message.", true);
                return;
            }
            textEl.textContent = result.message;
            form.remove();
            textEl.hidden = false;
        } catch (_error) {
            showClanChatStatus("Le serveur ne répond pas.", true);
        } finally {
            saveBtn.disabled = false;
        }
    });

    btnRow.append(saveBtn, cancelBtn);
    form.append(textarea, btnRow);
    item.append(form);
    textarea.focus();
}

async function deleteClanMessage(messageId, buttonEl) {
    if (buttonEl) buttonEl.disabled = true;
    try {
        const response = await fetch(`/api/clans/messages/${encodeURIComponent(messageId)}`, {
            method: "DELETE",
            credentials: "same-origin"
        });
        const result = await response.json().catch(() => null);
        if (!response.ok) {
            showClanChatStatus(result?.message || "Impossible de supprimer le message.", true);
            if (buttonEl) buttonEl.disabled = false;
            return;
        }
        removeClanMessageFromDom(messageId);
    } catch (_error) {
        showClanChatStatus("Le serveur ne répond pas.", true);
        if (buttonEl) buttonEl.disabled = false;
    }
}

function removeClanMessageFromDom(messageId) {
    const id = String(messageId);
    clanChatMessageIds.delete(id);
    const el = clanChatMessagesEl?.querySelector(`[data-message-id="${CSS.escape(id)}"]`);
    el?.remove();
}

function addClanMessages(messages, position = "append") {
    // une réponse de l'api et une notification peuvent viser le même message.
    if (!clanChatMessagesEl || !Array.isArray(messages)) return 0;
    const fragment = document.createDocumentFragment();
    let added = 0;

    messages.forEach((message) => {
        const id = String(message.id || "");
        if (!id || clanChatMessageIds.has(id)) return;
        clanChatMessageIds.add(id);
        fragment.append(createClanMessageElement(message));
        if (!clanChatOldestId || compareMessageIds(id, clanChatOldestId) < 0) clanChatOldestId = id;
        if (!clanChatNewestId || compareMessageIds(id, clanChatNewestId) > 0) clanChatNewestId = id;
        added += 1;
    });

    if (added > 0) clanChatMessagesEl.querySelector(".clan-chat-empty")?.remove();
    if (position === "prepend") clanChatMessagesEl.prepend(fragment);
    else clanChatMessagesEl.append(fragment);
    return added;
}

function updateClanChatOlderButton() {
    if (!clanChatOlderBtn) return;
    clanChatOlderBtn.hidden = !clanChatHasMore;
    clanChatOlderBtn.disabled = clanChatOlderPending;
    clanChatOlderBtn.textContent = clanChatOlderPending ? "Chargement..." : "Charger les anciens messages";
}

async function requestClanMessages(query = "") {
    const response = await fetch(`/api/clans/messages${query}`, {
        credentials: "same-origin",
        cache: "no-store"
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result) {
        throw new Error(result?.message || "Impossible de charger les messages du clan.");
    }
    return result;
}

async function loadClanChatHistory() {
    // la page commence par les messages récents et garde un repère pour demander la suite.
    if (!clanChatActiveName || clanChatHistoryReady || clanChatHistoryPending) return;
    const generation = clanChatGeneration;
    clanChatHistoryPending = true;
    try {
        const result = await requestClanMessages();
        if (generation !== clanChatGeneration) return;
        clanChatMessagesEl?.replaceChildren();
        clanChatMessageIds = new Set();
        clanChatOldestId = "";
        clanChatNewestId = "";
        addClanMessages(result.messages || []);
        if (!(result.messages || []).length && clanChatMessagesEl) {
            const emptyMessage = document.createElement("li");
            emptyMessage.className = "clan-chat-empty";
            emptyMessage.textContent = "Aucun message pour le moment.";
            clanChatMessagesEl.append(emptyMessage);
        }
        clanChatHasMore = Boolean(result.hasMore);
        clanChatHistoryReady = true;
        updateClanChatOlderButton();
        if (clanChatMessagesEl) clanChatMessagesEl.scrollTop = clanChatMessagesEl.scrollHeight;
        showClanChatStatus(clanSocket?.connected ? "En ligne" : "Messages chargés, connexion en cours...");
    } catch (error) {
        if (generation === clanChatGeneration) showClanChatStatus(error.message, true);
    } finally {
        if (generation === clanChatGeneration) clanChatHistoryPending = false;
    }
}

async function loadOlderClanMessages() {
    // conserver le défilement évite que la liste saute quand on ajoute les anciens messages.
    if (!clanChatHasMore || !clanChatOldestId || clanChatOlderPending) return;
    const generation = clanChatGeneration;
    clanChatOlderPending = true;
    updateClanChatOlderButton();
    const oldHeight = clanChatMessagesEl?.scrollHeight || 0;
    const oldTop = clanChatMessagesEl?.scrollTop || 0;

    try {
        const result = await requestClanMessages(`?before=${encodeURIComponent(clanChatOldestId)}`);
        if (generation !== clanChatGeneration) return;
        addClanMessages(result.messages || [], "prepend");
        clanChatHasMore = Boolean(result.hasMore);
        if (clanChatMessagesEl) clanChatMessagesEl.scrollTop = oldTop + clanChatMessagesEl.scrollHeight - oldHeight;
    } catch (error) {
        if (generation === clanChatGeneration) showClanChatStatus(error.message, true);
    } finally {
        if (generation === clanChatGeneration) {
            clanChatOlderPending = false;
            updateClanChatOlderButton();
        }
    }
}

async function syncNewClanMessages() {
    // la page ne recharge que les messages plus récents que le dernier déjà affiché.
    if (!clanChatActiveName) return;
    if (clanChatSyncPending) {
        clanChatSyncAgain = true;
        return;
    }
    const generation = clanChatGeneration;
    clanChatSyncPending = true;
    clanChatSyncAgain = false;
    try {
        if (!clanChatHistoryReady) {
            while (clanChatHistoryPending && generation === clanChatGeneration) {
                await new Promise((resolve) => window.setTimeout(resolve, 40));
            }
            if (generation !== clanChatGeneration) return;
        }
        if (!clanChatHistoryReady) {
            await loadClanChatHistory();
            if (!clanChatHistoryReady) return;
        }

        let lotsRecus = 0;
        let nombreRecus = 0;
        do {
            const query = clanChatNewestId ? `?after=${encodeURIComponent(clanChatNewestId)}` : "";
            const result = await requestClanMessages(query);
            if (generation !== clanChatGeneration) return;
            nombreRecus = (result.messages || []).length;
            lotsRecus += 1;
            const etaitEnBas = clanChatMessagesEl
                && clanChatMessagesEl.scrollHeight - clanChatMessagesEl.scrollTop - clanChatMessagesEl.clientHeight < 80;
            addClanMessages(result.messages || []);
            if (etaitEnBas && clanChatMessagesEl) clanChatMessagesEl.scrollTop = clanChatMessagesEl.scrollHeight;
        } while (nombreRecus === 50 && lotsRecus < 5);
    } catch (error) {
        if (generation === clanChatGeneration) showClanChatStatus(error.message, true);
    } finally {
        if (generation === clanChatGeneration) {
            clanChatSyncPending = false;
            const shouldSyncAgain = clanChatSyncAgain;
            clanChatSyncAgain = false;
            if (shouldSyncAgain) syncNewClanMessages();
        }
    }
}

function stopClanChat() {
    clanChatGeneration += 1;
    if (clanSocket) {
        clanSocket.removeAllListeners();
        clanSocket.disconnect();
    }
    clanSocket = null;
    clanChatActiveName = "";
    clanChatMessageIds = new Set();
    clanChatOldestId = "";
    clanChatNewestId = "";
    clanChatHasMore = false;
    clanChatHistoryReady = false;
    clanChatHistoryPending = false;
    clanChatOlderPending = false;
    clanChatSyncPending = false;
    clanChatSyncAgain = false;
    clanChatMessagesEl?.replaceChildren();
    updateClanChatOlderButton();
}

function updateClanChat() {
    if (!clanChatSectionEl) return;
    if (clanLoadState !== "ready" || !clanUser?.clan) {
        clanChatSectionEl.hidden = true;
        stopClanChat();
        return;
    }

    clanChatSectionEl.hidden = false;
    if (clanChatTitleEl) clanChatTitleEl.textContent = `Messagerie de ${clanUser.clan}`;
    if (clanChatActiveName.toLowerCase() === clanUser.clan.toLowerCase()) return;

    stopClanChat();
    clanChatActiveName = clanUser.clan;
    showClanChatStatus("Connexion à la messagerie...");
    loadClanChatHistory();

    if (typeof window.io !== "function") {
        showClanChatStatus("La connexion en direct n'est pas disponible. Recharge la page pour réessayer.", true);
        return;
    }

    clanSocket = window.io({ path: "/api/socket.io/" });
    clanSocket.on("connect", () => {
        // l'api vérifie le clan du compte avant d'autoriser l'écoute des notifications.
        clanSocket.emit("clan:join", {}, (result) => {
            if (!result?.ok) {
                showClanChatStatus(result?.message || "Impossible de rejoindre la messagerie du clan.", true);
                return;
            }
            showClanChatStatus("En ligne");
            syncNewClanMessages();
        });
    });
    clanSocket.on("disconnect", () => showClanChatStatus("Connexion interrompue. Reconnexion...", true));
    clanSocket.on("connect_error", () => showClanChatStatus("Connexion à la messagerie impossible.", true));
    // le serveur envoie une notification vide, puis cette route revérifie l'accès au clan.
    clanSocket.on("clan:message:new", syncNewClanMessages);
    clanSocket.on("clan:message:updated", (payload) => {
        if (!payload?.id) return;
        const el = clanChatMessagesEl?.querySelector(`[data-message-id="${CSS.escape(String(payload.id))}"] .clan-chat-message-text`);
        if (el) el.textContent = payload.message;
    });
    clanSocket.on("clan:message:deleted", (payload) => {
        if (payload?.id) removeClanMessageFromDom(payload.id);
    });
    clanSocket.on("clan:membership-changed", async () => {
        await chargerClans();
        renderClansPage();
        updateClanChat();
    });
}

function showClanMessage(text, isError = false) {
    if (!clansFeedbackEl) return;
    clansFeedbackEl.textContent = text;
    clansFeedbackEl.classList.toggle("form-message-error", isError);
    clansFeedbackEl.hidden = false;
}

function clearPendingConfirmations() {
    pendingMyClanAction = null;
    pendingJoinClanName = null;
    pendingJoinUseClanTag = false;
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

function createTagChoice(name, value, text, checked) {
    const label = document.createElement("label");
    label.className = "clan-tag-choice";
    const input = document.createElement("input");
    input.type = "radio";
    input.name = name;
    input.value = value;
    input.checked = checked;
    const caption = document.createElement("span");
    caption.textContent = text;
    label.append(input, caption);
    return { label, input };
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

function renderClanTagSettings(clan) {
    const section = document.createElement("section");
    section.className = "clan-tag-controls";

    const title = document.createElement("h3");
    title.textContent = "Tag du clan";
    section.append(title);

    const tag = clan?.tag || clanUser.clanTag || "";
    if (clanUser.isLeader) {
        const form = document.createElement("form");
        form.className = "profile-form clan-tag-form";
        const label = document.createElement("label");
        label.textContent = "Tag partagé (2 à 4 caractères, vide pour le retirer)";
        const input = document.createElement("input");
        input.type = "text";
        input.maxLength = 4;
        input.autocomplete = "off";
        input.placeholder = "BAT";
        input.value = tag;
        label.append(input);

        const help = document.createElement("p");
        help.className = "settings-desc";
        help.textContent = "Les membres peuvent choisir de l'afficher ou de garder leur tag personnel.";
        const save = document.createElement("button");
        save.type = "submit";
        save.className = "place-button profile-save-btn";
        save.disabled = clanActionPending;
        save.textContent = "Enregistrer le tag";

        form.addEventListener("submit", (event) => {
            event.preventDefault();
            const normalized = sanitizeClanTag(input.value);
            if (input.value.trim() && normalized.length < 2) {
                showClanMessage("Le tag doit contenir 2 à 4 lettres ou chiffres.", true);
                return;
            }
            sendClanAction("/api/clans/tag", { tag: normalized });
        });
        form.append(label, help, save);
        section.append(form);
    }

    if (!tag) {
        const hint = document.createElement("p");
        hint.className = "settings-desc";
        hint.textContent = clanUser.isLeader
            ? "Aucun tag n'est défini pour ce clan."
            : "Ce clan n'a pas de tag; ton tag personnel reste affiché.";
        section.append(hint);
        return section;
    }

    const preferenceForm = document.createElement("form");
    preferenceForm.className = "clan-tag-preference-form";
    const legend = document.createElement("p");
    legend.className = "settings-desc";
    legend.textContent = `Choisis le tag affiché avec ton pseudo. Tag du clan : [${tag}].`;
    const options = document.createElement("div");
    options.className = "clan-tag-choice-list";
    const personalChoice = createTagChoice(
        "my-clan-tag-choice",
        "personal",
        "Garder mon tag personnel",
        !clanUser.useClanTag,
    );
    const clanChoice = createTagChoice(
        "my-clan-tag-choice",
        "clan",
        `Afficher le tag du clan [${tag}]`,
        Boolean(clanUser.useClanTag),
    );
    options.append(personalChoice.label, clanChoice.label);

    const savePreference = document.createElement("button");
    savePreference.type = "submit";
    savePreference.className = "back-link clan-switch-btn";
    savePreference.disabled = clanActionPending;
    savePreference.textContent = "Enregistrer mon choix";
    preferenceForm.addEventListener("submit", (event) => {
        event.preventDefault();
        sendClanAction("/api/clans/tag-preference", {
            useClanTag: clanChoice.input.checked,
        });
    });
    preferenceForm.append(legend, options, savePreference);
    section.append(preferenceForm);
    return section;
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
    if (myClanObj?.tag) {
        const clanTagBadge = document.createElement("strong");
        clanTagBadge.className = "player-tag";
        clanTagBadge.textContent = `[${myClanObj.tag}]`;
        nameRow.append(clanTagBadge);
    }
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
    const clanTagSettings = renderClanTagSettings(myClanObj);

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
    heroCard.append(topRow, statsGrid, rosterSection, clanTagSettings, actions);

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
        if (clan.tag) {
            const clanTagBadge = document.createElement("strong");
            clanTagBadge.className = "player-tag";
            clanTagBadge.textContent = `[${clan.tag}]`;
            titleWrap.append(clanTagBadge);
        }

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
            msg.textContent = clan.tag
                ? `Rejoindre « ${clan.name} » ? Choisis le tag qui accompagnera ton pseudo.`
                : `Rejoindre « ${clan.name} » ? Tu garderas ton tag personnel, car ce clan n'a pas de tag partagé.`;
            confirmBox.append(msg);
            if (clan.tag) {
                const choices = document.createElement("div");
                choices.className = "clan-tag-choice-list";
                const personalChoice = createTagChoice(
                    `join-tag-choice-${rankIndex}`,
                    "personal",
                    "Garder mon tag personnel",
                    !pendingJoinUseClanTag,
                );
                const clanChoice = createTagChoice(
                    `join-tag-choice-${rankIndex}`,
                    "clan",
                    `Afficher le tag du clan [${clan.tag}]`,
                    pendingJoinUseClanTag,
                );
                personalChoice.input.addEventListener("change", () => {
                    if (personalChoice.input.checked) pendingJoinUseClanTag = false;
                });
                clanChoice.input.addEventListener("change", () => {
                    if (clanChoice.input.checked) pendingJoinUseClanTag = true;
                });
                choices.append(personalChoice.label, clanChoice.label);
                confirmBox.append(choices);
            }
            const row = document.createElement("div");
            row.className = "clan-confirm-actions";

            const okBtn = document.createElement("button");
            okBtn.type = "button";
            okBtn.className = "place-button clan-confirm-submit";
            okBtn.disabled = clanActionPending;
            okBtn.textContent = "Confirmer";
            okBtn.addEventListener("click", () => sendClanAction("/api/clans/join", {
                name: clan.name,
                useClanTag: pendingJoinUseClanTag,
            }));

            const cancelBtn = document.createElement("button");
            cancelBtn.type = "button";
            cancelBtn.className = "back-link clan-switch-btn";
            cancelBtn.disabled = clanActionPending;
            cancelBtn.textContent = "Annuler";
            cancelBtn.addEventListener("click", () => {
                pendingJoinClanName = null;
                pendingJoinUseClanTag = false;
                renderDirectory();
            });

            row.append(okBtn, cancelBtn);
            confirmBox.append(row);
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
                    pendingJoinUseClanTag = false;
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
    updateClanChat();
}

clanChatOlderBtn?.addEventListener("click", loadOlderClanMessages);

clanChatFormEl?.addEventListener("submit", async (event) => {
    // l'api contrôle le texte, l'enregistre, puis avertit les membres déjà connectés.
    event.preventDefault();
    if (clanChatSendPending || !clanUser?.clan) return;
    const message = (clanChatInputEl?.value || "").trim();
    if (!message) return;

    clanChatSendPending = true;
    const generation = clanChatGeneration;
    if (clanChatSendBtn) clanChatSendBtn.disabled = true;
    try {
        const response = await fetch("/api/clans/messages", {
            method: "POST",
            credentials: "same-origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message })
        });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.message) {
            throw new Error(result?.message || "Le message n'a pas pu être envoyé.");
        }
        if (generation !== clanChatGeneration) return;
        clanChatInputEl.value = "";
        const wasAtBottom = clanChatMessagesEl
            && clanChatMessagesEl.scrollHeight - clanChatMessagesEl.scrollTop - clanChatMessagesEl.clientHeight < 80;
        addClanMessages([result.message]);
        if (wasAtBottom && clanChatMessagesEl) clanChatMessagesEl.scrollTop = clanChatMessagesEl.scrollHeight;
        showClanChatStatus(clanSocket?.connected ? "En ligne" : "Message envoyé");
    } catch (error) {
        if (generation === clanChatGeneration) {
            showClanChatStatus(error.message || "Le serveur ne répond pas. Réessaie dans un instant.", true);
        }
    } finally {
        clanChatSendPending = false;
        if (clanChatSendBtn) clanChatSendBtn.disabled = false;
    }
});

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
    if ((clanTagInput?.value || "").trim() && tag.length < 2) {
        showClanMessage("Le tag du clan doit contenir 2 à 4 lettres ou chiffres.", true);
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
