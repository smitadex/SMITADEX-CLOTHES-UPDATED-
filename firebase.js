import firebase from "firebase/compat/app";
import "firebase/compat/auth";
import "firebase/compat/firestore";
import "firebase/compat/storage";
import { createClient } from "@supabase/supabase-js";

const env = import.meta.env;
const selectedBackend = String(env.VITE_DATA_BACKEND || "firebase").trim().toLowerCase();

window.smitadexBackend = selectedBackend;
window.smitadexBackendReady = false;
window.smitadexFirebaseReady = false;
window.smitadexAuth = null;
window.smitadexDb = null;
window.smitadexStorage = null;
window.smitadexBackendError = "";
window.smitadexServerTimestamp = function () {
  return new Date().toISOString();
};

const supabaseColumnNames = {
  fullName: "full_name",
  whatsappNumber: "whatsapp_number",
  sellerId: "seller_id",
  sellerName: "seller_name",
  sellerWhatsapp: "seller_whatsapp",
  ownerId: "owner_id",
  customerName: "customer_name",
  productId: "product_id",
  productName: "product_name",
  createdAt: "created_at",
  updatedAt: "updated_at"
};

function toDatabaseRow(value) {
  return Object.keys(value).reduce(function (result, key) {
    result[supabaseColumnNames[key] || key] = value[key];
    return result;
  }, {});
}

function fromDatabaseRow(value) {
  if (!value) return null;
  return Object.keys(value).reduce(function (result, key) {
    const camelKey = Object.keys(supabaseColumnNames).find(function (candidate) {
      return supabaseColumnNames[candidate] === key;
    });
    result[camelKey || key] = value[key];
    return result;
  }, {});
}

function makeSupabaseStore(client) {
  const allowedTables = new Set(["users", "products", "orders", "ads"]);

  function getTable(table) {
    if (!allowedTables.has(table)) {
      throw new Error("Unsupported marketplace table: " + table);
    }
    return table;
  }

  function makeSnapshot(rows) {
    const documents = (rows || []).map(function (row) {
      const record = fromDatabaseRow(row);
      return {
        id: record.id,
        data: function () {
          return record;
        }
      };
    });
    return { docs: documents, empty: documents.length === 0 };
  }

  return {
    collection: function (tableName) {
      const table = getTable(tableName);

      const collection = {
        where: function (field, operator, value) {
          if (operator !== "==") {
            throw new Error("Supabase adapter currently supports equality filters only.");
          }
          this.filters.push([supabaseColumnNames[field] || field, value]);
          return this;
        },
        limit: function (count) {
          this.maxRows = count;
          return this;
        },
        orderBy: function (field, direction) {
          this.sort = [supabaseColumnNames[field] || field, direction !== "asc"];
          return this;
        },
        async get() {
          let request = client.from(table).select("*");
          this.filters.forEach(function (filter) {
            request = request.eq(filter[0], filter[1]);
          });
          if (this.sort) request = request.order(this.sort[0], { ascending: !this.sort[1] });
          if (this.maxRows) request = request.limit(this.maxRows);
          const result = await request;
          if (result.error) throw result.error;
          return makeSnapshot(result.data);
        },
        doc: function (id) {
          return {
            async get() {
              const result = await client.from(table).select("*").eq("id", id).maybeSingle();
              if (result.error) throw result.error;
              const row = fromDatabaseRow(result.data);
              return {
                id: row ? row.id : id,
                exists: Boolean(row),
                data: function () {
                  return row;
                }
              };
            },
            async set(value) {
              const result = await client.from(table)
                .upsert(toDatabaseRow(Object.assign({ id: id }, value)), { onConflict: "id" })
                .select("*")
                .single();
              if (result.error) throw result.error;
              return result.data;
            },
            async update(value) {
              const result = await client.from(table)
                .update(toDatabaseRow(value))
                .eq("id", id)
                .select("id")
                .maybeSingle();
              if (result.error) throw result.error;
              if (!result.data) throw new Error("Record was not found or the update was denied.");
              return result.data;
            },
            async delete() {
              const result = await client.from(table)
                .delete()
                .eq("id", id)
                .select("id")
                .maybeSingle();
              if (result.error) throw result.error;
              if (!result.data) throw new Error("Record was not found or delete access was denied.");
            }
          };
        },
        async add(value) {
          const result = await client.from(table)
            .insert(toDatabaseRow(value))
            .select("*")
            .single();
          if (result.error) throw result.error;
          return { id: result.data.id, data: fromDatabaseRow(result.data) };
        },
        filters: [],
        maxRows: null,
        sort: null
      };

      return collection;
    }
  };
}

function normalizeSupabaseUser(user) {
  return user ? Object.assign({}, user, { uid: user.id }) : null;
}

