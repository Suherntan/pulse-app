/**
 * SOCIAL – auto-post to Facebook from the PULSE Google Sheet.
 *
 * How it works:
 *  1. In the PULSE app: Social Posts > open a post > MAKE SLIDES >
 *     SCHEDULE POST (Facebook, Instagram or both). The text + slide pictures come here
 *     (pictures are saved in Drive > "PULSE Social Posts").
 *  2. A row is added to the SOCIAL QUEUE tab with the date and time.
 *  3. A timer (every 15 min) posts every row that is due to the
 *     Facebook Page and/or the Instagram Professional account linked
 *     to it, then fills in Status and the post link.
 *
 * One-time setup: menu Social Posts > Connect Facebook Page
 * (see the "Facebook Auto-Post – Setup Guide" note), then
 * Social Posts > Turn On Auto-Post.
 */

var SOCIAL_SHEET = 'SOCIAL QUEUE';
var SOCIAL_HEADERS = ['Post Date', 'Post Time', 'Platform', 'Title', 'Text', 'Picture Files',
  'Status', 'Posted At', 'Post Link', 'Error', 'Added'];
var SOCIAL_FOLDER_NAME = 'PULSE Social Posts';
var FB_API = 'https://graph.facebook.com/v23.0/';
var SOCIAL_PROP_PAGE_ID = 'FB_PAGE_ID';
var SOCIAL_PROP_PAGE_NAME = 'FB_PAGE_NAME';
var SOCIAL_PROP_PAGE_TOKEN = 'FB_PAGE_TOKEN';
var SOCIAL_PROP_FOLDER = 'SOCIAL_FOLDER_ID';
var SOCIAL_PROP_IG_ID = 'IG_USER_ID';
var SOCIAL_PROP_IG_NAME = 'IG_USERNAME';

function socialAddMenu_() {
  SpreadsheetApp.getUi()
    .createMenu('Social Posts')
    .addItem('Connect Facebook Page (one-time)', 'socialConnectFacebook')
    .addItem('Test Facebook Connection', 'socialTestFacebook')
    .addItem('Connect LinkedIn (every 2 months)', 'socialConnectLinkedIn')
    .addSeparator()
    .addItem('Turn On Auto-Post (every 15 min)', 'socialAutoPostOn')
    .addItem('Turn Off Auto-Post', 'socialAutoPostOff')
    .addItem('Post Due Items Now', 'socialRunQueue')
    .addToUi();
}

