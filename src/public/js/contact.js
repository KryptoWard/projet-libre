const contactForm = document.querySelector("#contact-form");
const contactTopic = document.querySelector("#contact-topic");
const contactCoordsField = document.querySelector("#contact-coords-field");
const contactCoordsInput = document.querySelector("#contact-coords");
const contactUsernameInput = document.querySelector("#contact-username");
const contactEmailInput = document.querySelector("#contact-email");
const contactMessageInput = document.querySelector("#contact-message");
const contactStatus = document.querySelector("#contact-status");
const contactCopyBtn = document.querySelector("#contact-copy-btn");

const TOPIC_LABELS = {
    question: "Question sur le jeu",
    report: "Signalement sur la fresque",
    bug: "Bug technique",
    account: "Compte ou données personnelles"
};

let lastCompiledSummary = "";

function updateTopicVisibility() {
    if (!contactTopic || !contactCoordsField) return;
    contactCoordsField.hidden = contactTopic.value !== "report";
}

function buildContactSummary() {
    const topicText = TOPIC_LABELS[contactTopic?.value] || "Contact";
    const pseudo = (contactUsernameInput?.value || "").trim() || "Non précisé";
    const email = (contactEmailInput?.value || "").trim();
    const coords = (contactCoordsInput?.value || "").trim();
    const body = (contactMessageInput?.value || "").trim();

    const lines = [
        `Sujet : ${topicText}`,
        `Pseudo : ${pseudo}`,
        `Courriel de réponse : ${email}`
    ];
    if (contactTopic?.value === "report" && coords) {
        lines.push(`Coordonnées : ${coords}`);
    }
    lines.push("", body);
    return {
        subject: `[Fight & Draw] ${topicText}`,
        text: lines.join("\n")
    };
}

contactTopic?.addEventListener("change", updateTopicVisibility);
updateTopicVisibility();

if (window.fdAuthReady) {
    window.fdAuthReady.then((user) => {
        if (!user) return;
        if (contactUsernameInput && !contactUsernameInput.value && user.username) {
            contactUsernameInput.value = user.username;
        }
        if (contactEmailInput && !contactEmailInput.value && user.email) {
            contactEmailInput.value = user.email;
        }
    });
}

contactForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const email = (contactEmailInput?.value || "").trim();
    const message = (contactMessageInput?.value || "").trim();

    if (!email || message.length < 10) {
        if (contactStatus) {
            contactStatus.textContent = "Indique une adresse courriel valide et un message d'au moins 10 caractères.";
            contactStatus.classList.add("form-message-error");
            contactStatus.hidden = false;
        }
        return;
    }

    const compiled = buildContactSummary();
    lastCompiledSummary = `${compiled.subject}\n\n${compiled.text}`;

    const mailtoUrl = `mailto:contact@fightanddraw.me?subject=${encodeURIComponent(compiled.subject)}&body=${encodeURIComponent(compiled.text)}`;
    window.location.href = mailtoUrl;

    if (contactStatus) {
        contactStatus.textContent = "Ton client mail vient de s'ouvrir avec le message pré-rempli. Si rien ne s'est ouvert, utilise le bouton « Copier le résumé » et envoie-le à contact@fightanddraw.me.";
        contactStatus.classList.remove("form-message-error");
        contactStatus.hidden = false;
    }
    if (contactCopyBtn) {
        contactCopyBtn.hidden = false;
    }
});

contactCopyBtn?.addEventListener("click", async () => {
    if (!lastCompiledSummary) return;
    try {
        await navigator.clipboard.writeText(lastCompiledSummary);
        if (contactStatus) {
            contactStatus.textContent = "Résumé copié dans le presse-papiers. Tu peux le coller dans ton mail vers contact@fightanddraw.me.";
            contactStatus.classList.remove("form-message-error");
            contactStatus.hidden = false;
        }
    } catch (_error) {
        if (contactStatus) {
            contactStatus.textContent = "Copie automatique refusée par le navigateur. Envoie directement un mail à contact@fightanddraw.me.";
            contactStatus.classList.add("form-message-error");
            contactStatus.hidden = false;
        }
    }
});
