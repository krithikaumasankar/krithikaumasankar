import { writeFile, mkdir } from "node:fs/promises";

const USER = process.env.GH_USER || "krithikaumasankar";
const TOKEN = process.env.GITHUB_TOKEN;

const QUERY = `
query($login: String!) {
  user(login: $login) {
    followers { totalCount }
    following { totalCount }
    repositories(privacy: PUBLIC) { totalCount }
    contributionsCollection {
      totalCommitContributions
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

async function fetchUser() {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: {
      Authorization: `bearer ${TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: QUERY, variables: { login: USER } }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.user;
}

// Longest run of days with contributions, and the current run.
// Today is skipped if it has no contributions yet, so the streak doesn't reset early.
function streaks(weeks) {
  const days = weeks
    .flatMap((w) => w.contributionDays)
    .sort((a, b) => a.date.localeCompare(b.date));

  let longest = 0;
  let run = 0;
  for (const d of days) {
    if (d.contributionCount > 0) {
      run++;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }

  let current = 0;
  let i = days.length - 1;
  if (i >= 0 && days[i].contributionCount === 0) i--;
  for (; i >= 0 && days[i].contributionCount > 0; i--) current++;

  return { current, longest };
}

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

const FONT = "Segoe UI, Helvetica, Arial, sans-serif";

function cell(x, label, value, sub) {
  const cx = x + 87;
  return `
<rect x="${x}" y="86" width="174" height="120" rx="14" fill="#2A2445" stroke="#3A2F63"/>
<text x="${cx}" y="118" text-anchor="middle" font-family="${FONT}" font-size="15" fill="#B79CFF">${esc(label)}</text>
<text x="${cx}" y="166" text-anchor="middle" font-family="${FONT}" font-size="36" font-weight="700" fill="#FFFFFF">${esc(value)}</text>
<text x="${cx}" y="192" text-anchor="middle" font-family="${FONT}" font-size="13" fill="#CFC6F0">${esc(sub)}</text>`;
}

function buildSvg(u) {
  const calendar = u.contributionsCollection.contributionCalendar;
  const { current, longest } = streaks(calendar.weeks);
  const fmt = (n) => n.toLocaleString("en-US");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="232" viewBox="0 0 800 232" role="img" aria-label="GitHub statistics for ${esc(USER)}">
<rect width="800" height="232" rx="22" fill="#1C1733"/>
<path d="M0 220C90 180 170 240 270 210" stroke="#3A2F63" stroke-width="2" fill="none"/>
<path d="M540 232C620 190 720 200 800 150" stroke="#3A2F63" stroke-width="2" fill="none"/>
<text x="34" y="52" font-family="Consolas, Menlo, monospace" font-size="24" font-weight="700" fill="#B79CFF">&lt;/&gt;</text>
<text x="86" y="52" font-family="${FONT}" font-size="26" font-weight="600" fill="#FFFFFF">GitHub Statistics</text>
<rect x="318" y="44" width="448" height="2" fill="#4A3B85"/>
${cell(25, "Repositories", fmt(u.repositories.totalCount), "public")}
${cell(217, "Contributions", fmt(calendar.totalContributions), "last year")}
${cell(409, "Followers", fmt(u.followers.totalCount), `following ${fmt(u.following.totalCount)}`)}
${cell(601, "Current Streak", `${current}`, `longest: ${longest} days`)}
</svg>
`;
}

const user = await fetchUser();
await mkdir("assets", { recursive: true });
await writeFile("assets/github-stats.svg", buildSvg(user));
console.log("Wrote assets/github-stats.svg");