// ---------------------------------------------------------------------
// Connect: takes a System User token (or a short Graph API Explorer token,
// made long-lived first) and keeps only the Page token, which does not expire.
// ---------------------------------------------------------------------
function socialConnectFacebook() {
  var ui = SpreadsheetApp.getUi();
  var ask = function (title, text) {
    var r = ui.prompt(title, text, ui.ButtonSet.OK_CANCEL);
    return r.getSelectedButton() === ui.Button.OK ? r.getResponseText().trim() : null;
  };
  var token = ask('Connect Facebook (1/2)',
    'Paste the access token.\n\nBest: a System User token from Meta Business Settings (does not expire).\nOr: a user token from Graph API Explorer.');
  if (!token) return;
  var secret = ask('Connect Facebook (2/2)',
    'Only for a Graph API Explorer token: type the App ID and App secret like this:\n   APPID:SECRET\n\nSystem User token: leave EMPTY and press OK.');
  if (secret === null) return;

  try {
    var userToken = token;
    if (secret) {   // short Explorer token → long-lived, so the Page token never expires
      var parts = secret.split(':');
      if (parts.length !== 2) { ui.alert('Write it as APPID:SECRET (with a colon), or leave it empty.'); return; }
      userToken = socialFbGet_('oauth/access_token', {
        grant_type: 'fb_exchange_token', client_id: parts[0].trim(), client_secret: parts[1].trim(), fb_exchange_token: token
      }).access_token;
    }
    var pages = socialFbGet_('me/accounts', { fields: 'id,name,access_token', access_token: userToken }).data || [];
    if (!pages.length) { ui.alert('No Facebook Page found for this token. System User: assign your Page to it (Business Settings > System users > Assign assets). Explorer: tick your Page when giving permission.'); return; }

    var page = pages[0];
    if (pages.length > 1) {
      var list = pages.map(function (p, i) { return (i + 1) + '. ' + p.name; }).join('\n');
      var n = Number(ask('Which Page?', list + '\n\nType the number'));
      if (!n || !pages[n - 1]) { ui.alert('Not connected – number not understood.'); return; }
      page = pages[n - 1];
    }
    var props = pulseProps_();
    props.setProperty(SOCIAL_PROP_PAGE_ID, page.id);
    props.setProperty(SOCIAL_PROP_PAGE_NAME, page.name);
    props.setProperty(SOCIAL_PROP_PAGE_TOKEN, page.access_token);
    var ig = socialFindInstagram_(page.id, page.access_token);
    socialSheet_();
    ui.alert('Connected ✓', 'Facebook Page: ' + page.name +
      '\nInstagram: ' + (ig && ig.id ? '@' + ig.username + ' ✓' : 'not found – ' + ig.error +
        '\n(Link your Instagram Professional account to this Page and give the token instagram_basic + instagram_content_publish, then connect again.)') +
      '\n\nNext: Social Posts > Turn On Auto-Post.\n(Only the Page key is saved – not your token or App secret.)', ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Could not connect', String(e.message || e), ui.ButtonSet.OK);
  }
}

function socialTestFacebook() {
  var ui = SpreadsheetApp.getUi();
  var s = socialStatus();
  if (!s.facebook) { ui.alert('Facebook is not connected yet. Use Social Posts > Connect Facebook Page.'); return; }
  try {
    var p = socialFbGet_(s.pageId, { fields: 'name,link', access_token: pulseProps_().getProperty(SOCIAL_PROP_PAGE_TOKEN) });
    ui.alert('Facebook OK ✓', 'Page: ' + p.name + '\n' + (p.link || '') +
      '\nInstagram: ' + (s.instagram ? '@' + s.igName : 'not connected') +
      '\nLinkedIn: ' + (s.linkedin ? s.liName + ' (login ends in ' + s.liDaysLeft + ' days)' : 'not connected') +
      '\nAuto-post timer: ' + (s.autoPost ? 'ON' : 'OFF'), ui.ButtonSet.OK);
  } catch (e) {
    ui.alert('Facebook problem', String(e.message || e) + '\n\nRun Connect Facebook Page again.', ui.ButtonSet.OK);
  }
}

// For the app: is Facebook connected?
function socialStatus() {
  var props = pulseProps_();
  return {
    facebook: !!props.getProperty(SOCIAL_PROP_PAGE_TOKEN),
    pageId: props.getProperty(SOCIAL_PROP_PAGE_ID) || '',
    pageName: props.getProperty(SOCIAL_PROP_PAGE_NAME) || '',
    instagram: !!props.getProperty(SOCIAL_PROP_IG_ID),
    igName: props.getProperty(SOCIAL_PROP_IG_NAME) || '',
    linkedin: !!props.getProperty(LI_PROP_TOKEN),
    liName: props.getProperty(LI_PROP_NAME) || '',
    liDaysLeft: props.getProperty(LI_PROP_EXPIRES)
      ? Math.floor((Number(props.getProperty(LI_PROP_EXPIRES)) - Date.now()) / 86400000) : null,
    autoPost: pulseApp_().getProjectTriggers().some(function (t) { return t.getHandlerFunction() === 'socialRunQueue'; })
  };
}

// ---------------------------------------------------------------------
// Queue (called by the app)
// data = {title, date:'yyyy-mm-dd', time:'HH:mm', images:[base64 jpeg…],
//         posts:[{platform:'facebook'|'instagram', text}]}
// (older apps send {platform, text} for one post – still accepted)
// ---------------------------------------------------------------------
function socialQueuePost(data) {
  if (!data) return { error: 'Nothing sent' };
  var posts = data.posts || [{ platform: data.platform || 'facebook', text: data.text }];
  posts = posts.filter(function (p) { return p && String(p.text || '').trim(); });
  if (!posts.length) return { error: 'No post text' };
  for (var k = 0; k < posts.length; k++) {
    var pl = String(posts[k].platform || '').toLowerCase();
    if (pl !== 'facebook' && pl !== 'instagram' && pl !== 'linkedin') return { error: 'Unknown platform: ' + pl };
    if (pl === 'instagram' && !(data.images || []).length && !data.video) return { error: 'Instagram needs at least one picture or a video' };
  }
  var when = socialParseWhen_(data.date, data.time);
  if (!when) return { error: 'Date or time not understood' };
  var tz = Session.getScriptTimeZone();

  var ids = [];
  var images = (data.images || []).slice(0, 10);
  if (data.video) {
    // Weekly reel (MP4, base64) – one file; every platform posts it as a video
    var vFolder = socialFolder_().createFolder(
      Utilities.formatDate(when, tz, 'yyyy-MM-dd') + ' ' + String(data.title || 'Video').slice(0, 60));
    var vBlob = Utilities.newBlob(Utilities.base64Decode(String(data.video).replace(/^data:[^,]+,/, '')), 'video/mp4', 'reel.mp4');
    ids.push(vFolder.createFile(vBlob).getId());
    images = [];
  }
  if (images.length) {
    var folder = socialFolder_().createFolder(
      Utilities.formatDate(when, tz, 'yyyy-MM-dd') + ' ' + String(data.title || 'Post').slice(0, 60));
    images.forEach(function (b64, i) {
      var blob = Utilities.newBlob(Utilities.base64Decode(String(b64).replace(/^data:[^,]+,/, '')), 'image/jpeg', 'slide-' + (i + 1) + '.jpg');
      ids.push(folder.createFile(blob).getId());
    });
  }

  var sh = socialSheet_();
  var status = data.needsOk ? 'Needs OK' : 'Queued';   // "Needs OK" rows wait for the Approve button
  posts.forEach(function (p) {
    var name = { instagram: 'Instagram', linkedin: 'LinkedIn' }[String(p.platform).toLowerCase()] || 'Facebook';
    var at = (p.time && socialParseWhen_(data.date, p.time)) || when;  // each platform can have its own time
    p.when = Utilities.formatDate(at, tz, 'h:mm a');
    p.at = at;
    sh.appendRow([at, Utilities.formatDate(at, tz, 'HH:mm'), name,
      String(data.title || ''), String(p.text), ids.join(','), status, '', '', '', new Date()]);
  });
  if (data.needsOk && ids.length) socialAskApproval_(data, posts, ids[0]);
  var s = socialStatus();
  return { ok: true, when: Utilities.formatDate(when, tz, 'EEE d MMM yyyy, h:mm a'),
    times: posts.map(function (p) { return p.when; }),
    pictures: ids.length, platforms: posts.map(function (p) { return p.platform; }),
    connected: s.facebook, instagram: s.instagram, linkedin: s.linkedin, liDaysLeft: s.liDaysLeft, autoPost: s.autoPost };
}

// List for the app (latest first)
function socialQueue() {
  var sh = socialSheet_();
  if (sh.getLastRow() < 2) return { items: [] };
  var tz = Session.getScriptTimeZone();
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, SOCIAL_HEADERS.length).getValues();
  return { items: rows.map(function (r) {
    return { when: r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'dd/MM/yyyy') + ' ' + r[1] : String(r[0]),
      platform: r[2], title: r[3], status: r[6], link: r[8], error: r[9] };
  }).reverse().slice(0, 30) };
}

