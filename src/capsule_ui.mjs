import {
  CAPSULE_LOGO_SVG,
  buildSidebarRuntimeCode,
  buildUsagePresentationCode,
} from './sidebar_ui.mjs';
import { COMPOSER_PICKER_CSS, createT3ComposerPicker } from './composer_picker.mjs';
import { EFFORT_BAR_CSS, effortEffects, mountEffortBar, mountOrchestratorSwitch } from './effort_bar.mjs';
import { createUpstreamEffort } from './effort_upstream.mjs';
import { createMotionThemes, motionThemes } from './motion_themes.mjs';
import { T3_DOM_SELECTORS, T3_DRAFT_STORE_MATCHERS, T3_FIBER_PROPS, buildNativeModelBubbleCss } from './t3_adapter.mjs';
import { createTurnPresentation } from './turn_ui.mjs';
import { BUBBLE_COLOR_CSS, BUBBLE_COLOR_PRESETS, createBubbleColorRuntime } from './bubble_colors.mjs';
import { TIMELINE_CSS, createTimelineRuntime } from './conversation_timeline.mjs';
import { LAUNCH_PANEL_CSS, createLaunchPanelRuntime } from './launch_panel.mjs';
import { INPUT_PET_CSS, PET_SPRITE_SVG, createInputPetRuntime } from './input_pet.mjs';

export const UI_VERSION = 23;

export const THEME_ACCENTS = Object.freeze({
  blue: '#3b82f6',
  green: '#22c55e',
  amber: '#f59e0b',
  rose: '#ef4444',
  violet: '#a855f7',
  teal: '#14b8a6',
});

const UUID_EXACT_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESERVED_ROUTE_SEGMENTS = new Set([
  'new', 'draft', 'settings', 'home', 'projects', 'threads',
  'login', 'auth', 'welcome', 'empty', 'index', 'app',
  'null', 'undefined', 'true', 'false',
]);

