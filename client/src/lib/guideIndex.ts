export function parseGuides(source: string) {
  return source.replace(/\r\n/g, "\n").split(/^## /m).slice(1).flatMap(group => {
    const [heading, ...pages] = group.split(/^### /m);
    return pages.map(page => {
      const match = page.match(/^(.+?) \{#([a-z0-9-]+)\}\n/);
      if (!match) throw new Error("Missing guide ID in " + page.slice(0, 60));
      const [, title, id] = match;
      const body = page.slice(match[0].length).trim();
      return { section: heading.trim(), id, title, body, keywords: [id, heading, body].join(" ") };
    });
  });
}

export function publishGuides(source: string) {
  const base = "https://pay.railor.xyz/docs#";
  const guides = parseGuides(source);
  const ids = new Set(guides.map(g => g.id));
  if (guides.length !== ids.size) throw new Error("Duplicate guide IDs");
  for (const [, target] of source.matchAll(/\]\(#([\w-]+)\)/g)) {
    if (!ids.has(target)) throw new Error("Broken guide link " + target);
  }
  const index = ["# Railor Pay", "", "> Hosted stablecoin checkout, merchant APIs and signed webhooks.", "",
    "[Complete reference](https://pay.railor.xyz/llms-full.txt)"];
  for (const section of new Set(guides.map(g => g.section))) {
    index.push("", "## " + section, "");
    for (const guide of guides.filter(g => g.section === section)) {
      index.push("- [" + guide.title + "](" + base + guide.id + ")");
    }
  }
  return {
    "llms.txt": index.join("\n"),
    "llms-full.txt": source.replace(/\]\(#/g, "](" + base).replace(/\]\(\//g, "](https://pay.railor.xyz/").replace(/ \{#[\w-]+\}/g, ""),
  };
}