// ---------------------------------------------------------------------
// Weekly video approval: the video waits as "Needs OK" until Su taps
// Approve in the email (or changes Status to Queued in SOCIAL QUEUE).
// ---------------------------------------------------------------------
function socialApproveKey_(fileId) {
  var props = pulseProps_();
  var secret = props.getProperty('SOCIAL_APPROVE_SECRET');
  if (!secret) { secret = Utilities.getUuid(); props.setProperty('SOCIAL_APPROVE_SECRET', secret); }
  var sig = Utilities.computeHmacSha256Signature(String(fileId), secret);
  return sig.slice(0, 12).map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}

function socialAskApproval_(data, posts, fileId) {
  var tz = Session.getScriptTimeZone();
  var base = String(data.approveUrl || ScriptApp.getService().getUrl() || '');
  var link = base + (base.indexOf('?') > -1 ? '&' : '?') + 'action=socialApprove&f=' + encodeURIComponent(fileId) +
    '&k=' + socialApproveKey_(fileId);
  var file = DriveApp.getFileById(fileId);
  var esc = function (s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); };
  var rows = posts.map(function (p) {
    return '<p><b>' + esc(p.platform) + '</b> – ' + Utilities.formatDate(p.at, tz, 'EEE d MMM, h:mm a') +
      '<br><span style="white-space:pre-wrap;color:#444">' + esc(p.text) + '</span></p>';
  }).join('');
  var html = '<div style="font-family:Arial,sans-serif;font-size:15px;max-width:560px">' +
    '<h2 style="color:#0B2545">Weekly video ready: ' + esc(data.title || '') + '</h2>' +
    '<p><a href="' + file.getUrl() + '">▶ Watch the video</a> (opens in Google Drive)</p>' +
    '<p><a href="' + link + '" style="display:inline-block;background:#F3AF3D;color:#0B2545;padding:14px 28px;' +
    'border-radius:8px;font-weight:bold;text-decoration:none">✓ APPROVE – post it</a></p>' +
    '<p style="color:#666">Nothing is posted until you approve. Not happy? <a href="' + link + '&skip=1">Skip this week</a>' +
    ' or change the text in the SOCIAL QUEUE tab first, then approve.</p><hr>' + rows + '</div>';
  MailApp.sendEmail({ to: Session.getEffectiveUser().getEmail(), subject: 'PULSE: approve this week\'s video – ' + (data.title || ''),
    htmlBody: html });
}

function socialApprove(fileId, key, skip) {
  if (!fileId || key !== socialApproveKey_(fileId)) return '<h2>Link not valid.</h2>';
  var sh = socialSheet_();
  if (sh.getLastRow() < 2) return '<h2>Nothing to approve.</h2>';
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, SOCIAL_HEADERS.length).getValues();
  var tz = Session.getScriptTimeZone(), n = 0, times = [];
  rows.forEach(function (r, i) {
    if (String(r[6]) !== 'Needs OK' || String(r[5]).split(',').indexOf(fileId) < 0) return;
    sh.getRange(i + 2, 7).setValue(skip ? 'Skipped' : 'Queued');
    times.push(r[2] + ' ' + (r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'EEE d MMM') : '') + ' ' + r[1]);
    n++;
  });
  var style = '<div style="font-family:Arial,sans-serif;font-size:20px;padding:24px">';
  if (!n) return style + '<h2>Already done ✓</h2>This video was already approved or skipped.</div>';
  return style + (skip ? '<h2>Skipped ✓</h2>Nothing will be posted.' :
    '<h2>Approved ✓</h2>It will post automatically:<br>' + times.join('<br>')) + '</div>';
}

// ---------------------------------------------------------------------
// Timer: post everything that is due
// ---------------------------------------------------------------------
function socialAutoPostOn() {
  socialAutoPostOff(true);
  pulseApp_().newTrigger('socialRunQueue').timeBased().everyMinutes(15).create();
  SpreadsheetApp.getUi().alert('Auto-post is ON ✓ – due posts in SOCIAL QUEUE go out within 15 minutes of their time.');
}

function socialAutoPostOff(quiet) {
  pulseApp_().getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'socialRunQueue') pulseApp_().deleteTrigger(t);
  });
  if (quiet !== true) SpreadsheetApp.getUi().alert('Auto-post is OFF. Queued posts stay in SOCIAL QUEUE.');
}