export function isValidThreadId(value) {
  if (typeof value !== 'string') return false;
  const s = value.trim();
  if (s.length < 4 || s.length > 256) return false;
  if (/[\s/?#]/.test(s)) return false;
  if (RESERVED_ROUTE_SEGMENTS.has(s.toLowerCase())) return false;
  if (UUID_EXACT_RE.test(s)) return true;
  if (!/^[a-z0-9][a-z0-9:._-]{3,255}$/i.test(s)) return false;
  return /[:_-]/.test(s) || (s.length >= 12 && /[a-z]/i.test(s) && /\d/.test(s));
}

function parseRouteSegments(raw) {
  const cleaned = String(raw || '').replace(/^#/, '').split('?')[0];
  return cleaned
    .split('/')
    .map(seg => {
      const t = seg.trim();
      if (!t) return '';
      try {
        return decodeURIComponent(t).trim();
      } catch {
        return t;
      }
    })
    .filter(Boolean);
}

export function extractThreadIdFromRoute(pathname = '', hash = '') {
  const hashParts = parseRouteSegments(hash);
  const pathParts = parseRouteSegments(pathname);
  const parts = hashParts.length > 0 ? hashParts : pathParts;
  if (parts.length >= 2 && UUID_EXACT_RE.test(parts[0])) {
    return isValidThreadId(parts[1]) ? parts[1] : '';
  }
  if (parts.length >= 2 && parts[0].toLowerCase() === 'threads') {
    return isValidThreadId(parts[1]) ? parts[1] : '';
  }
  if (parts.length === 1 && isValidThreadId(parts[0])) {
    return parts[0];
  }
  return '';
}

export function buildPresentationCode() {
  return `(() => {
    const turnPresFactory = ${createTurnPresentation.toString()};
    const DICT = {
      en: {
        cache: 'cache', used: 'used', turn0: 'turn0', read: 'read', think: 'think', write: 'write',
        fiveHours: '5 hours', weekly: 'weekly', soon: 'soon', active: 'Active',
        account: 'Account', cooldownTitle: 'Cooldown (other accounts)',
        noQuota: 'Quota unavailable — start Antigravity Desktop with --remote-debugging-port=0 or configure quotaUrl.',
        noQuotaMismatch: 'Antigravity Desktop is signed into a different account than this T3 account, so live % cannot be shared.',
        noQuotaCdpOff: 'Antigravity Desktop is running without --remote-debugging-port=0 (DevToolsActivePort missing); live % polling is paused.',
        noQuotaOffline: 'Antigravity Desktop is not running (or CDP unreachable); open Antigravity Desktop with --remote-debugging-port=0 to resume live %.',
        noQuotaCliAuth: "Run 'agy' in a terminal once to sign in for desktop-free live quota, or open Antigravity Desktop.",
        noQuotaLastSeen: 'Last seen',
        stale: 'Last updated', ttft: 'TTFT', speedUnit: 'tok/s', compacting: 'compacting…', compacted: 'compacted',
        compactedNextTurn: 'next turn', compactedWas: 'was',
        cacheHitRate: 'Cache hit rate',
        highContextTip: 'Context usage is high. Consider compacting or starting a new chat.',
        overflowContextTip: 'Latest request exceeded the model context limit.',
        requestFailure: 'Request failure', retryAfter: 'Server-reported retry wait:',
        error_quota_exhausted: 'Quota exhausted', error_rate_limited: 'Rate limited', error_request_timeout: 'Request timed out',
        error_network_error: 'Disconnected', error_auth_error: 'Authentication error', error_service_unavailable: 'Service busy', error_unknown: 'Unknown reason',
        detail_quota_exhausted: 'The request reported quota exhaustion. Switch to an available model or wait for its quota reset.',
        detail_rate_limited: 'The request was rate limited. Wait and retry.',
        detail_request_timeout: 'This model request timed out. The turn may still continue.',
        detail_network_error: 'The connection for this model request failed. Check the connection and retry.',
        detail_auth_error: 'The request failed authentication or permission checks. Check sign-in and account access.',
        detail_service_unavailable: 'The model service is temporarily unavailable. Retry later or switch models.',
        detail_unknown: 'The model request failed, but the reported information does not identify a known cause.',
        queueShort: 'Wait', queueHeading: 'First-token wait',
        queueDetail: '{count} wait interval(s) reached {sec}s this turn. Times come from reported TTFT or local step timing.',
        queueLiveNow: 'Estimated current wait: {sec}s.',
        queueDiagnostic: 'Slow waits this turn: {list} (threshold {sec}s)',
        resetDay: 'd', resetHour: 'h', resetMin: 'm',
        cacheHitDecimal: '1 decimal', cacheMissSuffix: ' ({n} miss)', compactionPrefix: '{n} comp · ',
        avgSpeedLabel: 'Session avg',
        avgSpeedTip: 'Weighted average output speed across measured requests in this session (± standard deviation).',
        convUsageLabel: 'This chat', convUsageRequests: '{n} reqs',
        usageUncached: 'Uncached', usageCacheRead: 'Cache read', usageOutput: 'Output',
        lpFiveHours: '5h', lpWeekly: 'Week', lpResetsIn: 'resets in {t}',
        lpToday: 'Today', lpWeek: 'This week', lpCache: 'Cache',
        lpWeeks: 'Last {n} weeks', lpActive: '{d} active days',
        lpPaceAhead: '{n}% more left than an even pace', lpPaceBehind: '{n}% less left than an even pace',
        lpModels: 'Model share', lpPeriodWeek: 'Week', lpPeriodMonth: 'Month', lpPeriodAll: 'All',
        lpOtherModels: 'Other', lpNoUsage: 'No usage yet',
        pet_idle: 'Here with you', pet_running: 'Working on it…', pet_done: 'All done!',
        pet_failed: 'Something went wrong…', pet_sleeping: 'Asleep zzz',
      },
      'zh-CN': {
        cache: '缓存', used: '已用', turn0: '首轮', read: '读取', think: '思考', write: '写入',
        fiveHours: '5小时', weekly: '每周', soon: '即将重置', active: '当前',
        account: '账号', cooldownTitle: '其他冷却中账号',
        noQuota: '暂未读取到配额 — 请开启带调试端口的 Antigravity 或配置 quotaUrl',
        noQuotaMismatch: '桌面端 Antigravity 登录账号与当前 T3 账号不一致，无法共用实时配额',
        noQuotaCdpOff: 'Antigravity 桌面端未开启 --remote-debugging-port=0（缺少调试端口文件），实时配额刷新已暂停',
        noQuotaOffline: 'Antigravity 桌面端未运行（或调试端口不可达）；启动带 --remote-debugging-port=0 的 Antigravity 即可恢复实时配额',
        noQuotaCliAuth: '在终端运行一次 agy 完成登录即可免开桌面端显示实时额度，或打开 Antigravity 桌面端',
        noQuotaLastSeen: '上次记录',
        stale: '上次更新', ttft: '首字', speedUnit: 'tok/s', compacting: '压缩中…', compacted: '已压缩',
        compactedNextTurn: '下轮更新', compactedWas: '原',
        cacheHitRate: '缓存命中率',
        highContextTip: '上下文占用较高，建议压缩或开启新对话。',
        overflowContextTip: '最近一次请求已超出上下文上限。',
        requestFailure: '请求失败', retryAfter: '服务端报告的重试等待：',
        error_quota_exhausted: '额度耗尽', error_rate_limited: '429 限流', error_request_timeout: '请求超时',
        error_network_error: '断连', error_auth_error: '验证异常', error_service_unavailable: '服务繁忙', error_unknown: '未知原因',
        detail_quota_exhausted: '请求报告额度耗尽。可切换其他可用模型，或等待额度重置。',
        detail_rate_limited: '本次模型请求受到频率限制，请稍后重试。',
        detail_request_timeout: '这次模型请求超时，本轮仍可能继续。',
        detail_network_error: '这次模型请求连接失败，请检查连接后重试。',
        detail_auth_error: '本次请求未通过验证或权限检查，请检查登录状态和账号权限。',
        detail_service_unavailable: '模型服务暂不可用，可稍后重试或切换其他模型。',
        detail_unknown: '本次模型请求失败，但报告的信息不足以识别已知原因。',
        queueShort: '等待', queueHeading: '首字等待',
        queueDetail: '本轮有 {count} 段等待达到 {sec} 秒。耗时来自请求 TTFT 或本地步骤估算。',
        queueLiveNow: '当前已等待约 {sec} 秒。',
        queueDiagnostic: '本轮达阈等待：{list}（阈值 {sec}s）',
        resetDay: '天', resetHour: '小时', resetMin: '分',
        cacheHitDecimal: '保留一位小数', cacheMissSuffix: ' ({n} 未命中)', compactionPrefix: '{n} 压 · ',
        avgSpeedLabel: '全对话平均',
        avgSpeedTip: '本对话所有已测请求的加权平均生成速度（± 标准差）。',
        convUsageLabel: '全对话累计', convUsageRequests: '{n} 次',
        usageUncached: '非缓存输入', usageCacheRead: '缓存输入', usageOutput: '输出',
        lpFiveHours: '5h', lpWeekly: '本周', lpResetsIn: '{t} 后重置',
        lpToday: '今日', lpWeek: '本周', lpCache: '缓存',
        lpWeeks: '近 {n} 周', lpActive: '活跃 {d} 天',
        lpPaceAhead: '比平均进度多剩 {n}%', lpPaceBehind: '比平均进度少剩 {n}%',
        lpModels: '模型占比', lpPeriodWeek: '本周', lpPeriodMonth: '本月', lpPeriodAll: '累计',
        lpOtherModels: '其他', lpNoUsage: '暂无记录',
        pet_idle: '在这儿陪你', pet_running: '正在努力…', pet_done: '完成啦！',
        pet_failed: '出错了…', pet_sleeping: '睡着了 zzz',
      },
      'zh-TW': {
        cache: '快取', used: '已用', turn0: '首輪', read: '讀取', think: '思考', write: '寫入',
        fiveHours: '5小時', weekly: '每週', soon: '即將重設', active: '目前',
        account: '帳號', cooldownTitle: '其他冷卻中帳號',
        noQuota: '暫未讀取到配額 — 請開啟帶偵錯連接埠的 Antigravity 或設定 quotaUrl',
        noQuotaMismatch: '桌面端 Antigravity 登入帳號與目前 T3 帳號不一致，無法共用即時配額',
        noQuotaCdpOff: 'Antigravity 桌面端未開啟 --remote-debugging-port=0（缺少偵錯連接埠檔案），即時配額重新整理已暫停',
        noQuotaOffline: 'Antigravity 桌面端未執行（或偵錯連接埠無法連線）；啟動帶 --remote-debugging-port=0 的 Antigravity 即可恢復即時配額',
        noQuotaCliAuth: '在終端機執行一次 agy 完成登入即可免開桌面端顯示即時額度，或開啟 Antigravity 桌面端',
        noQuotaLastSeen: '上次記錄',
        stale: '上次更新', ttft: '首字', speedUnit: 'tok/s', compacting: '壓縮中…', compacted: '已壓縮',
        compactedNextTurn: '下輪更新', compactedWas: '原',
        cacheHitRate: '快取命中率',
        highContextTip: '上下文佔用較高，建議壓縮或開啟新對話。',
        overflowContextTip: '最近一次請求已超出上下文上限。',
        requestFailure: '請求失敗', retryAfter: '服務端回報的重試等待：',
        error_quota_exhausted: '額度耗盡', error_rate_limited: '429 限流', error_request_timeout: '請求逾時',
        error_network_error: '斷連', error_auth_error: '驗證異常', error_service_unavailable: '服務繁忙', error_unknown: '未知原因',
        detail_quota_exhausted: '請求回報額度耗盡。可切換其他可用模型，或等待額度重設。',
        detail_rate_limited: '本次模型請求受到頻率限制，請稍後重試。',
        detail_request_timeout: '這次模型請求逾時，本輪仍可能繼續。',
        detail_network_error: '這次模型請求連線失敗，請檢查連線後重試。',
        detail_auth_error: '本次請求未通過驗證或權限檢查，請檢查登入狀態和帳號權限。',
        detail_service_unavailable: '模型服務暫不可用，可稍後重試或切換其他模型。',
        detail_unknown: '本次模型請求失敗，但回報的資訊不足以識別已知原因。',
        queueShort: '等待', queueHeading: '首字等待',
        queueDetail: '本輪有 {count} 段等待達到 {sec} 秒。耗時來自請求 TTFT 或本機步驟估算。',
        queueLiveNow: '目前已等待約 {sec} 秒。',
        queueDiagnostic: '本輪達閾等待：{list}（閾值 {sec}s）',
        resetDay: '天', resetHour: '小時', resetMin: '分',
        cacheHitDecimal: '保留一位小數', cacheMissSuffix: ' ({n} 未命中)', compactionPrefix: '{n} 壓 · ',
        avgSpeedLabel: '全對話平均',
        avgSpeedTip: '本對話所有已測請求的加權平均產生速度（± 標準差）。',
        convUsageLabel: '全對話累計', convUsageRequests: '{n} 次',
        usageUncached: '非快取輸入', usageCacheRead: '快取輸入', usageOutput: '輸出',
        lpFiveHours: '5h', lpWeekly: '本週', lpResetsIn: '{t} 後重設',
        lpToday: '今日', lpWeek: '本週', lpCache: '快取',
        lpWeeks: '近 {n} 週', lpActive: '活躍 {d} 天',
        lpPaceAhead: '比平均進度多剩 {n}%', lpPaceBehind: '比平均進度少剩 {n}%',
        lpModels: '模型佔比', lpPeriodWeek: '本週', lpPeriodMonth: '本月', lpPeriodAll: '累計',
        lpOtherModels: '其他', lpNoUsage: '尚無記錄',
        pet_idle: '在這兒陪你', pet_running: '正在努力…', pet_done: '完成啦！',
        pet_failed: '出錯了…', pet_sleeping: '睡著了 zzz',
      },
    };

    function fmtTokens(value) {
      if (value === null || value === undefined || !Number.isFinite(Number(value))) return '--';
      const n = Math.max(0, Number(value));
      if (n === 0) return '0';
      if (n < 1000) return String(Math.round(n));
      const k = Math.round(n / 100) / 10;
      if (k < 100) return k.toFixed(1).replace(/\\.0$/, '') + 'K';
      const kInt = Math.round(n / 1000);
      if (kInt < 1000) return kInt + 'K';
      const m = Math.round(n / 100000) / 10;
      return m >= 100 ? Math.round(n / 1000000) + 'M' : m.toFixed(1).replace(/\\.0$/, '') + 'M';
    }

    const turnPres = turnPresFactory(fmtTokens);
    for (const [k, dict] of Object.entries(turnPres.dictionaries || {})) {
      if (DICT[k]) Object.assign(DICT[k], dict);
    }

    function formatLabel(value, prefs = {}) {
      const s = String(value || '');
      if (prefs.labelCase === 'titlecase') {
        return s.replace(/\\b([a-z])/g, (_, c) => c.toUpperCase());
      }
      return s;
    }

    function fmtReset(isoStr, t, now = Date.now(), prefs = {}) {
      if (!isoStr) return '';
      const diffMs = new Date(isoStr).getTime() - now;
      if (!Number.isFinite(diffMs)) return '';
      if (diffMs <= 0) return t.soon;
      const totalMin = Math.floor(diffMs / 60000);
      const d = Math.floor(totalMin / 1440);
      const h = Math.floor((totalMin % 1440) / 60);
      const m = totalMin % 60;
      const localized = prefs.resetFormat === 'localized';
      const du = localized && t.resetDay ? t.resetDay : 'd';
      const hu = localized && t.resetHour ? t.resetHour : 'h';
      const mu = localized && t.resetMin ? t.resetMin : 'm';
      if (d > 0) return localized ? (d + du + h + hu) : (d + 'd ' + h + 'h');
      if (h > 0) return localized ? (h + hu + m + mu) : (h + 'h ' + m + 'm');
      return Math.max(1, m) + mu;
    }

    function quotaColor(frac) {
      const pctLeft = Math.round(Math.max(0, Math.min(1, Number(frac || 0))) * 100);
      return pctLeft <= 10 ? '#ef4444' : pctLeft <= 25 ? '#f59e0b' : '#4ea84e';
    }

    function makeRingSvg(frac, size = 16, customColor = '') {
      const clamped = Math.max(0, Math.min(1, Number(frac || 0)));
      const r = 6.5;
      const c = 2 * Math.PI * r;
      const offset = c * (1 - clamped);
      const color = customColor || quotaColor(clamped);
      return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 18 18" style="transform: rotate(-90deg); flex-shrink: 0;">' +
        '<circle cx="9" cy="9" r="' + r + '" fill="none" stroke="rgba(142,142,147,0.28)" stroke-width="2.2"/>' +
        '<circle cx="9" cy="9" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '"/>' +
        '</svg>';
    }

    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function formatGroupTitle(raw) {
      const s = String(raw || '').trim();
      if (/^gemini\\b/i.test(s)) return 'Gemini';
      if (/^claude\\b/i.test(s)) return 'Claude';
      if (/^codex\\b|^openai\\b/i.test(s)) return 'Codex';
      return s || 'Model';
    }

    function alertView(data = {}, prefs = {}, t = DICT.en, nowMs = Date.now(), running = false) {
      const kind = data.requestError?.kind || 'none';
      const overflow = kind === 'context_overflow';
      const errorVisible = prefs.showRequestErrors !== false &&
        ['quota_exhausted', 'rate_limited', 'request_timeout', 'network_error', 'auth_error', 'service_unavailable', 'unknown'].includes(kind);
      if (errorVisible) {
        const label = t['error_' + kind] || t.error_unknown;
        const wait = data.requestError?.retryAfterSec;
        const detail = (t['detail_' + kind] || t.detail_unknown) +
          (kind === 'rate_limited' && typeof wait === 'number' ? (' ' + t.retryAfter + ' ' + wait + 's') : '');
        const diagnostic = data.requestError?.diagnostic || '';
        return { overflow, mode: 'error', visible: true, label, heading: label, detail, diagnostic, queueCount: 0, liveWaitSec: 0 };
      }
      const rawQueueSec = Number(prefs.queueWarnSec);
      const thresholdSec = Number.isInteger(rawQueueSec) && rawQueueSec >= 1 && rawQueueSec <= 999 ? rawQueueSec : 30;
      const queueEnabled = prefs.showQueueWarnings !== false;
      const turnQueue = data.turnQueue || null;
      const slowWaits = Array.isArray(turnQueue?.waits) ? turnQueue.waits.filter(v => Number.isFinite(v) && v >= thresholdSec) : [];
      const canLiveWait = Boolean(turnQueue && !turnQueue.turnTerminal && Number.isFinite(turnQueue.waitingSinceMs) && turnQueue.waitingSinceMs > 0 && (running || turnQueue.hasPendingPlanner));
      const liveWaitSec = canLiveWait ? Math.max(0, (nowMs - turnQueue.waitingSinceMs) / 1000) : 0;
      const liveExceeded = canLiveWait && liveWaitSec >= thresholdSec;
      const queueCount = slowWaits.length + (liveExceeded ? 1 : 0);
      if (queueEnabled && queueCount > 0) {
        const liveInt = Math.floor(liveWaitSec);
        const mult = queueCount > 1 ? ('×' + queueCount) : '';
        const label = liveExceeded ? (t.queueShort + mult + ' ' + liveInt + 's') : (t.queueShort + mult);
        const heading = t.queueHeading + (mult ? (' ' + mult) : '');
        const baseDetail = String(t.queueDetail || '').replace('{count}', String(queueCount)).replace('{sec}', String(thresholdSec));
        const detail = liveExceeded ? (baseDetail + ' ' + String(t.queueLiveNow || '').replace('{sec}', String(liveInt))) : baseDetail;
        const list = [...slowWaits.map(v => Math.round(v) + 's'), ...(liveExceeded ? [liveInt + 's+'] : [])].join(', ');
        const diagnostic = String(t.queueDiagnostic || '').replace('{list}', list).replace('{sec}', String(thresholdSec));
        return { overflow, mode: 'queue', visible: true, label, heading, detail, diagnostic, queueCount, liveWaitSec };
      }
      return { overflow, mode: 'none', visible: false, label: '', heading: '', detail: '', diagnostic: '', queueCount: 0, liveWaitSec: 0 };
    }

    function computeView(data = {}, now = Date.now()) {
      const prefs = data.prefs || {};
      const t = DICT[prefs.language] || DICT.en;
      const ctx = Number(data.contextTokens) || 0;
      const maxCtx = Number(data.maxContextTokens) || 0;
      const cachedIn = Number(data.cachedIn) || 0;
      const turn0 = Number(data.turn0Tokens) || 0;
      const think = Number(data.totalThinkingTokens) || 0;
      const write = Number(data.totalOutputTokens) || 0;
      const read = Number.isFinite(Number(data.readTokens)) ? Math.max(0, Number(data.readTokens)) : Math.max(0, ctx - turn0 - think - write);

      const hasMax = maxCtx > 0;
      const usedPctNum = hasMax ? Math.min(100, Math.round((ctx / maxCtx) * 100)) : 0;
      const usedPct = hasMax ? usedPctNum + '%' : (ctx === 0 ? '0%' : '--%');
      const usedPctExact = hasMax ? Math.min(100, (ctx / maxCtx) * 100) : 0;
      const compSum = turn0 + read + think + write;
      const scale = compSum > 0 ? usedPctExact / compSum : 0;
      const usedFrac = fmtTokens(ctx) + ' / ' + (hasMax ? fmtTokens(maxCtx) : '--');

      const alert = alertView(data, prefs, t, now, Boolean(data.isRunning));
      const compactState = (data.compactionRunning || data.autoCompactStatus === 'compacting')
        ? 'compacting'
        : (data.compactedAwaitingNextTurn || data.autoCompactStatus === 'compacted')
          ? 'compacted'
          : '';
      const isCompactedPending = compactState === 'compacted';
      const compactBadge = compactState === 'compacting' ? t.compacting : isCompactedPending ? t.compacted : '';
      const pillCtxText = compactState === 'compacting'
        ? (usedPct + ' · ' + t.compacting)
        : isCompactedPending
          ? (t.compacted + ' ✓')
          : usedPct;
      const summaryPctText = compactState === 'compacting'
        ? (usedPct + ' · ' + t.compacting)
        : isCompactedPending
          ? (t.compacted + ' ✓')
          : usedPct;
      const summaryFracText = isCompactedPending
        ? (hasMax && ctx > 0 ? (t.compactedNextTurn + ' · ' + t.compactedWas + ' ' + usedPct) : t.compactedNextTurn)
        : usedFrac;

      const cfgWarnPct = Number.isInteger(Number(prefs.contextWarnPct)) ? Math.max(1, Math.min(98, Number(prefs.contextWarnPct))) : 75;
      const cfgCritPct = Number.isInteger(Number(prefs.contextCriticalPct)) ? Math.max(2, Math.min(99, Number(prefs.contextCriticalPct))) : 90;
      const acPctLimit = Math.max(50, Math.min(95, Number(prefs.autoCompactThresholdPct) || 85));
      const acK = Math.max(0, Number(prefs.autoCompactThresholdK) || 0);
      const acKPct = acK > 0 && hasMax ? Math.max(1, Math.round((acK * 1000 / maxCtx) * 100)) : 0;
      const autoErrPct = acKPct > 0 ? Math.min(acPctLimit, acKPct) : acPctLimit;
      const errPct = prefs.autoCompactEnabled !== false
        ? Math.min(cfgCritPct, autoErrPct)
        : cfgCritPct;
      const warnPct = Math.max(1, Math.min(errPct - 1, cfgWarnPct));
      const contextTone = isCompactedPending ? 'compacted'
        : compactState === 'compacting' ? 'compacting'
        : prefs.showContextWarnings === false ? ''
        : alert.overflow ? 'error'
        : !hasMax ? ''
        : usedPctNum >= errPct ? 'error'
        : usedPctNum >= warnPct ? 'warning' : '';

      const rawCompCount = Number(data.compactionCount) || 0;
      const compactionPrefix = prefs.showCompactionCount === true && rawCompCount > 0 && !isCompactedPending
        ? String(t.compactionPrefix || '{n} comp · ').replace('{n}', String(rawCompCount))
        : '';

      const hasCacheData = ctx > 0 && !isCompactedPending;
      const cacheHitRaw = hasCacheData ? (cachedIn / ctx) * 100 : 0;
      const cacheHitPct = Math.round(cacheHitRaw);
      const cacheHitPctStr = prefs.cacheHitDecimal === true ? cacheHitRaw.toFixed(1) : String(cacheHitPct);
      const cacheHitText = hasCacheData ? (cacheHitPctStr + '%') : '--%';
      const cacheMissCount = Number(data.cacheMissCount) || 0;
      const cacheMissSuffix = hasCacheData && cacheMissCount > 0
        ? String(t.cacheMissSuffix || ' ({n} miss)').replace('{n}', String(cacheMissCount))
        : '';
      const warnSec = Math.max(1, Number(prefs.cacheWarnMin || 3)) * 60;
      const coldSec = Math.max(warnSec + 60, Number(prefs.cacheColdMin || 4) * 60);
      const lastMs = Number(data.lastStepEpochMs) || 0;
      const idleSec = hasCacheData && lastMs > 0 ? Math.max(0, Math.floor((now - lastMs) / 1000)) : 0;
      let cacheStatus = hasCacheData ? 'fresh' : 'idle';
      if (hasCacheData && prefs.showCacheWarnings !== false && lastMs > 0) {
        if (idleSec >= coldSec) cacheStatus = 'cold';
        else if (idleSec >= warnSec) cacheStatus = 'warning';
      }
      const cacheProgressPct = hasCacheData && lastMs > 0 && prefs.showCacheWarnings !== false
        ? Math.max(0, Math.min(100, Math.round((1 - idleSec / coldSec) * 100)))
        : (hasCacheData ? cacheHitPct : 0);
      const cacheProgressColor = cacheStatus === 'cold' ? '#e06c75' : cacheStatus === 'warning' ? '#d4940a' : '#4ea84e';
      const pillCacheVal = cacheHitText;
      const pillCacheStatus = hasCacheData ? cacheStatus : 'idle';
      const cacheCountdown = hasCacheData && cacheStatus === 'warning'
        ? ('~' + Math.max(1, Math.ceil((coldSec - idleSec) / 60)) + 'm')
        : '';
      const hasFooterCache = prefs.showCacheInFooter !== false && prefs.showCacheHitInFooter !== false;

      const gen = data.generation || {};
      const hasTps = Number.isFinite(gen.tps) && gen.tps > 0;
      const speedVal = hasTps ? gen.tps.toFixed(1) + ' ' + t.speedUnit : '— ' + t.speedUnit;
      const speedEffects = prefs.speedEffects !== false && prefs.speedAnimation !== false;
      const speedCompletedAtMs = Number(data.speedCompletedAtMs) || 0;
      const withinHold = data.isRunning || !speedEffects || !speedCompletedAtMs || (now - speedCompletedAtMs <= 15000);
      const speedTier = !hasTps || !withinHold ? 'idle' : gen.tps >= 25 ? 'green' : gen.tps >= 10 ? 'yellow' : 'red';
      const sec = n => (Number.isFinite(n) ? n.toFixed(1) + 's' : '—');
      const timingVal = gen.ttft != null && gen.duration != null ? sec(gen.ttft) + '–' + sec(gen.duration) : sec(gen.ttft);

      const avgTpsRaw = Number(data.avgTps);
      const stdTpsRaw = Number(data.tpsStdDev);
      const measuredReqs = Number(data.measuredSpeedRequests) || 0;
      const hasAvgTps = Boolean(prefs.showRequestMetrics !== false && prefs.showAvgTps === true && Number.isFinite(avgTpsRaw) && avgTpsRaw > 0);
      const avgSpeedText = hasAvgTps
        ? (Number.isFinite(stdTpsRaw) && measuredReqs >= 2
            ? (avgTpsRaw.toFixed(1) + ' ± ' + stdTpsRaw.toFixed(1) + ' ' + t.speedUnit)
            : (avgTpsRaw.toFixed(1) + ' ' + t.speedUnit))
        : ('— ' + t.speedUnit);

      const cu = data.conversationUsage;
      const hasConversationUsage = Boolean(prefs.showConversationUsage === true && cu && Number(cu.total) > 0 && Number(cu.requests) > 0);
      const cuBarTotal = hasConversationUsage ? ((cu.cacheRead || 0) + (cu.uncached || 0) + (cu.output || 0) || 1) : 1;
      const convUsage = hasConversationUsage ? {
        total: fmtTokens(cu.total),
        requestsText: '(' + String(t.convUsageRequests || '{n} reqs').replace('{n}', String(cu.requests)) + ')',
        uncached: fmtTokens(cu.uncached),
        cacheRead: fmtTokens(cu.cacheRead),
        output: fmtTokens(cu.output),
        cacheReadW: ((cu.cacheRead || 0) / cuBarTotal * 100).toFixed(2) + '%',
        uncachedW: ((cu.uncached || 0) / cuBarTotal * 100).toFixed(2) + '%',
        outputW: ((cu.output || 0) / cuBarTotal * 100).toFixed(2) + '%',
      } : null;

      const q = data.quota || {};
      let groups = Array.isArray(q.groups) ? q.groups : [];
      if (prefs.hideUnavailableQuota !== false && groups.length) {
        groups = groups
          .map(g => ({ ...g, buckets: (g.buckets || []).filter(b => Number.isFinite(b?.remainingFraction)) }))
          .filter(g => g.buckets.length > 0);
      }
      const modelText = String(data.modelText || data.model || '').toLowerCase();
      const match = re => groups.find(g => re.test(formatGroupTitle(g.displayName).toLowerCase()) || re.test(String(g.description || '').toLowerCase()));
      let activeGroup = null;
      if (/claude|opus|sonnet|haiku/.test(modelText)) activeGroup = match(/claude/);
      else if (/gpt|codex/.test(modelText)) activeGroup = match(/codex|gpt/) || match(/claude/);
      else activeGroup = match(/gemini/);
      activeGroup = activeGroup || groups[0] || null;
      const activeTitle = activeGroup ? formatGroupTitle(activeGroup.displayName) : '';

      const b5h = activeGroup?.buckets?.find(b => b.window === '5h');
      const bWk = activeGroup?.buckets?.find(b => b.window === 'weekly');
      const raw5h = b5h ? Math.round(b5h.remainingFraction * 100) : null;
      const rawWk = bWk ? Math.round(bWk.remainingFraction * 100) : null;
      const prefix = q.stale ? '~' : '';
      const pill5h = raw5h !== null ? prefix + raw5h + '%' : '--%';
      const pillWk = rawWk !== null ? prefix + rawWk + '%' : '--%';
      const toneOf = pct => pct === null ? '' : pct <= 10 ? 'error' : pct <= 25 ? 'warning' : '';
      const tone5h = toneOf(raw5h);
      const toneWk = toneOf(rawWk);

      const pctOf = val => (isCompactedPending ? '--%' : (hasMax ? Math.round((val / maxCtx) * 100) + '%' : (ctx === 0 ? '0%' : '--%')));
      const turnView = data.turnMetrics ? turnPres.turnMetricsText(data.turnMetrics, t, now) : null;

      return {
        t, ctx, maxCtx, cachedIn, usedPct, usedPctNum, usedFrac, contextTone, alert,
        compactState, compactBadge, pillCtxText, summaryPctText, summaryFracText, isCompactedPending,
        segTurn0W: isCompactedPending ? '0%' : (turn0 * scale).toFixed(2) + '%',
        segReadW: isCompactedPending ? '0%' : (read * scale).toFixed(2) + '%',
        segThinkW: isCompactedPending ? '0%' : (think * scale).toFixed(2) + '%',
        segOutW: isCompactedPending ? '0%' : (write * scale).toFixed(2) + '%',
        turn0K: isCompactedPending ? '—' : fmtTokens(turn0),
        readK: isCompactedPending ? '—' : fmtTokens(read),
        thinkK: isCompactedPending ? '—' : fmtTokens(think),
        writeK: isCompactedPending ? '—' : fmtTokens(write),
        turn0Pct: pctOf(turn0),
        readPct: pctOf(read),
        thinkPct: pctOf(think),
        writePct: pctOf(write),
        cacheHitPct, cacheHitText, cacheMissCount, cacheMissSuffix, compactionPrefix, cacheStatus, idleSec,
        cacheIndicator: ['icon', 'ring', 'bar'].includes(prefs.cacheIndicator) ? prefs.cacheIndicator : 'icon',
        cacheProgressPct: cacheProgressPct + '%',
        cacheProgressFrac: cacheProgressPct / 100,
        cacheProgressColor,
        hasCacheData, pillCacheVal, pillCacheStatus, cacheCountdown, hasFooterCache,
        hasSpeed: prefs.showSpeed !== false,
        speedEffects,
        speedVal, speedTier,
        speedMotion: data.isRunning ? 'active' : (hasTps && withinHold ? 'recent' : 'idle'),
        timingVal, hasRequestMetrics: gen.requestIndex != null && prefs.showRequestMetrics !== false,
        hasAvgTps, avgSpeedText,
        hasConversationUsage, convUsage,
        hasTurnMetrics: Boolean(turnView && prefs.showTurnMetrics === true),
        turnView,
        pill5h, pillWk, tone5h, toneWk, quotaStaleFlag: Boolean(q.stale),
        hideUnavailableQuota: prefs.hideUnavailableQuota !== false,
        b5hMissing: !b5h,
        bWkMissing: !bWk,
        groups, activeTitle,
        quotaReason: q.reason || '',
        quotaExpiredAt: Number(q.expiredAt) || 0,
        accountLabel: q.accountLabel || '',
        cooldownAccounts: Array.isArray(q.cooldownAccounts) ? q.cooldownAccounts : [],
        quotaIndicator: prefs.quotaIndicator === 'bar' ? 'bar' : 'ring',
        quotaPaused: Boolean(q.paused),
        quotaStale: quotaStaleNote((q.stale || q.paused) && q.at > 0 ? q.at : null, prefs, q.paused === true),
        prefs,
      };
    }

    const THEME_ACCENTS = {
      blue: '#3b82f6',
      green: '#22c55e',
      amber: '#f59e0b',
      rose: '#ef4444',
      violet: '#a855f7',
      teal: '#14b8a6',
    };

    const FONT_STACKS = {
      sourceHan: '"Noto Sans SC", "Source Han Sans CN", "思源黑体 CN", "Source Han Sans SC", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", Arial, sans-serif',
      googleSans: '"Google Sans Flex", "Google Sans", "Noto Sans SC", "Source Han Sans CN", "思源黑体 CN", "Source Han Sans SC", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", Arial, sans-serif',
      system: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", Roboto, "Helvetica Neue", Arial, sans-serif',
    };
    const GENERIC_FONTS = new Set(['sans-serif', 'serif', 'monospace', 'system-ui', 'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'cursive', 'fantasy']);
    function parseFontList(raw) {
      return String(raw || '')
        .replace(/[;{}\\\\r\\\\n]/g, '')
        .split(',')
        .map(part => part.trim().replace(/^['"]+|['"]+$/g, '').replace(/["\\\\\\\\]/g, '').trim())
        .filter(Boolean)
        .map(name => GENERIC_FONTS.has(name.toLowerCase()) ? name.toLowerCase() : '"' + name + '"');
    }
    function resolveFontStack(prefs = {}) {
      if (prefs.fontFamily === 'custom') {
        const latin = parseFontList(prefs.customLatinFont || (!prefs.customCjkFont ? prefs.customFont : ''));
        const cjk = parseFontList(prefs.customCjkFont);
        if (latin.length && cjk.length) return [...latin, ...cjk, FONT_STACKS.system].join(', ');
        if (latin.length) return [...latin, FONT_STACKS.sourceHan].join(', ');
        if (cjk.length) return [...cjk, FONT_STACKS.system].join(', ');
        return FONT_STACKS.sourceHan;
      }
      return FONT_STACKS[prefs.fontFamily] || FONT_STACKS.sourceHan;
    }

    function quotaStaleNote(at, prefs = {}, paused = false) {
      const lang = prefs?.language || 'en';
      const hasAt = Number.isFinite(at) && at > 0;
      const timePart = hasAt
        ? (lang.startsWith('zh') ? '上次更新 ' : 'Last updated ') + new Date(at).toLocaleTimeString(lang, { hour12: false })
        : '';
      if (paused) {
        const pausedText = lang === 'zh-TW' ? '已暫停 · 點擊重試'
          : lang.startsWith('zh') ? '已暂停 · 点击重试'
          : 'Paused · click to retry';
        return timePart ? pausedText + ' · ' + timePart : pausedText;
      }
      return timePart;
    }

    globalThis.__t3CapsuleUI = { DICT, fmtTokens, fmtReset, formatLabel, quotaColor, makeRingSvg, escapeHtml, formatGroupTitle, quotaStaleNote, alertView, turnPres, computeView, resolveFontStack, THEME_ACCENTS };
  })();`;
}

let cachedNodePresentation = null;
export function createNodePresentation() {
  if (cachedNodePresentation) return cachedNodePresentation;
  const sandbox = {};
  new Function('globalThis', buildPresentationCode())(sandbox);
  const ui = sandbox.__t3CapsuleUI;
  cachedNodePresentation = {
    dictionaries: ui.DICT,
    formatGroupTitle: ui.formatGroupTitle,
    formatReset: (isoStr, prefs = {}, now = Date.now()) => {
      const t = ui.DICT[prefs.language] || ui.DICT.en;
      return ui.fmtReset(isoStr, t, now, prefs);
    },
    formatTokens: ui.fmtTokens,
    escapeHtml: ui.escapeHtml,
    quotaStaleNote: ui.quotaStaleNote,
  };
  return cachedNodePresentation;
}

export const CAPSULE_CSS = `
  :host {
    display: inline-flex; align-items: center; flex-shrink: 0; max-width: 100%;
    --dk-pop-shadow: 0 1px 0 color-mix(in srgb, var(--foreground, #fff) 8%, transparent) inset, 0 16px 36px -10px rgba(0, 0, 0, 0.28), 0 3px 10px -2px rgba(0, 0, 0, 0.16);
    --dk-pop-anim: dk-pop-in 0.16s cubic-bezier(0.16, 1, 0.3, 1);
  }
  :host([data-panel-shadow="none"]) { --dk-pop-shadow: none; }
  :host([data-panel-shadow="subtle"]) { --dk-pop-shadow: 0 4px 12px rgba(0, 0, 0, 0.10), 0 1px 3px rgba(0, 0, 0, 0.06); }
  :host([data-panel-animation="slow"]) { --dk-pop-anim: dk-pop-in 0.30s cubic-bezier(0.16, 1, 0.3, 1); }
  :host([data-panel-animation="none"]) { --dk-pop-anim: none; }
  @keyframes dk-pop-in {
    from { opacity: 0; transform: translate3d(0, 6px, 0); }
    to { opacity: 1; transform: translate3d(0, 0, 0); }
  }
  @media (prefers-reduced-motion: reduce) {
    :host { --dk-pop-anim: none; }
  }
  #t3-capsule-strip {
    display: inline-flex; align-items: center; flex-shrink: 0; gap: 2px;
    font-size: 12.5px; line-height: 1; user-select: none; position: relative;
    font-family: var(--agy-font-family, "Noto Sans SC", "Source Han Sans CN", -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif);
    color: var(--muted-foreground, #71717a);
    --dk-row-gap: 4px; --dk-pop-pad: 9px 11px;
  }
  #t3-capsule-strip[data-density="standard"] { --dk-row-gap: 6px; --dk-pop-pad: 11px 13px; }
  #t3-capsule-strip[data-density="spacious"] { --dk-row-gap: 8px; --dk-pop-pad: 13px 15px; }
  .dk-grp { position: relative; display: inline-flex; align-items: center; }
  .dk-grp[hidden] { display: none !important; }
  .dk-pill {
    display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 7px;
    border: 0; border-radius: 9999px; background: transparent; cursor: pointer;
    color: var(--muted-foreground, #71717a); font: inherit; white-space: nowrap;
    transition: background 0.12s ease, color 0.12s ease;
  }
  .dk-grp:hover .dk-pill, .dk-grp[data-pinned="true"] .dk-pill {
    background: var(--secondary, rgba(128, 128, 128, 0.14));
    color: var(--foreground, #18181b);
  }
  .dk-svg { width: 13px; height: 13px; flex-shrink: 0; opacity: 0.85; }
  .dk-val { font-weight: 500; font-variant-numeric: tabular-nums; }
  [data-context-tone="warning"] [data-k="pillCtx"] { color: #d4940a; }
  [data-context-tone="error"] [data-k="pillCtx"] { color: #e06c75; }
  [data-context-tone="compacted"] [data-k="pillCtx"] { color: #4ea84e; }
  [data-context-tone="compacting"] [data-k="pillCtx"] { color: #d4940a; }
  .dk-sep { opacity: 0.45; }
  .dk-pill-cache { display: inline-flex; align-items: center; gap: 4px; font-variant-numeric: tabular-nums; }
  .dk-pill-cache[hidden] { display: none; }
  .dk-pill-cache-body { display: inline-flex; align-items: center; gap: 3px; }
  .dk-pill-cache-txt { display: inline-flex; align-items: center; gap: 3px; }
  .dk-pill-cache-icon { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .dk-pill-cache-icon:empty { display: none; }
  .dk-pill-cache-body[data-status="warning"] { color: #d4940a; }
  .dk-pill-cache-body[data-status="cold"] { color: #e06c75; }
  .dk-pill-cache-body[data-status="cold"] .dk-pill-cache-txt { text-decoration: line-through; opacity: 0.75; }
  .dk-speed { display: inline-flex; align-items: center; gap: 4px; font-variant-numeric: tabular-nums; }
  .dk-speed[hidden] { display: none; }
  .dk-speed-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; display: inline-block; flex-shrink: 0; }
  .dk-speed[data-effects="false"] .dk-speed-dot { display: none; }
  .dk-speed[data-tier="green"] { color: #16a34a; }
  .dk-speed[data-tier="yellow"] { color: #d97706; }
  .dk-speed[data-tier="red"] { color: #dc2626; }
  .dk-speed[data-tier="idle"] { color: var(--muted-foreground, #71717a); }
  .dk-speed[data-motion="active"] .dk-speed-dot { animation: t3-breathe 1.2s ease-in-out infinite; }
  @keyframes t3-breathe { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.35; transform: scale(0.75); } }
  .dk-pill-quota { gap: 9px; }
  [data-el="grpQuota"][data-stale="true"] .dk-pill { opacity: 0.65; }
  [data-k="pill5h"][data-tone="warning"], [data-k="pillWk"][data-tone="warning"] { color: #d4940a; }
  [data-k="pill5h"][data-tone="error"], [data-k="pillWk"][data-tone="error"] { color: #e06c75; }
  .dk-q-pair { display: inline-flex; align-items: center; gap: 4px; }
  .dk-q-pair[hidden] { display: none; }

  /* Request Error / First-Token Queue Wait Pill */
  [data-el="grpError"] .dk-pill, [data-el="grpError"] .dk-val, [data-el="grpError"] .dk-svg { color: #e06c75; }
  [data-el="grpError"][data-alert-mode="queue"] .dk-pill,
  [data-el="grpError"][data-alert-mode="queue"] .dk-val,
  [data-el="grpError"][data-alert-mode="queue"] .dk-svg { color: #d97706; }
  [data-el="grpError"] [data-alert-icon] { display: none; }
  [data-el="grpError"][data-alert-mode="error"] [data-alert-icon="error"],
  [data-el="grpError"][data-alert-mode="queue"] [data-alert-icon="queue"] { display: inline-block; }
  .dk-error-pop { width: 248px; }
  .dk-error-heading { font-weight: 600; margin-bottom: 6px; color: var(--foreground, #18181b); }
  .dk-error-diagnostic {
    margin-top: 8px; padding-top: 7px; border-top: 1px solid var(--border, rgba(128,128,128,.2));
    font-size: 11.5px; opacity: 0.85; white-space: pre-wrap; word-break: break-word;
  }
  .dk-error-diagnostic:empty { display: none; }

  .dk-pop {
    display: none; position: absolute; bottom: calc(100% + 8px); left: 0; margin: 0;
    background: var(--card, #ffffff); color: var(--muted-foreground, #71717a);
    border: 1px solid var(--border, rgba(128, 128, 128, 0.22));
    border-radius: 10px; padding: var(--dk-pop-pad, 9px 11px); z-index: 999999; font-size: 13px; line-height: 1.35;
    box-shadow: var(--dk-pop-shadow);
    backdrop-filter: blur(20px); pointer-events: none; box-sizing: border-box;
    will-change: transform, opacity;
  }
  .dk-pop[popover] { position: fixed; inset: auto; margin: 0; }
  .dk-pop[popover]:not(:popover-open) { display: none; }
  .dk-pop[popover]:popover-open, .dk-grp:hover .dk-pop, .dk-grp[data-pinned="true"] .dk-pop {
    animation: var(--dk-pop-anim);
  }
  .dk-grp:hover .dk-pop, .dk-grp[data-pinned="true"] .dk-pop { display: block; }
  .dk-grp[data-pinned="true"] .dk-pop { pointer-events: auto; }
  .dk-ctx-pop { width: 244px; }
  .dk-cache-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding-bottom: 6px; margin-bottom: 7px;
    border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.2));
  }
  .dk-cache-left { display: inline-flex; align-items: center; gap: 5px; font-weight: 500; color: var(--foreground, #18181b); }
  .dk-cache-left[data-status="warning"] { color: #d4940a; }
  .dk-cache-left[data-status="cold"] { color: #e06c75; text-decoration: line-through; opacity: 0.75; }
  .dk-cache-meter { width: 46px; height: 4px; border-radius: 99px; background: rgba(142,142,147,.24); overflow: hidden; display: inline-block; }
  .dk-cache-meter[hidden] { display: none; }
  .dk-cache-meter > span { display: block; height: 100%; border-radius: inherit; transition: width .2s ease; }
  .dk-summary-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 6px; }
  .dk-used-pct > strong { font-weight: 500; color: var(--foreground, #18181b); }
  [data-context-tone="compacted"] .dk-used-pct > strong { color: #4ea84e; font-weight: 600; }
  [data-context-tone="compacting"] .dk-used-pct > strong { color: #d4940a; font-weight: 600; }
  [data-context-tone="compacted"] .dk-used-pct > [data-i18n="used"],
  [data-context-tone="compacting"] .dk-used-pct > [data-i18n="used"] { display: none; }
  .dk-used-frac { font-variant-numeric: tabular-nums; }
  .dk-track {
    width: 100%; height: 4px; background: rgba(142, 142, 147, 0.24); border-radius: 999px;
    display: flex; gap: 1.5px; overflow: hidden; margin-bottom: 8px;
  }
  .dk-track[hidden] { display: none; }
  [data-context-tone="compacted"] .dk-track { background: rgba(78, 168, 78, 0.22); }
  .dk-seg { height: 100%; border-radius: 999px; transition: width 0.25s ease; }
  .dk-list { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--dk-row-gap, 4px); }
  .dk-list[hidden] { display: none; }
  .dk-list[data-layout="rows"] { grid-template-columns: 1fr; gap: var(--dk-row-gap, 4px); }
  .dk-item-row { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 5px; align-items: stretch; }
  .dk-list[data-layout="rows"] .dk-item-row { align-items: center; }
  .dk-bar { width: 2.5px; border-radius: 99px; margin: 2px 0; }
  .dk-bar[data-marker="dot"] { width: 6px; height: 6px; border-radius: 50%; margin: auto 0; }
  .dk-item-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .dk-list[data-layout="rows"] .dk-item-body { flex-direction: row; align-items: baseline; justify-content: space-between; gap: 6px; }
  .dk-item-label { font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dk-item-k { font-variant-numeric: tabular-nums; font-size: 12px; color: var(--foreground, #18181b); opacity: 0.85; }
  .dk-item-pct { font-variant-numeric: tabular-nums; font-size: 11px; opacity: 0.72; }
  .dk-item-label[hidden], .dk-item-k[hidden], .dk-item-pct[hidden] { display: none; }
  .dk-turn-block { margin-top: 8px; padding-top: 7px; border-top: 1px solid var(--border, rgba(128,128,128,0.2)); }
  .dk-turn-block[hidden] { display: none; }
  .dk-turn-hdr { font-size: 11px; font-weight: 600; opacity: 0.78; margin-bottom: 5px; color: var(--foreground, #18181b); }
  .dk-gen-row {
    margin-top: 8px; padding-top: 7px; border-top: 1px solid var(--border, rgba(128, 128, 128, 0.2));
    display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-variant-numeric: tabular-nums;
  }
  .dk-gen-row[hidden] { display: none; }
  .dk-gen-speed { font-weight: 500; color: var(--foreground, #18181b); }
  .dk-avg-row {
    margin-top: 4px; display: flex; justify-content: space-between; align-items: baseline; gap: 8px;
    font-size: 11.5px; opacity: 0.85; font-variant-numeric: tabular-nums;
  }
  .dk-avg-row[hidden] { display: none; }
  .dk-conv-usage {
    margin-top: 8px; padding-top: 7px; border-top: 1px solid var(--border, rgba(128, 128, 128, 0.2));
    display: flex; flex-direction: column; gap: 5px; font-size: 11.5px; font-variant-numeric: tabular-nums;
  }
  .dk-conv-usage[hidden] { display: none; }
  .dk-conv-usage-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
  .dk-conv-usage-reqs { opacity: 0.72; }
  .dk-conv-usage-total { font-weight: 500; color: var(--foreground, #18181b); }
  .dk-conv-usage-bar {
    width: 100%; height: 4px; border-radius: 999px; background: rgba(142, 142, 147, 0.22);
    display: flex; gap: 1px; overflow: hidden;
  }
  .dk-cu-seg { height: 100%; display: block; }
  .dk-cu-read { background: #388bfd; }
  .dk-cu-uncached { background: #d4940a; }
  .dk-cu-out { background: #e86a24; }
  .dk-quota-pop { min-width: 210px; width: max-content; max-width: 300px; }
  .dk-q-group + .dk-q-group { margin-top: 9px; }
  .dk-q-title {
    display: inline-flex; align-items: center; gap: 5px; font-weight: 500; margin-bottom: 4px;
    color: var(--foreground, #18181b);
  }
  .dk-q-dot { width: 5px; height: 5px; border-radius: 50%; background: #4ea84e; display: inline-block; }
  .dk-q-row {
    display: grid; grid-template-columns: minmax(48px, auto) 34px auto minmax(44px, auto);
    align-items: center; column-gap: 8px; margin-bottom: 3px; font-variant-numeric: tabular-nums;
  }
  .dk-q-row:last-child { margin-bottom: 0; }
  .dk-q-pct { text-align: right; color: var(--foreground, #18181b); }
  .dk-q-meter { width: 42px; height: 4px; border-radius: 99px; background: rgba(142,142,147,0.24); overflow: hidden; display: inline-block; }
  .dk-q-meter > span { display: block; height: 100%; border-radius: inherit; }
  .dk-q-acct {
    font-size: 11.5px; opacity: 0.82; margin-bottom: 6px; padding-bottom: 5px;
    border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.2));
    color: var(--foreground, #18181b); font-weight: 500;
  }
  .dk-q-cooldown {
    margin-top: 8px; padding-top: 7px;
    border-top: 1px solid var(--border, rgba(128, 128, 128, 0.2));
  }
  .dk-q-cooldown-hdr { font-size: 11.5px; opacity: 0.75; margin-bottom: 5px; }
  .dk-q-note { margin-top: 6px; font-size: 11.5px; opacity: 0.78; max-width: 240px; white-space: normal; }
  #t3-capsule-strip[data-compact="1"],
  #t3-capsule-strip[data-compact="2"] { font-size: 11.5px; gap: 1px; }
  #t3-capsule-strip[data-compact="1"] .dk-pill,
  #t3-capsule-strip[data-compact="2"] .dk-pill { padding: 0 5px; gap: 3.5px; }
  #t3-capsule-strip[data-compact="1"] .dk-pill-quota,
  #t3-capsule-strip[data-compact="2"] .dk-pill-quota { gap: 6px; }
  #t3-capsule-strip[data-compact="1"] .dk-pill-cache-txt > [data-i18n="cache"],
  #t3-capsule-strip[data-compact="2"] .dk-pill-cache-txt > [data-i18n="cache"] { display: none; }
  #t3-capsule-strip[data-compact="2"]:not([data-keep-weekly="true"]) [data-el="pairWk"] { display: none; }
  #t3-capsule-strip[data-compact="2"][data-keep-weekly="true"] .dk-pill { padding: 0 4px; gap: 3px; }
  #t3-capsule-strip[data-compact="2"][data-keep-weekly="true"] .dk-pill-quota { gap: 4px; }
` + COMPOSER_PICKER_CSS + EFFORT_BAR_CSS;

export const STRIP_HTML = `
  <div class="dk-mp-wrap" data-el="mpWrap" hidden></div>
  <div class="dk-grp" data-el="grpCtx">
    <button type="button" class="dk-pill" aria-expanded="false">
      <svg class="dk-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"/></svg>
      <span class="dk-val" data-k="pillCtx">0%</span>
      <span class="dk-pill-cache" data-el="pillCache">
        <span class="dk-sep">·</span>
        <span class="dk-pill-cache-body" data-el="pillCacheBody">
          <span class="dk-pill-cache-txt"><span data-i18n="cache">cache</span><span class="dk-val" data-k="pillCacheVal">--%</span></span>
          <span class="dk-pill-cache-icon" data-el="pillCacheIcon"></span>
        </span>
      </span>
      <span class="dk-speed" data-el="pillSpeed">
        <span class="dk-sep">·</span>
        <span class="dk-speed-dot" aria-hidden="true"></span>
        <span class="dk-val" data-k="pillSpeed">— tok/s</span>
      </span>
    </button>
    <div class="dk-pop dk-ctx-pop">
      <div class="dk-cache-bar">
        <div class="dk-cache-left" data-el="cacheLeft">
          <span data-i18n="cache">cache</span>
          <span data-k="valCacheHit">0%</span>
          <span class="dk-cache-meter" data-el="cacheMeter" hidden><span data-el="cacheMeterFill"></span></span>
          <span data-el="cacheIcon"></span>
        </div>
        <span data-k="cacheAge"></span>
      </div>
      <div class="dk-summary-row">
        <div class="dk-used-pct"><strong data-k="usedPct">0%</strong> <span data-i18n="used">used</span></div>
        <div class="dk-used-frac" data-k="usedFrac">0 / --</div>
      </div>
      <div class="dk-track" data-el="ctxTrack">
        <div class="dk-seg" data-el="segTurn0" style="width:0%;background:#d4940a"></div>
        <div class="dk-seg" data-el="segRead" style="width:0%;background:#388bfd"></div>
        <div class="dk-seg" data-el="segThink" style="width:0%;background:#00b386"></div>
        <div class="dk-seg" data-el="segOut" style="width:0%;background:#e86a24"></div>
      </div>
      <div class="dk-list" data-el="ctxList">
        <div class="dk-item-row"><span class="dk-bar" data-ctx-bar style="background:#d4940a"></span><div class="dk-item-body" data-ctx-body><span class="dk-item-label" data-col="label" data-i18n="turn0">turn0</span><span class="dk-item-k" data-col="value" data-k="turn0K">0</span><span class="dk-item-pct" data-col="percent" data-k="turn0Pct" hidden>0%</span></div></div>
        <div class="dk-item-row"><span class="dk-bar" data-ctx-bar style="background:#388bfd"></span><div class="dk-item-body" data-ctx-body><span class="dk-item-label" data-col="label" data-i18n="read">read</span><span class="dk-item-k" data-col="value" data-k="readK">0</span><span class="dk-item-pct" data-col="percent" data-k="readPct" hidden>0%</span></div></div>
        <div class="dk-item-row"><span class="dk-bar" data-ctx-bar style="background:#00b386"></span><div class="dk-item-body" data-ctx-body><span class="dk-item-label" data-col="label" data-i18n="think">think</span><span class="dk-item-k" data-col="value" data-k="thinkK">0</span><span class="dk-item-pct" data-col="percent" data-k="thinkPct" hidden>0%</span></div></div>
        <div class="dk-item-row"><span class="dk-bar" data-ctx-bar style="background:#e86a24"></span><div class="dk-item-body" data-ctx-body><span class="dk-item-label" data-col="label" data-i18n="write">write</span><span class="dk-item-k" data-col="value" data-k="writeK">0</span><span class="dk-item-pct" data-col="percent" data-k="writePct" hidden>0%</span></div></div>
      </div>
      <div class="dk-turn-block" data-el="turnBlock" hidden>
        <div class="dk-turn-hdr" data-i18n="turnMetrics">Last turn</div>
        <div class="dk-list" data-el="turnList">
          <div class="dk-item-row"><span class="dk-bar" data-turn-bar style="background:#8b5cf6"></span><div class="dk-item-body" data-turn-body><span class="dk-item-label" data-col="label" data-i18n="turnElapsed">Elapsed</span><span class="dk-item-k" data-col="value" data-k="turnElapsed">—</span></div></div>
          <div class="dk-item-row"><span class="dk-bar" data-turn-bar style="background:#388bfd"></span><div class="dk-item-body" data-turn-body><span class="dk-item-label" data-col="label" data-i18n="turnRequests">Requests</span><span class="dk-item-k" data-col="value" data-k="turnRequests">—</span></div></div>
          <div class="dk-item-row"><span class="dk-bar" data-turn-bar style="background:#00b386"></span><div class="dk-item-body" data-turn-body><span class="dk-item-label" data-col="label" data-i18n="turnThinking">Think</span><span class="dk-item-k" data-col="value" data-k="turnThinking">—</span></div></div>
          <div class="dk-item-row"><span class="dk-bar" data-turn-bar style="background:#e86a24"></span><div class="dk-item-body" data-turn-body><span class="dk-item-label" data-col="label" data-i18n="turnWrite">Write</span><span class="dk-item-k" data-col="value" data-k="turnWrite">—</span></div></div>
        </div>
      </div>
      <div class="dk-gen-row" data-el="genRow" hidden>
        <span data-k="genTiming">TTFT —</span>
        <span class="dk-gen-speed" data-k="genSpeed">— tok/s</span>
      </div>
      <div class="dk-avg-row" data-el="avgRow" hidden>
        <span data-i18n="avgSpeedLabel">Session avg</span>
        <span class="dk-gen-speed" data-k="avgSpeed">— tok/s</span>
      </div>
      <div class="dk-conv-usage" data-el="convUsageBlock" hidden>
        <div class="dk-conv-usage-head">
          <span><span data-i18n="convUsageLabel">This chat</span> <span class="dk-conv-usage-reqs" data-k="convReqs"></span></span>
          <span class="dk-conv-usage-total" data-k="convTotal">—</span>
        </div>
        <div class="dk-conv-usage-bar" aria-hidden="true">
          <span class="dk-cu-seg dk-cu-read" data-el="cuRead"></span>
          <span class="dk-cu-seg dk-cu-uncached" data-el="cuUncached"></span>
          <span class="dk-cu-seg dk-cu-out" data-el="cuOut"></span>
        </div>
      </div>
    </div>
  </div>
  <div class="dk-grp" data-el="grpQuota">
    <button type="button" class="dk-pill dk-pill-quota" aria-expanded="false">
      <span class="dk-q-pair" data-el="pair5h">
        <svg class="dk-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>
        <span class="dk-val" data-k="pill5h">--%</span>
      </span>
      <span class="dk-q-pair" data-el="pairWk">
        <svg class="dk-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        <span class="dk-val" data-k="pillWk">--%</span>
      </span>
    </button>
    <div class="dk-pop dk-quota-pop" data-el="quotaPop"></div>
  </div>
  <div class="dk-grp" data-el="grpError" data-alert-mode="none" hidden>
    <button type="button" class="dk-pill" aria-expanded="false">
      <svg class="dk-svg" data-alert-icon="error" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6"/><circle cx="12" cy="17" r=".6" fill="currentColor"/></svg>
      <svg class="dk-svg" data-alert-icon="queue" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>
      <span class="dk-val" data-request-error="label"></span>
    </button>
    <div class="dk-pop dk-error-pop">
      <div class="dk-error-heading" data-request-error="heading"></div>
      <div data-request-error="detail"></div>
      <div class="dk-error-diagnostic" data-request-error="diagnostic"></div>
    </div>
  </div>
`;

export function buildRuntimeBundle(ownerTs = Date.now()) {
  const pres = buildPresentationCode();
  const usageUiCode = buildUsagePresentationCode();
  const sidebarCode = buildSidebarRuntimeCode();
  const cssJson = JSON.stringify(CAPSULE_CSS);
  const htmlJson = JSON.stringify(STRIP_HTML);
  const logoSvgJson = JSON.stringify(CAPSULE_LOGO_SVG);
  const adapterJson = JSON.stringify({
    selectors: T3_DOM_SELECTORS,
    fiber: T3_FIBER_PROPS,
    storeMatchers: T3_DRAFT_STORE_MATCHERS,
  });

  const code = `(() => {
    const OWNER = ${Number(ownerTs)};
    const VERSION = ${UI_VERSION};
    if (globalThis.__t3CapsuleDeck?.owner > OWNER) return 'superseded';
    ${pres}
    ${usageUiCode}
    ${sidebarCode}
    const motionThemesFactory = ${createMotionThemes.toString()};
    const motionThemes = () => (motionThemes.instance ??= motionThemesFactory());
    const createUpstreamEffort = ${createUpstreamEffort.toString()};
    const effortEffects = () => (effortEffects.instance ??= createUpstreamEffort());
    const EFFORT_BAR_CSS = ${JSON.stringify(EFFORT_BAR_CSS)};
    ${mountEffortBar.toString()}
    ${mountOrchestratorSwitch.toString()}
    const t3ComposerPickerFactory = ${createT3ComposerPicker.toString()};
    const NATIVE_MODEL_BUBBLE_CSS = ${JSON.stringify(buildNativeModelBubbleCss(T3_DOM_SELECTORS))};

    let nativeModelStyleEl = document.getElementById('t3-capsule-native-layout');
    if (!nativeModelStyleEl) {
      nativeModelStyleEl = document.createElement('style');
      nativeModelStyleEl.id = 't3-capsule-native-layout';
      (document.head || document.documentElement).appendChild(nativeModelStyleEl);
    }
    nativeModelStyleEl.textContent = NATIVE_MODEL_BUBBLE_CSS;

    const CSS = ${cssJson};
    const HTML = ${htmlJson};
    const LOGO_SVG = ${logoSvgJson};
    const ADAPTER = ${adapterJson};
    const UUID_GLOBAL = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
    const UUID_EXACT = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const UUID_EXACT_RE = UUID_EXACT;
    const RESERVED_ROUTE_SEGMENTS = new Set(${JSON.stringify([...RESERVED_ROUTE_SEGMENTS])});
    ${parseRouteSegments.toString()}
    ${isValidThreadId.toString()}
    ${extractThreadIdFromRoute.toString()}

    function qFirst(root, sels) {
      if (!root || !Array.isArray(sels)) return null;
      for (const s of sels) {
        try {
          const el = root.querySelector(s);
          if (el) return el;
        } catch {}
      }
      return null;
    }

    function qAll(root, sels) {
      if (!root || !Array.isArray(sels)) return [];
      for (const s of sels) {
        try {
          const list = [...root.querySelectorAll(s)];
          if (list.length > 0) return list;
        } catch {}
      }
      return [];
    }

    function qClosest(el, sels) {
      if (!el || !Array.isArray(sels)) return null;
      for (const s of sels) {
        try {
          const m = el.closest(s);
          if (m) return m;
        } catch {}
      }
      return null;
    }

    function pickFiberProp(props, keys) {
      for (const k of keys || []) {
        if (props[k] !== undefined && props[k] !== null) return props[k];
      }
      return undefined;
    }

    function pickNestedFn(obj, paths) {
      for (const path of paths || []) {
        let cur = obj;
        for (const seg of path || []) {
          if (!cur || typeof cur !== 'object') { cur = undefined; break; }
          cur = cur[seg];
        }
        if (typeof cur === 'function') return cur;
      }
      return null;
    }

    function matchesAnyTokenGroup(src, groups) {
      if (!src || !Array.isArray(groups)) return false;
      for (const group of groups) {
        if (Array.isArray(group) && group.length && group.every(tok => src.includes(tok))) return true;
      }
      return false;
    }

    const shellSlots = new WeakMap();
    const hostsBySlot = new Map();
    let slotSeq = 0;

    let currentPrefs = {};
    let currentBridgePort = 47831;
    let manualQuotaRefreshSeq = 0;
    const isPageActive = () => !document.hidden && (typeof document.hasFocus !== 'function' || document.hasFocus());
    const triggerManualQuotaRefresh = () => {
      manualQuotaRefreshSeq += 1;
      if (currentBridgePort > 0) {
        fetch('http://127.0.0.1:' + currentBridgePort + '/api/quota/refresh', { method: 'POST' }).catch(() => {});
      }
    };
    let pendingSettingsPatch = {};
    let latestUsage = null;
    let latestPayload = null;
    let latestCatalog = null;
    let liveModelSelectFn = null;
    let lastPrimaryDraftTarget = null;
    let lastPrimaryDraftOptChange = null;
    let lastPrimaryAnchor = null;
    let cachedDraftStoreActions = null;

    // Right sidebar state
    let rightHostEl = null;
    let sidebarInstance = null;
    let topbarBtnEl = null;
    let topbarMetaEl = null;
    let lastTopbarSig = '';
    let capsuleTabEl = null;
    let dockEl = null;
    let panelSurfaceEl = null;
    let currentRightMode = 'hidden'; // 'native-tab' | 'dock' | 'hidden'
    let currentRightView = 'stats';
    let capsuleTabActive = false;
    let dockForcedOpen = null;
    let resizingDock = false;
    let initialPoliteDecided = false;

    function slotOfShell(shell) {
      let id = shellSlots.get(shell);
      if (!id) {
        id = 'slot-' + (++slotSeq);
        shellSlots.set(shell, id);
      }
      return id;
    }

    function extractRouteThreadId() {
      return extractThreadIdFromRoute(location.pathname, location.hash);
    }

    function isVisible(el) {
      if (!el || !el.isConnected) return false;
      if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }

    function readModelText(controls) {
      if (!controls) return '';
      const btn = qFirst(controls, ADAPTER.selectors.modelTrigger);
      return (btn?.textContent || '').replace(/\\s+/g, ' ').trim();
    }

    function normalizeModelEntry(m) {
      const descriptors = Array.isArray(m?.capabilities?.optionDescriptors) ? m.capabilities.optionDescriptors : [];
      const desc = descriptors.find(d => d.id === 'thought_level' || d.id === 'effort' || d.role === 'reasoning');
      const boolOptions = descriptors
        .filter(d => d && d.type === 'boolean' && d.id)
        .map(d => ({ id: String(d.id), label: String(d.label || d.id) }));
      const effortOptions = Array.isArray(desc?.options)
        ? desc.options.map(o => ({ id: String(o.id), label: String(o.label || o.id), isDefault: Boolean(o.isDefault) }))
        : [];
      return {
        slug: String(m?.slug || ''),
        name: String(m?.name || m?.slug || ''),
        isDefault: Boolean(m?.isDefault),
        isLegacy: Boolean(m?.isLegacy),
        effortOptionId: desc?.id ? String(desc.id) : '',
        effortOptions,
        effortDescriptor: desc ? {
          id: String(desc.id),
          options: effortOptions,
          currentValue: desc?.currentValue ? String(desc.currentValue) : '',
        } : null,
        boolOptions,
        currentValue: desc?.currentValue ? String(desc.currentValue) : '',
      };
    }

    function readFiberInfo(controls, footer, sidePane = null) {
      let fiberThreadId = '';
      let modelSelection = null;
      let catalog = null;
      let selectFn = null;
      let compactFn = null;
      let canCompact = false;
      let isSendBusy = false;
      let hasProviderStatuses = false;
      let foundStatuses = null;
      let composerModelOptions = null;
      let draftTarget = null;
      let onDraftModelOptionsChange = null;
      let crossedSideBoundary = false;
      const anchor = qFirst(controls, ADAPTER.selectors.modelTrigger) || controls?.querySelector('button') || footer;
      try {
        const fk = anchor && Object.keys(anchor).find(k => k.startsWith('__reactFiber$'));
        for (let f = fk && anchor[fk], d = 0; f && d < 60; f = f.return, d++) {
          const p = f.memoizedProps;
          const isSideNode = Boolean(sidePane && (f.stateNode === sidePane || (p && typeof p === 'object' && p['data-side-chat-pane'] !== undefined)));
          if (isSideNode) {
            if (!fiberThreadId && p && typeof p === 'object') {
              const sideTid = p['data-side-chat-pane'];
              if (isValidThreadId(sideTid)) fiberThreadId = String(sideTid).trim();
            }
            crossedSideBoundary = true;
          }
          if (!p || typeof p !== 'object') continue;
          if (!crossedSideBoundary && p.isSendBusy === true) isSendBusy = true;
          if (!crossedSideBoundary && !composerModelOptions) {
            const cmo = pickFiberProp(p, ADAPTER.fiber.composerModelOptions);
            if (cmo && typeof cmo === 'object') composerModelOptions = cmo;
          }
          if (!crossedSideBoundary && !draftTarget) {
            const rk = pickFiberProp(p, ADAPTER.fiber.routeKind);
            const did = pickFiberProp(p, ADAPTER.fiber.draftId);
            const rtr = pickFiberProp(p, ADAPTER.fiber.routeThreadRef);
            const cdt = pickFiberProp(p, ADAPTER.fiber.composerDraftTarget);
            if (rk === 'draft' && did) draftTarget = did;
            else if (rtr && typeof rtr === 'object') draftTarget = rtr;
            else if (did) draftTarget = did;
            else if (cdt !== undefined && cdt !== null) draftTarget = cdt;
          }
          if (!crossedSideBoundary && !onDraftModelOptionsChange) {
            onDraftModelOptionsChange = pickNestedFn(p, ADAPTER.fiber.draftModelOptionsChangePaths);
          }
          if (!crossedSideBoundary && !fiberThreadId) {
            const directTid = pickFiberProp(p, ADAPTER.fiber.threadId);
            if (isValidThreadId(directTid)) {
              fiberThreadId = String(directTid).trim();
            } else {
              for (const rk of ADAPTER.fiber.threadRef || []) {
                const ref = p[rk];
                const candidate = typeof ref === 'string' ? ref : (ref && typeof ref === 'object' ? (ref.threadId ?? ref.id) : '');
                if (isValidThreadId(candidate)) {
                  fiberThreadId = String(candidate).trim();
                  break;
                }
              }
            }
          }
          if (!crossedSideBoundary && !selectFn) {
            const fn = pickFiberProp(p, ADAPTER.fiber.modelSelectFn);
            if (typeof fn === 'function') selectFn = fn;
          }
          if (!crossedSideBoundary && !compactFn) {
            const cFn = pickFiberProp(p, ADAPTER.fiber.compactFn);
            if (typeof cFn === 'function') {
              compactFn = cFn;
              canCompact = !p.compactDisabled && !p.compactThreadUnavailable && !p.isSendBusy && p.canOperateThread !== false;
            }
          }
          const statuses = pickFiberProp(p, ADAPTER.fiber.providerStatuses);
          if (Array.isArray(statuses) && statuses.length) {
            hasProviderStatuses = true;
            if (!foundStatuses) foundStatuses = statuses;
          }
          const sel = !crossedSideBoundary ? pickFiberProp(p, ADAPTER.fiber.modelSelection) : null;
          if (!modelSelection && sel?.instanceId) {
            const st = Array.isArray(foundStatuses)
              ? foundStatuses.find(s => s?.instanceId === sel.instanceId)
              : null;
            modelSelection = {
              instanceId: String(sel.instanceId),
              model: String(sel.model || ''),
              options: sel.options && typeof sel.options === 'object' ? sel.options : null,
              displayName: String(st?.displayName || ''),
              driver: String(st?.driver || ''),
            };
          }
          if (!catalog && Array.isArray(statuses) && statuses.length) {
            catalog = {
              activeInstanceId: String(sel?.instanceId || modelSelection?.instanceId || ''),
              activeModel: String(sel?.model || modelSelection?.model || ''),
              activeOptions: (sel?.options && typeof sel.options === 'object' ? sel.options : null) || modelSelection?.options || null,
              instances: statuses
                .filter(s => s && s.enabled !== false && ((Array.isArray(s.models) && s.models.length > 0) || s.driver === 'antigravity'))
                .map(s => ({
                  instanceId: String(s.instanceId || ''),
                  displayName: String(s.displayName || s.instanceId || ''),
                  driver: String(s.driver || ''),
                  models: Array.isArray(s.models) ? s.models.map(normalizeModelEntry).filter(m => m.slug) : [],
                })),
            };
          }
          if (fiberThreadId && modelSelection && catalog && selectFn && compactFn && draftTarget) break;
          if (crossedSideBoundary && catalog && modelSelection?.displayName && modelSelection?.driver) break;
        }
        if (modelSelection && composerModelOptions) {
          const optsForInst = composerModelOptions[modelSelection.instanceId];
          const hasComposerOpts = Array.isArray(optsForInst)
            ? optsForInst.length > 0
            : Boolean(optsForInst && Object.keys(optsForInst).length > 0);
          if (hasComposerOpts) {
            modelSelection = { ...modelSelection, options: optsForInst };
          }
        }
        if (catalog && modelSelection?.options) {
          const selHasOpts = Array.isArray(modelSelection.options)
            ? modelSelection.options.length > 0
            : Boolean(Object.keys(modelSelection.options).length > 0);
          if (selHasOpts) {
            catalog = { ...catalog, activeOptions: modelSelection.options };
          }
        }
        if (modelSelection && foundStatuses && (!modelSelection.displayName || !modelSelection.driver)) {
          const st = foundStatuses.find(s => s?.instanceId === modelSelection.instanceId);
          if (st) {
            if (!modelSelection.displayName) modelSelection.displayName = String(st.displayName || '');
            if (!modelSelection.driver) modelSelection.driver = String(st.driver || '');
          }
        }
      } catch {}
      return {
        fiberThreadId,
        modelSelection,
        catalog,
        selectFn,
        compactFn,
        canCompact,
        isSendBusy,
        hasProviderStatuses,
        hasComposerModelOptions: Boolean(composerModelOptions),
        draftTarget,
        onDraftModelOptionsChange,
        anchor,
      };
    }

    function resolveDraftStoreActions(anchor) {
      if (cachedDraftStoreActions?.setModelSelection && cachedDraftStoreActions?.setStickyModelSelection) {
        return cachedDraftStoreActions;
      }
      const start = anchor || lastPrimaryAnchor || qFirst(document, ADAPTER.selectors.composerFooter);
      let setModelSelection = null;
      let setStickyModelSelection = null;
      try {
        const fk = start && Object.keys(start).find(k => k.startsWith('__reactFiber$'));
        for (let f = fk && start[fk], d = 0; f && d < 70; f = f.return, d++) {
          let st = f.memoizedState;
          let hi = 0;
          while (st && hi < 2000) {
            const ms = st.memoizedState;
            if (typeof ms === 'function') {
              const src = String(ms);
              if (!setModelSelection && matchesAnyTokenGroup(src, ADAPTER.storeMatchers?.setModelSelection)) {
                setModelSelection = ms;
              } else if (!setStickyModelSelection && matchesAnyTokenGroup(src, ADAPTER.storeMatchers?.setStickyModelSelection)) {
                setStickyModelSelection = ms;
              }
              if (setModelSelection && setStickyModelSelection) break;
            }
            st = st.next;
            hi++;
          }
          if (setModelSelection && setStickyModelSelection) break;
        }
      } catch {}
      if (setModelSelection || setStickyModelSelection) {
        cachedDraftStoreActions = { setModelSelection, setStickyModelSelection };
      }
      return cachedDraftStoreActions || { setModelSelection: null, setStickyModelSelection: null };
    }

    function applyModelChange(targetMeta, instanceId, modelSlug, options) {
      if (!instanceId || !modelSlug) return;
      const fn = targetMeta?.selectFn || liveModelSelectFn;
      const curSel = targetMeta?.modelSelection || (latestCatalog ? {
        instanceId: latestCatalog.activeInstanceId,
        model: latestCatalog.activeModel,
      } : null);
      const changedPair = !curSel || curSel.instanceId !== instanceId || curSel.model !== modelSlug;
      if (options === null || options === undefined) {
        if (typeof fn === 'function') {
          try { fn(instanceId, modelSlug, { focusComposer: false }); } catch {}
        }
        return;
      }
      if (changedPair && typeof fn === 'function') {
        try { fn(instanceId, modelSlug, { focusComposer: false }); } catch {}
      }
      if (Array.isArray(options)) {
        const { setModelSelection, setStickyModelSelection } = resolveDraftStoreActions(targetMeta?.anchor);
        const selPayload = options.length > 0
          ? { instanceId, model: modelSlug, options }
          : { instanceId, model: modelSlug };
        const dt = targetMeta?.draftTarget || lastPrimaryDraftTarget;
        if (dt && typeof setModelSelection === 'function') {
          try { setModelSelection(dt, selPayload, { explicit: true, replaceOptions: true }); } catch {}
        }
        if (typeof setStickyModelSelection === 'function') {
          try { setStickyModelSelection(selPayload); } catch {}
        }
        const optChange = targetMeta?.onDraftModelOptionsChange || lastPrimaryDraftOptChange;
        if (typeof optChange === 'function') {
          try { optChange(); } catch {}
        }
      }
    }

    function readNativeLimits(anchor) {
      try {
        const fk = anchor && Object.keys(anchor).find(k => k.startsWith('__reactFiber$'));
        for (let f = fk && anchor[fk], d = 0; f && d < 50; f = f.return, d++) {
          const u = pickFiberProp(f.memoizedProps || {}, ADAPTER.fiber.usage);
          if (u && (Array.isArray(u.providers) || Array.isArray(u.sources))) {
            const out = [];
            for (const p of u.providers || []) {
              if (p?.usageLimits?.windows?.length) {
                out.push({ instanceId: p.instanceId || '', label: p.displayName || p.driver || 'Provider', windows: p.usageLimits.windows });
              }
            }
            for (const s of u.sources || []) {
              for (const qa of s?.quotaAccounts || []) {
                if (qa?.windows?.length) {
                  out.push({ instanceId: qa.providerInstanceId || '', label: qa.label || s.label || 'Source', windows: qa.windows });
                }
              }
            }
            if (out.length) return out;
          }
        }
      } catch {}
      return null;
    }

    function findComposers() {
      // Drop shells nested inside another matched shell (v10 freeze guard: an outer
      // composer-shell and its inner form must never become two slots).
      const shells = qAll(document, ADAPTER.selectors.composerShells)
        .filter((s, _i, all) => !all.some(o => o !== s && o.contains(s)));
      const seenControls = new Set();
      const out = [];
      for (const shell of shells) {
        const sidePane = qClosest(shell, ADAPTER.selectors.sideChatPane);
        const isSidePane = Boolean(sidePane);
        if (isSidePane && currentPrefs.showSideChatCapsules === false) continue;

        let footer = null;
        let controls = null;
        let mode = '';
        for (const f of qAll(shell, ADAPTER.selectors.composerFooter)) {
          if (!isVisible(f)) continue;
          const c = qFirst(f, ADAPTER.selectors.composerFooterControls);
          if (c) { footer = f; controls = c; mode = 'footer'; break; }
        }
        if (!footer) {
          for (const r of qAll(shell, ADAPTER.selectors.composerRestingControls)) {
            if (r.inert || r.getAttribute('aria-hidden') === 'true') continue;
            if (!isVisible(r)) continue;
            footer = r; controls = r; mode = 'resting'; break;
          }
        }
        if (!footer || seenControls.has(controls)) continue;
        seenControls.add(controls);

        const { fiberThreadId, modelSelection, catalog, selectFn, compactFn, canCompact, isSendBusy, draftTarget, onDraftModelOptionsChange, anchor } = readFiberInfo(controls, footer, sidePane);
        if (!isSidePane && catalog) latestCatalog = catalog;
        else if (!latestCatalog && catalog) latestCatalog = catalog;
        if (!isSidePane && selectFn) liveModelSelectFn = selectFn;
        else if (!liveModelSelectFn && selectFn) liveModelSelectFn = selectFn;
        if (!isSidePane) {
          if (draftTarget) lastPrimaryDraftTarget = draftTarget;
          if (onDraftModelOptionsChange) lastPrimaryDraftOptChange = onDraftModelOptionsChange;
          if (anchor) lastPrimaryAnchor = anchor;
        } else {
          if (!lastPrimaryDraftTarget && draftTarget) lastPrimaryDraftTarget = draftTarget;
          if (!lastPrimaryDraftOptChange && onDraftModelOptionsChange) lastPrimaryDraftOptChange = onDraftModelOptionsChange;
          if (!lastPrimaryAnchor && anchor) lastPrimaryAnchor = anchor;
        }

        const sideAttrTid = sidePane?.getAttribute('data-side-chat-pane') || '';
        const threadId = fiberThreadId || (isValidThreadId(sideAttrTid) ? sideAttrTid.trim() : (!isSidePane ? extractRouteThreadId() : ''));
        const shellWidth = Math.round(shell.getBoundingClientRect().width || footer.getBoundingClientRect().width || 800);

        out.push({
          slotId: slotOfShell(shell),
          isSidePane,
          shell,
          footer,
          controls,
          mode,
          threadId,
          shellWidth,
          modelText: readModelText(controls),
          modelSelection,
          nativeLimits: readNativeLimits(footer),
          compactFn,
          canCompact,
          isSendBusy,
          selectFn,
          draftTarget,
          onDraftModelOptionsChange,
          anchor,
        });
      }
      return out;
    }

    function cacheIconHtml(status) {
      if (status === 'idle') return '';
      if (status === 'cold') return '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#e06c75" stroke-width="2" stroke-linecap="round"><line x1="2.2" y1="2.2" x2="9.8" y2="9.8"/><line x1="9.8" y1="2.2" x2="2.2" y2="9.8"/></svg>';
      if (status === 'warning') return '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#d4940a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="4.8"/><polyline points="6 3.5 6 6 7.8 7.2"/></svg>';
      return '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 6.5 4.8 9.2 10 3"/></svg>';
    }

    function renderQuotaHtml(v, ui) {
      let html = '';
      if (v.accountLabel) {
        html += '<div class="dk-q-acct">' + ui.escapeHtml(v.t.account + ': ' + v.accountLabel) + '</div>';
      }
      const order = { '5h': 0, weekly: 1 };
      if (!v.groups.length) {
        if (v.quotaPaused && v.quotaStale) {
          html += '<div class="dk-q-note" data-quota-retry="1" style="cursor:pointer;text-decoration:underline">' + ui.escapeHtml(v.quotaStale) + '</div>';
        }
        let msg = v.t.noQuota;
        if (v.quotaReason === 'account-mismatch') msg = v.t.noQuotaMismatch;
        else if (v.quotaReason === 'cli-unauthenticated') {
          msg = v.t.noQuotaCliAuth;
          if (v.quotaExpiredAt > 0) {
            msg += ' (' + v.t.noQuotaLastSeen + ' ' + new Date(v.quotaExpiredAt).toLocaleTimeString([], { hour12: false }) + ')';
          }
        } else if (v.quotaReason === 'cdp-missing-port') {
          msg = v.t.noQuotaCdpOff;
          if (v.quotaExpiredAt > 0) {
            msg += ' (' + v.t.noQuotaLastSeen + ' ' + new Date(v.quotaExpiredAt).toLocaleTimeString([], { hour12: false }) + ')';
          }
        } else if (v.quotaReason === 'cdp-offline' || v.quotaReason === 'cdp-stale-expired') {
          msg = v.t.noQuotaOffline;
          if (v.quotaExpiredAt > 0) {
            msg += ' (' + v.t.noQuotaLastSeen + ' ' + new Date(v.quotaExpiredAt).toLocaleTimeString([], { hour12: false }) + ')';
          }
        }
        html += '<div class="dk-q-note">' + ui.escapeHtml(msg) + '</div>';
      } else {
        for (const g of v.groups) {
          const title = ui.formatGroupTitle(g.displayName);
          const isActive = v.activeTitle && title === v.activeTitle;
          html += '<div class="dk-q-group"><div class="dk-q-title">' + ui.escapeHtml(title) +
            (isActive ? '<span class="dk-q-dot" aria-hidden="true"></span>' : '') + '</div>';
          const sorted = [...(g.buckets || [])].sort((a, b) => (order[a.window] ?? 2) - (order[b.window] ?? 2));
          for (const b of sorted) {
            const label = ui.formatLabel(b.window === '5h' ? v.t.fiveHours : b.window === 'weekly' ? v.t.weekly : b.displayName, v.prefs);
            const pct = Math.round((b.remainingFraction || 0) * 100);
            const color = ui.quotaColor(b.remainingFraction);
            const ind = v.quotaIndicator === 'bar'
              ? '<span class="dk-q-meter"><span style="width:' + pct + '%;background:' + color + '"></span></span>'
              : ui.makeRingSvg(b.remainingFraction, 16);
            const reset = ui.fmtReset(b.resetTime, v.t, Date.now(), v.prefs);
            html += '<div class="dk-q-row"><span>' + ui.escapeHtml(label) + '</span><span class="dk-q-pct">' + pct + '%</span>' + ind + '<span>' + ui.escapeHtml(reset) + '</span></div>';
          }
          html += '</div>';
        }
        if (v.quotaStale) {
          html += v.quotaPaused
            ? '<div class="dk-q-note" data-quota-retry="1" style="cursor:pointer;text-decoration:underline">' + ui.escapeHtml(v.quotaStale) + '</div>'
            : '<div class="dk-q-note">' + ui.escapeHtml(v.quotaStale) + '</div>';
        }
      }
      if (v.cooldownAccounts.length > 0) {
        html += '<div class="dk-q-cooldown"><div class="dk-q-cooldown-hdr">' + ui.escapeHtml(v.t.cooldownTitle) + '</div>';
        for (const acc of v.cooldownAccounts) {
          html += '<div class="dk-q-group"><div class="dk-q-title">' + ui.escapeHtml(acc.displayName || acc.instanceId) + '</div>';
          for (const b of acc.buckets || []) {
            const winLbl = b.window === '5h' ? v.t.fiveHours : b.window === 'weekly' ? v.t.weekly : b.window;
            const label = (b.pool ? b.pool + ' · ' : '') + winLbl;
            const ind = v.quotaIndicator === 'bar'
              ? '<span class="dk-q-meter"><span style="width:0%;background:#ef4444"></span></span>'
              : ui.makeRingSvg(0, 16);
            const reset = ui.fmtReset(b.resetTime, v.t, Date.now(), v.prefs);
            html += '<div class="dk-q-row"><span>' + ui.escapeHtml(label) + '</span><span class="dk-q-pct" style="color:#e06c75">0%</span>' + ind + '<span>' + ui.escapeHtml(reset) + '</span></div>';
          }
          html += '</div>';
        }
        html += '</div>';
      }
      return html;
    }

    function renderHostPayload(host, payload, compactTier, targetMeta = null) {
      const strip = host.shadowRoot.getElementById('t3-capsule-strip');
      if (!strip) return;
      strip.dataset.compact = compactTier;
      strip.dataset.keepWeekly = payload?.prefs?.showWeeklyInCompact === true ? 'true' : 'false';
      const prefs = payload?.prefs || currentPrefs || {};
      strip.dataset.density = prefs.density || 'compact';
      strip.dataset.panelLayout = prefs.panelLayout || 'natural';
      host.dataset.panelShadow = prefs.panelShadow || 'rich';
      host.dataset.panelAnimation = prefs.panelAnimation || 'fast';
      const ui = globalThis.__t3CapsuleUI;
      strip.style.setProperty('--agy-font-family', ui.resolveFontStack(prefs));
      if (!payload) return;
      strip._lastPayload = payload;
      strip._lastCompactTier = compactTier;
      strip._lastTargetMeta = targetMeta;

      const v = ui.computeView(payload);
      strip.dataset.contextTone = v.contextTone;

      const setText = (sel, text) => {
        const el = strip.querySelector(sel);
        if (el && el.textContent !== text) el.textContent = text;
      };
      setText('[data-k="pillCtx"]', compactTier === '2' && v.compactState === 'compacting' ? v.t.compacting : v.pillCtxText);
      setText('[data-k="pillCacheVal"]', v.pillCacheVal);
      setText('[data-k="pillSpeed"]', v.speedVal);
      setText('[data-k="valCacheHit"]', v.cacheHitText + (v.cacheMissSuffix || ''));
      setText('[data-k="cacheAge"]', v.cacheCountdown);
      setText('[data-k="usedPct"]', v.summaryPctText);
      setText('[data-k="usedFrac"]', (v.compactionPrefix || '') + v.summaryFracText);
      setText('[data-k="turn0K"]', v.turn0K);
      setText('[data-k="readK"]', v.readK);
      setText('[data-k="thinkK"]', v.thinkK);
      setText('[data-k="writeK"]', v.writeK);
      setText('[data-k="turn0Pct"]', v.turn0Pct);
      setText('[data-k="readPct"]', v.readPct);
      setText('[data-k="thinkPct"]', v.thinkPct);
      setText('[data-k="writePct"]', v.writePct);
      setText('[data-k="genTiming"]', v.t.ttft + ' ' + v.timingVal);
      setText('[data-k="genSpeed"]', v.speedVal);
      setText('[data-k="pill5h"]', v.pill5h);
      setText('[data-k="pillWk"]', v.pillWk);
      if (v.turnView) {
        setText('[data-k="turnElapsed"]', v.turnView.elapsed);
        setText('[data-k="turnRequests"]', v.turnView.requests);
        setText('[data-k="turnThinking"]', v.turnView.thinking);
        setText('[data-k="turnWrite"]', v.turnView.write);
      }

      for (const node of strip.querySelectorAll('[data-i18n]')) {
        const rawVal = v.t[node.dataset.i18n];
        if (!rawVal) continue;
        const val = ['cache', 'turn0', 'read', 'think', 'write', 'used', 'turnMetrics', 'turnElapsed', 'turnRequests', 'turnThinking', 'turnWrite'].includes(node.dataset.i18n)
          ? ui.formatLabel(rawVal, prefs)
          : rawVal;
        if (node.textContent !== val) node.textContent = val;
      }

      const speedEl = strip.querySelector('[data-el="pillSpeed"]');
      if (speedEl) {
        speedEl.hidden = !v.hasSpeed;
        speedEl.dataset.tier = v.speedTier;
        speedEl.dataset.motion = v.speedMotion;
        speedEl.dataset.effects = v.speedEffects ? 'true' : 'false';
      }

      const iconHtml = v.cacheIndicator === 'ring'
        ? ui.makeRingSvg(v.cacheProgressFrac, 12, v.cacheProgressColor)
        : cacheIconHtml(v.cacheStatus);
      const pillCacheEl = strip.querySelector('[data-el="pillCache"]');
      if (pillCacheEl) pillCacheEl.hidden = !v.hasFooterCache;
      const pillCacheBody = strip.querySelector('[data-el="pillCacheBody"]');
      if (pillCacheBody) pillCacheBody.dataset.status = v.pillCacheStatus;
      const pillCacheIcon = strip.querySelector('[data-el="pillCacheIcon"]');
      const pillCacheIconHtml = v.hasCacheData ? iconHtml : '';
      if (pillCacheIcon && pillCacheIcon.innerHTML !== pillCacheIconHtml) pillCacheIcon.innerHTML = pillCacheIconHtml;

      const cacheLeft = strip.querySelector('[data-el="cacheLeft"]');
      if (cacheLeft) cacheLeft.dataset.status = v.cacheStatus;
      const cacheMeter = strip.querySelector('[data-el="cacheMeter"]');
      const cacheMeterFill = strip.querySelector('[data-el="cacheMeterFill"]');
      if (cacheMeter && cacheMeterFill) {
        cacheMeter.hidden = v.cacheIndicator !== 'bar';
        if (!cacheMeter.hidden) {
          cacheMeterFill.style.width = v.cacheProgressPct;
          cacheMeterFill.style.backgroundColor = v.cacheProgressColor;
        }
      }
      const cacheIcon = strip.querySelector('[data-el="cacheIcon"]');
      if (cacheIcon) {
        cacheIcon.hidden = v.cacheIndicator === 'bar';
        if (!cacheIcon.hidden && cacheIcon.innerHTML !== iconHtml) cacheIcon.innerHTML = iconHtml;
      }

      const setW = (sel, w) => { const el = strip.querySelector(sel); if (el) el.style.width = w; };
      setW('[data-el="segTurn0"]', v.segTurn0W);
      setW('[data-el="segRead"]', v.segReadW);
      setW('[data-el="segThink"]', v.segThinkW);
      setW('[data-el="segOut"]', v.segOutW);

      const showBreakdown = prefs.showContextBreakdown !== false;
      const ctxTrack = strip.querySelector('[data-el="ctxTrack"]');
      const ctxList = strip.querySelector('[data-el="ctxList"]');
      if (ctxTrack) ctxTrack.hidden = !showBreakdown;
      if (ctxList) {
        ctxList.hidden = !showBreakdown;
        ctxList.dataset.layout = prefs.contextLayout === 'rows' ? 'rows' : 'columns';
      }
      const ctxMarker = prefs.contextMarker === 'dot' ? 'dot' : 'square';
      for (const bar of strip.querySelectorAll('[data-ctx-bar]')) bar.dataset.marker = ctxMarker;

      const orderMap = {};
      String(prefs.columnOrder || 'label,value,percent').split(',').forEach((k, idx) => { orderMap[k.trim()] = String(idx); });
      const showLbl = prefs.columnLabel !== false;
      const showVal = prefs.columnValue !== false;
      const showPct = prefs.columnPercent === true;
      for (const body of strip.querySelectorAll('[data-ctx-body], [data-turn-body]')) {
        for (const child of body.children) {
          const col = child.dataset?.col;
          if (!col) continue;
          if (orderMap[col] !== undefined) child.style.order = orderMap[col];
          if (body.hasAttribute('data-ctx-body')) {
            if (col === 'label') child.hidden = !showLbl;
            if (col === 'value') child.hidden = !showVal;
            if (col === 'percent') child.hidden = !showPct;
          }
        }
      }

      const turnBlock = strip.querySelector('[data-el="turnBlock"]');
      const turnList = strip.querySelector('[data-el="turnList"]');
      if (turnBlock) turnBlock.hidden = !v.hasTurnMetrics;
      if (turnList) turnList.dataset.layout = prefs.turnLayout === 'rows' ? 'rows' : 'columns';
      const tMarker = prefs.turnMarker === 'dot' ? 'dot' : 'square';
      for (const bar of strip.querySelectorAll('[data-turn-bar]')) bar.dataset.marker = tMarker;

      const genRow = strip.querySelector('[data-el="genRow"]');
      if (genRow) genRow.hidden = !v.hasRequestMetrics;
      const avgRow = strip.querySelector('[data-el="avgRow"]');
      if (avgRow) {
        avgRow.hidden = !v.hasAvgTps;
        if (v.hasAvgTps) {
          avgRow.title = v.t.avgSpeedTip || '';
          setText('[data-k="avgSpeed"]', v.avgSpeedText);
        }
      }
      const cuBlock = strip.querySelector('[data-el="convUsageBlock"]');
      if (cuBlock) {
        cuBlock.hidden = !v.hasConversationUsage;
        if (v.hasConversationUsage && v.convUsage) {
          setText('[data-k="convReqs"]', v.convUsage.requestsText);
          setText('[data-k="convTotal"]', v.convUsage.total);
          setW('[data-el="cuRead"]', v.convUsage.cacheReadW);
          setW('[data-el="cuUncached"]', v.convUsage.uncachedW);
          setW('[data-el="cuOut"]', v.convUsage.outputW);
          cuBlock.title = [
            v.t.usageCacheRead + ': ' + v.convUsage.cacheRead,
            v.t.usageUncached + ': ' + v.convUsage.uncached,
            v.t.usageOutput + ': ' + v.convUsage.output,
          ].join('\\n');
        }
      }

      const grpQuota = strip.querySelector('[data-el="grpQuota"]');
      if (grpQuota) grpQuota.dataset.stale = v.quotaStaleFlag ? 'true' : 'false';
      const pair5h = strip.querySelector('[data-el="pair5h"]');
      const pairWk = strip.querySelector('[data-el="pairWk"]');
      if (pair5h) pair5h.hidden = Boolean(v.hideUnavailableQuota && v.groups.length > 0 && v.b5hMissing);
      if (pairWk) pairWk.hidden = Boolean(v.hideUnavailableQuota && v.groups.length > 0 && v.bWkMissing);
      const p5 = strip.querySelector('[data-k="pill5h"]');
      if (p5) p5.dataset.tone = v.tone5h || '';
      const pWk = strip.querySelector('[data-k="pillWk"]');
      if (pWk) pWk.dataset.tone = v.toneWk || '';

      const quotaPop = strip.querySelector('[data-el="quotaPop"]');
      const qHtml = renderQuotaHtml(v, ui);
      if (quotaPop && quotaPop.innerHTML !== qHtml) quotaPop.innerHTML = qHtml;

      // Alert pill (Request failure / First-token queue wait)
      const grpError = strip.querySelector('[data-el="grpError"]');
      if (grpError) {
        const av = v.alert || { mode: 'none', visible: false };
        grpError.hidden = !av.visible;
        grpError.dataset.alertMode = av.mode;
        for (const node of grpError.querySelectorAll('[data-request-error]')) {
          const val = av[node.dataset.requestError] || '';
          if (node.textContent !== val) node.textContent = val;
        }
        const errBtn = grpError.querySelector('.dk-pill');
        if (errBtn && av.visible) {
          const prefix = av.mode === 'queue' ? v.t.queueHeading : v.t.requestFailure;
          errBtn.setAttribute('aria-label', prefix + ': ' + av.label);
        }
      }

      // Live tick interval for queue wait seconds when wait countdown is active
      const liveWaitActive = Boolean(payload?.turnQueue && !payload.turnQueue.turnTerminal && Number(payload.turnQueue.waitingSinceMs) > 0 && (payload.isRunning || payload.turnQueue.hasPendingPlanner));
      if (liveWaitActive && !strip._queueTickTimer) {
        strip._queueTickTimer = setInterval(() => {
          if (strip.isConnected && strip._lastPayload) {
            renderHostPayload(host, strip._lastPayload, strip._lastCompactTier || '0', strip._lastTargetMeta);
          }
        }, 1000);
      } else if (!liveWaitActive && strip._queueTickTimer) {
        clearInterval(strip._queueTickTimer);
        strip._queueTickTimer = 0;
      }

      // Enhanced Composer Model Capsule + Effort Slider + Orchestrator 3D Switch
      const mpWrap = strip.querySelector('[data-el="mpWrap"]');
      const activeCatalog = targetMeta?.catalog || latestCatalog;
      const selectFnForSlot = targetMeta?.selectFn || liveModelSelectFn;
      const canEnhancePicker = Boolean(
        prefs.modelEffortPicker !== false &&
        activeCatalog?.instances?.length &&
        typeof selectFnForSlot === 'function'
      );
      if (targetMeta?.controls) {
        const footerScope = targetMeta.footer || targetMeta.controls;
        if (prefs.hideModelTags) footerScope.setAttribute('data-t3-hide-tags', 'true');
        else footerScope.removeAttribute('data-t3-hide-tags');
        const trig = qFirst(targetMeta.controls, ADAPTER.selectors.modelTrigger);
        if (canEnhancePicker && trig) {
          trig.setAttribute('data-t3-native-model-trigger', 'true');
          footerScope.setAttribute('data-t3-composer-picker', 'enhanced');
        } else {
          footerScope.removeAttribute('data-t3-composer-picker');
          if (trig) trig.removeAttribute('data-t3-native-model-trigger');
        }
      }
      if (mpWrap) {
        if (canEnhancePicker) {
          if (!strip._modelPickerHost) {
            const factory = t3ComposerPickerFactory({
              effortEffects,
              motionThemes,
              mountEffortBar,
              mountOrchestratorSwitch,
              escapeHtml: ui.escapeHtml,
            });
            strip._modelPickerHost = factory.createPickerHost(mpWrap, {
              onSelectModel(instanceId, modelSlug, options) {
                applyModelChange(strip._lastTargetMeta, instanceId, modelSlug, options);
              },
              onCommitPref(patch) {
                commitPrefsFromUi(patch);
                if (patch && typeof patch === 'object' && currentBridgePort > 0) {
                  fetch('http://127.0.0.1:' + currentBridgePort + '/api/settings', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(patch),
                  }).catch(() => {});
                }
              },
            });
          }
          mpWrap.hidden = false;
          const storeActs = resolveDraftStoreActions(targetMeta?.anchor);
          const canWriteOptions = Boolean(
            ((targetMeta?.draftTarget || lastPrimaryDraftTarget) && storeActs.setModelSelection) ||
            storeActs.setStickyModelSelection ||
            targetMeta?.onDraftModelOptionsChange ||
            lastPrimaryDraftOptChange
          );
          strip._modelPickerHost.update({
            prefs,
            catalog: activeCatalog,
            modelSelection: targetMeta?.modelSelection || payload?.modelSelection || {
              instanceId: payload?.providerInstanceId || '',
              model: payload?.modelText || payload?.model || '',
            },
            modelText: payload?.modelText || payload?.model || '',
            exhaustions: payload?.exhaustions || [],
            canWriteOptions,
          });
        } else {
          mpWrap.hidden = true;
          strip._modelPickerHost?.dispose?.();
          strip._modelPickerHost = null;
        }
      }

      if (prefs.panelLayout === 'matched') {
        const pops = [...strip.querySelectorAll('.dk-pop')].filter(p => !p.closest('.dk-grp')?.hidden);
        for (const p of pops) p.style.height = '';
        if (pops.length > 1) {
          let maxH = 0;
          for (const p of pops) maxH = Math.max(maxH, p.scrollHeight || 0);
          if (maxH > 0) for (const p of pops) p.style.height = maxH + 'px';
        }
      } else {
        for (const p of strip.querySelectorAll('.dk-pop')) p.style.height = '';
      }

      strip._layoutPopovers?.();
    }

    function wireInteractions(shadow, strip) {
      const groups = [...strip.querySelectorAll('.dk-grp')];
      const overlays = groups.map(g => g.querySelector('.dk-pop')).filter(Boolean);
      const useTopLayer = overlays.length > 0 && overlays.every(p => typeof p.showPopover === 'function');
      if (useTopLayer) for (const p of overlays) p.popover = 'manual';

      let pinned = null;
      const closePinned = () => {
        if (!pinned) return;
        pinned.removeAttribute('data-pinned');
        pinned.querySelector('.dk-pill')?.setAttribute('aria-expanded', 'false');
        const pop = pinned.querySelector('.dk-pop');
        if (useTopLayer && pop?.matches(':popover-open')) pop.hidePopover();
        pinned = null;
      };

      const layout = (strip._layoutPopovers = (grp = pinned || strip.querySelector('.dk-grp:hover')) => {
        const pop = grp?.querySelector('.dk-pop') || null;
        if (useTopLayer) {
          for (const ov of overlays) if (ov !== pop && ov.matches(':popover-open')) ov.hidePopover();
        }
        if (!pop) return;
        if (useTopLayer && !pop.matches(':popover-open')) pop.showPopover();
        const pillRect = grp.querySelector('.dk-pill').getBoundingClientRect();
        const popRect = pop.getBoundingClientRect();
        const left = Math.max(8, Math.min(window.innerWidth - popRect.width - 8, pillRect.left));
        if (useTopLayer) {
          pop.style.left = left + 'px';
          pop.style.top = Math.max(8, pillRect.top - popRect.height - 8) + 'px';
          pop.style.bottom = 'auto';
        } else {
          pop.style.left = (left - pillRect.left) + 'px';
        }
      });

      for (const grp of groups) {
        const btn = grp.querySelector('.dk-pill');
        grp.addEventListener('mouseenter', () => layout(grp));
        grp.addEventListener('mouseleave', () => layout());
        btn.addEventListener('click', e => {
          e.stopPropagation();
          if (grp.dataset.el === 'grpQuota') {
            try { triggerManualQuotaRefresh(); } catch {}
          }
          const wasPinned = pinned === grp;
          closePinned();
          if (!wasPinned) {
            pinned = grp;
            grp.setAttribute('data-pinned', 'true');
            btn.setAttribute('aria-expanded', 'true');
            layout(grp);
          }
        });
      }

      const onStripClick = e => {
        const retryEl = e.target?.closest?.('[data-quota-retry]');
        if (retryEl) {
          e.stopPropagation();
          triggerManualQuotaRefresh();
        }
      };
      strip.addEventListener('click', onStripClick);

      const onDocClick = e => {
        if (pinned && !shadow.contains(e.composedPath()[0])) closePinned();
      };
      const onKeyDown = e => { if (e.key === 'Escape') closePinned(); };
      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onKeyDown);
      strip._cleanup = () => {
        closePinned();
        if (strip._queueTickTimer) { clearInterval(strip._queueTickTimer); strip._queueTickTimer = 0; }
        strip._modelPickerHost?.dispose?.();
        strip._modelPickerHost = null;
        strip.removeEventListener('click', onStripClick);
        document.removeEventListener('click', onDocClick);
        document.removeEventListener('keydown', onKeyDown);
      };
    }

    function clearNativePickerAttrs() {
      for (const el of document.querySelectorAll('[data-t3-composer-picker]')) el.removeAttribute('data-t3-composer-picker');
      for (const el of document.querySelectorAll('[data-t3-native-model-trigger]')) el.removeAttribute('data-t3-native-model-trigger');
      for (const el of document.querySelectorAll('[data-t3-hide-tags]')) el.removeAttribute('data-t3-hide-tags');
    }

    function unmountSlot(slotId) {
      const host = hostsBySlot.get(slotId);
      if (host) {
        const strip = host.shadowRoot?.getElementById('t3-capsule-strip');
        strip?._cleanup?.();
        const meta = strip?._lastTargetMeta;
        if (meta?.footer || meta?.controls) {
          const scope = meta.footer || meta.controls;
          scope.removeAttribute?.('data-t3-composer-picker');
          scope.removeAttribute?.('data-t3-hide-tags');
          const trig = qFirst(meta.controls, ADAPTER.selectors.modelTrigger);
          trig?.removeAttribute?.('data-t3-native-model-trigger');
        }
        host.remove();
        hostsBySlot.delete(slotId);
      }
    }

    function unmountBottomHosts() {
      for (const slotId of [...hostsBySlot.keys()]) unmountSlot(slotId);
      clearNativePickerAttrs();
      for (const stray of document.querySelectorAll('.t3-capsule-host, #t3-capsule-host')) {
        stray.shadowRoot?.getElementById('t3-capsule-strip')?._cleanup?.();
        stray.remove();
      }
    }

    function mountAndRenderBottom(payloadMap) {
      const composers = findComposers();
      if (!composers.length) {
        unmountBottomHosts();
        try { launchPanelRuntime?.sync?.([]); } catch {}
        try { inputPetRuntime?.sync?.(null); } catch {}
        return false;
      }

      const activeSlots = new Set(composers.map(c => c.slotId));
      for (const slotId of [...hostsBySlot.keys()]) {
        if (!activeSlots.has(slotId)) unmountSlot(slotId);
      }
      for (const stray of document.querySelectorAll('.t3-capsule-host, #t3-capsule-host')) {
        const sid = stray.getAttribute('data-t3-capsule-slot');
        if (!sid || !activeSlots.has(sid) || hostsBySlot.get(sid) !== stray) {
          stray.shadowRoot?.getElementById('t3-capsule-strip')?._cleanup?.();
          stray.remove();
        }
      }

      const primaryTarget = composers.find(c => !c.isSidePane) || composers[0];
      const primarySlotId = primaryTarget.slotId;
      let primarySlotData = null;
      for (const target of composers) {
        const { slotId, controls, mode, shellWidth } = target;
        let host = hostsBySlot.get(slotId);
        if (!host) {
          host = document.createElement('div');
          host.className = 't3-capsule-host';
          host.setAttribute('data-t3-capsule-slot', slotId);
          host.setAttribute('translate', 'no');
          const shadow = host.attachShadow({ mode: 'open' });
          const style = document.createElement('style');
          style.textContent = CSS;
          const strip = document.createElement('div');
          strip.id = 't3-capsule-strip';
          strip.innerHTML = HTML;
          shadow.append(style, strip);
          wireInteractions(shadow, strip);
          hostsBySlot.set(slotId, host);
        }

        const desiredId = slotId === primarySlotId ? 't3-capsule-host' : ('t3-capsule-host-' + slotId);
        if (host.id !== desiredId) host.id = desiredId;

        if (mode === 'resting') {
          if (host.parentElement !== controls || controls.lastElementChild !== host) {
            controls.appendChild(host);
          }
        } else if (host.parentElement !== controls.parentElement || host.previousElementSibling !== controls) {
          controls.insertAdjacentElement('afterend', host);
        }

        const compactTier = shellWidth < 430 ? '2' : shellWidth < 580 ? '1' : '0';
        const slotData = payloadMap?.slots
          ? (payloadMap.slots[slotId] || (target.threadId && payloadMap.byThread?.[target.threadId]) || null)
          : payloadMap;
        if (slotId === primarySlotId) primarySlotData = slotData;
        renderHostPayload(host, slotData, compactTier, target);
      }
      try {
        launchPanelRuntime?.sync?.(composers.map(c => ({ shell: c.shell, footer: c.footer, side: c.isSidePane })));
      } catch {}
      try {
        const petEntry = primaryTarget
          ? { shell: primaryTarget.shell, footer: primaryTarget.footer, threadId: primaryTarget.threadId || primarySlotData?.threadId || '', data: primarySlotData }
          : null;
        inputPetRuntime?.sync?.(petEntry);
      } catch {}
      return true;
    }

    // ---- Right-side Panel Manager ----
    const commitPrefsFromUi = patch => {
      if (!patch || typeof patch !== 'object') return;
      currentPrefs = { ...currentPrefs, ...patch };
      pendingSettingsPatch = { ...pendingSettingsPatch, ...patch };
      try { effortEffects().applySidecarPrefs(currentPrefs, window); } catch {}
      if (latestPayload) {
        mountAndRenderBottom(latestPayload);
        const primaryData = latestPayload?.primary || (latestPayload?.slots ? Object.values(latestPayload.slots)[0] : latestPayload);
        updateTopbarStatus(primaryData, hostsBySlot.size > 0);
        sidebarInstance?.update({
          data: primaryData,
          prefs: currentPrefs,
          catalog: latestCatalog,
          bridgePort: currentBridgePort,
        });
      }
      if ('showRightSidebar' in patch || 'rightSidebarWidth' in patch) {
        if ('showRightSidebar' in patch) dockForcedOpen = patch.showRightSidebar !== false;
        syncRightPanel();
      }
    };
    window.__t3CapsuleCommitFx = commitPrefsFromUi;

    function ensureSidebarInstance() {
      if (!rightHostEl) {
        rightHostEl = document.createElement('div');
        rightHostEl.id = 't3-capsule-sidebar-host';
        rightHostEl.setAttribute('translate', 'no');
        rightHostEl.style.cssText = 'flex:1 1 auto;min-height:0;height:100%;display:block;overflow:hidden;';
        const shadow = rightHostEl.attachShadow({ mode: 'open' });
        sidebarInstance = globalThis.__t3CapsuleSidebar.mount(shadow, {
          onSaveSettings: commitPrefsFromUi,
          onSelectModel(instanceId, modelSlug, options) {
            applyModelChange(null, instanceId, modelSlug, options);
          },
          onManualQuotaRefresh: triggerManualQuotaRefresh,
          onViewChange(v) {
            currentRightView = v;
            if (v === 'stats' && latestUsage) sidebarInstance?.updateUsage(latestUsage);
          },
        });
      }
      return rightHostEl;
    }

    function restoreNativePanelPanes() {
      const surface = qFirst(document, ADAPTER.selectors.rightPanelSurface);
      if (surface) {
        for (const child of surface.children) {
          if (child === panelSurfaceEl) continue;
          if (child.hasAttribute('data-t3-capsule-hidden-pane')) {
            child.style.display = child.dataset.t3OrigDisplay ?? '';
            child.removeAttribute('data-t3-capsule-hidden-pane');
            delete child.dataset.t3OrigDisplay;
          }
        }
      }
      const tabList = qFirst(document, ADAPTER.selectors.rightPanelTabList);
      if (tabList) {
        for (const tab of tabList.querySelectorAll('[data-active-tab]')) {
          if (tab === capsuleTabEl) continue;
          if ('t3OrigActiveTab' in tab.dataset) {
            tab.setAttribute('data-active-tab', tab.dataset.t3OrigActiveTab);
            delete tab.dataset.t3OrigActiveTab;
          }
        }
      }
    }

    function applyNativeTabVisibility() {
      const surface = qFirst(document, ADAPTER.selectors.rightPanelSurface);
      const tabList = qFirst(document, ADAPTER.selectors.rightPanelTabList);
      if (!surface || !panelSurfaceEl || !capsuleTabEl) return;

      if (capsuleTabActive) {
        for (const child of surface.children) {
          if (child === panelSurfaceEl) continue;
          if (!child.hasAttribute('data-t3-capsule-hidden-pane')) {
            child.dataset.t3OrigDisplay = child.style.display;
            child.setAttribute('data-t3-capsule-hidden-pane', 'true');
            child.style.display = 'none';
          }
        }
        panelSurfaceEl.style.display = 'flex';
        if (tabList) {
          for (const tab of tabList.querySelectorAll('[data-active-tab]')) {
            if (tab === capsuleTabEl) continue;
            if (!('t3OrigActiveTab' in tab.dataset)) {
              tab.dataset.t3OrigActiveTab = tab.getAttribute('data-active-tab') || 'false';
            }
            tab.setAttribute('data-active-tab', 'false');
          }
        }
        capsuleTabEl.setAttribute('data-active-tab', 'true');
        capsuleTabEl.style.background = 'var(--accent, rgba(128,128,128,0.16))';
        capsuleTabEl.style.color = 'var(--foreground, inherit)';
      } else {
        restoreNativePanelPanes();
        panelSurfaceEl.style.display = 'none';
        capsuleTabEl.setAttribute('data-active-tab', 'false');
        capsuleTabEl.style.background = 'transparent';
        capsuleTabEl.style.color = 'var(--muted-foreground, #71717a)';
      }
      sidebarInstance?.setVisible?.(Boolean(capsuleTabActive));
    }

    function unmountNativeTab() {
      restoreNativePanelPanes();
      capsuleTabEl?.remove();
      capsuleTabEl = null;
      panelSurfaceEl?.remove();
      panelSurfaceEl = null;
      for (const stray of document.querySelectorAll('#t3-capsule-tab, #t3-capsule-panel-surface')) stray.remove();
    }

    function unmountDock() {
      dockEl?.remove();
      dockEl = null;
      for (const stray of document.querySelectorAll('#t3-capsule-right-dock')) stray.remove();
      sidebarInstance?.setVisible?.(false);
    }

    function ensureTopbarToggle() {
      const host = qFirst(document, ADAPTER.selectors.topbarControls);
      if (!host) return;
      for (const stray of document.querySelectorAll('#t3-capsule-topbar-toggle')) {
        if (stray !== topbarBtnEl || stray.parentElement !== host) stray.remove();
      }
      if (!topbarBtnEl || topbarBtnEl.parentElement !== host) {
        topbarBtnEl?.remove();
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 't3-capsule-topbar-toggle';
        btn.title = 'agy-capsule';
        btn.setAttribute('aria-label', 'agy-capsule');
        btn.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;border:0;background:transparent;cursor:pointer;padding:0;pointer-events:auto;flex-shrink:0;opacity:0.9;';
        btn.innerHTML = LOGO_SVG.replace('width="16" height="16"', 'width="16" height="16"') + '<span class="t3-capsule-topbar-meta" style="display:none;white-space:nowrap;"></span>';
        topbarMetaEl = btn.querySelector('.t3-capsule-topbar-meta');
        lastTopbarSig = '';
        btn.addEventListener('click', e => {
          e.stopPropagation();
          toggleRightPanel();
        });
        host.insertBefore(btn, host.firstChild);
        topbarBtnEl = btn;
      }
    }

    function updateTopbarStatus(primaryData, hasFooter) {
      if (!topbarBtnEl || !topbarMetaEl) return;
      const ui = globalThis.__t3CapsuleUI;
      const v = ui.computeView({ ...(primaryData || {}), prefs: primaryData?.prefs || currentPrefs });
      const parts = [];
      if (!(v.hideUnavailableQuota && v.groups.length > 0 && v.b5hMissing)) parts.push('5h ' + v.pill5h);
      if (!(v.hideUnavailableQuota && v.groups.length > 0 && v.bWkMissing)) parts.push('wk ' + v.pillWk);
      const mode = hasFooter ? 'icon' : 'pill';
      let label = '';
      if (mode === 'pill') {
        if (parts.length && parts.some(p => !p.endsWith('--%'))) label = parts.join(' · ');
        else if (v.groups.length === 0) label = '--%';
        else label = parts.join(' · ') || '--%';
      }
      const tone = (v.tone5h === 'error' || v.toneWk === 'error')
        ? 'error'
        : (v.tone5h === 'warning' || v.toneWk === 'warning')
          ? 'warning'
          : '';
      const tip = label
        ? ('agy-capsule · ' + label)
        : (parts.length ? ('agy-capsule · ' + parts.join(' · ')) : 'agy-capsule');
      const sig = mode + '|' + label + '|' + tone + '|' + tip;
      if (sig === lastTopbarSig) return;
      lastTopbarSig = sig;
      topbarBtnEl.title = tip;
      if (mode === 'pill') {
        topbarBtnEl.style.width = 'auto';
        topbarBtnEl.style.height = '26px';
        topbarBtnEl.style.padding = '0 8px 0 6px';
        topbarBtnEl.style.gap = '5px';
        topbarBtnEl.style.borderRadius = '9999px';
        topbarBtnEl.style.background = 'var(--secondary, rgba(128,128,128,0.14))';
        topbarBtnEl.style.border = '1px solid var(--border, rgba(128,128,128,0.22))';
        topbarBtnEl.style.fontSize = '11.5px';
        topbarBtnEl.style.fontWeight = '500';
        topbarBtnEl.style.fontVariantNumeric = 'tabular-nums';
        topbarBtnEl.style.color = tone === 'error' ? '#e06c75' : tone === 'warning' ? '#d4940a' : 'var(--foreground, inherit)';
        topbarMetaEl.textContent = label;
        topbarMetaEl.style.display = 'inline';
      } else {
        topbarBtnEl.style.width = '28px';
        topbarBtnEl.style.height = '28px';
        topbarBtnEl.style.padding = '0';
        topbarBtnEl.style.gap = '0';
        topbarBtnEl.style.borderRadius = '8px';
        topbarBtnEl.style.background = 'transparent';
        topbarBtnEl.style.border = '0';
        topbarBtnEl.style.color = 'inherit';
        topbarMetaEl.style.display = 'none';
      }
    }

    function syncRightPanel() {
      ensureTopbarToggle();
      const nativePanel = qFirst(document, ADAPTER.selectors.rightPanel);
      const tabList = qFirst(nativePanel, ADAPTER.selectors.rightPanelTabList);
      const surface = qFirst(nativePanel, ADAPTER.selectors.rightPanelSurface);

      if (nativePanel && tabList && surface) {
        unmountDock();
        currentRightMode = 'native-tab';
        if (!initialPoliteDecided) {
          initialPoliteDecided = true;
          const hasSideChat = Boolean(nativePanel.querySelector('[data-side-chat-pane], [data-active-tab="true"]'));
          if (hasSideChat) capsuleTabActive = false;
        }

        const tabRow = tabList.querySelector('[data-active-tab]')?.parentElement || tabList.querySelector('div > div') || tabList;
        for (const stray of document.querySelectorAll('#t3-capsule-tab')) {
          if (stray !== capsuleTabEl || stray.parentElement !== tabRow) stray.remove();
        }
        if (!capsuleTabEl || !capsuleTabEl.isConnected) {
          capsuleTabEl?.remove();
          const tab = document.createElement('button');
          tab.type = 'button';
          tab.id = 't3-capsule-tab';
          tab.setAttribute('data-active-tab', capsuleTabActive ? 'true' : 'false');
          tab.style.cssText = 'display:inline-flex;align-items:center;gap:5px;height:24px;max-width:144px;flex-shrink:0;padding:0 8px 0 6px;border-radius:6px;border:0;font-size:12px;line-height:1;font-weight:500;cursor:pointer;user-select:none;-webkit-app-region:no-drag;';
          tab.innerHTML = LOGO_SVG.replace('width="16" height="16"', 'width="13" height="13"') + '<span>agy-capsule</span>';
          tab.addEventListener('click', e => {
            e.stopPropagation();
            capsuleTabActive = true;
            applyNativeTabVisibility();
          });
          capsuleTabEl = tab;
          if (!tabList._t3CapsuleWired) {
            tabList._t3CapsuleWired = true;
            tabList.addEventListener('click', e => {
              const targetTab = e.target.closest('[data-active-tab]');
              if (targetTab && targetTab !== capsuleTabEl && capsuleTabActive) {
                capsuleTabActive = false;
                applyNativeTabVisibility();
              }
            }, true);
          }
        }
        const addBtn = [...tabRow.children].find(el => /添加|add/i.test(el.getAttribute?.('aria-label') || ''));
        if (capsuleTabEl.parentElement !== tabRow) {
          if (addBtn) tabRow.insertBefore(capsuleTabEl, addBtn);
          else tabRow.appendChild(capsuleTabEl);
        }

        const sidebarEl = ensureSidebarInstance();
        if (!panelSurfaceEl || !panelSurfaceEl.isConnected) {
          panelSurfaceEl?.remove();
          panelSurfaceEl = document.createElement('div');
          panelSurfaceEl.id = 't3-capsule-panel-surface';
          panelSurfaceEl.style.cssText = 'display:none;flex-direction:column;flex:1 1 auto;min-height:0;height:100%;overflow:hidden;background:var(--background);';
        }
        if (panelSurfaceEl.parentElement !== surface) surface.appendChild(panelSurfaceEl);
        if (sidebarEl.parentElement !== panelSurfaceEl) panelSurfaceEl.appendChild(sidebarEl);
        applyNativeTabVisibility();
        return;
      }

      unmountNativeTab();
      const wantDock = dockForcedOpen !== null ? dockForcedOpen : (currentPrefs.showRightSidebar !== false);
      if (!wantDock) {
        unmountDock();
        currentRightMode = 'hidden';
        return;
      }

      const conv = qFirst(document, ADAPTER.selectors.conversationArea);
      let rowParent = conv?.parentElement;
      while (rowParent && rowParent !== document.body && getComputedStyle(rowParent).flexDirection !== 'row') {
        rowParent = rowParent.parentElement;
      }
      if (!rowParent || rowParent === document.body) {
        currentRightMode = 'hidden';
        sidebarInstance?.setVisible?.(false);
        return;
      }

      currentRightMode = 'dock';
      for (const stray of document.querySelectorAll('#t3-capsule-right-dock')) {
        if (stray !== dockEl || stray.parentElement !== rowParent) stray.remove();
      }
      if (!dockEl || !dockEl.isConnected) {
        dockEl?.remove();
        dockEl = document.createElement('aside');
        dockEl.id = 't3-capsule-right-dock';
        const w = Math.max(260, Math.min(620, Number(currentPrefs.rightSidebarWidth) || 332));
        dockEl.style.cssText = 'position:relative;flex:0 0 auto;width:' + w + 'px;max-width:45vw;height:100%;min-height:0;display:flex;flex-direction:column;border-left:1px solid var(--border,rgba(128,128,128,0.22));background:var(--background);color:var(--foreground);z-index:10;overflow:hidden;';

        const resizer = document.createElement('div');
        resizer.style.cssText = 'position:absolute;left:-2px;top:0;bottom:0;width:5px;cursor:col-resize;z-index:20;';
        resizer.addEventListener('pointerdown', e => {
          if (e.button !== 0) return;
          e.preventDefault();
          resizingDock = true;
          const startX = e.clientX;
          const startW = dockEl.getBoundingClientRect().width;
          const onMove = ev => {
            if (!resizingDock || !dockEl) return;
            const nextW = Math.round(Math.max(260, Math.min(620, startW + (startX - ev.clientX))));
            dockEl.style.width = nextW + 'px';
          };
          const onUp = ev => {
            if (!resizingDock) return;
            resizingDock = false;
            document.removeEventListener('pointermove', onMove);
            document.removeEventListener('pointerup', onUp);
            const finalW = Math.round(dockEl?.getBoundingClientRect().width || startW);
            pendingSettingsPatch = { ...pendingSettingsPatch, rightSidebarWidth: finalW };
            currentPrefs = { ...currentPrefs, rightSidebarWidth: finalW };
            if (currentBridgePort > 0) {
              fetch('http://127.0.0.1:' + currentBridgePort + '/api/settings', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rightSidebarWidth: finalW }),
              }).catch(() => {});
            }
          };
          document.addEventListener('pointermove', onMove);
          document.addEventListener('pointerup', onUp);
        });

        const hdr = document.createElement('div');
        const hasWco = document.documentElement.classList.contains('wco');
        hdr.style.cssText = 'display:flex;align-items:center;justify-content:space-between;height:var(--workspace-topbar-height,40px);min-height:var(--workspace-topbar-height,40px);padding:0 ' + (hasWco ? '104px' : '10px') + ' 0 12px;border-bottom:1px solid var(--border,rgba(128,128,128,0.2));flex-shrink:0;font-size:12.5px;font-weight:600;-webkit-app-region:no-drag;';
        hdr.innerHTML = '<span style="display:inline-flex;align-items:center;gap:6px;">' + LOGO_SVG.replace('width="16" height="16"', 'width="15" height="15"') + '<span>agy-capsule</span></span>';
        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.title = 'Close agy-capsule';
        closeBtn.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:6px;border:0;background:transparent;color:var(--muted-foreground);cursor:pointer;font-size:15px;';
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => closeRightPanel());
        hdr.appendChild(closeBtn);

        dockEl.append(resizer, hdr);
      }
      const sidebarEl = ensureSidebarInstance();
      if (dockEl.parentElement !== rowParent) rowParent.appendChild(dockEl);
      if (sidebarEl.parentElement !== dockEl) dockEl.appendChild(sidebarEl);
      sidebarInstance?.setVisible?.(true);
    }

    function openRightPanel(targetView) {
      if (targetView && sidebarInstance) sidebarInstance.setView(targetView);
      const nativePanel = qFirst(document, ADAPTER.selectors.rightPanel);
      if (nativePanel) {
        capsuleTabActive = true;
      } else {
        dockForcedOpen = true;
      }
      syncRightPanel();
      if (latestUsage && currentRightView === 'stats') sidebarInstance?.updateUsage(latestUsage);
      return true;
    }

    function closeRightPanel() {
      const nativePanel = qFirst(document, ADAPTER.selectors.rightPanel);
      if (nativePanel) {
        capsuleTabActive = false;
      } else {
        dockForcedOpen = false;
      }
      syncRightPanel();
      return true;
    }

    function toggleRightPanel() {
      const isOpen = currentRightMode === 'native-tab' ? capsuleTabActive : currentRightMode === 'dock';
      return isOpen ? closeRightPanel() : openRightPanel();
    }

    function unmountAll() {
      unmountBottomHosts();
      unmountNativeTab();
      unmountDock();
      for (const stray of document.querySelectorAll('#t3-capsule-topbar-toggle, #t3-capsule-tab, #t3-capsule-right-dock')) stray.remove();
      topbarBtnEl?.remove();
      topbarBtnEl = null;
      topbarMetaEl = null;
      lastTopbarSig = '';
      sidebarInstance?.dispose?.();
      sidebarInstance = null;
      rightHostEl?.remove();
      rightHostEl = null;
    }

    globalThis.__t3CapsuleDeck?.dispose?.();

    const resolveActiveConvId = () => extractRouteThreadId() || latestPayload?.primary?.threadId || '';
    const bubbleColorsRuntime = (${createBubbleColorRuntime.toString()})(${JSON.stringify(BUBBLE_COLOR_PRESETS)}, ${JSON.stringify(BUBBLE_COLOR_CSS)}, resolveActiveConvId);
    const timelineRuntime = (${createTimelineRuntime.toString()})(${JSON.stringify(TIMELINE_CSS)}, resolveActiveConvId);
    const launchPanelRuntime = (${createLaunchPanelRuntime.toString()})(${JSON.stringify(LAUNCH_PANEL_CSS)}, () => findComposers().map(c => ({ shell: c.shell, footer: c.footer, side: c.isSidePane })));
    const inputPetRuntime = (${createInputPetRuntime.toString()})(${JSON.stringify(INPUT_PET_CSS)}, ${JSON.stringify(PET_SPRITE_SVG)});

    function isHostMountedCorrectly(t, h) {
      if (!t || !h || !h.isConnected) return false;
      return t.mode === 'resting'
        ? (h.parentElement === t.controls && t.controls.lastElementChild === h)
        : (h.parentElement === t.controls.parentElement && h.previousElementSibling === t.controls);
    }

    const checkLayout = () => {
      syncRightPanel();
      if (!latestPayload) return;
      const composers = findComposers();
      const primaryData = latestPayload?.primary || (latestPayload?.slots ? Object.values(latestPayload.slots)[0] : latestPayload);
      updateTopbarStatus(primaryData, composers.length > 0);
      const activeSlots = new Set(composers.map(c => c.slotId));
      let needsSync = composers.length !== hostsBySlot.size;
      if (!needsSync) {
        for (const t of composers) {
          const h = hostsBySlot.get(t.slotId);
          const compact = t.shellWidth < 430 ? '2' : t.shellWidth < 580 ? '1' : '0';
          const strip = h?.shadowRoot?.getElementById('t3-capsule-strip');
          if (!isHostMountedCorrectly(t, h) || strip?.dataset?.compact !== compact) { needsSync = true; break; }
        }
      }
      if (!needsSync) {
        for (const slotId of hostsBySlot.keys()) {
          if (!activeSlots.has(slotId)) { needsSync = true; break; }
        }
      }
      if (needsSync) {
        // Remount-loop circuit breaker: a healthy page remounts a few times per
        // navigation. If we remount more than LOOP_MAX times inside LOOP_WINDOW_MS,
        // two mounts are fighting each other; pause the observer with backoff
        // instead of freezing the renderer.
        const now = Date.now();
        loopGuard.stamps = loopGuard.stamps.filter(t => now - t < LOOP_WINDOW_MS);
        loopGuard.stamps.push(now);
        if (loopGuard.stamps.length > LOOP_MAX) {
          loopGuard.trips++;
          loopGuard.stamps = [];
          loopGuard.pausedUntil = now + Math.min(60_000, 2000 * 2 ** Math.min(loopGuard.trips - 1, 5));
          try { console.warn('[t3-capsule] remount loop detected; pausing layout sync until', new Date(loopGuard.pausedUntil).toISOString()); } catch {}
          return;
        }
        mountAndRenderBottom(latestPayload);
      }
    };

    const LOOP_WINDOW_MS = 2000;
    const LOOP_MAX = 20;
    const loopGuard = { stamps: [], trips: 0, pausedUntil: 0 };
    let layoutScheduled = false;
    let pauseTimer = 0;
    let lastLayoutAt = 0;
    // Throttle: streaming agent output mutates the DOM constantly; checking at
    // most every LAYOUT_MIN_MS keeps the renderer responsive during long runs.
    const LAYOUT_MIN_MS = 150;
    const scheduleCheckLayout = () => {
      if (layoutScheduled) return;
      const wait = loopGuard.pausedUntil - Date.now();
      if (wait > 0) {
        if (!pauseTimer) pauseTimer = setTimeout(() => { pauseTimer = 0; scheduleCheckLayout(); }, wait + 50);
        return;
      }
      layoutScheduled = true;
      const delay = Math.max(0, LAYOUT_MIN_MS - (Date.now() - lastLayoutAt));
      setTimeout(() => requestAnimationFrame(() => {
        layoutScheduled = false;
        lastLayoutAt = Date.now();
        try { checkLayout(); } catch (e) { try { console.warn('[t3-capsule] layout error', e); } catch {} }
      }), delay);
    };

    const SELF_OVERLAY_SEL = '.agy-turn-color-btn, .agy-turn-color-pop, .agy-turn-pill-tip, [data-agy-timeline], .agy-tl-tip, [data-agy-launch-panel], [data-agy-input-pet]';
    const obs = new MutationObserver((mutations) => {
      if (mutations && mutations.length > 0 && mutations.every(m => {
        if (m.target?.closest?.(SELF_OVERLAY_SEL)) return true;
        if (m.type !== 'childList') return false;
        const changed = [...(m.addedNodes || []), ...(m.removedNodes || [])];
        return changed.length > 0 && changed.every(n => n?.nodeType === 1 && (n.matches?.(SELF_OVERLAY_SEL) || n.closest?.(SELF_OVERLAY_SEL)));
      })) return;
      scheduleCheckLayout();
    });
    window.addEventListener('resize', scheduleCheckLayout);
    const startObserving = () => {
      if (!document.body) return false;
      obs.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'inert', 'aria-hidden', 'hidden'],
      });
      scheduleCheckLayout();
      return true;
    };
    // Early boot: injection can land before <body> exists; attach once it does
    // so the capsule still appears on first launch.
    if (!startObserving()) document.addEventListener('DOMContentLoaded', startObserving, { once: true });

    globalThis.__t3CapsuleDeck = {
      owner: OWNER,
      version: VERSION,
      readState() {
        const composers = findComposers();
        const primary = composers.find(c => !c.isSidePane) || composers[0] || null;
        const sideComp = composers.find(c => c.isSidePane) || null;
        const rightOpen = currentRightMode === 'native-tab' ? capsuleTabActive : currentRightMode === 'dock';
        const hasTopbarHost = Boolean(qFirst(document, ADAPTER.selectors.topbarControls));
        const wantUsage = Boolean(
          (rightOpen && currentRightView === 'stats') &&
          (currentPrefs.showUsageActivity !== false || currentPrefs.showModelUsage !== false)
        );
        return {
          owner: OWNER,
          version: VERSION,
          pathname: location.pathname,
          pageActive: isPageActive(),
          manualQuotaRefreshSeq,
          threadId: primary?.threadId || extractRouteThreadId(),
          sideThreadId: sideComp?.threadId || '',
          hasFooter: composers.length > 0,
          missingMount: composers.some(c => !isHostMountedCorrectly(c, hostsBySlot.get(c.slotId))),
          hasTopbar: hasTopbarHost,
          missingTopbar: Boolean(hasTopbarHost && (!topbarBtnEl || !topbarBtnEl.isConnected)),
          hasRightPanel: Boolean(qFirst(document, ADAPTER.selectors.rightPanel) || qFirst(document, ADAPTER.selectors.conversationArea)),
          rightPanelMode: currentRightMode,
          rightPanelOpen: rightOpen,
          activeRightView: currentRightView,
          hasPendingSettings: Object.keys(pendingSettingsPatch).length > 0,
          wantUsage,
          modelText: primary?.modelText || '',
          modelSelection: primary?.modelSelection || null,
          nativeLimits: primary?.nativeLimits || null,
          canCompact: Boolean(primary?.canCompact),
          isSendBusy: Boolean(primary?.isSendBusy),
          bubbleColorSync: (() => { try { return bubbleColorsRuntime.readPendingPatches(); } catch { return null; } })(),
          launchPanelState: (() => { try { return launchPanelRuntime.state(); } catch { return null; } })(),
          inputPetState: (() => { try { return inputPetRuntime.state(); } catch { return null; } })(),
          isEmptyCanvas: Boolean(primary && !primary.isSidePane && (() => {
            const canvas = primary.shell?.closest?.('[data-chat-canvas="true"]');
            const conv = canvas?.querySelector?.('[data-workspace-area="conversation"]');
            return !conv || !conv.querySelector('[data-timeline-row-kind="message"], [data-timeline-row-kind="turn-fold"], [data-message-role="user"], [data-message-role="assistant"]');
          })()),
          composers: composers.map(c => ({
            slotId: c.slotId,
            isSidePane: c.isSidePane,
            threadId: c.threadId,
            shellWidth: c.shellWidth,
            modelText: c.modelText,
            modelSelection: c.modelSelection,
            nativeLimits: c.nativeLimits,
            canCompact: Boolean(c.canCompact),
            isSendBusy: Boolean(c.isSendBusy),
          })),
        };
      },
      triggerCompact(targetThreadId) {
        const composers = findComposers();
        const target = targetThreadId
          ? composers.find(c => c.threadId === targetThreadId)
          : (composers.find(c => !c.isSidePane) || composers[0] || null);
        if (!target) return { ok: false, reason: 'composer-not-found' };
        if (typeof target.compactFn !== 'function') return { ok: false, reason: 'missing-handler' };
        if (!target.canCompact) return { ok: false, reason: 'compact-disabled' };
        try {
          target.compactFn();
          return { ok: true, threadId: target.threadId };
        } catch (err) {
          return { ok: false, reason: String(err?.message || err || 'invoke-error') };
        }
      },
      consumePendingSettings() {
        const patch = { ...pendingSettingsPatch };
        pendingSettingsPatch = {};
        return patch;
      },
      apply(payload) {
        latestPayload = payload;
        if (payload?.prefs) {
          currentPrefs = { ...currentPrefs, ...payload.prefs };
          try { effortEffects().applySidecarPrefs(currentPrefs, window); } catch {}
        }
        if (payload?.bridgePort !== undefined) currentBridgePort = payload.bridgePort;
        syncRightPanel();
        const primaryData = payload?.primary || (payload?.slots ? Object.values(payload.slots)[0] : payload);
        sidebarInstance?.update({
          data: primaryData,
          prefs: currentPrefs,
          catalog: latestCatalog,
          bridgePort: currentBridgePort,
        });
        const bottomOk = mountAndRenderBottom(payload);
        updateTopbarStatus(primaryData, bottomOk);
        return Boolean(bottomOk || rightHostEl?.isConnected || topbarBtnEl?.isConnected);
      },
      applyUsage(usage) {
        latestUsage = usage;
        sidebarInstance?.updateUsage(usage);
        return true;
      },
      ackBubbleColorSync(rev) {
        try { bubbleColorsRuntime.ackPendingPatches(rev); } catch {}
        return true;
      },
      applyBubbleColors(convId, colorObj, defaultColor) {
        try { bubbleColorsRuntime.applyServerColors(convId, colorObj, defaultColor); } catch {}
        return true;
      },
      applyTimeline(convId, turns, nextEnabled, accentHex) {
        try { timelineRuntime.applyServerTimeline(convId, turns, nextEnabled, accentHex); } catch {}
        return true;
      },
      applyLaunchPanel(view, nextSig) {
        try { return launchPanelRuntime.apply(view, nextSig); } catch { return false; }
      },
      applyLaunchWallpaper(key, url) {
        try { return launchPanelRuntime.applyWallpaper(key, url); } catch { return false; }
      },
      applyInputPet(view, nextImages, nextSig) {
        try { return inputPetRuntime.apply(view, nextImages, nextSig); } catch { return false; }
      },
      openThread(threadId) {
        if (!threadId) return false;
        try {
          const row = [...document.querySelectorAll('a[href], [role="link"], button')].find(el => (el.getAttribute('href') || '').includes(threadId));
          if (row) { row.click(); return true; }
          location.hash = '#/' + threadId;
          return true;
        } catch {
          return false;
        }
      },
      async startNewChat(message) {
        const text = String(message || '').trim();
        if (!text) return '';
        try {
          const newBtn = qFirst(document, ADAPTER.selectors.newThreadButton);
          if (newBtn) newBtn.click();
          await new Promise(r => setTimeout(r, 150));
          const ed = qFirst(document, ADAPTER.selectors.composerEditor);
          if (!ed) return '';
          ed.focus();
          document.execCommand?.('selectAll', false, null);
          document.execCommand?.('insertText', false, text);
          await new Promise(r => setTimeout(r, 120));
          const shell = ed.closest('[data-slot="composer-shell"], form[data-chat-composer-form="true"]');
          const sendBtn = shell?.querySelector('button[type="submit"], button[aria-label*="Send" i], button[aria-label*="发送"]');
          if (sendBtn && !sendBtn.disabled) sendBtn.click();
          else ed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
          const deadline = Date.now() + 2500;
          while (Date.now() < deadline) {
            const tid = extractRouteThreadId();
            if (tid) return tid;
            await new Promise(r => setTimeout(r, 100));
          }
          return extractRouteThreadId() || '';
        } catch {
          return '';
        }
      },
      openRightPanel,
      closeRightPanel,
      toggleRightPanel,
      diagnose() {
        const selectors = {};
        for (const [key, list] of Object.entries(ADAPTER.selectors)) {
          let count = 0;
          let matchedSelector = '';
          for (const sel of list) {
            try {
              const n = document.querySelectorAll(sel).length;
              if (n > 0 && !matchedSelector) matchedSelector = sel;
              count += n;
            } catch {}
          }
          selectors[key] = { matched: count > 0, count, matchedSelector };
        }
        const composers = findComposers();
        const primary = composers.find(c => !c.isSidePane) || composers[0] || null;
        const primarySidePane = primary?.isSidePane ? qClosest(primary.shell, ADAPTER.selectors.sideChatPane) : null;
        const fiberInfo = primary ? readFiberInfo(primary.controls, primary.footer, primarySidePane) : null;
        const storeActs = primary ? resolveDraftStoreActions(primary.anchor) : { setModelSelection: null, setStickyModelSelection: null };
        const fiber = {
          threadId: Boolean(fiberInfo?.fiberThreadId),
          modelSelection: Boolean(fiberInfo?.modelSelection),
          modelSelectFn: typeof fiberInfo?.selectFn === 'function',
          compactFn: typeof fiberInfo?.compactFn === 'function',
          providerStatuses: Boolean(fiberInfo?.hasProviderStatuses),
          composerModelOptions: Boolean(fiberInfo?.hasComposerModelOptions),
          draftTarget: Boolean(fiberInfo?.draftTarget),
          onDraftModelOptionsChange: typeof fiberInfo?.onDraftModelOptionsChange === 'function',
          draftStoreSetModel: typeof storeActs?.setModelSelection === 'function',
          draftStoreSetSticky: typeof storeActs?.setStickyModelSelection === 'function',
        };
        const fiberOk = Boolean(fiber.threadId && fiber.modelSelection && fiber.modelSelectFn && fiber.compactFn && fiber.providerStatuses);
        const effortContractOk = Boolean(fiber.draftStoreSetModel || fiber.draftStoreSetSticky || fiber.onDraftModelOptionsChange);
        const domOk = Boolean(
          selectors.composerShells?.matched &&
          (selectors.composerFooter?.matched || selectors.composerRestingControls?.matched) &&
          selectors.conversationArea?.matched
        );
        const candidates = { domAttrs: [], fiberProps: [], storeActionHints: [] };
        if (!domOk || !fiberOk || !effortContractOk) {
          const domSet = new Set();
          for (const el of document.querySelectorAll('*')) {
            for (const attr of el.getAttributeNames()) {
              if (attr.startsWith('data-') && /composer|footer|resting|panel|tab|workspace|side|model|chat/i.test(attr)) {
                domSet.add(attr);
                if (domSet.size >= 25) break;
              }
            }
            if (domSet.size >= 25) break;
          }
          candidates.domAttrs = [...domSet];
          const fSet = new Set();
          const anchor = primary?.anchor || qFirst(primary?.controls, ADAPTER.selectors.modelTrigger) || primary?.controls?.querySelector('button') || primary?.footer;
          const fk = anchor && Object.keys(anchor).find(k => k.startsWith('__reactFiber$'));
          for (let f = fk && anchor[fk], d = 0; f && d < 50 && fSet.size < 25; f = f.return, d++) {
            const p = f.memoizedProps;
            if (!p || typeof p !== 'object') continue;
            for (const k of Object.keys(p)) {
              if (/compact|model|provider|thread|usage|panel|composer|draft|effort/i.test(k)) {
                fSet.add(k);
                if (fSet.size >= 25) break;
              }
            }
          }
          candidates.fiberProps = [...fSet];
          const hintSet = new Set();
          for (let f = fk && anchor[fk], d = 0; f && d < 70 && hintSet.size < 20; f = f.return, d++) {
            let st = f.memoizedState;
            let hi = 0;
            while (st && hi < 2000 && hintSet.size < 20) {
              const ms = st.memoizedState;
              if (typeof ms === 'function') {
                const matches = String(ms).match(/[A-Za-z_]\w*(?:ModelSelection|ModelOptions|Provider|Sticky)\w*/g);
                if (matches) {
                  for (const tok of matches) {
                    hintSet.add(tok);
                    if (hintSet.size >= 20) break;
                  }
                }
              }
              st = st.next;
              hi++;
            }
          }
          candidates.storeActionHints = [...hintSet];
        }
        return {
          ok: Boolean(domOk && (composers.length === 0 || (fiberOk && effortContractOk))),
          effortContractOk,
          version: VERSION,
          selectors,
          fiber,
          composerCount: composers.length,
          rightPanelMode: currentRightMode,
          loopGuard: { trips: loopGuard.trips, paused: loopGuard.pausedUntil > Date.now() },
          candidates,
        };
      },
      dispose() {
        obs.disconnect();
        if (pauseTimer) clearTimeout(pauseTimer);
        window.removeEventListener('resize', scheduleCheckLayout);
        unmountAll();
        try { bubbleColorsRuntime?.dispose?.(); } catch {}
        try { timelineRuntime?.dispose?.(); } catch {}
        try { launchPanelRuntime?.dispose?.(); } catch {}
        try { inputPetRuntime?.dispose?.(); } catch {}
        cachedDraftStoreActions = null;
        document.getElementById('t3-capsule-native-layout')?.remove();
        if (window.__t3CapsuleCommitFx) delete window.__t3CapsuleCommitFx;
        if (globalThis.__t3CapsuleDeck?.owner === OWNER) delete globalThis.__t3CapsuleDeck;
      },
    };
    syncRightPanel();
    return true;
  })();`;

  return { code, version: UI_VERSION };
}

/** Generates a self-contained HTML preview snippet (showing right sidebar + bottom composer). */
export function renderPreviewHtml(sampleData) {
  const pres = buildPresentationCode();
  const usageUiCode = buildUsagePresentationCode();
  const sidebarCode = buildSidebarRuntimeCode();
  const payload = JSON.stringify(sampleData);
  const usagePayload = JSON.stringify(sampleData?.usage || { days: [], undated: { requests: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0 }, ready: true });

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif); color: var(--foreground); }
  .wrap { display: grid; grid-template-columns: minmax(0, 1fr) 332px; gap: 14px; align-items: start; width: 100%; }
  @media (max-width: 680px) { .wrap { grid-template-columns: minmax(0, 1fr); } }
  .left-col { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
  .pop-stage { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-end; justify-content: flex-end; }
  .composer-mock {
    border: 1px solid var(--border); background: var(--card); border-radius: var(--radius, 12px);
    padding: 14px; display: flex; flex-direction: column; gap: 10px;
  }
  .prompt-placeholder { color: var(--muted-foreground); font-size: 13px; }
  .footer-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .footer-right { display: flex; align-items: center; gap: 6px; margin-left: auto; flex-wrap: wrap; }
  .model-pill {
    display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px;
    border-radius: 9999px; background: var(--secondary); color: var(--foreground);
    font-size: 12.5px; font-weight: 500;
  }
  .send-btn {
    width: 28px; height: 28px; border-radius: 9999px; background: var(--primary); color: var(--primary-foreground);
    display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600;
  }
  .sidebar-card {
    border: 1px solid var(--border); background: var(--card); border-radius: var(--radius, 12px);
    overflow: hidden; display: flex; flex-direction: column;
  }
  .sidebar-card-hdr {
    display: flex; align-items: center; gap: 6px; padding: 8px 12px; font-size: 12px; font-weight: 600;
    border-bottom: 1px solid var(--border); background: var(--secondary);
  }
  ${CAPSULE_CSS}
  .dk-pop.static-pop {
    display: block; position: relative; bottom: auto; left: auto; pointer-events: auto;
    border-radius: var(--radius, 10px); padding: 10px 12px;
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="left-col">
    <div class="pop-stage" id="stage">
      <div id="popCtxHost"></div>
      <div id="popQuotaHost"></div>
    </div>
    <div class="composer-mock">
      <div class="prompt-placeholder">Ask anything, @ to mention, / for commands...</div>
      <div class="footer-bar">
        <div class="footer-right">
          <div class="model-pill" id="modelBadge"></div>
          <div id="t3-capsule-strip"></div>
          <div class="send-btn">↑</div>
        </div>
      </div>
    </div>
  </div>
  <div class="sidebar-card">
    <div class="sidebar-card-hdr">${CAPSULE_LOGO_SVG.replace('width="16" height="16"', 'width="14" height="14"')}<span>agy-capsule</span></div>
    <div id="sidebarMount"></div>
  </div>
</div>
<script>
  ${pres}
  ${usageUiCode}
  ${sidebarCode}
  const data = ${payload};
  const ui = globalThis.__t3CapsuleUI;
  const v = ui.computeView(data);
  document.getElementById('modelBadge').textContent = (data.modelText || data.model || 'Orchestrator') + ' ▾';
  const strip = document.getElementById('t3-capsule-strip');
  strip.innerHTML = ${JSON.stringify(STRIP_HTML)};
  strip.dataset.contextTone = v.contextTone;
  const setText = (root, sel, text) => { const el = root.querySelector(sel); if (el) el.textContent = text; };
  setText(strip, '[data-k="pillCtx"]', v.pillCtxText || v.usedPct);
  setText(strip, '[data-k="pillCacheVal"]', v.pillCacheVal);
  setText(strip, '[data-k="pillSpeed"]', v.speedVal);
  const pillCacheEl = strip.querySelector('[data-el="pillCache"]');
  if (pillCacheEl) pillCacheEl.hidden = !v.hasFooterCache;
  const pillCacheBody = strip.querySelector('[data-el="pillCacheBody"]');
  if (pillCacheBody) pillCacheBody.dataset.status = v.pillCacheStatus;
  const pillCacheIcon = strip.querySelector('[data-el="pillCacheIcon"]');
  if (pillCacheIcon) pillCacheIcon.innerHTML = v.hasCacheData ? '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 6.5 4.8 9.2 10 3"/></svg>' : '';
  setText(strip, '[data-k="pill5h"]', v.pill5h);
  setText(strip, '[data-k="pillWk"]', v.pillWk);
  const sp = strip.querySelector('[data-el="pillSpeed"]');
  sp.dataset.tier = v.speedTier; sp.dataset.motion = 'recent'; sp.dataset.effects = 'true';

  const ctxPop = strip.querySelector('.dk-ctx-pop');
  ctxPop.classList.add('static-pop');
  setText(ctxPop, '[data-k="valCacheHit"]', v.cacheHitText);
  setText(ctxPop, '[data-k="usedPct"]', v.summaryPctText);
  setText(ctxPop, '[data-k="usedFrac"]', v.summaryFracText);
  setText(ctxPop, '[data-k="turn0K"]', v.turn0K);
  setText(ctxPop, '[data-k="readK"]', v.readK);
  setText(ctxPop, '[data-k="thinkK"]', v.thinkK);
  setText(ctxPop, '[data-k="writeK"]', v.writeK);
  setText(ctxPop, '[data-k="genTiming"]', v.t.ttft + ' ' + v.timingVal);
  setText(ctxPop, '[data-k="genSpeed"]', v.speedVal);
  ctxPop.querySelector('[data-el="genRow"]').hidden = !v.hasRequestMetrics;
  ctxPop.querySelector('[data-el="cacheIcon"]').innerHTML = v.hasCacheData ? '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 6.5 4.8 9.2 10 3"/></svg>' : '';
  ctxPop.querySelector('[data-el="segTurn0"]').style.width = v.segTurn0W;
  ctxPop.querySelector('[data-el="segRead"]').style.width = v.segReadW;
  ctxPop.querySelector('[data-el="segThink"]').style.width = v.segThinkW;
  ctxPop.querySelector('[data-el="segOut"]').style.width = v.segOutW;
  document.getElementById('popCtxHost').appendChild(ctxPop);

  const qPop = strip.querySelector('.dk-quota-pop');
  qPop.classList.add('static-pop');
  let qHtml = '';
  const qOrder = { '5h': 0, weekly: 1 };
  for (const g of v.groups) {
    const title = ui.formatGroupTitle(g.displayName);
    qHtml += '<div class="dk-q-group"><div class="dk-q-title">' + ui.escapeHtml(title) +
      (title === v.activeTitle ? '<span class="dk-q-dot"></span>' : '') + '</div>';
    const sorted = [...(g.buckets || [])].sort((a, b) => (qOrder[a.window] ?? 2) - (qOrder[b.window] ?? 2));
    for (const b of sorted) {
      const label = b.window === '5h' ? v.t.fiveHours : v.t.weekly;
      const pct = Math.round((b.remainingFraction || 0) * 100);
      qHtml += '<div class="dk-q-row"><span>' + label + '</span><span class="dk-q-pct">' + pct + '%</span>' + ui.makeRingSvg(b.remainingFraction, 16) + '<span>' + ui.fmtReset(b.resetTime, v.t) + '</span></div>';
    }
    qHtml += '</div>';
  }
  qPop.innerHTML = qHtml;
  document.getElementById('popQuotaHost').appendChild(qPop);

  const sMount = document.getElementById('sidebarMount');
  const sShadow = sMount.attachShadow({ mode: 'open' });
  const sidebar = globalThis.__t3CapsuleSidebar.mount(sShadow);
  sidebar.update({ data, prefs: data.prefs || {}, catalog: null, bridgePort: 0 });
  sidebar.updateUsage(${usagePayload});
</script>
</body>
</html>`;
}
