const contactAuthRequired = document.querySelector("#contact-auth-required");
const contactAuthenticated = document.querySelector("#contact-authenticated");
const supportThreadsSection = document.querySelector("#support-threads-section");
const contactForm = document.querySelector("#contact-form");
const contactTopic = document.querySelector("#contact-topic");
const contactCoordsField = document.querySelector("#contact-coords-field");
const contactCoordsInput = document.querySelector("#contact-coords");
const contactMessageInput = document.querySelector("#contact-message");
const contactSubmitBtn = document.querySelector("#contact-submit");
const contactStatus = document.querySelector("#contact-status");

const threadsFeedback = document.querySelector("#support-threads-feedback");
const threadsList = document.querySelector("#support-threads-list");
const chatView = document.querySelector("#support-chat-view");
const chatTitle = document.querySelector("#support-chat-title");
const chatMeta = document.querySelector("#support-chat-meta");
const chatBadge = document.querySelector("#support-chat-badge");
const chatMessages = document.querySelector("#support-chat-messages");
const replyForm = document.querySelector("#support-reply-form");
const replyInput = document.querySelector("#support-reply-input");
const replyStatus = document.querySelector("#support-reply-status");
const replySubmitBtn = document.querySelector("#support-reply-submit");

const TOPIC_LABELS = {
    question: "Question sur le jeu",
    report: "Signalement sur la fresque",
    bug: "Bug technique",
    account: "Compte ou données personnelles"
};

let activeThreadId = "";
let supportSocket = null;
let creatingThread = false;
let sendingReply = false;

function updateTopicVisibility() {
    if (!contactTopic || !contactCoordsField) return;
    contactCoordsField.hidden = contactTopic.value !== "report";
}

function showStatus(el, text, isError = false) {
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("form-message-error", isError);
    el.hidden = !text;
}

function formatDate(dateStr) {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return "";
    return new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "short",
        timeStyle: "short"
    }).format(date);
}

async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body) headers["Content-Type"] = "application/json";
    const response = await fetch(url, {
        ...options,
        headers,
        credentials: "same-origin",
        cache: "no-store"
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(data?.message || "La demande n’a pas abouti.");
    }
    return data;
}

function joinThreadSocket(threadId) {
    if (!supportSocket || !supportSocket.connected || !threadId) return;
    supportSocket.emit("support:join", threadId);
}

function renderMessages(messages) {
    if (!chatMessages) return;
    chatMessages.textContent = "";

    if (!messages.length) {
        const empty = document.createElement("p");
        empty.className = "clan-chat-empty";
        empty.textContent = "Aucun message dans cette discussion.";
        chatMessages.append(empty);
        return;
    }

    messages.forEach((msg) => {
        const item = document.createElement("article");
        item.className = `support-msg${msg.isStaff ? " is-staff" : ""}`;

        const head = document.createElement("div");
        head.className = "support-msg-head";

        const authorGroup = document.createElement("span");
        authorGroup.className = "support-msg-author";
        const author = document.createElement("strong");
        author.textContent = msg.senderUsername;
        authorGroup.append(author);
        if (msg.isStaff) {
            const staffPill = document.createElement("span");
            staffPill.className = "support-staff-pill";
            staffPill.textContent = "Staff";
            authorGroup.append(staffPill);
        }

        const time = document.createElement("time");
        time.dateTime = msg.createdAt;
        time.textContent = formatDate(msg.createdAt);

        head.append(authorGroup, time);

        const body = document.createElement("p");
        body.textContent = msg.message;

        item.append(head, body);
        chatMessages.append(item);
    });

    chatMessages.scrollTop = chatMessages.scrollHeight;
}