function socialRunQueue() {
  var lock = pulseLock_();
  if (!lock.tryLock(5000)) return;   // another run is busy
  var done = 0, failed = 0;
  try {
    var sh = socialSheet_();
    if (sh.getLastRow() < 2) return;
    var now = new Date();
    var rows = sh.getRange(2, 1, sh.getLastRow() - 1, SOCIAL_HEADERS.length).getValues();
    var started = Date.now();
    rows.forEach(function (r, i) {
      var st = String(r[6]);
      if ((st !== 'Queued' && st !== 'Processing') || !(r[0] instanceof Date) || r[0] > now) return;
      if (Date.now() - started > 4 * 60 * 1000) return;   // stay inside Apps Script's 6-minute limit; the rest go next run
      var rowNo = i + 2;
      try {
        var files = String(r[5] || '').split(',').filter(String);
        if (st === 'Processing') {
          // Instagram video still being prepared last time – try to publish it now
          var ready = socialIgPublishVideo_(String(r[9]).replace(/^IG container /, ''));
          if (!ready) return;
          sh.getRange(rowNo, 7, 1, 4).setValues([['Posted', new Date(), ready, '']]);
          done++;
          return;
        }
        var isVideo = files.length === 1 && DriveApp.getFileById(files[0]).getMimeType() === 'video/mp4';
        var link = String(r[2]) === 'Instagram' ? (isVideo ? socialPostInstagramVideo_(String(r[4]), files[0]) : socialPostInstagram_(String(r[4]), files))
                 : String(r[2]) === 'LinkedIn' ? (isVideo ? socialPostLinkedInVideo_(String(r[4]), files[0]) : socialPostLinkedIn_(String(r[4]), files))
                 : (isVideo ? socialPostFacebookVideo_(String(r[4]), files[0]) : socialPostFacebook_(String(r[4]), files));
        if (link.indexOf('IG container ') === 0) {
          sh.getRange(rowNo, 7, 1, 4).setValues([['Processing', '', '', link]]);
          return;
        }
        sh.getRange(rowNo, 7, 1, 4).setValues([['Posted', new Date(), link, '']]);
        done++;
      } catch (e) {
        sh.getRange(rowNo, 7, 1, 4).setValues([['Failed', new Date(), '', String(e.message || e).slice(0, 300)]]);
        failed++;
      }
    });
    try { socialIgUnshareVideos_(); } catch (e) { /* not important */ }
  } finally {
    lock.releaseLock();
  }
  try {
    if (done || failed) SpreadsheetApp.getUi().alert('Social posts: ' + done + ' posted, ' + failed + ' failed (see SOCIAL QUEUE).');
  } catch (e) { /* timer – no screen */ }
}

// Text only, one picture, or several pictures (one post with all of them).
function socialPostFacebook_(text, fileIds) {
  var props = pulseProps_();
  var pageId = props.getProperty(SOCIAL_PROP_PAGE_ID), token = props.getProperty(SOCIAL_PROP_PAGE_TOKEN);
  if (!pageId || !token) throw new Error('Facebook not connected (Social Posts > Connect Facebook Page)');

  if (!fileIds.length) {
    return socialFbLink_(socialFbPost_(pageId + '/feed', { message: text, access_token: token }).id);
  }
  if (fileIds.length === 1) {
    var one = socialFbPost_(pageId + '/photos', { caption: text, access_token: token,
      source: DriveApp.getFileById(fileIds[0]).getBlob() });
    return socialFbLink_(one.post_id || one.id);
  }
  var media = {};
  fileIds.forEach(function (id, i) {
    var up = socialFbPost_(pageId + '/photos', { published: 'false', access_token: token,
      source: DriveApp.getFileById(id).getBlob() });
    media['attached_media[' + i + ']'] = JSON.stringify({ media_fbid: up.id });
  });
  media.message = text;
  media.access_token = token;
  return socialFbLink_(socialFbPost_(pageId + '/feed', media).id);
}

// ---------------------------------------------------------------------
// Instagram (Professional account linked to the Facebook Page).
// Instagram fetches pictures from a public web link, so each slide is
// shared "anyone with the link" just while posting, then made private again.
// ---------------------------------------------------------------------
function socialFindInstagram_(pageId, pageToken) {
  var props = pulseProps_();
  var why = '';
  try {
    var r = socialFbGet_(pageId, { fields: 'instagram_business_account{id,username},connected_instagram_account{id,username}',
      access_token: pageToken });
    var ig = r.instagram_business_account || r.connected_instagram_account;
    if (ig && ig.id) {
      props.setProperty(SOCIAL_PROP_IG_ID, ig.id);
      props.setProperty(SOCIAL_PROP_IG_NAME, ig.username || '');
      return { id: ig.id, username: ig.username || '' };
    }
    why = 'Facebook says no Instagram account is linked to this Page';
  } catch (e) {
    why = String(e.message || e);   // usually a missing permission
  }
  props.deleteProperty(SOCIAL_PROP_IG_ID);
  props.deleteProperty(SOCIAL_PROP_IG_NAME);
  return { error: why };
}

