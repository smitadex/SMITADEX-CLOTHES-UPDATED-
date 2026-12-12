import "./firebase.js";

(function () {
  const message = document.getElementById("dashboardMessage");
  const setupNote = document.getElementById("dashboardSetupNote");
  const sellerDashboard = document.getElementById("sellerDashboard");
  const ownerDashboard = document.getElementById("ownerDashboard");
  const productForm = document.getElementById("productForm");
  const logoutButton = document.getElementById("logoutButton");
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
      window.smitadexDb.collection("orders").orderBy("createdAt", "desc").limit(100).get()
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

    document.getElementById("adminSellerCount").textContent = String(users.filter(function (user) {
      return user.role === "seller";
    }).length);
    document.getElementById("adminProductCount").textContent = String(products.length);
    document.getElementById("adminOrderCount").textContent = String(orders.length);

    const usersBody = document.getElementById("adminUsersBody");
    usersBody.innerHTML = users.length ? users.map(function (user) {
      return "<tr><td><strong>" + escapeHtml(user.fullName || "Marketplace member") + "</strong></td><td>" +
        escapeHtml(user.email) + "</td><td>" + escapeHtml(user.role || "seller") +
        "</td><td><span class=\"table-status\">" + escapeHtml(user.status || "active") + "</span></td></tr>";
    }).join("") : '<tr><td colspan="4">No accounts have registered yet.</td></tr>';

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
  }

  async function handleProductSubmit(event) {
    event.preventDefault();
    const formData = new FormData(productForm);
    const name = String(formData.get("name") || "").trim();
    const description = String(formData.get("description") || "").trim();
    const price = Number(formData.get("price"));
    const quantity = Number(formData.get("quantity"));
    const category = String(formData.get("category") || "").trim();
    const image = String(formData.get("image") || "").trim();

    if (!name || !description || !category || !Number.isFinite(price) || price <= 0 ||
        !Number.isInteger(quantity) || quantity < 1) {
      window.smitadexShowMessage(message, "Check the product details, price, and available stock.", true);
      return;
    }

    const submit = productForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await window.smitadexDb.collection("products").add({
        name: name,
        description: description,
        category: category,
        price: price,
        currency: String(formData.get("currency")),
        quantity: quantity,
        image: image || "IMG_2631.PNG",
        sellerId: currentUser.uid,
        sellerName: currentProfile.fullName || currentUser.email,
        status: "active",
        createdAt: window.smitadexServerTimestamp()
      });
      productForm.reset();
      window.smitadexShowMessage(message, "Product published to the marketplace.", false);
      await loadSellerProducts();
    } catch (error) {
      showError(error);
    } finally {
      submit.disabled = false;
    }
  }

  async function handleDashboardClick(event) {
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
  productForm.addEventListener("submit", handleProductSubmit);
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
      } else {
        sellerDashboard.hidden = false;
        await loadSellerProducts();
      }
    } catch (error) {
      showError(error);
    }
  });
}());
(function () {
