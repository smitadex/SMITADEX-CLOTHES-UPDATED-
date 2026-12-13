import "./firebase.js";

(function () {
  const message = document.getElementById("dashboardMessage");
  const setupNote = document.getElementById("dashboardSetupNote");
  const sellerDashboard = document.getElementById("sellerDashboard");
  const ownerDashboard = document.getElementById("ownerDashboard");
  const productForms = Array.from(document.querySelectorAll("[data-product-form]"));
  const adForm = document.getElementById("ownerAdForm");
  const sellerWhatsappForm = document.getElementById("sellerWhatsappForm");
  const logoutButton = document.getElementById("logoutButton");
  const ownerWhatsapp = "2347048924975";
  const validImageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  let currentUser = null;
  let currentProfile = null;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "\"": "&quot;",
        "'": "&#39;"
      }[character];
    });
  }

  function formatPrice(price, currency) {
    const amount = Number(price || 0);
    if (currency === "USD") return "$" + amount.toLocaleString("en-US", { minimumFractionDigits: 2 });
    return "₦" + amount.toLocaleString("en-NG");
  }

  function showError(error) {
    window.smitadexShowMessage(
      message,
      error && error.message ? error.message : "We couldn't load this dashboard. Please try again.",
      true
    );
  }

  window.addEventListener("smitadex:auth-error", function (event) {
    showError(new Error(event.detail || "Authentication state could not be loaded."));
  });

  function showEmptyRow(body, columns, label) {
    body.innerHTML = '<tr><td colspan="' + columns + '">' + escapeHtml(label) + "</td></tr>";
  }

  async function loadSellerProducts() {
    const snapshot = await window.smitadexDb.collection("products")
      .where("sellerId", "==", currentUser.uid)
      .limit(100)
      .get();
    const products = snapshot.docs.map(function (document) {
      return Object.assign({ id: document.id }, document.data());
    });
    const liveCount = products.filter(function (product) {
      return product.status === "active";
    }).length;
    const stockCount = products.reduce(function (total, product) {
      return total + Math.max(0, Number(product.quantity) || 0);
    }, 0);

    document.getElementById("sellerProductCount").textContent = String(liveCount);
    document.getElementById("sellerStockCount").textContent = String(stockCount);
    document.getElementById("sellerListingCount").textContent = products.length + " LISTED";

    const body = document.getElementById("sellerProductsBody");
    if (!products.length) {
      showEmptyRow(body, 5, "Your shop is ready. Add your first product using the form.");
      return;
    }

    body.innerHTML = products.map(function (product) {
      return "<tr><td><strong>" + escapeHtml(product.name) + "</strong><small>" +
        escapeHtml(product.category) + "</small></td><td>" +
        escapeHtml(formatPrice(product.price, product.currency)) + "</td><td>" +
        escapeHtml(product.quantity) + "</td><td><span class=\"table-status\">" +
        escapeHtml(product.status || "active") + "</span></td><td><button class=\"table-action\" type=\"button\" data-delete-product=\"" +
        escapeHtml(product.id) + "\">Remove</button></td></tr>";
    }).join("");
  }

  async function loadOwnerDashboard() {
    const results = await Promise.all([
      window.smitadexDb.collection("users").limit(200).get(),
      window.smitadexDb.collection("products").limit(200).get(),
      window.smitadexDb.collection("orders").orderBy("createdAt", "desc").limit(100).get(),
      window.smitadexDb.collection("ads").orderBy("createdAt", "desc").limit(100).get()
    ]);
    const users = results[0].docs.map(function (document) {
      return Object.assign({ id: document.id }, document.data());
    });
    const products = results[1].docs.map(function (document) {
      return Object.assign({ id: document.id }, document.data());
    });
    const orders = results[2].docs.map(function (document) {
      return Object.assign({ id: document.id }, document.data());
    });
    const ads = results[3].docs.map(function (document) {
      return Object.assign({ id: document.id }, document.data());
    });

    document.getElementById("adminSellerCount").textContent = String(users.filter(function (user) {
      return user.role === "seller";
    }).length);
    document.getElementById("adminUserCount").textContent = String(users.length);
    document.getElementById("adminProductCount").textContent = String(products.length);
    document.getElementById("adminOrderCount").textContent = String(orders.length);

    const usersBody = document.getElementById("adminUsersBody");
    usersBody.innerHTML = users.length ? users.map(function (user) {
      return "<tr><td><strong>" + escapeHtml(user.fullName || "Marketplace member") + "</strong></td><td>" +
        escapeHtml(user.email) + "</td><td>" + escapeHtml(user.role || "user") + "</td><td>" +
        escapeHtml(user.whatsappNumber || "—") +
        "</td><td><span class=\"table-status\">" + escapeHtml(user.status || "active") + "</span></td></tr>";
    }).join("") : '<tr><td colspan="5">No accounts have registered yet.</td></tr>';

    const productsBody = document.getElementById("adminProductsBody");
    productsBody.innerHTML = products.length ? products.map(function (product) {
      return "<tr><td><strong>" + escapeHtml(product.name) + "</strong><small>" +
        escapeHtml(product.category) + "</small></td><td>" + escapeHtml(product.sellerName || "Seller") +
        "</td><td>" + escapeHtml(formatPrice(product.price, product.currency)) + "</td><td>" +
        escapeHtml(product.quantity) + '</td><td><button class="table-action" type="button" data-delete-product="' +
        escapeHtml(product.id) + '">Remove</button></td></tr>';
    }).join("") : '<tr><td colspan="5">No products have been listed yet.</td></tr>';

    const ordersBody = document.getElementById("adminOrdersBody");
    ordersBody.innerHTML = orders.length ? orders.map(function (order) {
      const selectedStatus = order.status || "Pending";
      const statuses = ["Pending", "Confirmed", "Completed", "Cancelled"];
      const options = statuses.map(function (status) {
        return '<option value="' + status + '"' + (selectedStatus === status ? " selected" : "") + ">" + status + "</option>";
      }).join("");
      return "<tr><td><strong>" + escapeHtml(order.customerName) + "</strong></td><td>" +
        escapeHtml(order.productName) + '<small>Qty: ' + escapeHtml(order.quantity) + "</small></td><td>" +
        escapeHtml(order.phone) + '</td><td><select class="table-select" aria-label="Order status" data-order-status="' +
        escapeHtml(order.id) + '">' + options + "</select></td><td><span class=\"table-status\">Update on change</span></td></tr>";
    }).join("") : '<tr><td colspan="5">No customer enquiries yet.</td></tr>';

    const adsBody = document.getElementById("ownerAdsBody");
    adsBody.innerHTML = ads.length ? ads.map(function (ad) {
      return "<tr><td><strong>" + escapeHtml(ad.title || "Marketplace advertisement") +
        "</strong><small>" + escapeHtml(ad.description || "") + "</small></td><td><span class=\"table-status\">" +
        escapeHtml(ad.status || "active") + '</span></td><td><button class="table-action" type="button" data-delete-ad="' +
        escapeHtml(ad.id) + '">Remove</button></td></tr>';
    }).join("") : '<tr><td colspan="3">No advertisements have been posted.</td></tr>';
  }

  async function handleProductSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get("name") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const price = Number(formData.get("price"));
    const quantity = Number(formData.get("quantity"));
    const category = String(formData.get("category") || "").trim();
    const imageFile = formData.get("imageFile");

    if (!name || !description || !category || !Number.isFinite(price) || price <= 0 ||
        !Number.isInteger(quantity) || quantity < 1) {
      window.smitadexShowMessage(message, "Check the product details, price, and available stock.", true);
      return;
    }

    if (!imageFile || !imageFile.size || !validImageTypes.includes(imageFile.type) || imageFile.size > 5 * 1024 * 1024) {
      window.smitadexShowMessage(message, "Choose a JPG, PNG, WebP, or GIF image smaller than 5 MB.", true);
      return;
    }
    if (!window.smitadexStorage) {
      window.smitadexShowMessage(message, "Image uploads are not configured for this backend.", true);
      return;
    }
    if (currentProfile.role === "seller" && !currentProfile.whatsappNumber) {
      window.smitadexShowMessage(message, "Save your WhatsApp number before publishing products.", true);
      return;
    }

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const image = await window.smitadexStorage.uploadProductImage(imageFile, currentUser.uid);
      await window.smitadexDb.collection("products").add({
        name: name,
        description: description,
        category: category,
        price: price,
        currency: String(formData.get("currency")),
        quantity: quantity,
        image: image,
        sellerId: currentUser.uid,
        sellerName: currentProfile.fullName || currentUser.email,
        sellerWhatsapp: currentProfile.whatsappNumber || ownerWhatsapp,
        status: "active",
        createdAt: window.smitadexServerTimestamp()
      });
      form.reset();
      window.smitadexShowMessage(message, "Product published to the marketplace.", false);
      if (currentProfile.role === "owner") await loadOwnerDashboard();
      else await loadSellerProducts();
    } catch (error) {
      showError(error);
    } finally {
      submit.disabled = false;
    }
  }

  async function handleAdSubmit(event) {
    event.preventDefault();
    const formData = new FormData(adForm);
    const title = String(formData.get("title") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const imageFile = formData.get("imageFile");
    if (!title || !imageFile || !imageFile.size || !validImageTypes.includes(imageFile.type) ||
        imageFile.size > 5 * 1024 * 1024) {
      window.smitadexShowMessage(message, "Add an ad title and choose a JPG, PNG, WebP, or GIF image smaller than 5 MB.", true);
      return;
    }
    if (!window.smitadexStorage) {
      window.smitadexShowMessage(message, "Image uploads are not configured for this backend.", true);
      return;
    }

    const submit = adForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      const image = await window.smitadexStorage.uploadProductImage(imageFile, currentUser.uid);
      await window.smitadexDb.collection("ads").add({
        title: title,
        description: description,
        image: image,
        ownerId: currentUser.uid,
        status: "active",
        createdAt: window.smitadexServerTimestamp()
      });
      adForm.reset();
      window.smitadexShowMessage(message, "Advertisement published across the marketplace.", false);
      await loadOwnerDashboard();
      window.dispatchEvent(new CustomEvent("smitadex:ads-updated"));
    } catch (error) {
      showError(error);
    } finally {
      submit.disabled = false;
    }
  }

  async function handleWhatsappSubmit(event) {
    event.preventDefault();
    const whatsappNumber = String(new FormData(sellerWhatsappForm).get("whatsappNumber") || "").trim();
    const digits = whatsappNumber.replace(/\D/g, "");
    if (digits.length < 6 || digits.length > 15) {
      window.smitadexShowMessage(message, "Enter a valid WhatsApp number including its country code.", true);
      return;
    }
    const submit = sellerWhatsappForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await window.smitadexDb.collection("users").doc(currentUser.uid).update({
        whatsappNumber: whatsappNumber
      });
      currentProfile.whatsappNumber = whatsappNumber;
      try {
        const products = await window.smitadexDb.collection("products")
          .where("sellerId", "==", currentUser.uid)
          .get();
        await Promise.all(products.docs.map(function (product) {
          return window.smitadexDb.collection("products").doc(product.id).update({
            sellerWhatsapp: whatsappNumber
          });
        }));
      } catch (error) {
        window.smitadexShowMessage(
          message,
          "Your WhatsApp number was saved, but some existing product listings could not be updated: " +
            (error.message || "unknown error"),
          true
        );
        return;
      }
      window.smitadexShowMessage(message, "Your WhatsApp number has been saved.", false);
    } catch (error) {
      showError(error);
    } finally {
      submit.disabled = false;
    }
  }

  async function handleDashboardClick(event) {
    const adButton = event.target.closest("[data-delete-ad]");
    if (adButton) {
      if (!window.confirm("Remove this advertisement from the marketplace?")) return;
      adButton.disabled = true;
      try {
        await window.smitadexDb.collection("ads").doc(adButton.dataset.deleteAd).delete();
        window.smitadexShowMessage(message, "Advertisement removed.", false);
        await loadOwnerDashboard();
        window.dispatchEvent(new CustomEvent("smitadex:ads-updated"));
      } catch (error) {
        adButton.disabled = false;
        showError(error);
      }
      return;
    }
    const button = event.target.closest("[data-delete-product]");
    if (!button) return;
    if (!window.confirm("Remove this product from the marketplace?")) return;
    button.disabled = true;
    try {
      await window.smitadexDb.collection("products").doc(button.dataset.deleteProduct).delete();
      window.smitadexShowMessage(message, "Product removed.", false);
      if (currentProfile.role === "owner") await loadOwnerDashboard();
      else await loadSellerProducts();
    } catch (error) {
      button.disabled = false;
      showError(error);
    }
  }

  async function handleOrderStatusChange(event) {
    const select = event.target.closest("[data-order-status]");
    if (!select) return;
    select.disabled = true;
    try {
      await window.smitadexDb.collection("orders").doc(select.dataset.orderStatus).update({
        status: select.value,
        updatedAt: window.smitadexServerTimestamp()
      });
      window.smitadexShowMessage(message, "Order status updated.", false);
    } catch (error) {
      showError(error);
    } finally {
      select.disabled = false;
    }
  }

  if (!window.smitadexBackendReady) {
    setupNote.hidden = false;
    if (window.smitadexBackendError) setupNote.textContent = window.smitadexBackendError;
    return;
  }

  logoutButton.addEventListener("click", async function () {
    try {
      await window.smitadexAuth.signOut();
      window.location.replace("login.html");
    } catch (error) {
      showError(error);
    }
  });
  productForms.forEach(function (form) {
    form.addEventListener("submit", handleProductSubmit);
  });
  if (adForm) adForm.addEventListener("submit", handleAdSubmit);
  if (sellerWhatsappForm) sellerWhatsappForm.addEventListener("submit", handleWhatsappSubmit);
  sellerDashboard.addEventListener("click", handleDashboardClick);
  ownerDashboard.addEventListener("click", handleDashboardClick);
  ownerDashboard.addEventListener("change", handleOrderStatusChange);

  window.smitadexAuth.onAuthStateChanged(async function (user) {
    if (!user) {
      window.location.replace("login.html");
      return;
    }

    currentUser = user;
    try {
      const profile = await window.smitadexDb.collection("users").doc(user.uid).get();
      if (!profile.exists || profile.data().status !== "active") {
        await window.smitadexAuth.signOut();
        window.location.replace("login.html");
        return;
      }

      currentProfile = profile.data();
      document.getElementById("accountName").textContent = currentProfile.fullName || "there.";
      document.getElementById("accountEmail").textContent = user.email || "";
      if (currentProfile.role === "owner") {
        ownerDashboard.hidden = false;
        await loadOwnerDashboard();
      } else if (currentProfile.role === "seller") {
        sellerDashboard.hidden = false;
        document.getElementById("sellerWhatsapp").value = currentProfile.whatsappNumber || "";
        await loadSellerProducts();
      } else {
        window.location.replace("index.html");
      }
    } catch (error) {
      showError(error);
    }
  });
}());
