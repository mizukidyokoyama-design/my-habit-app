/**
 * Gメール自動振り分け
 * - 毎日 7時・12時・18時：受信箱の新しいメールを振り分け
 * - 毎日 21時：その日の結果のまとめを自分あてにメール
 * - 初回だけ：受信箱の過去分を10分ごとに少しずつ振り分け、終わったら止まる
 * 使い方：setup() を1回だけ実行する（Gmailへのアクセスの許可を求められます）
 * メールは削除しません。ラベルを付けて受信箱から外す（アーカイブ）だけです。
 */

var LABELS = {
  SUMITACK: '副業/スミタック',
  JOBS: '求人・スカウト',
  MONEY: '支払い・証券',
  NOTICE: 'お知らせ',
  OTHER: 'その他'
};
var KEEP = 'KEEP';

// 自分のアドレス（自分から自分へのメールは受信箱に残す）
var SELF_ADDRESSES = ['mizukidyokoyama@gmail.com', 'yokomi128@icloud.com'];

var JOB_DOMAINS = ['bizreach.co.jp', 'bizreach.jp', 'indeed.com', 'indeedmail.com', 'doda.jp',
  'mynavi.jp', 'en-japan.com', 'rikunabi.com', 'r-agent.com', 'green-japan.com', 'wantedly.com',
  'openwork.jp', 'type.jp', 'jac-recruitment.jp', 'youtrust.jp', 'findy-code.io', 'lapras.com',
  'levtech.jp', 'geekly.co.jp', 'careercross.com', 'paiza.jp', 'ambi.jp', 'mid-tenshoku.com',
  'bizreach-campus.jp', 'en-gage.net', 'jobtalk.jp', 'xn--pckua2a7gp15o89zb.com'];
var LINKEDIN_JOB_SENDERS = /^(jobs-noreply|jobalerts-noreply|inmail-hit-reply|hit-reply|jobs-listings)@/i;

var MONEY_DOMAINS = ['rakuten-card.co.jp', 'rakuten-sec.co.jp', 'rakuten-bank.co.jp', 'sbisec.co.jp',
  'netbk.co.jp', 'sbishinseibank.co.jp', 'smbc.co.jp', 'smbc-card.com', 'vpass.ne.jp', 'mufg.jp',
  'bk.mufg.jp', 'mizuhobank.co.jp', 'jcb.co.jp', 'aeon.co.jp', 'paypay.ne.jp', 'paypay-bank.co.jp',
  'paypal.com', 'saisoncard.co.jp', 'eposcard.co.jp', 'americanexpress.com', 'aexp.com',
  'docomo-dcard.jp', 'monex.co.jp', 'matsui.co.jp', 'nomura.co.jp', 'jp-bank.japanpost.jp',
  'sonybank.net', 'aupay.wallet.auone.jp', 'au-sec.com', 'moneyforward.com', 'nenkin.go.jp'];

// セキュリティ・ログインの通知は受信箱に残す
var SECURITY_SENDERS = /^(noreply-accounts@google\.com|no-reply@accounts\.google\.com|[^@]+@accountprotection\.microsoft\.com|[^@]+@id\.apple\.com|[^@]+@email\.apple\.com)$/i;
var SECURITY_SUBJECT = /(セキュリティ|ログイン|サインイン|認証|確認コード|認証コード|パスワード|不正|新しいデバイス|新しいアプリ|アクセスを許可|security|sign[- ]?in|log[- ]?in|verify|verification|password|2-step|two-factor|one-time|new device)/i;

// はっきり自動送信と分かる送り主
var STRONG_AUTOMATED_LOCAL = /(no-?reply|do-?not-?reply|donotreply|notification|notify|bounce|mailer-daemon|post_?master)/i;
// 自動送信によくある送り主（知っている送り元のときだけ自動送信とみなす）
var AUTOMATED_LOCAL = /(no-?reply|do-?not-?reply|donotreply|notification|notify|notice|info|news|mail(er)?|magazine|merumaga|support|update|alert|account|service|system|bounce|admin|post_?master|^cs$|jobs|scout|invoice|billing|marketing|hello|team|contact|campaign|promo|digest|receipt|order|shop|store|member|customer|staff|recruit|career|event|seminar)/i;
var AUTOMATED_DOMAIN_PREFIX = /^(mail|email|e|em|news|info|mag|m|mailer|notice|notify|send|bounce|mta)\d*\./i;

// 主なお知らせ元（SNS・アプリ・サービス）
var NOTICE_DOMAINS = ['instagram.com', 'facebookmail.com', 'linkedin.com', 'x.com', 'twitter.com',
  'notion.so', 'mail.notion.com', 'github.com', 'google.com', 'apple.com', 'microsoft.com',
  'amazon.co.jp', 'amazon.com', 'rakuten.co.jp', 'yahoo.co.jp', 'line.me', 'youtube.com',
  'instabase.jp', 'mrso.info', 'zoom.us', 'slack.com', 'canva.com', 'anthropic.com'];

