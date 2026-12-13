import "./firebase.js";

(function () {
  const form = document.getElementById("authForm");
  if (!form) return;

  const nameField = document.getElementById("authNameField");
  const nameInput = document.getElementById("authName");
  const roleField = document.getElementById("authRoleField");
  const roleInput = document.getElementById("authRole");
  const whatsappField = document.getElementById("authWhatsappField");
  const whatsappInput = document.getElementById("authWhatsapp");
  const emailInput = document.getElementById("authEmail");
  const passwordInput = document.getElementById("authPassword");
  const title = document.getElementById("authTitle");
  const intro = document.getElementById("authIntro");
  const submit = document.getElementById("authSubmit");
  const toggle = document.getElementById("authToggle");
  const switchText = document.getElementById("authSwitchText");
  const message = document.getElementById("authMessage");
  const setupNote = document.getElementById("backendSetupNote");
  let creatingAccount = false;
  let formSubmissionInProgress = false;

  function updateSellerFields() {
    const isSeller = creatingAccount && roleInput.value === "seller";
    whatsappField.hidden = !isSeller;
    whatsappInput.required = isSeller;
  }

  function updateFormMode() {
    creatingAccount = !creatingAccount;
    nameField.hidden = !creatingAccount;
    roleField.hidden = !creatingAccount;
    nameInput.required = creatingAccount;
    updateSellerFields();
    passwordInput.autocomplete = creatingAccount ? "new-password" : "current-password";
    title.innerHTML = creatingAccount ? "Create your<br><em>account.</em>" : "Welcome<br><em>back.</em>";
    intro.textContent = creatingAccount
      ? "Choose customer to shop, or seller to list and manage your products."
      : "Sign in to continue to the marketplace or manage your shop.";
    submit.innerHTML = creatingAccount ? "Create account <span aria-hidden=\"true\">↗</span>" : "Sign in <span aria-hidden=\"true\">↗</span>";
    switchText.textContent = creatingAccount ? "Already have an account?" : "New to the marketplace?";
    toggle.textContent = creatingAccount ? "Sign in" : "Create an account";
    window.smitadexShowMessage(message, "", false);
  }

  toggle.addEventListener("click", updateFormMode);
  roleInput.addEventListener("change", updateSellerFields);
  window.addEventListener("smitadex:auth-error", function (event) {
    window.smitadexShowMessage(message, event.detail, true);
  });

  if (!window.smitadexBackendReady) {
    setupNote.hidden = false;
    submit.disabled = true;
    window.smitadexShowMessage(
      message,
      window.smitadexBackendError || "The selected backend is unavailable. Check the environment settings and try again.",
      true
    );
  } else {
    setupNote.hidden = true;
    window.smitadexAuth.onAuthStateChanged(async function (user) {
      if (!user || creatingAccount || formSubmissionInProgress) return;
      try {
        const profile = await window.smitadexDb.collection("users").doc(user.uid).get();
        if (profile.exists && profile.data().status === "active") {
          window.location.replace(profile.data().role === "user" ? "index.html" : "seller.html");
          return;
        }
        await window.smitadexAuth.signOut();
        window.smitadexShowMessage(message, "This account is not active. Contact the marketplace owner for help.", true);
      } catch (error) {
        window.smitadexShowMessage(message, error.message || "We couldn't verify this account. Please try again.", true);
      }
    });
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    window.smitadexShowMessage(message, "", false);

    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    if (!window.smitadexBackendReady) {
      window.smitadexShowMessage(
        message,
        window.smitadexBackendError || "The selected backend is unavailable. Check the environment settings and try again.",
        true
      );
      return;
    }

    const whatsappDigits = whatsappInput.value.replace(/\D/g, "");
    if (!email || emailInput.validity.typeMismatch || !password ||
        (creatingAccount && nameInput.value.trim().length < 2) ||
        (creatingAccount && roleInput.value === "seller" &&
          (whatsappDigits.length < 6 || whatsappDigits.length > 15))) {
      window.smitadexShowMessage(message, "Enter a valid email, password, name, and (for sellers) WhatsApp number.", true);
      return;
    }

    submit.disabled = true;
    formSubmissionInProgress = true;
    try {
      if (creatingAccount) {
        if (password.length < 8) {
          window.smitadexShowMessage(message, "Use a password with at least 8 characters.", true);
          return;
        }

        const role = roleInput.value;
        const result = await window.smitadexAuth.createMarketplaceAccount(
          email,
          password,
          nameInput.value.trim(),
          role,
          whatsappInput.value.trim()
        );
        if (result.needsEmailConfirmation) {
          window.smitadexShowMessage(message, "Account created. Check your email to confirm it before signing in.", false);
          form.reset();
          return;
        }
        window.location.replace(role === "user" ? "index.html" : "seller.html");
        return;
      }

      const credential = await window.smitadexAuth.signInWithEmailAndPassword(email, password);
      const profile = await window.smitadexDb.collection("users").doc(credential.user.uid).get();
      if (!profile.exists || profile.data().status !== "active") {
        await window.smitadexAuth.signOut();
        window.smitadexShowMessage(message, "This account is not active. Contact the marketplace owner for help.", true);
        return;
      }
      window.location.replace(profile.data().role === "user" ? "index.html" : "seller.html");
    } catch (error) {
      window.smitadexShowMessage(message, error.message || "We couldn't complete sign-in. Please try again.", true);
    } finally {
      formSubmissionInProgress = false;
      submit.disabled = false;
    }
  });
}());