function socialPostInstagram_(text, fileIds) {
  var props = pulseProps_();
  var igId = props.getProperty(SOCIAL_PROP_IG_ID), token = props.getProperty(SOCIAL_PROP_PAGE_TOKEN);
  if (!igId || !token) throw new Error('Instagram not connected (Social Posts > Connect Facebook Page)');
  if (!fileIds.length) throw new Error('Instagram needs at least one picture');
  var files = fileIds.map(function (id) { return DriveApp.getFileById(id); });
  files.forEach(function (f) { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); });
  try {
    var creation;
    if (files.length === 1) {
      creation = socialIgContainer_(igId, token, files[0], { caption: text });
    } else {
      var children = files.map(function (f) { return socialIgContainer_(igId, token, f, { is_carousel_item: 'true' }); });
      creation = socialFbPost_(igId + '/media', { media_type: 'CAROUSEL', children: children.join(','),
        caption: text, access_token: token }).id;
    }
    socialIgWait_(creation, token);
    var mediaId = socialFbPost_(igId + '/media_publish', { creation_id: creation, access_token: token }).id;
    try { return socialFbGet_(mediaId, { fields: 'permalink', access_token: token }).permalink || ''; }
    catch (e) { return 'https://www.instagram.com/'; }
  } finally {
    files.forEach(function (f) { try { f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {} });
  }
}

