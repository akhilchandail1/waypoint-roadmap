/* Local development uses the stack from `supabase start`.
   For hosting, put your project values in .env and run scripts/build-env.mjs.
   Both are meant to be public: row level security protects the data.
   NEVER put a secret or service_role key in this file. */
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
/* Hosted values come from .env through scripts/build-env.mjs, which writes env.js. */
const ENV = window.ENV || {};
const HOSTED = {
  url: ENV.url || "",
  key: ENV.key || "",
  emailAuth: !!ENV.emailAuth,
  google: ENV.google !== false
};
window.CONFIG = LOCAL ? {
  url: "http://127.0.0.1:54321",
  key: "sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH",  // default local key
  emailAuth: true,
  google: false
} : HOSTED;
/* Never-expiring invite to the Waypoint server. Empty or non-Discord values hide the footer button. */
window.CONFIG.discord = ENV.discord || "https://discord.gg/aSGnaxbyVY";
