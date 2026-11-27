// Demo build only: stands in for server.py so the app runs on a static host (GitHub Pages).
// Slides and sign-in live in this browser's localStorage; nothing is sent anywhere.
(() => {
  const SLIDES = "gnn-demo-slides", AUTH = "gnn-demo-auth", SECS = "gnn-demo-seconds", ADV = "gnn-demo-advertisers", PLAYS = "gnn-demo-plays", STORE = "gnn-demo-store";
  const seed = async (k, file) => JSON.parse(get(k) || (await (await real(file)).text()));
  const day = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const real = window.fetch.bind(window);
  const get = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (_) { return false; } };
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });

  window.gnnDemoReset = () => { try { [SLIDES, SECS, ADV, PLAYS, STORE].forEach((k) => localStorage.removeItem(k)); } catch (_) {} location.reload(); };

  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const m = url.pathname.match(/\/api\/([\w-]+)$/);
    if (!m) return real(input, init);
    let body = {};
    try { body = init.body ? JSON.parse(init.body) : {}; } catch (_) {}
    const authed = get(AUTH) === "1";
    if (m[1] === "login") {
      if (String(body.username || "").trim().toLowerCase() === "admin" && body.password === "goodnatural") { set(AUTH, "1"); return json({ ok: true }); }
      return json({ error: "That username or password is not right." }, 401);
    }
    if (!authed) return json({ error: "login" }, 401);
    switch (m[1]) {
      case "slides":
        if (init.method === "POST") {
          if (!set(SLIDES, JSON.stringify(body.slides))) return json({ error: "This browser is out of room for the demo. Try a smaller image." }, 400);
          set(SECS, String(body.default_seconds || 10));
          if (Array.isArray(body.advertisers)) set(ADV, JSON.stringify(body.advertisers));
          return json({ ok: true });
        }
        return json({ slides: await seed(SLIDES, "slides.json"), advertisers: await seed(ADV, "advertisers.json"), default_seconds: Number(get(SECS)) || 10 });
      case "plays":
        return json(await seed(PLAYS, "plays.json"));
      case "played": {
        const p = await seed(PLAYS, "plays.json"), id = String(body.id || "");
        if (id) { (p[id] ||= {})[day()] = (p[id][day()] || 0) + 1; set(PLAYS, JSON.stringify(p)); }
        return json({ ok: true });
      }
      case "settings": {
        const st = JSON.parse(get(STORE) || '{"store_name":"Good + Natural"}');
        if (init.method === "POST") { delete body.smtp_password; set(STORE, JSON.stringify({ ...st, ...body })); return json({ ok: true }); }
        return json({ ...st, smtp_ready: false });
      }
      case "send-proof":
        return json({ error: "This demo can't send email. In the full version it sends from the store's own email account. For now, download the PDF or open an email draft." }, 400);
      case "upload":
        return json({ url: body.dataUrl });
      case "cutout":
        return json({ error: "Background removal runs in the full version on the store's computer. In this demo, upload a PNG with a see-through background." }, 400);
      case "password":
        return json({ error: "The demo sign-in can't be changed. In the full version this is where staff set their own." }, 400);
      case "logout":
        try { localStorage.removeItem(AUTH); } catch (_) {}
        return json({ ok: true });
    }
    return json({ error: "not found" }, 404);
  };
})();
