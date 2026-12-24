// Local, read-only reminders. No shell, network, filesystem, credentials, or tool permission changes.
let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", c => { if (raw.length < 65536) raw += c; });
process.stdin.on("end", () => {
  let event;
  try { event = JSON.parse(raw || "{}"); } catch { return; }
  const kind = event.hook_event_name;
  if (kind === "SessionStart") {
    console.log(JSON.stringify({hookSpecificOutput:{hookEventName:"SessionStart",additionalContext:"Portfolio ECC: read AGENTS.md; apply relevant skills and local verification. Never deploy or call live billable APIs without authorization."}}));
  } else if (kind === "PostToolUse") {
    const path = String(event.tool_input?.file_path || "").replaceAll("\\","/");
    if (/\.(cs|razor|css|js|csproj)$/i.test(path)) {
      console.log(JSON.stringify({hookSpecificOutput:{hookEventName:"PostToolUse",additionalContext:"Before finishing meaningful source edits, run the scoped local verification and report any skipped tests. Do not run production endpoint scripts."}}));
    }
  }
});
