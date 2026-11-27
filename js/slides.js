// Slide templates, shared by the admin previews and the TV player.
// Every slide is drawn on a 1920x1080 stage and scaled to fit.
const GNN = (() => {
  const DEPTS = {
    supplements: { label: "Supplements", bg: "#E4AE8C", ink: "#273116" },
    beauty: { label: "Beauty", bg: "#E1D8EB", ink: "#273116" },
    grocery: { label: "Grocery", bg: "#CDCF90", ink: "#273116" },
    home: { label: "Home", bg: "#540316", ink: "#F5F5E8" },
    none: { label: "", bg: "#F5F5E8", ink: "#273116" },
  };

  const TEMPLATES = {
    product: {
      name: "Product",
      hint: "One product with its price and the brand that makes it.",
      fields: ["department", "badge", "title", "text", "description", "price", "was_price", "unit", "image", "sponsor_name", "sponsor_logo"],
    },
    sale: {
      name: "Sale or offer",
      hint: "A store-wide or department deal. Big offer, short line, dates.",
      fields: ["department", "badge", "title", "text", "description", "image", "sponsor_name", "sponsor_logo"],
    },
    event: {
      name: "Event",
      hint: "A talk, sampling day or class, with the date and time.",
      fields: ["badge", "title", "event_day", "event_month", "time", "place", "description", "image", "sponsor_name", "sponsor_logo"],
    },
    brand: {
      name: "Featured company",
      hint: "Put one brand or company in the spotlight.",
      fields: ["department", "badge", "sponsor_name", "sponsor_logo", "title", "description", "image"],
    },
    message: {
      name: "Store message",
      hint: "A photo with a headline: services, rewards, hours, news.",
      fields: ["badge", "title", "text", "description", "image"],
    },
  };

  const FIELD_LABELS = {
    department: "Department colour",
    badge: "Small label on top (e.g. New on the shelf)",
    title: "Headline",
    text: "Short line under the headline",
    description: "Description",
    price: "Price (e.g. 24.99)",
    was_price: "Regular price, if on sale",
    unit: "Size (e.g. 120 capsules)",
    image: "Photo",
    sponsor_name: "Company name",
    sponsor_logo: "Company logo",
    event_day: "Event day (e.g. 12)",
    event_month: "Event month (e.g. Dec)",
    time: "Time (e.g. 7:00 to 8:30 pm)",
    place: "Where (e.g. In store)",
  };

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (p) => {
    const n = parseFloat(String(p).replace(/[^0-9.]/g, ""));
    if (isNaN(n)) return esc(p);
    const [d, c] = n.toFixed(2).split(".");
    return `<span class="cur">$</span>${d}<span class="cents">.${c}</span>`;
  };
  const img = (url, cls = "") => (url ? `<div class="photo ${cls}" style="background-image:url('${esc(url)}')"></div>` : "");
  const sponsor = (s, label = "Featured brand") =>
    s.sponsor_logo || s.sponsor_name
      ? `<div class="sponsor"><span class="kicker">${label}</span>${
          s.sponsor_logo ? `<img src="${esc(s.sponsor_logo)}" alt="${esc(s.sponsor_name)}">` : `<span class="wordmark">${esc(s.sponsor_name)}</span>`
        }</div>`
      : "";
  const footer = (dark) =>
    `<footer><img src="img/logo-${dark ? "white" : "forest"}.png" alt="Good + Natural"><span>A healthier you starts here.</span></footer>`;
  const badge = (s) => (s.badge ? `<span class="badge">${esc(s.badge)}</span>` : "");

  // The hero circle every template shares: a cut-out PNG floats on a plinth, a photo fills the circle,
  // otherwise `fallback` (a seal, a date, a logo) sits on the plinth.
  const isCut = (u) => /\.png($|\?)/i.test(u || "");
  function hero(s, side, fallback = "") {
    const inner = !s.image
      ? `<div class="disc fill">${fallback}</div>`
      : isCut(s.image)
      ? `<div class="disc"></div><img class="cut" src="${esc(s.image)}" alt="${esc(s.title || s.sponsor_name)}"><div class="floor"></div>`
      : `<div class="disc photo" style="background-image:url('${esc(s.image)}')"></div>`;
    return `<div class="hero ${side}">${inner}</div>`;
  }
  const price = (s) =>
    s.price
      ? `<div class="price">${/^\s*from/i.test(s.price) ? `<span class="from">From</span>` : ""}<span class="now">${money(s.price)}</span>${
          s.was_price ? `<span class="was">Reg. $${esc(String(s.was_price).replace(/^\$/, ""))}</span>` : ""
        }${s.unit ? `<span class="unit">${esc(s.unit)}</span>` : ""}</div>`
      : "";
  const lines = (s) =>
    `<h1>${esc(s.title)}</h1>${s.text ? `<p class="sub">${esc(s.text)}</p>` : ""}${s.description ? `<p class="desc">${esc(s.description)}</p>` : ""}`;
  const logo = (s) =>
    s.sponsor_logo ? `<img class="logo" src="${esc(s.sponsor_logo)}" alt="${esc(s.sponsor_name)}">` : `<span class="wordmark">${esc(s.sponsor_name)}</span>`;
  // "20% off all vitamins" -> a 20% OFF seal; anything else -> the mortar and pestle
  function seal(title) {
    const m = String(title || "").match(/(\d+\s?%|\$\d+(\.\d\d)?)\s*off/i) || String(title || "").match(/^(buy \d+)/i);
    return m ? `<div class="seal"><b>${esc(m[1].replace(/\s(?=%)/, ""))}</b><span>${/off/i.test(m[0]) ? "off" : "get 1 free"}</span></div>` : `<img class="mark" src="img/mark-lime.png" alt="">`;
  }

  function render(s) {
    const d = DEPTS[s.department] || DEPTS.none;
    const vars = `--dept:${d.bg};--ink:${d.ink}`;
    const dark = d.ink !== "#273116";
    const dc = ` d-${DEPTS[s.department] ? s.department : "none"}`;
    switch (s.type) {
      case "product":
        return `<div class="slide t-product${dc}" style="${vars}">
          ${hero(s, "left", `<div class="brandname">${s.sponsor_logo ? logo(s) : `<span>${esc(s.sponsor_name || s.title)}</span>`}</div>`)}
          <div class="copy">${badge(s)}${d.label ? `<span class="dept">${d.label}</span>` : ""}${s.image ? sponsor(s) : ""}${lines(s)}${price(s)}</div>
          ${footer(dark)}</div>`;
      case "sale":
        return `<div class="slide t-sale${dc}" style="${vars}">
          <div class="copy">${badge(s)}${sponsor(s, "With")}${lines(s)}</div>
          ${hero(s, "right", seal(s.title))}
          ${footer(true)}</div>`;
      case "event": {
        const date = s.event_day || s.event_month ? `<b>${esc(s.event_day)}</b><span>${esc(s.event_month)}</span>` : "";
        return `<div class="slide t-event">
          <div class="copy">${badge(s)}${sponsor(s, "With")}<h1>${esc(s.title)}</h1>
            <div class="meta">${s.time ? `<span>${esc(s.time)}</span>` : ""}${s.place ? `<span>${esc(s.place)}</span>` : ""}</div>
            ${s.description ? `<p class="desc">${esc(s.description)}</p>` : ""}</div>
          ${hero(s, "right", `<div class="bigdate">${date}</div>`)}
          ${s.image && date ? `<div class="datebadge">${date}</div>` : ""}
          ${footer(true)}</div>`;
      }
      case "brand":
        return `<div class="slide t-brand${dc}" style="${vars}">
          <div class="copy">${s.badge ? badge(s) : `<span class="badge">This month's featured brand</span>`}${lines(s)}</div>
          ${hero(s, "right", `<div class="brandname">${logo(s)}</div>`)}
          ${s.image ? `<div class="logoplate">${logo(s)}</div>` : ""}
          ${footer(dark)}</div>`;
      default: // message
        return `<div class="slide t-message">
          <div class="copy">${badge(s)}${lines(s)}</div>
          ${hero(s, "right", `<img class="mark" src="img/mark-lime.png" alt="">`)}
          ${footer(true)}</div>`;
    }
  }

  // Scheduling: a slide shows only if switched on and today is inside its dates.
  function isLive(s, now = new Date()) {
    if (s.active === false) return false;
    const p = (n) => String(n).padStart(2, "0");
    const today = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`; // local date, not UTC
    if (s.start && today < s.start) return false;
    if (s.end && today > s.end) return false;
    return true;
  }

  // Fit a 1920x1080 stage inside any box.
  function fit(stage, box) {
    const k = Math.min(box.clientWidth / 1920, box.clientHeight / 1080);
    stage.style.transform = `scale(${k})`;
  }

  return { DEPTS, TEMPLATES, FIELD_LABELS, render, isLive, fit, esc };
})();