async function loadThreadDetail(threadId, { preserveScroll = false } = {}) {
    if (!threadId) {
        if (chatView) chatView.hidden = true;
        return;
    }

    const previousScroll = chatMessages ? chatMessages.scrollTop : 0;
    try {
        const data = await apiFetch(`/api/contact/threads/${encodeURIComponent(threadId)}`);
        const thread = data.thread;
        activeThreadId = thread.id;

        if (chatView) chatView.hidden = false;
        if (chatTitle) {
            chatTitle.textContent = `#${thread.id} · ${TOPIC_LABELS[thread.topic] || thread.topic}`;
        }
        if (chatMeta) {
            const metaParts = [`Ouverte le ${formatDate(thread.createdAt)}`];
            if (thread.coords) metaParts.push(`Zone : ${thread.coords}`);
            if (thread.status === "resolved" && thread.closedAt) {
                metaParts.push(`Clôturée par ${thread.closedByUsername || "le staff"} le ${formatDate(thread.closedAt)}`);
            }
            chatMeta.textContent = metaParts.join(" · ");
        }
        if (chatBadge) {
            chatBadge.textContent = thread.status === "resolved"
                ? "Clôturée"
                : thread.lastSenderRole === "staff"
                    ? "Réponse du staff"
                    : "Ouverte";
            chatBadge.className = `moderation-contact-badge ${thread.status === "resolved" ? "is-resolved" : thread.lastSenderRole === "staff" ? "is-staff-reply" : "is-open"}`;
        }
        if (replyForm) {
            const isClosed = thread.status !== "open";
            replyForm.hidden = isClosed;
            if (replyInput) replyInput.disabled = isClosed || sendingReply;
            if (replySubmitBtn) replySubmitBtn.disabled = isClosed || sendingReply;
        }

        renderMessages(data.messages || []);
        if (preserveScroll && chatMessages) {
            chatMessages.scrollTop = previousScroll;
        }
        joinThreadSocket(thread.id);

        threadsList?.querySelectorAll(".support-thread-btn").forEach((btn) => {
            btn.classList.toggle("is-selected", btn.dataset.threadId === activeThreadId);
        });
        if (typeof window.fdMarkNotificationPrefixRead === "function") {
            window.fdMarkNotificationPrefixRead(`support:${thread.id}:`);
        }
    } catch (error) {
        showStatus(threadsFeedback, error.message, true);
    }
}

function renderThreadsList(threads) {
    if (!threadsList) return;
    threadsList.textContent = "";

    if (!threads.length) {
        const empty = document.createElement("li");
        empty.className = "moderation-empty-state";
        empty.textContent = "Tu n’as pas encore de discussion ouverte.";
        threadsList.append(empty);
        if (chatView) chatView.hidden = true;
        activeThreadId = "";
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

        const title = document.createElement("strong");
        title.textContent = `#${thread.id} · ${TOPIC_LABELS[thread.topic] || thread.topic}`;

        const badge = document.createElement("span");
        badge.className = `moderation-contact-badge ${thread.status === "resolved" ? "is-resolved" : thread.lastSenderRole === "staff" ? "is-staff-reply" : "is-open"}`;
        badge.textContent = thread.status === "resolved"
            ? "Clôturée"
            : thread.lastSenderRole === "staff"
                ? "Réponse du staff"
                : "Ouverte";

        top.append(title, badge);

        const preview = document.createElement("p");
        preview.className = "support-thread-preview";
        preview.textContent = thread.lastMessage || "";

        const meta = document.createElement("span");
        meta.className = "support-thread-date";
        meta.textContent = `${thread.messageCount} message(s) · ${formatDate(thread.updatedAt)}`;

        btn.append(top, preview, meta);
        btn.addEventListener("click", () => {
            showStatus(replyStatus, "");
            loadThreadDetail(thread.id);
        });

        li.append(btn);
        threadsList.append(li);
    });
}

function getThreadIdFromHash() {
    const match = /^#thread-([1-9]\d{0,19})$/.exec(window.location.hash || "");
    return match ? match[1] : "";
}

async function loadThreads({ selectThreadId = "" } = {}) {
    try {
        const data = await apiFetch("/api/contact/threads");
        const threads = data.threads || [];
        const targetId = selectThreadId || getThreadIdFromHash();

        if (targetId && threads.some((t) => t.id === targetId)) {
            activeThreadId = targetId;
        } else if (!activeThreadId || !threads.some((t) => t.id === activeThreadId)) {
            activeThreadId = threads[0]?.id || "";
        }

        renderThreadsList(threads);
        if (activeThreadId) {
            await loadThreadDetail(activeThreadId);
        }
    } catch (error) {
        showStatus(threadsFeedback, error.message, true);
    }
}