/** 1通のメールの情報から振り分け先を決める（テストしやすいよう Gmail に依存しない） */
function classify(m) {
  var from = (m.from || '').toLowerCase();
  var subject = m.subject || '';
  var all = (m.to + ',' + m.cc + ',' + from).toLowerCase();
  var domain = from.split('@')[1] || '';
  var local = from.split('@')[0] || '';

  // 1. カレンダーの招待
  if (m.hasCalendar || /calendar-notification@google\.com/.test(from) ||
      /^(招待|更新された招待|招待状|invitation|updated invitation)[:：]/i.test(subject)) return {label: null, keep: true, why: '招待'};

  // 2. 自分から
  if (SELF_ADDRESSES.indexOf(from) >= 0) return {label: null, keep: true, why: '自分'};

  var isSumitack = /sumitack\.co\.jp/.test(all) || /(sumitack|スミタック)/i.test(subject);
  var linkedinJob = domain === 'linkedin.com' && LINKEDIN_JOB_SENDERS.test(from);
  var isJob = endsWithAny(domain, JOB_DOMAINS) || linkedinJob;
  var isMoney = endsWithAny(domain, MONEY_DOMAINS);
  var isNotice = endsWithAny(domain, NOTICE_DOMAINS);
  var known = isSumitack || isJob || isMoney || isNotice;
  var strong = !!m.listUnsubscribe || /bulk|list|junk/i.test(m.precedence || '') ||
      (!!m.autoSubmitted && !/^no$/i.test(m.autoSubmitted)) ||
      STRONG_AUTOMATED_LOCAL.test(local) || AUTOMATED_DOMAIN_PREFIX.test(domain);
  // 迷うもの（知らない送り元の info@ など）は人からとみなして受信箱に残す
  var automated = strong || linkedinJob || (AUTOMATED_LOCAL.test(local) && known);

  // 3. セキュリティ通知
  if (!m.listUnsubscribe && (SECURITY_SENDERS.test(from) || (automated && SECURITY_SUBJECT.test(subject)))) {
    return {label: null, keep: true, why: 'セキュリティ'};
  }

  // 4. スミタック
  if (isSumitack) return {label: LABELS.SUMITACK, keep: !automated, why: automated ? 'スミタック' : 'スミタック（人から）'};

  // 5. 人から直接
  if (!automated) return {label: null, keep: true, why: '人から'};

  // 6. 求人・スカウト
  if (isJob) {
    return {label: LABELS.JOBS, keep: false, why: '求人'};
  }
  // 7. 支払い・証券
  if (isMoney) return {label: LABELS.MONEY, keep: false, why: '支払い'};
  // 8. お知らせ
  if (m.listUnsubscribe || isNotice) return {label: LABELS.NOTICE, keep: false, why: 'お知らせ'};
  // 9. 自動送信だが当てはまらない
  return {label: LABELS.OTHER, keep: false, why: 'その他'};
}

function endsWithAny(domain, list) {
  for (var i = 0; i < list.length; i++) {
    if (domain === list[i] || domain.slice(-(list[i].length + 1)) === '.' + list[i]) return true;
  }
  return false;
}

function addressOf(s) {
  var mm = String(s || '').match(/<([^>]+)>/);
  return (mm ? mm[1] : String(s || '')).trim().toLowerCase();
}

/** スレッドの最後のメールで判定する */
function classifyThread(thread) {
  var msgs = thread.getMessages();
  var msg = msgs[msgs.length - 1];
  var hasCalendar = msg.getAttachments({includeInlineImages: false}).some(function (a) {
    return /text\/calendar/i.test(a.getContentType()) || /\.ics$/i.test(a.getName());
  });
  return classify({
    from: addressOf(msg.getFrom()),
    to: msg.getTo(), cc: msg.getCc(),
    subject: msg.getSubject(),
    listUnsubscribe: msg.getHeader('List-Unsubscribe'),
    precedence: msg.getHeader('Precedence'),
    autoSubmitted: msg.getHeader('Auto-Submitted'),
    hasCalendar: hasCalendar
  });
}

/** threads を振り分けて、受信箱に残した数を返す */
function sortThreads(threads, log) {
  var groups = {};
  var kept = 0;
  threads.forEach(function (t) {
    var r;
    try { r = classifyThread(t); } catch (e) { r = {label: null, keep: true, why: '判定できず'}; }
    var key = (r.label || '') + '|' + (r.keep ? 'keep' : 'archive');
    (groups[key] = groups[key] || []).push(t);
    if (r.keep) kept++;
    log.push({label: r.label || '受信箱', keep: r.keep, subject: t.getFirstMessageSubject()});
  });
  Object.keys(groups).forEach(function (key) {
    var parts = key.split('|');
    var list = groups[key];
    for (var i = 0; i < list.length; i += 100) {
      var chunk = list.slice(i, i + 100);
      if (parts[0]) getOrCreateLabel(parts[0]).addToThreads(chunk);
      if (parts[1] === 'archive') GmailApp.moveThreadsToArchive(chunk);
    }
  });
  return kept;
}

