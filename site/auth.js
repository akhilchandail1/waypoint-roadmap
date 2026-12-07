/* Sign in and create account pages */
const isAuthHash = hash => /^#\/(login|signup)\b/.test(hash);

function authError(err) {
  const msg = {
    invalid_credentials: "That email and password don't match.",
    user_already_exists: "That email already has an account. Sign in instead.",
    weak_password: "Use a password of at least 8 characters.",
    email_address_invalid: "That email address isn't valid.",
    over_request_rate_limit: "Too many attempts. Wait a little and try again."
  }[err?.code];
  if (msg) return msg;
  console.error(err);
  return "That didn't go through. Check your connection and try again.";
}

function authPage(mode) {
  const join = mode === "signup";
  const title = join ? "Create account" : "Sign in";
  return {
    title,
    load: async (el, _arg, alive) => {
      await authReady;
      if (!alive()) return;
      if (me) { el.innerHTML = shell(head(title, `You're signed in as ${esc(me.name)}.`) + '<div class="empty"><a class="btn" href="#/profile">Go to your profile</a></div>'); return; }
      const email = !!sb && !!CONFIG.emailAuth, google = !!sb && !!CONFIG.google;
      el.innerHTML = shell(`${head(title, join ? "Create an account to sync progress and join the community." : "Sign in to sync progress and join the community.")}
        <div class="auth">
          <button type="button" class="btn ghost" ${google ? "data-google" : "disabled"}>Continue with Google${google ? "" : " (coming soon)"}</button>
          ${email || !sb ? `<p class="or"><span>or use email</span></p>
          <form class="form" novalidate>
            ${join ? '<label class="field">Name<input name="name" maxlength="60" autocomplete="name" required></label>' : ""}
            <label class="field">Email<input name="email" type="email" autocomplete="email" required></label>
            <label class="field">Password<input name="password" type="password" autocomplete="${join ? "new-password" : "current-password"}" required></label>
            <p class="error" role="alert">${sb ? "" : "Accounts aren't connected yet."}</p>
            <button class="btn" ${email ? "" : "disabled"}>${join ? "Create account" : "Sign in"}</button>
          </form>` : ""}
          ${email ? `<p class="hint">${join ? 'Already have an account? <a href="#/login">Sign in</a>' : 'New here? <a href="#/signup">Create an account</a>'}</p>` : ""}
        </div>`);
      el.querySelector("[data-google]")?.addEventListener("click", signIn);
      el.querySelector("form")?.addEventListener("submit", async e => {
        e.preventDefault();
        if (!email) return;
        const form = e.target, f = form.elements, error = form.querySelector(".error"), button = form.querySelector("button");
        const address = f.email.value.trim(), password = f.password.value, name = join ? f.name.value.trim() : "";
        error.textContent = join && !name ? "Enter your name." : !f.email.validity.valid || !address ? "Enter a valid email address." : !password ? "Enter your password." : join && password.length < 8 ? "Use a password of at least 8 characters." : "";
        if (error.textContent) return;
        button.disabled = true;
        try {
          const { data, error: failed } = join
            ? await sb.auth.signUp({ email: address, password, options: { data: { full_name: name } } })
            : await sb.auth.signInWithPassword({ email: address, password });
          if (failed) throw failed;
          if (!data.session) error.textContent = "Check your email to confirm your account, then sign in.";
        } catch (err) { error.textContent = authError(err); button.disabled = false; }
      });
    }
  };
}
PAGES.login = authPage("login");
PAGES.signup = authPage("signup");
