"use strict";

// Shared by the static route generator and Blazor navigation. Keep copy aligned with the pages.
const portfolioSearch = (() => {
    const origin = "https://www.mattopie.com";
    const pages = {
        "/": ["Matt Opie · Senior Software Engineer in Boston",
            "Matt Opie is a senior software engineer based in Boston, MA. Explore his work with .NET, C#, Vue.js, AI search and computer vision."],
        "/resume": ["Matt Opie · Software engineering résumé",
            "Boston-based senior software engineer Matthew Opie builds .NET APIs and Vue.js applications. His experience spans insurance, cloud systems and medical device manufacturing."],
        "/portfolio": ["Software engineering projects · Matt Opie",
            "Explore Matt Opie’s interactive projects, including a compliance search assistant with PDF citations and a browser-based computer vision playground."],
        "/cv": ["Computer vision playground · Matt Opie",
            "Compare 14 OpenCV filters on a sample or local photo, adjust edge detection and export the result. Camera access is optional."],
        "/onboarding": ["AI onboarding platform · Matt Opie",
            "Explore a compliance search demo that combines keyword and vector retrieval. Follow the tool calls and check responses against cited PDF pages."],
        "/pomodoro": ["Tomato Timer · Matt Opie",
            "Set independent focus and break timers, track completed sessions and optionally enable browser notifications."],
        "/typing": ["Typing speed test · Matt Opie",
            "Practice with literary passages, measure words per minute and accuracy, and review typing mistakes."],
        "/markdown": ["Markdown editor · Matt Opie",
            "Write Markdown, compare the live preview, copy rendered HTML or download the source."],
        "/cv/licenses": ["Computer vision licenses · Matt Opie",
            "Third-party licenses and attribution for the computer vision playground."]
    };
    const person = {
        "@type": "Person", "@id": origin + "/#matt-opie",
        name: "Matthew Opie", alternateName: "Matt Opie", jobTitle: "Senior Software Engineer",
        url: origin + "/", image: origin + "/images/matthew-opie.png",
        homeLocation: { "@type": "City", name: "Boston, Massachusetts" },
        sameAs: ["https://www.linkedin.com/in/matthew-opie/"],
        knowsAbout: ["C#", ".NET", "Vue.js", "Computer vision", "Retrieval-augmented generation"]
    };

    function metadata(path) {
        const page = pages[path];
        if (!page) return { robots: "noindex" };
        const [title, description] = page;
        const url = origin + path;
        const tags = { description, "og:title": title, "og:description": description,
            "og:url": url, "og:type": "website", "og:image": person.image, "og:image:alt": "Matt Opie",
            "twitter:card": "summary" };
        if (path === "/") {
            tags.profile = JSON.stringify({ "@context": "https://schema.org", "@type": "ProfilePage",
                url, mainEntity: person });
        }
        return tags;
    }

    function update() {
        const path = location.pathname.replace(/\/+$/, "") || "/";
        const tags = metadata(path);
        document.head.querySelectorAll("[data-portfolio-meta]").forEach(node => node.remove());
        for (const [name, value] of Object.entries(tags)) {
            const node = document.createElement(name === "profile" ? "script" : "meta");
            node.dataset.portfolioMeta = "";
            if (name === "profile") {
                node.type = "application/ld+json";
                node.textContent = value;
            } else {
                node.setAttribute(name.startsWith("og:") ? "property" : "name", name);
                node.content = value;
            }
            document.head.append(node);
        }
        if (tags["og:url"]) {
            const link = document.createElement("link");
            link.rel = "canonical";
            link.href = tags["og:url"];
            link.dataset.portfolioMeta = "";
            document.head.append(link);
        }
    }
    return { origin, pages, metadata, update };
})();

if (typeof module !== "undefined") module.exports = portfolioSearch;
else window.portfolioSearch = portfolioSearch;