// One picture container; tries two public Drive link styles.
function socialIgContainer_(igId, token, file, extra) {
  var urls = ['https://lh3.googleusercontent.com/d/' + file.getId(),
              'https://drive.google.com/uc?export=download&id=' + file.getId()];
  var lastErr;
  for (var i = 0; i < urls.length; i++) {
    var payload = { image_url: urls[i], access_token: token };
    Object.keys(extra).forEach(function (k) { payload[k] = extra[k]; });
    try {
      var id = socialFbPost_(igId + '/media', payload).id;
      socialIgWait_(id, token);
      return id;
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

// Instagram prepares each picture before it can be published.
function socialIgWait_(containerId, token) {
  for (var i = 0; i < 12; i++) {
    var st = socialFbGet_(containerId, { fields: 'status_code', access_token: token }).status_code;
    if (st === 'FINISHED' || st === 'PUBLISHED') return;
    if (st === 'ERROR' || st === 'EXPIRED') throw new Error('Instagram could not use the picture (' + st + ')');
    Utilities.sleep(5000);
  }
  throw new Error('Instagram took too long to prepare the pictures');
}

// ---------------------------------------------------------------------
// LinkedIn (personal profile). LinkedIn logins last 60 days, so this is
// re-run about every 2 months (the app and the Test show days left).
// ---------------------------------------------------------------------
var LI_PROP_CLIENT = 'LI_CLIENT_ID';
var LI_PROP_SECRET = 'LI_CLIENT_SECRET';
var LI_PROP_TOKEN = 'LI_TOKEN';
var LI_PROP_URN = 'LI_PERSON_URN';
var LI_PROP_NAME = 'LI_NAME';
var LI_PROP_EXPIRES = 'LI_EXPIRES';
var LI_REDIRECT = 'https://pulse-app-seven-wine.vercel.app/linkedin.html';

function socialConnectLinkedIn() {
  var ui = SpreadsheetApp.getUi();
  var props = pulseProps_();
  var ask = function (title, text, def) {
    var r = ui.prompt(title, text + (def ? '\n\n(Leave empty to keep the saved one.)' : ''), ui.ButtonSet.OK_CANCEL);
    if (r.getSelectedButton() !== ui.Button.OK) return null;
    return r.getResponseText().trim() || def || '';
  };
  var id = ask('Connect LinkedIn (1/3)', 'Client ID (linkedin.com/developers > your app > Auth)', props.getProperty(LI_PROP_CLIENT));
  if (!id) return;
  var secret = ask('Connect LinkedIn (2/3)', 'Primary Client Secret (same page)', props.getProperty(LI_PROP_SECRET));
  if (!secret) return;
  props.setProperty(LI_PROP_CLIENT, id);
  props.setProperty(LI_PROP_SECRET, secret);

  var url = 'https://www.linkedin.com/oauth/v2/authorization?response_type=code&client_id=' + encodeURIComponent(id) +
    '&redirect_uri=' + encodeURIComponent(LI_REDIRECT) + '&scope=' + encodeURIComponent('openid profile w_member_social') +
    '&state=pulse' + Date.now();
  // One box with the link AND the code field (a separate prompt would hide this box).
  ui.showModalDialog(HtmlService.createHtmlOutput(
    '<div style="font:15px Arial;line-height:1.5">1. Click the link and press <b>Allow</b> in LinkedIn.<br>' +
    '2. A PULSE page shows a <b>code</b> – click COPY CODE.<br>3. Come back here, paste it below and click <b>Connect</b>.<br><br>' +
    '<a href="' + url + '" target="_blank" style="font-size:17px">👉 Open LinkedIn to allow PULSE</a><br><br>' +
    '<input id="c" placeholder="Paste the code here" style="width:100%;padding:8px;font-size:14px;box-sizing:border-box"><br><br>' +
    '<button id="b" style="padding:8px 18px;font-size:15px">Connect</button> <span id="m"></span></div>' +
    '<script>document.getElementById("b").onclick=function(){var c=document.getElementById("c").value.trim(),m=document.getElementById("m");' +
    'if(!c){m.textContent="Paste the code first.";return;}this.disabled=true;m.textContent="Connecting…";' +
    'google.script.run.withSuccessHandler(function(t){m.innerHTML="<b style=\'color:green\'>"+t+"</b>";})' +
    '.withFailureHandler(function(e){document.getElementById("b").disabled=false;m.innerHTML="<b style=\'color:red\'>"+(e.message||e)+"</b>";})' +
    '.socialFinishLinkedIn(c);};</script>')
    .setWidth(460).setHeight(330), 'Connect LinkedIn (3/3)');
}

// Called from the Connect LinkedIn box: swaps the code for a 60-day login.
function socialFinishLinkedIn(code) {
  var props = pulseProps_();
  var id = props.getProperty(LI_PROP_CLIENT), secret = props.getProperty(LI_PROP_SECRET);
  if (!id || !secret) throw new Error('Client ID / secret missing – run Connect LinkedIn again');
  var tok = JSON.parse(UrlFetchApp.fetch('https://www.linkedin.com/oauth/v2/accessToken', {
    method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'authorization_code', code: String(code).trim(), redirect_uri: LI_REDIRECT, client_id: id, client_secret: secret }
  }).getContentText());
  if (!tok.access_token) throw new Error('LinkedIn said: ' + (tok.error_description || tok.error || 'no access token') + ' (codes work once and only for a few minutes – get a new one)');
  var me = JSON.parse(UrlFetchApp.fetch('https://api.linkedin.com/v2/userinfo', {
    headers: { Authorization: 'Bearer ' + tok.access_token }, muteHttpExceptions: true }).getContentText());
  if (!me.sub) throw new Error(me.message || 'could not read your LinkedIn profile');
  props.setProperty(LI_PROP_TOKEN, tok.access_token);
  props.setProperty(LI_PROP_URN, 'urn:li:person:' + me.sub);
  props.setProperty(LI_PROP_NAME, me.name || '');
  props.setProperty(LI_PROP_EXPIRES, String(Date.now() + (Number(tok.expires_in) || 5184000) * 1000));
  socialSheet_();
  return 'LinkedIn connected ✓ ' + (me.name || '') + ' – you can close this box. Login lasts about 60 days.';
}

// Text, one picture, or several pictures (multi-image post).
function socialPostLinkedIn_(text, fileIds) {
  var props = pulseProps_();
  var token = props.getProperty(LI_PROP_TOKEN), urn = props.getProperty(LI_PROP_URN);
  if (!token || !urn) throw new Error('LinkedIn not connected (Social Posts > Connect LinkedIn)');
  if (Number(props.getProperty(LI_PROP_EXPIRES) || 0) < Date.now()) throw new Error('LinkedIn login expired – Social Posts > Connect LinkedIn');

  var images = fileIds.slice(0, 20).map(function (id) {
    var init = socialLiApi_('POST', 'images?action=initializeUpload', token, { initializeUploadRequest: { owner: urn } });
    var up = UrlFetchApp.fetch(init.json.value.uploadUrl, { method: 'put', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + token }, contentType: 'image/jpeg',
      payload: DriveApp.getFileById(id).getBlob().getBytes() });
    if (up.getResponseCode() >= 300) throw new Error('LinkedIn picture upload failed (' + up.getResponseCode() + ')');
    return init.json.value.image;
  });

  var post = {
    author: urn, commentary: socialLiEscape_(text), visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false
  };
  if (images.length === 1) post.content = { media: { id: images[0] } };
  if (images.length > 1) post.content = { multiImage: { images: images.map(function (u) { return { id: u, altText: '' }; }) } };
  var res = socialLiApi_('POST', 'posts', token, post);
  var postUrn = res.headers['x-restli-id'] || res.headers['X-RestLi-Id'] || '';
  return postUrn ? 'https://www.linkedin.com/feed/update/' + postUrn : 'https://www.linkedin.com/feed/';
}

// LinkedIn's versioned API; uses the version from 2 months ago (always still supported).
function socialLiApi_(method, path, token, body) {
  var d = new Date(); d.setMonth(d.getMonth() - 2);
  var resp = UrlFetchApp.fetch('https://api.linkedin.com/rest/' + path, {
    method: method.toLowerCase(), muteHttpExceptions: true, contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + token, 'LinkedIn-Version': Utilities.formatDate(d, 'GMT', 'yyyyMM'),
      'X-Restli-Protocol-Version': '2.0.0' },
    payload: body ? JSON.stringify(body) : undefined
  });
  var txt = resp.getContentText(), json = {};
  try { json = txt ? JSON.parse(txt) : {}; } catch (e) { /* empty body */ }
  if (resp.getResponseCode() >= 300) throw new Error('LinkedIn: ' + (json.message || txt || resp.getResponseCode()));
  return { json: json, headers: resp.getHeaders() };
}

