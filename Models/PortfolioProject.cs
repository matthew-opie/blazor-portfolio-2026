namespace blazor_portfolio_2026.Models;

public sealed record PortfolioProject(string Path, string Name, string Category, string Summary,
    string[] Technologies, string[] Notes, bool Featured = false)
{
    public bool Matches(string filter, string query)
    {
        if (filter != "All" && filter != Category) return false;
        var term = query.Trim();
        return term.Length == 0 || Name.Contains(term, StringComparison.OrdinalIgnoreCase)
            || Summary.Contains(term, StringComparison.OrdinalIgnoreCase)
            || Category.Contains(term, StringComparison.OrdinalIgnoreCase)
            || Technologies.Any(tag => tag.Contains(term, StringComparison.OrdinalIgnoreCase));
    }

    public static IReadOnlyList<PortfolioProject> All { get; } =
    [
        new("/onboarding", "AI onboarding platform", "AI & vision",
            "Ask a compliance question, trace the tools that ran, and check the answer against the cited PDF pages.",
            [".NET 10", "AWS Lambda", "Hybrid RAG", "Qdrant", "DynamoDB", "SSE streaming", "SQS", "MCP", "RAGAS", "Blazor WASM", "OpenAI"],
            ["The Blazor dashboard streams answers from a Lambda Function URL. An independent SQS worker extracts text from S3 uploads and builds embeddings so indexing stays off the query path.",
             "Each of ten institutional tenants has a separate S3 prefix, Qdrant collection and DynamoDB partition. Regression checks compare position limits and ticker restrictions across tenants."], true),
        new("/cv", "Computer vision playground", "AI & vision",
            "Try edge detection on a sample portrait, then adjust the thresholds to see which details survive. No camera required.",
            ["OpenCV.js", "TensorFlow.js", "WebAssembly", "COCO-SSD", ".NET Blazor", "JS interop", "MediaPipe"],
            ["Photo mode resizes local images to at most 960 pixels on the longest side. This bounds the working image size for OpenCV while keeping the original file on your device.",
             "Color detection ranks contours by fill density. A minimum threshold rejects weak matches, and exponential smoothing reduces jitter in the bounding boxes.",
             "Template matching checks several scales and angles up to 90 degrees. Expanding the canvas keeps the rotated template intact, and a polygon follows its outline.",
             "COCO-SSD runs asynchronously through TensorFlow.js and WebGL so the video can update between detections."], true),
        new("/", "mattopie.com", "Web", "This portfolio brings the demos together in one Blazor WebAssembly application.",
            [".NET 10", "Blazor", "AWS S3", "GitHub Actions", "Cloudflare DNS", "HTML5", "CSS3"],
            ["I use C# for page state and JavaScript interop for browser APIs. A push to main triggers a GitHub Actions deployment to S3. Cloudflare handles DNS and edge caching."]),
        new("/pomodoro", "Tomato Timer", "Tools", "Set independent focus and break lengths and track completed focus minutes.",
            [".NET Blazor", "C#", "JS interop", "Web Notifications API"],
            ["Each mode keeps its own progress. A deadline keeps the ring and countdown in sync when background tabs miss ticks. Every fourth focus session suggests a long break."]),
        new("/typing", "Typing speed test", "Tools", "Review missed words alongside your speed and accuracy, then try the same passage again.",
            [".NET Blazor", "C#", "JS interop", "JSON"],
            ["A shuffled queue of public-domain passages avoids repeats until the list runs out. Character-level scoring supports corrections to previous words and counts a partial word at the deadline."]),
        new("/markdown", "Markdown previewer", "Tools", "Download the Markdown source or copy the rendered HTML from a live, split-pane editor.",
            [".NET Blazor", "C#", "Markdig", "JS interop"],
            ["Markdig renders tables, task lists, autolinks and fenced code blocks. The toolbar wraps selected text, and switching between Write, Split and Preview preserves the original editor."])
    ];
}