window.addEventListener("hashchange", () => {
    const hashThreadId = getThreadIdFromHash();
    if (hashThreadId) {
        void loadThreads({ selectThreadId: hashThreadId });
        supportThreadsSection?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
});

function connectSocket() {
    if (typeof window.io !== "function" || supportSocket) return;
    supportSocket = window.io({ path: "/api/socket.io/" });

    supportSocket.on("connect", () => {
        supportSocket.emit("support:watch");
        if (activeThreadId) supportSocket.emit("support:join", activeThreadId);
    });

    supportSocket.on("support:message", (payload) => {
        if (payload?.threadId && String(payload.threadId) === String(activeThreadId)) {
            loadThreadDetail(activeThreadId);
        }
        loadThreads();
    });

    supportSocket.on("support:updated", () => {
        loadThreads();
    });
}

contactTopic?.addEventListener("change", updateTopicVisibility);
updateTopicVisibility();

contactForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (creatingThread) return;

    const topic = (contactTopic?.value || "").trim();
    const coords = topic === "report" ? (contactCoordsInput?.value || "").trim() : "";
    const message = (contactMessageInput?.value || "").trim();

    if (message.length < 3 || message.length > 1200) {
        showStatus(contactStatus, "Le message doit contenir entre 3 et 1200 caractères.", true);
        return;
    }

    creatingThread = true;
    if (contactSubmitBtn) contactSubmitBtn.disabled = true;
    showStatus(contactStatus, "Ouverture de la discussion…");

    try {
        const result = await apiFetch("/api/contact/threads", {
            method: "POST",
            body: JSON.stringify({ topic, coords, message })
        });
        showStatus(contactStatus, result.message || "Discussion ouverte avec l’équipe.");
        if (contactMessageInput) contactMessageInput.value = "";
        if (contactCoordsInput) contactCoordsInput.value = "";
        await loadThreads({ selectThreadId: result.threadId });
    } catch (error) {
        showStatus(contactStatus, error.message, true);
    } finally {
        creatingThread = false;
        if (contactSubmitBtn) contactSubmitBtn.disabled = false;
    }
});

async function sendReply() {
    if (sendingReply || !activeThreadId) return;
    const message = (replyInput?.value || "").trim();
    if (!message || message.length > 1200) {
        showStatus(replyStatus, "Écris un message entre 1 et 1200 caractères.", true);
        return;
    }

    sendingReply = true;
    if (replySubmitBtn) replySubmitBtn.disabled = true;
    showStatus(replyStatus, "");

    try {
        await apiFetch(`/api/contact/threads/${encodeURIComponent(activeThreadId)}/messages`, {
            method: "POST",
            body: JSON.stringify({ message })
        });
        if (replyInput) replyInput.value = "";
        await loadThreads({ selectThreadId: activeThreadId });
    } catch (error) {
        showStatus(replyStatus, error.message, true);
    } finally {
        sendingReply = false;
        if (replySubmitBtn) replySubmitBtn.disabled = false;
        replyInput?.focus();
    }
}

replyForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    void sendReply();
});

replyInput?.addEventListener("keydown", (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        void sendReply();
    }
});

async function initContactPage() {
    let user = null;
    try {
        if (window.fdAuthReady) {
            user = await window.fdAuthReady;
        } else {
            const data = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" })
                .then((r) => (r.ok ? r.json() : null))
                .catch(() => null);
            user = data?.user || null;
        }
    } catch (_error) {
        user = null;
    }

    if (!user) {
        if (contactAuthRequired) contactAuthRequired.hidden = false;
        if (contactAuthenticated) contactAuthenticated.hidden = true;
        if (supportThreadsSection) supportThreadsSection.hidden = true;
        return;
    }

    if (contactAuthRequired) contactAuthRequired.hidden = true;
    if (contactAuthenticated) contactAuthenticated.hidden = false;
    if (supportThreadsSection) supportThreadsSection.hidden = false;
    connectSocket();
    const initialThreadId = getThreadIdFromHash();
    await loadThreads({ selectThreadId: initialThreadId });
    if (initialThreadId) {
        supportThreadsSection?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
}

void initContactPage();