// LinkedIn treats some characters as formatting – a backslash keeps them as plain text.
function socialLiEscape_(text) {
  return String(text).replace(/[\\|{}@\[\]()<>#*_~]/g, function (c) { return '\\' + c; });
}

// ---------------------------------------------------------------------
// Video posts (weekly reel MP4 saved in Drive)
// ---------------------------------------------------------------------
function socialPostFacebookVideo_(text, fileId) {
  var props = pulseProps_();
  var pageId = props.getProperty(SOCIAL_PROP_PAGE_ID), token = props.getProperty(SOCIAL_PROP_PAGE_TOKEN);
  if (!pageId || !token) throw new Error('Facebook not connected (Social Posts > Connect Facebook Page)');
  var res = socialFbRead_(UrlFetchApp.fetch('https://graph-video.facebook.com/v23.0/' + pageId + '/videos', {
    method: 'post', muteHttpExceptions: true,
    payload: { description: text, access_token: token, source: DriveApp.getFileById(fileId).getBlob() }
  }));
  return res.id ? 'https://www.facebook.com/' + pageId + '/videos/' + res.id : '';
}

// Instagram Reel: Instagram downloads the video from a public link, then needs
// time to prepare it. If it isn't ready within ~3 min the row becomes
// "Processing" and the next timer run publishes it.
function socialPostInstagramVideo_(text, fileId) {
  var props = pulseProps_();
  var igId = props.getProperty(SOCIAL_PROP_IG_ID), token = props.getProperty(SOCIAL_PROP_PAGE_TOKEN);
  if (!igId || !token) throw new Error('Instagram not connected (Social Posts > Connect Facebook Page)');
  var file = DriveApp.getFileById(fileId);
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  var creation = socialFbPost_(igId + '/media', { media_type: 'REELS', share_to_feed: 'true', caption: text,
    video_url: 'https://drive.google.com/uc?export=download&id=' + fileId, access_token: token }).id;
  return socialIgPublishVideo_(creation, 18) || ('IG container ' + creation);
}

// Returns the post link once published, or '' if Instagram is still preparing it.
function socialIgPublishVideo_(creation, tries) {
  var props = pulseProps_();
  var igId = props.getProperty(SOCIAL_PROP_IG_ID), token = props.getProperty(SOCIAL_PROP_PAGE_TOKEN);
  for (var i = 0; i < (tries || 1); i++) {
    var st = socialFbGet_(creation, { fields: 'status_code,status', access_token: token });
    if (st.status_code === 'FINISHED') {
      var mediaId = socialFbPost_(igId + '/media_publish', { creation_id: creation, access_token: token }).id;
      try { return socialFbGet_(mediaId, { fields: 'permalink', access_token: token }).permalink || 'https://www.instagram.com/'; }
      catch (e) { return 'https://www.instagram.com/'; }
    }
    if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') {
      throw new Error('Instagram could not use the video (' + (st.status || st.status_code) + ')');
    }
    if (i < (tries || 1) - 1) Utilities.sleep(10000);
  }
  return '';
}

// Videos are public only while Instagram fetches them; make them private again once nothing waits.
function socialIgUnshareVideos_() {
  var sh = socialSheet_();
  if (sh.getLastRow() < 2) return;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, SOCIAL_HEADERS.length).getValues();
  var waiting = {};
  rows.forEach(function (r) {
    if (String(r[2]) === 'Instagram' && /^(Queued|Processing|Needs OK)$/.test(String(r[6]))) waiting[String(r[5])] = true;
  });
  rows.forEach(function (r) {
    var id = String(r[5]);
    if (String(r[2]) !== 'Instagram' || waiting[id] || id.indexOf(',') > -1 || !id) return;
    try {
      var f = DriveApp.getFileById(id);
      if (f.getMimeType() === 'video/mp4' && f.getSharingAccess() !== DriveApp.Access.PRIVATE) f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
    } catch (e) { /* file gone */ }
  });
}

// LinkedIn video: initialise → upload in parts → finalise → wait until ready → post.
function socialPostLinkedInVideo_(text, fileId) {
  var props = pulseProps_();
  var token = props.getProperty(LI_PROP_TOKEN), urn = props.getProperty(LI_PROP_URN);
  if (!token || !urn) throw new Error('LinkedIn not connected (Social Posts > Connect LinkedIn)');
  if (Number(props.getProperty(LI_PROP_EXPIRES) || 0) < Date.now()) throw new Error('LinkedIn login expired – Social Posts > Connect LinkedIn');
  var bytes = DriveApp.getFileById(fileId).getBlob().getBytes();
  var init = socialLiApi_('POST', 'videos?action=initializeUpload', token, { initializeUploadRequest: {
    owner: urn, fileSizeBytes: bytes.length, uploadCaptions: false, uploadThumbnail: false } }).json.value;
  var etags = init.uploadInstructions.map(function (u) {
    var up = UrlFetchApp.fetch(u.uploadUrl, { method: 'put', muteHttpExceptions: true, contentType: 'application/octet-stream',
      payload: bytes.slice(u.firstByte, u.lastByte + 1) });
    if (up.getResponseCode() >= 300) throw new Error('LinkedIn video upload failed (' + up.getResponseCode() + ')');
    var h = up.getHeaders();
    return h.ETag || h.etag || h.Etag;
  });
  socialLiApi_('POST', 'videos?action=finalizeUpload', token, { finalizeUploadRequest: {
    video: init.video, uploadToken: init.uploadToken || '', uploadedPartIds: etags } });
  for (var i = 0; i < 18; i++) {
    var st = socialLiApi_('GET', 'videos/' + encodeURIComponent(init.video), token).json.status;
    if (st === 'AVAILABLE') break;
    if (st === 'PROCESSING_FAILED') throw new Error('LinkedIn could not process the video');
    Utilities.sleep(5000);
  }
  var res = socialLiApi_('POST', 'posts', token, {
    author: urn, commentary: socialLiEscape_(text), visibility: 'PUBLIC',
    distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
    content: { media: { id: init.video } }, lifecycleState: 'PUBLISHED', isReshareDisabledByAuthor: false
  });
  var postUrn = res.headers['x-restli-id'] || res.headers['X-RestLi-Id'] || '';
  return postUrn ? 'https://www.linkedin.com/feed/update/' + postUrn : 'https://www.linkedin.com/feed/';
}

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------
function socialFbGet_(path, params) {
  var q = Object.keys(params).map(function (k) { return k + '=' + encodeURIComponent(params[k]); }).join('&');
  return socialFbRead_(UrlFetchApp.fetch(FB_API + path + '?' + q, { muteHttpExceptions: true }));
}