function getOrCreateLabel(name) {
  return GmailApp.getUserLabelByName(name) || GmailApp.createLabel(name);
}

/** 7時・12時・18時：新しいメールを振り分け */
function sortNewMail() {
  var threads = GmailApp.search('in:inbox newer_than:2d', 0, 300);
  var log = [];
  sortThreads(threads, log);
  saveLog(log);
}

/** 初回だけ：過去分を少しずつ振り分け（10分ごと、終わったら止まる） */
function sortBacklog() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  var props = PropertiesService.getScriptProperties();
  var offset = Number(props.getProperty('backlogOffset') || 0);
  var start = Date.now();
  var log = [];
  try {
    while (Date.now() - start < 4.5 * 60 * 1000) {
      var threads = GmailApp.search('in:inbox', offset, 100);
      if (threads.length === 0) { finishBacklog(); break; }
      offset += sortThreads(threads, log); // 受信箱に残したものだけ飛ばす
      props.setProperty('backlogOffset', String(offset));
    }
  } finally {
    saveLog(log);
    lock.releaseLock();
  }
}

function finishBacklog() {
  deleteTriggers_('sortBacklog');
  PropertiesService.getScriptProperties().setProperty('backlogDone', new Date().toISOString());
}

/** その日の結果を保存 */
function saveLog(log) {
  if (!log.length) return;
  var props = PropertiesService.getScriptProperties();
  var key = 'log_' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd');
  var day = JSON.parse(props.getProperty(key) || '{"counts":{},"samples":{}}');
  log.forEach(function (x) {
    var name = x.keep ? (x.label === '受信箱' ? '受信箱に残した' : x.label + '（受信箱にも残した）') : x.label;
    day.counts[name] = (day.counts[name] || 0) + 1;
    var s = day.samples[name] = day.samples[name] || [];
    if (s.length < 10) s.push(x.subject);
  });
  props.setProperty(key, JSON.stringify(day));
}

/** 21時：まとめを自分あてにメール */
function sendDailySummary() {
  var props = PropertiesService.getScriptProperties();
  var today = Utilities.formatDate(new Date(), 'Asia/Tokyo', 'yyyyMMdd');
  var day = JSON.parse(props.getProperty('log_' + today) || '{"counts":{},"samples":{}}');
  var lines = ['今日のGメール振り分けの結果です。', ''];
  var names = Object.keys(day.counts);
  if (!names.length) lines.push('今日は振り分けたメールはありませんでした。');
  names.forEach(function (n) {
    lines.push('■ ' + n + '：' + day.counts[n] + '件');
    (day.samples[n] || []).forEach(function (s) { lines.push('  ・' + s); });
    lines.push('');
  });
  if (!props.getProperty('backlogDone')) lines.push('（過去分の振り分けはまだ続いています）');
  var unread = GmailApp.search('in:inbox is:unread').length;
  lines.push('受信箱の未読：' + unread + '件');
  var me = Session.getEffectiveUser().getEmail();
  GmailApp.sendEmail(me, '【まとめ】今日のメール振り分け（' + Utilities.formatDate(new Date(), 'Asia/Tokyo', 'M/d') + '）', lines.join('\n'));
  // 古い記録を消す（7日より前）
  props.getKeys().forEach(function (k) {
    if (/^log_\d{8}$/.test(k) && k.slice(4) < Utilities.formatDate(new Date(Date.now() - 7 * 864e5), 'Asia/Tokyo', 'yyyyMMdd')) props.deleteProperty(k);
  });
}

/** 最初に1回だけ実行：ラベルと時間の設定をつくる */
function setup() {
  Object.keys(LABELS).forEach(function (k) { getOrCreateLabel(LABELS[k]); });
  ['sortNewMail', 'sendDailySummary', 'sortBacklog'].forEach(deleteTriggers_);
  [7, 12, 18].forEach(function (h) {
    ScriptApp.newTrigger('sortNewMail').timeBased().atHour(h).everyDays(1).inTimezone('Asia/Tokyo').create();
  });
  ScriptApp.newTrigger('sendDailySummary').timeBased().atHour(21).everyDays(1).inTimezone('Asia/Tokyo').create();
  if (!PropertiesService.getScriptProperties().getProperty('backlogDone')) {
    ScriptApp.newTrigger('sortBacklog').timeBased().everyMinutes(10).create();
    sortBacklog();
  }
}

function deleteTriggers_(fn) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === fn) ScriptApp.deleteTrigger(t);
  });
}