function makeSupabaseAuth(client) {
  return {
    onAuthStateChanged: function (callback) {
      let initialized = false;
      let currentId = null;
      function publish(user) {
        const normalized = normalizeSupabaseUser(user);
        const nextId = normalized ? normalized.uid : null;
        if (initialized && currentId === nextId) return;
        initialized = true;
        currentId = nextId;
        Promise.resolve().then(function () {
          callback(normalized);
        });
      }

      const subscription = client.auth.onAuthStateChange(function (_event, session) {
        publish(session ? session.user : null);
      }).data.subscription;

      client.auth.getSession().then(function (result) {
        if (result.error) throw result.error;
        publish(result.data.session ? result.data.session.user : null);
      }).catch(function (error) {
        window.dispatchEvent(new CustomEvent("smitadex:auth-error", { detail: error.message }));
      });

      return function () {
        subscription.unsubscribe();
      };
    },
    async createMarketplaceAccount(email, password, fullName, role, whatsappNumber) {
      const result = await client.auth.signUp({
        email: email,
        password: password,
        options: {
          data: {
            full_name: fullName,
            role: role,
            whatsapp_number: whatsappNumber
          }
        }
      });
      if (result.error) throw result.error;
      return {
        user: normalizeSupabaseUser(result.data.user),
        needsEmailConfirmation: !result.data.session
      };
    },
    async signInWithEmailAndPassword(email, password) {
      const result = await client.auth.signInWithPassword({ email: email, password: password });
      if (result.error) throw result.error;
      return { user: normalizeSupabaseUser(result.data.user) };
    },
    async signOut() {
      const result = await client.auth.signOut();
      if (result.error) throw result.error;
    }
  };
}

function startFirebase() {
  const required = {
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.VITE_FIREBASE_APP_ID
  };
  const missing = Object.keys(required).filter(function (key) {
    return !required[key];
  });
  if (missing.length) {
    throw new Error("Missing Firebase environment values: " + missing.map(function (key) {
      return "VITE_FIREBASE_" + key.replace(/[A-Z]/g, function (letter) {
        return "_" + letter;
      }).toUpperCase();
    }).join(", "));
  }

  const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(required);
  const auth = app.auth();
  const database = app.firestore();

  window.smitadexDb = database;
  window.smitadexStorage = {
    async uploadProductImage(file, userId) {
      const path = "products/" + userId + "/" + Date.now() + "-" + Math.random().toString(36).slice(2);
      const reference = app.storage().ref(path);
      await reference.put(file, { contentType: file.type });
      return reference.getDownloadURL();
    }
  };
  window.smitadexFirebaseReady = true;
  window.smitadexServerTimestamp = function () {
    return firebase.firestore.FieldValue.serverTimestamp();
  };
  window.smitadexAuth = {
    onAuthStateChanged: auth.onAuthStateChanged.bind(auth),
    signInWithEmailAndPassword: auth.signInWithEmailAndPassword.bind(auth),
    signOut: auth.signOut.bind(auth),
    async createMarketplaceAccount(email, password, fullName, role, whatsappNumber) {
      const credential = await auth.createUserWithEmailAndPassword(email, password);
      try {
        await database.collection("users").doc(credential.user.uid).set({
          fullName: fullName,
          email: email,
          whatsappNumber: whatsappNumber,
          role: role,
          status: "active",
          createdAt: firebase.firestore.FieldValue.serverTimestamp()
        });
      } catch (error) {
        await auth.signOut();
        throw new Error("Your login was created but the seller profile could not be saved: " + error.message);
      }
      return { user: credential.user, needsEmailConfirmation: false };
    }
  };
}

function startSupabase() {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Supabase mode needs VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.");
  }

  const client = createClient(url, key);
  window.smitadexDb = makeSupabaseStore(client);
  window.smitadexAuth = makeSupabaseAuth(client);
  window.smitadexStorage = {
    async uploadProductImage(file, userId) {
      const path = userId + "/" + Date.now() + "-" + Math.random().toString(36).slice(2);
      const result = await client.storage.from("products").upload(path, file, {
        cacheControl: "3600",
        contentType: file.type,
        upsert: false
      });
      if (result.error) throw result.error;
      const publicUrl = client.storage.from("products").getPublicUrl(result.data.path);
      return publicUrl.data.publicUrl;
    }
  };
}

try {
  if (selectedBackend === "firebase") {
    startFirebase();
  } else if (selectedBackend === "supabase") {
    startSupabase();
  } else {
    throw new Error('VITE_DATA_BACKEND must be either "firebase" or "supabase".');
  }
  window.smitadexBackendReady = true;
} catch (error) {
  window.smitadexBackendError = error.message;
}

window.smitadexShowMessage = function (element, message, isError) {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("is-error", Boolean(isError));
  element.hidden = false;
};
