const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { generate } = require("../scripts/generate-route-pages.cjs");

test("public routes expose unique readable HTML, canonical links and sitemap entries", t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "portfolio-pages-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const read = file => fs.readFileSync(path.join(root, file), "utf8");
    fs.copyFileSync(path.join(__dirname, "../wwwroot/index.html"), path.join(root, "index.html"));
    const home = read("index.html").replaceAll("\r\n", "\n");
    generate(root);
    assert.equal(read("index.html").replaceAll("\r\n", "\n"), home);
    const profile = JSON.parse(home.match(/type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.equal(profile.mainEntity.name, "Matthew Opie");
    assert.match(profile.mainEntity.homeLocation.name, /Boston/);
    assert.ok(fs.existsSync(path.join(__dirname, "../wwwroot", new URL(profile.mainEntity.image).pathname)));
    const sitemap = read("sitemap.xml");
    const titles = new Set();
    for (const route of ["", "resume", "portfolio", "cv", "cv/licenses", "onboarding", "typing", "pomodoro", "markdown"]) {
        const html = read(path.join(route, "index.html"));
        const url = "https://www.mattopie.com/" + route;
        assert.ok(sitemap.includes("<loc>" + url + "</loc>"));
        assert.ok(html.includes('rel="canonical" href="' + url + '"'));
        assert.equal(html.match(/rel="canonical"/g).length, 1);
        assert.equal(html.includes("ProfilePage"), route === "");
        assert.match(html, /<h1>.+<\/h1>/);
        assert.match(html, /<nav .*<a href=/);
        assert.match(html, /_framework\/blazor.webassembly.js/);
        titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
    }
    assert.equal(titles.size, 9);
    for (const file of ["404.html", "weather/index.html", "counter/index.html"])
        assert.match(read(file), /name="robots" content="noindex"/);
    assert.doesNotMatch(sitemap, /weather|counter|404/);
});
