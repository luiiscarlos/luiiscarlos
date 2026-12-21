// Builds assets/stats.svg: last-year contribution map + most used languages.
// Usage: GITHUB_TOKEN=... node .github/scripts/stats.mjs   (or: --fixture data.json)
import { readFileSync, writeFileSync } from "node:fs";

const USER = "luiiscarlos";
const OUT = new URL("../../assets/stats.svg", import.meta.url);
const font = (w) => readFileSync(new URL(`archivo-${w}.woff2`, import.meta.url)).toString("base64");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function load() {
  const i = process.argv.indexOf("--fixture");
  if (i > -1) return JSON.parse(readFileSync(process.argv[i + 1], "utf8"));
  const query = `query($login:String!){user(login:$login){
    contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{contributionCount date}}}}
    repositories(first:100,ownerAffiliations:OWNER,isFork:false){nodes{languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}}}`;
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables: { login: USER } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors ?? json));
  const u = json.data.user;
  const cal = u.contributionsCollection.contributionCalendar;
  const langs = {};
  for (const r of u.repositories.nodes)
    for (const e of r.languages.edges) langs[e.node.name] = (langs[e.node.name] ?? 0) + e.size;
  return {
    total: cal.totalContributions,
    weeks: cal.weeks.map((w) => w.contributionDays.map((d) => d.contributionCount)),
    langs: Object.entries(langs),
  };
}

// Luis's block dragon from luisworks.dev, projected from its 3D model into a pixel grid (dragon.txt).
// Greys are lifted a little from the 3D colours so the black dragon still reads on a black card.
const DCOL = { m: "#232325", a: "#2c2c2e", c: "#313133", b: "#3a3a3d", o: "#6b6b70", s: "#86868b", h: "#9a9aa0", l: "#a0a0a6", w: "#b8b8be", E: "#7b3fd0" };
const DRAGON = (() => {
  const px = 2.5;
  let out = "";
  readFileSync(new URL("dragon.txt", import.meta.url), "utf8").trim().split("\n").forEach((row, y) => {
    // merge runs of the same colour into one rect to keep the SVG small
    for (let x = 0; x < row.length; ) {
      let e = x;
      while (e < row.length && row[e] === row[x]) e++;
      if (DCOL[row[x]]) out += `<rect x="${x * px}" y="${y * px}" width="${(e - x) * px + 0.3}" height="${px + 0.3}" fill="${DCOL[row[x]]}"/>`;
      x = e;
    }
  });
  return out;
})();

// SMIL values/keyTimes that rest at `base` and spike to `peak` at each event time (0..1).
// SMIL, not CSS: GitHub shows these SVGs through <img>, where CSS animations don't run.
function flash(events, base, peak, w = 0.01, tail = 6) {
  const pts = [[0, base], [1, base]];
  for (const t of events) pts.push([Math.max(0, t - w), base], [t, peak], [Math.min(1, t + w * tail), base]);
  pts.sort((a, b) => a[0] - b[0]);
  const keys = [], vals = [];
  for (const [t, v] of pts) {
    if (keys.length && t - keys.at(-1) < 1e-4) continue;
    keys.push(t); vals.push(v);
  }
  keys[keys.length - 1] = 1;
  return `values="${vals.join(";")}" keyTimes="${keys.map((k) => k.toFixed(4)).join(";")}"`;
}

