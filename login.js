import "./firebase.js";

(function () {
  const form = document.getElementById("authForm");
  if (!form) return;

  const nameField = document.getElementById("authNameField");
  const nameInput = document.getElementById("authName");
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

  function updateFormMode() {
    creatingAccount = !creatingAccount;
    nameField.hidden = !creatingAccount;
    nameInput.required = creatingAccount;
    passwordInput.autocomplete = creatingAccount ? "new-password" : "current-password";
    title.innerHTML = creatingAccount ? "Create your<br><em>account.</em>" : "Welcome<br><em>back.</em>";
    intro.textContent = creatingAccount
      ? "Create a seller account to list and manage your products."
      : "Sign in to manage your shop and orders.";
    submit.innerHTML = creatingAccount ? "Create account <span aria-hidden=\"true\">↗</span>" : "Sign in <span aria-hidden=\"true\">↗</span>";
    switchText.textContent = creatingAccount ? "Already have an account?" : "New to the marketplace?";
    toggle.textContent = creatingAccount ? "Sign in" : "Create an account";
    window.smitadexShowMessage(message, "", false);
  }

  toggle.addEventListener("click", updateFormMode);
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
    window.smitadexAuth.onAuthStateChanged(function (user) {
      if (user && !creatingAccount) window.location.replace("seller.html");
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

    if (!email || emailInput.validity.typeMismatch || !password ||
        (creatingAccount && nameInput.value.trim().length < 2)) {
      window.smitadexShowMessage(message, "Enter a valid email, password, and name to continue.", true);
      return;
    }

    submit.disabled = true;
    try {
      if (creatingAccount) {
        if (password.length < 8) {
          window.smitadexShowMessage(message, "Use a password with at least 8 characters.", true);
          return;
        }

        const result = await window.smitadexAuth.createSellerAccount(
          email,
          password,
          nameInput.value.trim()
        );
        if (result.needsEmailConfirmation) {
          window.smitadexShowMessage(message, "Account created. Check your email to confirm it before signing in.", false);
          form.reset();
          return;
        }
        window.location.replace("seller.html");
        return;
      }

      const credential = await window.smitadexAuth.signInWithEmailAndPassword(email, password);
      const profile = await window.smitadexDb.collection("users").doc(credential.user.uid).get();
      if (!profile.exists || profile.data().status !== "active") {
        await window.smitadexAuth.signOut();
        window.smitadexShowMessage(message, "This account is not active. Contact the marketplace owner for help.", true);
        return;
      }
      window.location.replace("seller.html");
    } catch (error) {
      window.smitadexShowMessage(message, error.message || "We couldn't complete sign-in. Please try again.", true);
    } finally {
      submit.disabled = false;
    }
  });
}());
