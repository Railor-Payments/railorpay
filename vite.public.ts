import { createServer, type Plugin, type ViteDevServer } from "vite";
import path from "node:path";
import { readFile } from "node:fs/promises";

const origin = "https://pay.railor.xyz";
export type PublicPage = {
  path: string;
  title: string;
  description: string;
  component: string;
  html: string;
  markdown: string;
  reviewed?: string;
};
type Documents = {
  pages: PublicPage[];
  guides: { "llms.txt": string; "llms-full.txt": string };
};

const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const filename = (page: PublicPage) => page.path.slice(1) || "index";

function assets({pages, guides}: Documents) {
  const files = new Map<string, string>();
  const links: string[] = [];
  for (const page of pages) {
    const md = filename(page) + ".md";
    if (files.has(md) || !page.html.includes("<h1")) throw Error("Invalid public page: " + page.path);
    files.set(md, page.markdown.trim() + "\n\n[Original page](" + origin + page.path + ")\n");
    links.push("- [" + page.title + "](" + origin + "/" + md + ")");
  }
  files.set("llms.txt", guides["llms.txt"] + "\n\n## Public pages in Markdown\n\n" + links.join("\n") + "\n");
  files.set("llms-full.txt", guides["llms-full.txt"] + "\n\n## More public resources\n\n" + links.join("\n") + "\n");
  files.set("sitemap.xml", [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...pages.map(page => "  <url><loc>" + escape(origin + page.path) + "</loc>" + (page.reviewed ? "<lastmod>" + page.reviewed + "</lastmod>" : "") + "</url>"),
    "</urlset>", "",
  ].join("\n"));
  files.set("robots.txt", ["User-agent: *", "Allow: /",
    ...["admin", "api/", "dashboard", "checkout/", "customer", "invoice/", "qr/", "developers/", "login"]
      .map(prefix => "Disallow: /" + prefix),
    "", "Sitemap: " + origin + "/sitemap.xml", ""].join("\n"));
  return files;
}

function documentHtml(template: string, page?: PublicPage, styles = "") {
  const base = template
    .replace(/<meta name="description"[^>]*>/, "")
    .replace(/<meta property="og:title"[^>]*>/, "")
    .replace(/<script type="application\/ld\+json">.*?<\/script>/, "");
  if (!page) return base.replace(/<title>.*?<\/title>/, '<title>Railor Pay</title><meta name="robots" content="noindex,nofollow">');
  const title = escape(page.title);
  const description = escape(page.description);
  const url = origin + page.path;
  const publisher = { "@type":"Organization", "@id":origin + "/#organization", name:"Railor Pay", alternateName:["ArcPay Systems","Arc Pay"], url:origin, logo:origin + "/brand/railor-pay-mark.svg" };
  const schema = JSON.stringify({
    "@context":"https://schema.org", "@graph":[publisher, {
      "@type":page.path === "/docs" ? "TechArticle" : "WebPage", name: page.title, description:page.description,
      url, dateModified:page.reviewed, inLanguage:"en", publisher:{"@id":publisher["@id"]},
    }],
  }).replaceAll("<","\\u003c");
  const head = `<title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" type="text/markdown" href="${origin}/${filename(page)}.md">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${url}">
  <meta property="og:type" content="website">
  <meta property="og:image" content="${origin}/brand/share.jpg">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="A railway line leading to a large coin at dusk, with the words Get paid in stablecoins">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${schema}</script>`;
  return base.replace(/<title>.*?<\/title>/, () => head)
    .replace("</head>", () => styles + "</head>")
    .replace('<div id="root"></div>', () => '<div id="root">' + page.html + "</div>");
}

async function render(server: ViteDevServer): Promise<Documents> {
  const mod = await server.ssrLoadModule(path.resolve(server.config.root, "../script/renderPublic.tsx"));
  return mod.renderPublic();
}

export function publicDocuments(): Plugin {
  let root = "";
  return {
    name: "railor-pay-public-documents",
    enforce: "post",
    configResolved(config) { root = config.root; },
    async generateBundle(_, bundle) {
      const index = bundle["index.html"];
      if (!index || index.type !== "asset") this.error("Missing application shell");
      const template = String(index.source);
      const ssr = await createServer({
        configFile: false, root, publicDir: false, appType:"custom",
        server: {middlewareMode:true, hmr:false, watch:null},
        esbuild: {jsx:"automatic"},
        resolve: {alias: {"@":path.resolve(root,"src"), "@shared":path.resolve(root,"../shared")}},
        optimizeDeps: {noDiscovery:true, include:[]},
      });
      try {
        const docs = await render(ssr);
        const emit = (fileName: string, source:string) => this.emitFile({type:"asset", fileName, source});
        for (const [fileName, text] of assets(docs)) emit(fileName, text);
        emit("app-shell.html", documentHtml(template));
        for (const page of docs.pages) {
          // Include the lazy route's own styles and its statically imported CSS before JS executes.
          const css = new Set<string>();
          const visited = new Set<string>();
          const collect = (id: string) => {
            const chunk = bundle[id];
            if (!chunk || chunk.type !== "chunk" || visited.has(id)) return;
            visited.add(id);
            chunk.imports.forEach(collect);
            chunk.viteMetadata?.importedCss.forEach(file => css.add(file));
          };
          for (const chunk of Object.values(bundle)) {
            if (chunk.type === "chunk" && chunk.name === page.component) collect(chunk.fileName);
          }
          const styles = [...css].filter(file => !template.includes(file)).map(file => '<link rel="stylesheet" href="/' + file + '">').join("\n");
          const html = documentHtml(template, page, styles);
          if (page.path === "/") index.source = html;
          else emit(filename(page) + ".html", html);
        }
      } finally {
        await ssr.close();
      }
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        const route = req.url?.split("?")[0].replace(/\/$/, "") || "/index";
        if (/^\/(?:index|pricing|docs|(?:compare|guides|legal|tools)\/[a-z0-9-]+)$/.test(route)) {
          res.setHeader("Vary", "Accept");
          req.url = route + (req.headers.accept?.startsWith("text/markdown") ? ".md" : ".html");
        } else if (!route.includes(".") && !route.startsWith("/assets/")) {
          req.url = "/app-shell.html";
        }
        next();
      });
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = req.url?.split("?")[0] || "/";
        if (!/^\/(?:$|docs$|pricing$|(?:compare|guides|legal|tools)\/[a-z0-9-]+$|[a-z0-9/-]+\.(?:md|txt|xml)$)/.test(pathname)) return next();
        try {
          const docs = await render(server);
          const page = docs.pages.find(p => p.path === pathname);
          const file = page && req.headers.accept?.startsWith("text/markdown") ? filename(page) + ".md" : pathname.slice(1);
          const text = assets(docs).get(file);
          res.setHeader("Vary", "Accept");
          if (text) {
            res.setHeader("Content-Type", (file.endsWith(".md") ? "text/markdown" : file.endsWith(".xml") ? "application/xml" : "text/plain") + "; charset=utf-8");
            return res.end(text);
          }
          if (!page) return next();
          const shell = await readFile(path.join(root, "index.html"), "utf8");
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(documentHtml(await server.transformIndexHtml(pathname, shell), page));
        } catch (error) { next(error); }
      });
    },
  };
}