function render({ total, weeks, langs }) {
  const W = 1280, cell = 13, gap = 3, step = cell + gap, x0 = 48, y0 = 168;
  const max = Math.max(1, ...weeks.flat());
  const shade = (n) => (n === 0 ? 0.08 : 0.25 + 0.75 * Math.sqrt(n / max));
  const mapW = weeks.length * step;

  // the dragon flies left to right above the map; its fire lights each column as it passes
  const DUR = 11, DW = 55 * 2.5, mouth = DW + 16;
  const fromX = x0 - 10, toX = x0 + mapW - DW + 10, lane = y0 - 92;
  const flyStart = 0.06, flyEnd = 0.94; // fraction of the loop spent crossing (fades at both ends)
  let map = "";
  weeks.forEach((days, wi) => {
    const cx = x0 + wi * step + cell / 2;
    const t = flyStart + ((cx - mouth - fromX) / (toX - fromX)) * (flyEnd - flyStart);
    let col = "", glow = "";
    // the calendar starts on a Sunday, so only the last week can be partial (top-aligned)
    days.forEach((n, di) => {
      const y = y0 + di * step, x = x0 + wi * step;
      col += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="#fff" fill-opacity="${shade(n).toFixed(2)}"/>`;
      glow += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3" fill="#fff"/>`;
    });
    map += col;
    if (t > flyStart && t < flyEnd)
      map += `<g opacity="0"><animate attributeName="opacity" ${flash([t], 0, 0.7)} dur="${DUR}s" repeatCount="indefinite"/>${glow}</g>`;
  });
  const fire = [[0, 0, "#f5e23a"], [4, 3, "#ffb020"], [8, 6, "#ff6a00"], [3, 6, "#ffb020"], [11, 10, "#e10600"], [6, 10, "#ff6a00"]]
    .map(([dx, dy, c], i) => `<rect x="${DW + 2 + dx * 2.5}" y="${54 + dy * 2.5}" width="5" height="5" fill="${c}"><animate attributeName="opacity" values="1;.2;1" dur="${0.25 + i * 0.05}s" repeatCount="indefinite"/></rect>`)
    .join("");
  const dragon = `<g><animateMotion path="M${fromX} ${lane} L${toX} ${lane}" keyPoints="0;0;1;1" keyTimes="0;${flyStart};${flyEnd};1" calcMode="linear" dur="${DUR}s" repeatCount="indefinite"/>
<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;${flyStart};${flyEnd};1" dur="${DUR}s" repeatCount="indefinite"/>
<g><animateTransform attributeName="transform" type="translate" values="0 0;0 -6;0 0" dur="1.6s" repeatCount="indefinite"/>${DRAGON}${fire}</g></g>`;

  const sum = langs.reduce((a, [, b]) => a + b, 0) || 1;
  const sorted = langs.sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 5);
  const rest = sorted.slice(5).reduce((a, [, b]) => a + b, 0);
  if (rest) top.push(["Other", rest]);
  const lx = x0 + mapW + 64, lw = W - 48 - lx;
  let bar = "", list = "", bx = lx;
  top.forEach(([name, size], i) => {
    const op = (1 - i * 0.16).toFixed(2), pct = (size / sum) * 100;
    const w = Math.max(2, (lw * size) / sum);
    bar += `<rect x="${bx.toFixed(1)}" y="${y0}" width="${(w - 2).toFixed(1)}" height="10" rx="2" fill="#fff" fill-opacity="${op}"/>`;
    bx += w;
    const ly = y0 + 40 + i * 22;
    list += `<circle cx="${lx + 5}" cy="${ly - 5}" r="5" fill="#fff" fill-opacity="${op}"/>
<text class="l" x="${lx + 20}" y="${ly}">${esc(name)}</text><text class="l g" x="${W - 48}" y="${ly}" text-anchor="end">${pct.toFixed(1)}%</text>`;
  });
  const H = Math.max(y0 + 7 * step, y0 + 40 + top.length * 22) + 40;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${total} contributions in the last year; top languages: ${esc(top.map((t) => t[0]).join(", "))}">
<style>@font-face{font-family:Archivo;font-weight:400;src:url(data:font/woff2;base64,${font(400)}) format('woff2')}@font-face{font-family:Archivo;font-weight:600;src:url(data:font/woff2;base64,${font(600)}) format('woff2')}
text{font-family:Archivo,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;fill:#fff}.k{font-size:13px;letter-spacing:1.5px;fill:#8d8d8d}.l{font-size:15px}.g{fill:#8d8d8d}</style>
<rect width="${W}" height="${H}" rx="20" fill="#000"/>
<text x="${x0}" y="64" font-size="30" font-weight="600" letter-spacing="-.5">${total.toLocaleString("en-US")} <tspan class="g" font-weight="400" font-size="18">contributions in the last year</tspan></text>
<text class="k" x="${lx}" y="${y0 - 26}">LANGUAGES</text>
${map}${bar}${list}
${dragon}
</svg>`;
}

const data = await load();
const svg = render(data);
console.assert(svg.includes("</svg>") && data.weeks.length > 0, "stats svg looks empty");
writeFileSync(OUT, svg);
console.log(`stats.svg: ${data.total} contributions, ${data.langs.length} languages`);