function socialFbPost_(path, payload) {
  return socialFbRead_(UrlFetchApp.fetch(FB_API + path, { method: 'post', payload: payload, muteHttpExceptions: true }));
}

function socialFbRead_(resp) {
  var out = {};
  try { out = JSON.parse(resp.getContentText()); } catch (e) { throw new Error('Facebook replied ' + resp.getResponseCode()); }
  if (out.error) throw new Error('Facebook: ' + (out.error.message || 'error') + (out.error.code ? ' (code ' + out.error.code + ')' : ''));
  return out;
}

function socialFbLink_(postId) {
  return postId ? 'https://www.facebook.com/' + postId : '';
}

function socialParseWhen_(date, time) {
  var d = String(date || '').trim(), t = String(time || '20:00').trim();
  var m = d.match(/^(\d{4})-(\d{2})-(\d{2})$/) || d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  var tm = t.match(/^(\d{1,2}):(\d{2})$/);
  if (!m || !tm) return null;
  var y, mo, day;
  if (m[0].indexOf('-') > -1) { y = +m[1]; mo = +m[2]; day = +m[3]; } else { day = +m[1]; mo = +m[2]; y = +m[3]; }
  var when = new Date(y, mo - 1, day, +tm[1], +tm[2]);
  return isNaN(when) ? null : when;
}

function socialSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SOCIAL_SHEET);
  if (!sh) {
    sh = ss.insertSheet(SOCIAL_SHEET);
    sh.getRange(1, 1, 1, SOCIAL_HEADERS.length).setValues([SOCIAL_HEADERS]).setFontWeight('bold')
      .setBackground('#0B2545').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
    sh.getRange('A2:A').setNumberFormat('dd/mm/yyyy');
    sh.getRange('H2:H').setNumberFormat('dd/mm/yyyy hh:mm');
    sh.getRange('K2:K').setNumberFormat('dd/mm/yyyy hh:mm');
    sh.setColumnWidth(5, 320);
  }
  return sh;
}

function socialFolder_() {
  var props = pulseProps_();
  var id = props.getProperty(SOCIAL_PROP_FOLDER);
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* deleted – make a new one */ } }
  var f = DriveApp.createFolder(SOCIAL_FOLDER_NAME);
  props.setProperty(SOCIAL_PROP_FOLDER, f.getId());
  return f;
}


// ---------------------------------------------------------------------
// My Posts (Social Posts page) kept in a hidden "MY POSTS" tab, so every
// phone / computer shows the same list. The app merges and sends the whole list.
// ---------------------------------------------------------------------
var MYPOSTS_SHEET = 'MY POSTS';
var MYPOSTS_HEADERS = ['Key', 'Post Date', 'Title', 'Post (data)', 'Deleted At', 'Saved'];

function socialMyPostsSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(MYPOSTS_SHEET);
  if (!sh) {
    sh = ss.insertSheet(MYPOSTS_SHEET);
    sh.getRange(1, 1, 1, MYPOSTS_HEADERS.length).setValues([MYPOSTS_HEADERS]).setFontWeight('bold')
      .setBackground('#0B2545').setFontColor('#FFFFFF');
    sh.setFrozenRows(1);
    sh.hideSheet();
  }
  return sh;
}

function socialPostsGet() {
  var sh = socialMyPostsSheet_();
  var rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, MYPOSTS_HEADERS.length).getValues() : [];
  var posts = [], deleted = {};
  rows.forEach(function (r) {
    if (r[4]) { deleted[String(r[0])] = Number(r[4]); return; }
    try { posts.push(JSON.parse(String(r[3]))); } catch (e) {}
  });
  return { ok: true, posts: posts, deleted: deleted };
}

function socialPostsSave(data) {
  var posts = (data && data.posts) || [], deleted = (data && data.deleted) || {};
  var lock = pulseLock_();
  lock.waitLock(20000);
  try {
    var sh = socialMyPostsSheet_(), now = new Date();
    var rows = posts.map(function (p) {
      return [String(p.title || '') + '|' + String(p.date || ''), String(p.date || ''), String(p.title || ''), JSON.stringify(p), '', now];
    });
    Object.keys(deleted).forEach(function (k) { rows.push([k, '', '', '', Number(deleted[k]) || Date.now(), now]); });
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, MYPOSTS_HEADERS.length).clearContent();
    if (rows.length) sh.getRange(2, 1, rows.length, MYPOSTS_HEADERS.length).setValues(rows);
    return { ok: true, count: posts.length };
  } finally {
    lock.releaseLock();
  }
}
