"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { origin, pages, metadata } = require("../wwwroot/js/portfolio-search.js");

function escape(text) {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
}

function render(template, route) {
    const [title, description] = pages[route] || ["Matt Opie", "Explore software engineering projects and experience."];
    const tags = metadata(route);
    const head = ["<title>" + escape(title) + "</title>"];
    for (const [name, value] of Object.entries(tags)) {
        if (name === "profile") {
            head.push(`<script data-portfolio-meta type="application/ld+json">${value.replaceAll("<", "\\u003c")}</script>`);
        } else {
            head.push(`<meta data-portfolio-meta ${name.startsWith("og:") ? "property" : "name"}="${name}" content="${escape(value)}" />`);
        }
    }
    if (tags["og:url"]) head.push(`<link data-portfolio-meta rel="canonical" href="${tags["og:url"]}" />`);
    const links = route === "/portfolio"
        ? ["/", "/resume", "/cv", "/onboarding", "/pomodoro", "/typing", "/markdown"]
        : ["/", "/portfolio", "/resume", "/cv", "/onboarding"];
    const nav = links.filter(p => p !== route).map(p => {
        const label = { "/": "Matt Opie", "/portfolio": "Projects", "/resume": "Résumé" }[p] || pages[p][0].split(" · ")[0];
        return `<a href="${p}">${escape(label)}</a>`;
    }).join(" ");
    const evidence = route === "/" || route === "/resume"
        ? '<p>I lead development on an insurance platform built with .NET and Vue.js. At Johnson &amp; Johnson Vision, I co-invented a <a href="https://patents.google.com/patent/US12517006B2/en">patented inspection system for sealed contact lens packages</a>.</p>'
        : "";
    const intro = `<h1>${escape(title)}</h1>
            <p>${escape(description)}</p>${evidence}
            <nav aria-label="Portfolio">${nav}</nav>`;
    return template.replace(/<!-- search:start -->[^]*?<!-- search:end -->/, () =>
        "<!-- search:start -->\n    " + head.join("\n    ") + "\n    <!-- search:end -->")
        .replace(/<!-- intro:start -->[^]*?<!-- intro:end -->/, () =>
            "<!-- intro:start -->\n            " + intro + "\n            <!-- intro:end -->");
}

function generate(root) {
    const template = fs.readFileSync(path.join(root, "index.html"), "utf8");
    if (!template.includes("<!-- search:start -->") || !template.includes("<!-- intro:start -->"))
        throw new Error("Missing route template markers");
    for (const route of [...Object.keys(pages), "/weather", "/counter", "/404"]) {
        const file = route === "/404" ? path.join(root, "404.html") : path.join(root, route.slice(1), "index.html");
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, render(template, route));
    }
    const urls = Object.keys(pages).map(route => "  <url><loc>" + origin + route + "</loc></url>");
    fs.writeFileSync(path.join(root, "sitemap.xml"),
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        urls.join("\n") + "\n</urlset>\n");
}

if (require.main === module) generate(process.argv[2]);
module.exports = { generate, render };
