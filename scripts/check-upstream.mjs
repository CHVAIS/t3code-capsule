import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolvePackageRoot } from '../src/paths.mjs';

export function loadUpstreamState(rootDir = resolvePackageRoot()) {
  const filePath = join(rootDir, 'upstream-sync.json');
  if (!existsSync(filePath)) {
    throw new Error(`Missing upstream-sync.json at ${filePath}`);
  }
  const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || !parsed.agyCapsule?.repo || !parsed.agyCapsule?.syncedSha) {
    throw new Error('Invalid upstream-sync.json: agyCapsule.repo and agyCapsule.syncedSha are required');
  }
  return parsed;
}

async function fetchGithubJson(url, { fetchImpl, token }) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 't3code-capsule',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetchImpl(url, {
    headers,
    signal: AbortSignal.timeout(10_000),
  });
  if (res.status === 404) {
    return { status: 404, data: null };
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`GitHub API ${res.status} for ${url}${body ? `: ${body.slice(0, 180)}` : ''}`);
  }
  return { status: res.status, data: await res.json() };
}

function summarizeCommits(rawCommits) {
  return (Array.isArray(rawCommits) ? rawCommits : []).map(c => ({
    sha: String(c?.sha || '').slice(0, 7),
    fullSha: String(c?.sha || ''),
    date: String(c?.commit?.committer?.date || c?.commit?.author?.date || ''),
    message: String(c?.commit?.message || '').split(/\r?\n/)[0],
    url: String(c?.html_url || ''),
  }));
}

async function inspectRepoSync(entry, { fetchImpl, token, includeRelease = true }) {
  const repo = String(entry.repo);
  const branch = String(entry.branch || 'main');
  const syncedTag = String(entry.syncedTag || '');
  const syncedSha = String(entry.syncedSha || '');

  const compareUrl = `https://api.github.com/repos/${repo}/compare/${encodeURIComponent(syncedSha)}...${encodeURIComponent(branch)}`;
  const compareReq = fetchGithubJson(compareUrl, { fetchImpl, token });
  const releaseReq = includeRelease
    ? fetchGithubJson(`https://api.github.com/repos/${repo}/releases/latest`, { fetchImpl, token }).catch(() => ({ status: 0, data: null }))
    : Promise.resolve({ status: 404, data: null });

  const [compareRes, releaseRes] = await Promise.all([compareReq, releaseReq]);
  const cmp = compareRes.data || {};
  const commits = summarizeCommits(cmp.commits);
  const aheadBy = Number(cmp.ahead_by) || 0;
  const latestRelease = releaseRes.data
    ? {
        tagName: String(releaseRes.data.tag_name || ''),
        name: String(releaseRes.data.name || ''),
        publishedAt: String(releaseRes.data.published_at || ''),
        url: String(releaseRes.data.html_url || ''),
      }
    : null;
  const latestTag = latestRelease?.tagName || '';
  const latestSha = commits.length > 0 ? commits[commits.length - 1].fullSha : syncedSha;
  const upToDate = aheadBy === 0;

  return {
    ok: true,
    upToDate,
    repo,
    branch,
    syncedTag,
    syncedSha,
    latestTag,
    latestSha,
    aheadBy,
    commits,
    latestRelease,
    error: '',
  };
}

export async function checkUpstream({
  rootDir = resolvePackageRoot(),
  fetchImpl = fetch,
  token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '',
  includeEffortSlider = false,
} = {}) {
  const checkedAt = new Date().toISOString();
  let state;
  try {
    state = loadUpstreamState(rootDir);
  } catch (err) {
    return {
      ok: false,
      upToDate: false,
      repo: 'Lumidarin/agy-capsule',
      branch: 'main',
      syncedTag: '',
      syncedSha: '',
      latestTag: '',
      latestSha: '',
      aheadBy: 0,
      commits: [],
      latestRelease: null,
      effortSlider: null,
      checkedAt,
      error: err?.message || String(err),
    };
  }

  try {
    const primary = await inspectRepoSync(state.agyCapsule, { fetchImpl, token, includeRelease: true });
    let effortSlider = null;
    if (includeEffortSlider && state.effortSlider?.repo && state.effortSlider?.syncedSha) {
      try {
        effortSlider = await inspectRepoSync(state.effortSlider, { fetchImpl, token, includeRelease: false });
      } catch (err) {
        effortSlider = {
          ok: false,
          upToDate: false,
          repo: state.effortSlider.repo,
          branch: state.effortSlider.branch || 'main',
          syncedSha: state.effortSlider.syncedSha,
          latestSha: '',
          aheadBy: 0,
          commits: [],
          error: err?.message || String(err),
        };
      }
    }
    return {
      ...primary,
      effortSlider,
      checkedAt,
    };
  } catch (err) {
    return {
      ok: false,
      upToDate: false,
      repo: state.agyCapsule.repo,
      branch: state.agyCapsule.branch || 'main',
      syncedTag: state.agyCapsule.syncedTag || '',
      syncedSha: state.agyCapsule.syncedSha || '',
      latestTag: '',
      latestSha: '',
      aheadBy: 0,
      commits: [],
      latestRelease: null,
      effortSlider: null,
      checkedAt,
      error: err?.message || String(err),
    };
  }
}

const isEntry = (() => {
  try {
    return Boolean(process.argv[1]) && pathToFileURL(realpathSync(resolve(process.argv[1]))).href === import.meta.url;
  } catch {
    return false;
  }
})();

if (isEntry) {
  const wantJson = process.argv.includes('--json');
  const includeEffortSlider = process.argv.includes('--include-effort-slider');
  const failOnBehind = process.argv.includes('--fail-on-behind');
  const report = await checkUpstream({ includeEffortSlider });

  if (wantJson) {
    console.log(JSON.stringify(report, null, 2));
  } else if (!report.ok) {
    console.log(`[WARN] Upstream (${report.repo}): check failed (${report.error})`);
  } else if (report.upToDate) {
    console.log(`[OK]   Upstream (${report.repo}): up to date at ${report.syncedTag || report.syncedSha.slice(0, 7)} (latest=${report.latestTag || report.latestSha.slice(0, 7)})`);
  } else {
    console.log(`[WARN] Upstream (${report.repo}): ${report.aheadBy} new commit(s) available (synced=${report.syncedTag || report.syncedSha.slice(0, 7)}, latest=${report.latestTag || report.latestSha.slice(0, 7)})`);
    for (const c of report.commits.slice(-5)) {
      console.log(`       - ${c.sha} (${c.date.slice(0, 10)}) ${c.message}`);
    }
  }

  if (includeEffortSlider && report.effortSlider && !wantJson) {
    const es = report.effortSlider;
    if (!es.ok) {
      console.log(`[WARN] EffortSlider (${es.repo}): check failed (${es.error})`);
    } else if (es.upToDate) {
      console.log(`[OK]   EffortSlider (${es.repo}): up to date at ${es.syncedSha.slice(0, 7)}`);
    } else {
      console.log(`[INFO] EffortSlider (${es.repo}): ${es.aheadBy} upstream commit(s) since ${es.syncedSha.slice(0, 7)}`);
    }
  }

  if (!report.ok) process.exit(1);
  if (failOnBehind && !report.upToDate) process.exit(2);
  process.exit(0);
}
