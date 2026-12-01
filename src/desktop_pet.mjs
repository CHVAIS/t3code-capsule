import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./desktop_pet.ps1', import.meta.url));
export const isConversationId = value => typeof value === 'string' &&
  /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
export const isProjectId = value => typeof value === 'string' && /^[\w.:-]{1,128}$/.test(value);

export function desktopPetTurnState(id, snapshot) {
  if (!id) return 'idle';
  const state = snapshot?.turnMetrics?.state;
  if (['queued', 'completed', 'failed', 'interrupted'].includes(state)) return state;
  const q = snapshot?.turnQueue;
  if (q?.hasStreamingPlanner || snapshot?.petPhase === 'streaming') return 'streaming';
  if (q?.hasActiveTool) return 'running';
  if (q?.hasPendingPlanner || snapshot?.petPhase === 'thinking') return 'thinking';
  if (!q?.turnTerminal && q?.waitingSinceMs > 0) return 'waiting';
  if (state === 'running' || snapshot?.compactionRunning || snapshot?.isRunning) return 'running';
  if (snapshot?.turnSpeed?.hasActiveStep) return 'running';
  const rs = String(snapshot?.runStatus || '').toLowerCase();
  if (rs === 'queued') return 'queued';
  if (rs === 'completed') return 'completed';
  if (rs === 'failed' || rs === 'error') return 'failed';
  if (rs === 'interrupted' || rs === 'cancelled') return 'interrupted';
  return snapshot?.threadId ? 'idle' : 'unknown';
}

function conversationIdOf(result) {
  return [
    result,
    result?.threadId,
    result?.conversationId,
    result?.conversation_id,
    result?.cascadeId,
    result?.id,
  ].find(isConversationId);
}

export function createDesktopPet({
  getPrefs, getContext, getTurn, newConversation, openConversation, disable,
  spawnChild = spawn, systemRoot = process.env.SystemRoot, log = console.error,
}) {
  let child = null;
  let attempted = false;
  let stopped = false;
  let pendingSend = false;
  let tracked = null;
  let lastState = '';

  function write(message) {
    if (child?.stdin.writable) child.stdin.write(JSON.stringify(message) + '\n');
  }

  async function onLine(owner, line) {
    if (child !== owner || stopped || !getPrefs().showDesktopPet || line.length > 40_000) return;
    let data;
    try { data = JSON.parse(line); } catch { return; }
    if (data?.action === 'hide') {
      disable();
      sync();
      return;
    }
    if (data?.action === 'follow' && !pendingSend) {
      tracked = null;
      sync();
      return;
    }
    if (data?.action === 'open' && !pendingSend) {
      const id = tracked?.id || getContext().conversationId;
      const opened = isConversationId(id) && await openConversation(id, tracked?.anchor).catch(() => false);
      if (child === owner) write({ result: opened ? 'opened' : 'openUnavailable' });
      return;
    }
    if (data?.action !== 'send' || pendingSend) return;
    const message = typeof data.message === 'string' ? data.message.trim() : '';
    const { projectId, conversationId } = getContext();
    if (!message || message.length > 4000) { write({ result: 'invalidPrompt' }); return; }
    if (!isProjectId(projectId) || data.projectId !== projectId) {
      write({ result: 'projectChanged' });
      sync();
      return;
    }
    pendingSend = true;
    let result;
    try {
      const id = conversationIdOf(await newConversation(message, projectId));
      if (id) tracked = { id, anchor: conversationId, title: message.split('\n')[0].slice(0, 80) };
      result = id ? 'sent' : 'unconfirmed';
    } catch {
      result = 'unconfirmed';
    } finally {
      pendingSend = false;
    }
    if (child === owner) write({ result });
    sync();
  }

  function start() {
    attempted = true;
    if (!systemRoot) return;
    const powershell = join(systemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      /^(SystemRoot|windir|TEMP|TMP|USERPROFILE|LOCALAPPDATA|APPDATA|PATH|PATHEXT)$/i.test(key)));
    const owner = child = spawnChild(powershell, [
      '-NoProfile', '-NonInteractive', '-Sta', '-ExecutionPolicy', 'Bypass', '-File', script,
    ], { cwd: systemRoot, env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    const input = createInterface({ input: owner.stdout });
    input.on('line', line => {
      void onLine(owner, line).catch(() => log('[t3code-capsule] desktop pet action failed'));
    });
    owner.stdin.on('error', () => {});
    owner.stderr.resume();
    owner.once('error', () => log('[t3code-capsule] could not start desktop pet'));
    owner.once('close', code => {
      input.close();
      if (child !== owner) return;
      child = null;
      if (code) log('[t3code-capsule] desktop pet exited; toggle its setting to restart it');
    });
    lastState = '';
  }

  function close() {
    const owner = child;
    child = null;
    owner?.stdin.end();
  }

  function sync() {
    const prefs = getPrefs();
    if (stopped || !prefs.showDesktopPet) {
      close();
      attempted = false;
      return;
    }
    if (!child && !attempted) {
      try { start(); } catch { log('[t3code-capsule] could not start desktop pet'); }
    }
    if (!child) return;
    const { conversationId, projectId } = getContext();
    const id = tracked?.id || conversationId;
    let turn;
    try { if (id) turn = getTurn(id); } catch {}
    const state = {
      state: desktopPetTurnState(id, turn),
      projectId: isProjectId(projectId) ? projectId : '',
      canOpen: isConversationId(id),
      pinned: !!tracked,
      title: tracked?.title || '',
      language: prefs.settingsLanguage,
    };
    const key = JSON.stringify(state);
    if (key === lastState) return;
    lastState = key;
    write(state);
  }

  return { sync, stop() { stopped = true; close(); } };
}
