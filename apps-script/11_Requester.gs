/**
 * 11_Requester.gs — สิ่งที่ผู้ขอรับบริการทำเองได้ผ่านหน้าติดตาม
 *  - ตอบ "รอข้อมูลเพิ่มเติม" พร้อมแนบไฟล์ แล้วงานกลับเข้าคิวอัตโนมัติ
 *  - ประเมินความพึงพอใจหลังส่งมอบ
 *  - แก้ไขรายละเอียดหรือยกเลิกคำขอเอง ก่อนเจ้าหน้าที่เริ่มออกแบบ
 *  - ขอรายการคำขอทั้งหมดของตนทางอีเมล และคัดลอกรายละเอียดงานเดิมไปยื่นคำขอใหม่
 * ยืนยันตัวตนด้วย token จากลิงก์ในอีเมล หรืออีเมลที่ใช้ยื่นคำขอ เหมือนหน้าติดตาม
 */

/** ตรวจสิทธิ์ผู้ขอ คืนแถวคำขอ */
function requireRequester_(jobId, email, token) {
  var id = str_(jobId).toUpperCase();
  var req = getRequest_(id);
  if (!req) throw appError_('ไม่พบเลขที่คำขอ ' + id);
  var ok = (token && verifyTrackToken_(id, token)) ||
    (email && str_(email).toLowerCase() === str_(req.requesterEmail).toLowerCase());
  if (!ok) throw appError_('ไม่มีสิทธิ์ดำเนินการกับคำขอนี้ กรุณาเปิดจากลิงก์ในอีเมล หรือกรอกอีเมลที่ใช้ยื่นคำขอ');
  return req;
}

/* ------------------------------------------- ตอบ "รอข้อมูลเพิ่มเติม" */

/**
 * คำถามล่าสุดที่เจ้าหน้าที่ขอข้อมูลเพิ่ม (จากประวัติ เรียงเก่าไปใหม่)
 * fromStatus คือสถานะก่อนขอข้อมูล ใช้คืนงานกลับไปที่เดิมเมื่อผู้ขอตอบแล้ว
 */
function infoQuestion_(timeline) {
  var found = null;
  for (var i = 0; i < timeline.length; i++) {
    var t = timeline[i];
    if (str_(t.action) === 'STATUS' && str_(t.toStatus) === STATUS.INFO_NEEDED.key) {
      found = { question: str_(t.detail), at: str_(t.at), fromStatus: str_(t.fromStatus), index: i };
    }
  }
  return found;
}

/**
 * ชื่อไฟล์ที่ผู้ขอแนบหลังเจ้าหน้าที่ขอข้อมูลครั้งล่าสุด
 * นับจากลำดับในประวัติ (ทุกครั้งที่แนบจะบันทึก INFO_FILE ต่อท้าย) แทนการเทียบเวลา
 * เพราะไฟล์ที่แนบในวินาทีเดียวกับคำถามจะแยกไม่ออกว่ามาก่อนหรือหลัง
 */
function infoFilesSince_(timeline, question) {
  var from = question ? question.index : -1;
  var names = [];
  for (var i = from + 1; i < timeline.length; i++) {
    if (str_(timeline[i].action) === 'INFO_FILE') names.push(str_(timeline[i].detail).replace(/^[^:]*:\s*/, ''));
  }
  return names;
}

/**
 * ผู้ขอแนบไฟล์ประกอบคำตอบ (ทำได้เฉพาะตอนสถานะรอข้อมูลเพิ่มเติม)
 * จำกัดจำนวนต่อการตอบหนึ่งครั้งตามค่า maxFiles
 */
function uploadInfoFile_(jobId, email, token, payload) {
  var req = requireRequester_(jobId, email, token);
  if (str_(req.status) !== STATUS.INFO_NEEDED.key) {
    throw appError_('แนบไฟล์เพิ่มได้เฉพาะตอนที่เจ้าหน้าที่ขอข้อมูลเพิ่มเติม ' +
      'หากต้องการส่งไฟล์ในขั้นตอนอื่น กรุณาติดต่อฝ่ายสื่อสารองค์กร');
  }
  var timeline = getTimeline_(req.jobId);
  var max = getSettingInt_('maxFiles', 8);
  if (infoFilesSince_(timeline, infoQuestion_(timeline)).length >= max) {
    throw appError_('แนบไฟล์ได้สูงสุด ' + max + ' ไฟล์ต่อการตอบหนึ่งครั้ง');
  }
  var saved = uploadAttachment_(req.jobId, payload, 'source', req.requesterEmail, { skipLimit: true });
  logTimeline_(req.jobId, req.requesterName, 'INFO_FILE', '', '', 'แนบไฟล์ประกอบข้อมูลเพิ่มเติม: ' + saved.fileName);
  return saved;
}

/**
 * ผู้ขอส่งข้อมูลเพิ่มเติม งานกลับไปสถานะก่อนขอข้อมูล (ถ้าไม่ทราบให้กลับไป "รับคำขอ")
 * แจ้งเจ้าหน้าที่ทางอีเมล และนับกำหนดส่งร่างแรกใหม่จากวันที่ข้อมูลครบ
 */
function submitInfoReply_(jobId, email, token, answer) {
  var id = str_(jobId).toUpperCase();
  var result = withLock_(function () {
    var req = requireRequester_(id, email, token);
    if (str_(req.status) !== STATUS.INFO_NEEDED.key) {
      throw appError_('คำขอนี้ไม่ได้อยู่ในสถานะรอข้อมูลเพิ่มเติมแล้ว ' +
        'อาจมีเจ้าหน้าที่ดำเนินการต่อไปแล้ว กรุณารีเฟรชหน้านี้');
    }
    var timeline = getTimeline_(id);
    var q = infoQuestion_(timeline) || { question: '', at: '', fromStatus: '', index: -1 };
    var files = infoFilesSince_(timeline, q);
    var text = truncate_(answer, 3000);
    if (text.length < 2 && files.length === 0) {
      throw appError_('กรุณาพิมพ์ข้อมูลที่ต้องการส่ง หรือแนบไฟล์อย่างน้อย 1 ไฟล์');
    }

    var back = str_(q.fromStatus).toUpperCase();
    var allowed = [STATUS.NEW.key, STATUS.DESIGNING.key, STATUS.REVIEW.key, STATUS.REVISING.key];
    if (allowed.indexOf(back) < 0) back = STATUS.NEW.key;

    insert_(SHEET.REPLIES, {
      id: newId_('Q'),
      jobId: id,
      createdAt: nowIso_(),
      byName: str_(req.requesterName),
      byEmail: str_(req.requesterEmail),
      question: truncate_(q.question, 2000),
      answer: text,
      fileCount: files.length,
      returnedTo: back
    });
    update_(SHEET.REQUESTS, req._row, {
      status: back,
      attachmentCount: filterBy_(SHEET.ATTACHMENTS, 'jobId', id).length,
      updatedAt: nowIso_(),
      updatedBy: str_(req.requesterEmail)
    });
    logTimeline_(id, req.requesterName, 'INFO_REPLY', STATUS.INFO_NEEDED.key, back,
      'ผู้ขอส่งข้อมูลเพิ่มเติม' + (files.length ? ' พร้อมไฟล์ ' + files.length + ' ไฟล์' : '') +
      (text ? ': ' + truncate_(text, 300) : ''));
    return { jobId: id, status: back, statusLabel: statusInfo_(back).label, fileCount: files.length,
      answer: text, question: q.question, fileNames: files };
  });

  try {
    sendInfoReplyToStaffEmail_(getRequest_(id), result);
  } catch (err) {
    logTimeline_(id, 'system', 'EMAIL_ERROR', '', '', 'แจ้งเจ้าหน้าที่เรื่องข้อมูลเพิ่มเติมไม่สำเร็จ: ' + err.message);
  }
  return { jobId: result.jobId, status: result.status, statusLabel: result.statusLabel, fileCount: result.fileCount };
}

/** ข้อมูลที่ผู้ขอตอบกลับ สำหรับหน้าเจ้าหน้าที่ */
function replyView_(r) {
  return {
    createdAt: str_(r.createdAt),
    byName: str_(r.byName),
    question: str_(r.question),
    answer: str_(r.answer),
    fileCount: int_(r.fileCount),
    returnedTo: str_(r.returnedTo),
    returnedToLabel: str_(r.returnedTo) ? statusInfo_(r.returnedTo).label : ''
  };
}

/* ------------------------------------------- ประเมินความพึงพอใจ */

var RATING_LABELS = ['', 'ควรปรับปรุง', 'พอใช้', 'ดี', 'ดีมาก', 'ดีเยี่ยม'];

/** หัวข้อแบบประเมินรายด้านสำหรับหน้าเว็บ (ไม่มีข้อมูลลับ) */
function feedbackItemDefs_() {
  return FEEDBACK_ITEMS.map(function (it) { return { key: it.key, label: it.label, hint: it.hint }; })
    .concat([{ key: 'overall', label: FEEDBACK_OVERALL_LABEL, hint: 'ความพึงพอใจต่อการให้บริการครั้งนี้ในภาพรวม' }]);
}

/** คะแนนรายด้านของงานหนึ่งใบ (ผลประเมินเดิมก่อนมีแบบรายด้านจะได้รายการว่าง) */
function feedbackItemsView_(row) {
  if (!row) return [];
  return FEEDBACK_ITEMS.map(function (it) {
    return { key: it.key, label: it.label, score: int_(row[it.key]) };
  }).filter(function (it) { return it.score >= 1 && it.score <= 5; });
}

function feedbackView_(f, itemsRow) {
  if (!f) return null;
  var rating = int_(f.rating);
  return {
    rating: rating,
    ratingLabel: RATING_LABELS[rating] || '',
    items: feedbackItemsView_(itemsRow),
    comment: str_(f.comment),
    createdAt: str_(f.createdAt),
    updatedAt: str_(f.updatedAt)
  };
}

/** ตรวจคะแนนรายด้าน: ต้องครบทุกข้อและอยู่ระหว่าง 1-5 */
function parseFeedbackItems_(items) {
  var src = (items && typeof items === 'object') ? items : {};
  var out = {};
  var missing = [];
  for (var i = 0; i < FEEDBACK_ITEMS.length; i++) {
    var key = FEEDBACK_ITEMS[i].key;
    var score = int_(src[key], 0);
    if (score < 1 || score > 5) missing.push(FEEDBACK_ITEMS[i].label);
    else out[key] = score;
  }
  if (missing.length) {
    throw appError_('กรุณาให้คะแนน 1 ถึง 5 ดาวให้ครบทุกข้อ ข้อที่ยังไม่ได้ให้คะแนน: ' + missing.join(', '));
  }
  return out;
}

/** คะแนนต่ำสุดของผลประเมินหนึ่งใบ (คะแนนโดยรวมและรายด้าน) ใช้ตัดสินว่าต้องแจ้งเจ้าหน้าที่หรือไม่ */
function lowestScore_(overall, itemsRow) {
  var low = int_(overall);
  if (itemsRow) {
    for (var i = 0; i < FEEDBACK_ITEMS.length; i++) {
      var v = int_(itemsRow[FEEDBACK_ITEMS[i].key]);
      if (v >= 1 && v <= 5 && (low < 1 || v < low)) low = v;
    }
  }
  return low;
}

/**
 * ผู้ขอประเมินความพึงพอใจหลังส่งมอบ: คะแนนรายด้าน 4 ข้อ และคะแนนโดยรวม (1-5 ดาวทุกข้อ)
 * แก้คะแนนภายหลังได้ เก็บงานละหนึ่งแถวทั้งในชีต Feedback (โดยรวม + ความเห็น) และ FeedbackItems (รายด้าน)
 * ถ้ามีข้อใดได้ 1-2 ดาว แจ้งเจ้าหน้าที่ทันที เพื่อให้ติดต่อกลับได้เร็ว
 */
function submitFeedback_(jobId, email, token, rating, comment, items) {
  var id = str_(jobId).toUpperCase();
  var score = int_(rating, 0);
  if (score < 1 || score > 5) throw appError_('กรุณาเลือกคะแนน' + FEEDBACK_OVERALL_LABEL + ' 1 ถึง 5 ดาว');
  var scores = parseFeedbackItems_(items);
  var text = truncate_(comment, 1000);

  var result = withLock_(function () {
    var req = requireRequester_(id, email, token);
    if (str_(req.status) !== STATUS.DELIVERED.key) {
      throw appError_('ประเมินความพึงพอใจได้หลังจากส่งมอบชิ้นงานแล้วเท่านั้น');
    }
    var now = nowIso_();
    var existing = findBy_(SHEET.FEEDBACK, 'jobId', id);
    var existingItems = findBy_(SHEET.FEEDBACK_ITEMS, 'jobId', id);
    var previous = existing ? lowestScore_(existing.rating, existingItems) : 0;
    if (existing) {
      update_(SHEET.FEEDBACK, existing._row, { rating: score, comment: text, updatedAt: now });
    } else {
      insert_(SHEET.FEEDBACK, {
        id: newId_('S'), jobId: id, createdAt: now, updatedAt: now,
        rating: score, comment: text, byEmail: str_(req.requesterEmail)
      });
    }
    var itemPatch = { updatedAt: now };
    for (var k in scores) if (Object.prototype.hasOwnProperty.call(scores, k)) itemPatch[k] = scores[k];
    if (existingItems) {
      update_(SHEET.FEEDBACK_ITEMS, existingItems._row, itemPatch);
    } else {
      itemPatch.id = newId_('F');
      itemPatch.jobId = id;
      itemPatch.createdAt = now;
      insert_(SHEET.FEEDBACK_ITEMS, itemPatch);
    }
    var detail = FEEDBACK_ITEMS.map(function (it) { return it.label + ' ' + scores[it.key]; }).join(' · ');
    logTimeline_(id, req.requesterName, 'FEEDBACK', '', '',
      (existing ? 'ผู้ขอแก้ไขผลประเมินเป็น ' : 'ผู้ขอประเมินความพึงพอใจ ') + 'โดยรวม ' + score + '/5 (' + detail + ')' +
      (text ? ': ' + truncate_(text, 200) : ''));
    var lowest = lowestScore_(score, scores);
    return {
      jobId: id, rating: score, items: scores, updated: !!existing,
      alert: lowest <= 2 && (previous === 0 || previous > 2)
    };
  });

  if (result.alert) {
    try {
      sendLowRatingEmail_(getRequest_(id), score, text, result.items);
    } catch (err) {
      logTimeline_(id, 'system', 'EMAIL_ERROR', '', '', 'แจ้งเจ้าหน้าที่เรื่องผลประเมินไม่สำเร็จ: ' + err.message);
    }
  }
  return { jobId: id, rating: result.rating, items: result.items, updated: result.updated };
}

/* ------------------------------------ จำเลขที่คำขอไม่ได้ และยื่นจากงานเดิม */

var MY_REQUESTS_MAX = 20;

/** ส่งรายการคำขอไปที่อีเมลผู้ยื่น คำตอบบนหน้าเว็บเหมือนกันเสมอ คนอื่นจึงไม่รู้ว่าอีเมลใดเคยยื่น */
function mailMyRequests_(email) {
  var mail = str_(email).toLowerCase();
  if (!isValidEmail_(mail)) throw appError_('รูปแบบอีเมลไม่ถูกต้อง');
  checkMailMe_('find', mail);
  var rows = readAll_(SHEET.REQUESTS).concat(readArchive_(SHEET.REQUESTS)).filter(function (r) {
    return str_(r.requesterEmail).toLowerCase() === mail && str_(r.submittedAt);
  });
  if (rows.length > 0) {
    rows.sort(function (a, b) { return str_(a.createdAt) < str_(b.createdAt) ? 1 : -1; });
    sendMyRequestsEmail_(mail, rows.slice(0, MY_REQUESTS_MAX), rows.length);
  }
  return { sent: true };
}

/**
 * รายละเอียดงานเดิมสำหรับเติมในแบบฟอร์มใหม่ (รวมงานที่เก็บถาวรแล้ว)
 * ไม่คืนข้อมูลติดต่อ วันที่ และผู้ออกแบบ เพราะต้องระบุใหม่ทุกครั้ง
 */
function copyRequest_(jobId, email, token) {
  var id = str_(jobId).toUpperCase();
  var full = getRequestFull_(id) || archivedRequestFull_(id);
  var ok = full && ((token && verifyTrackToken_(id, token)) ||
    (email && str_(email).toLowerCase() === str_(full.request.requesterEmail).toLowerCase()));
  if (!ok) throw appError_('ไม่พบคำขอที่ตรงกับข้อมูลที่กรอก กรุณาเปิดจากลิงก์ในอีเมล หรือค้นหาด้วยอีเมลที่ใช้ยื่นคำขอ');
  var r = full.request;
  return {
    jobId: str_(r.jobId),
    projectName: str_(r.projectName),
    objective: str_(r.objective),
    targetAudience: str_(r.targetAudience),
    keyMessage: str_(r.keyMessage),
    mandatoryText: str_(r.mandatoryText),
    referenceUrl: str_(r.referenceUrl),
    notes: str_(r.notes),
    channels: splitList_(r.channels),
    deliverables: full.deliverables.map(function (d) {
      return {
        mediaType: str_(d.mediaType),
        mediaOther: str_(d.mediaType) === 'other' ? str_(d.mediaLabel) : '',
        size: str_(d.size), quantity: int_(d.quantity, 1), note: str_(d.note)
      };
    })
  };
}

/* ------------------------------ ผู้ขอแก้ไขหรือยกเลิกคำขอเองก่อนเริ่มออกแบบ */

/** ช่องที่ผู้ขอแก้เองได้ ข้อมูลติดต่อแก้เองไม่ได้ เพราะอีเมลใช้ยืนยันตัวตน และหน้าติดตามไม่แสดงเบอร์โทรกับไอดีไลน์ */
var REQUESTER_EDIT_FIELDS = ['projectName', 'eventDate', 'dueDate', 'rushReason', 'objective', 'targetAudience',
  'keyMessage', 'mandatoryText', 'referenceUrl', 'channels', 'notes', 'deliverables'];
/** จำกัดจำนวนครั้งต่อคำขอ เพราะทุกครั้งส่งอีเมลแจ้งเจ้าหน้าที่ */
var REQUESTER_EDIT_MAX = 10;

/** งานยังไม่เริ่มออกแบบ (startedAt ไม่ถูกล้างแม้เจ้าหน้าที่ย้อนสถานะกลับ) */
function notStarted_(req) {
  return !!str_(req.submittedAt) && !str_(req.startedAt);
}

/** ระหว่างรอข้อมูลเพิ่มเติมให้ตอบในกล่องคำถาม ไม่แก้ฟอร์ม งานจะได้กลับเข้าคิว */
function requesterCanEdit_(req) {
  return notStarted_(req) && str_(req.status) === STATUS.NEW.key;
}

function requesterCanCancel_(req) {
  return notStarted_(req) && [STATUS.NEW.key, STATUS.INFO_NEEDED.key].indexOf(str_(req.status)) >= 0;
}

/** ข้อมูลปัจจุบันสำหรับเปิดฟอร์มแก้ไขของผู้ขอ (ไม่มีข้อมูลติดต่อ) */
function ownRequestForm_(jobId, email, token) {
  var req = requireRequester_(jobId, email, token);
  if (!requesterCanEdit_(req)) throw appError_(lockedMessage_(req, 'แก้ไข'));
  var all = requestToPayload_(req, getRequestFull_(req.jobId).deliverables);
  var out = { jobId: str_(req.jobId) };
  REQUESTER_EDIT_FIELDS.forEach(function (k) { out[k] = all[k]; });
  return out;
}

function lockedMessage_(req, verb) {
  return 'คำขอนี้อยู่ในสถานะ "' + statusInfo_(req.status).label + '" จึง' + verb + 'เองไม่ได้แล้ว ' +
    'กรุณาติดต่อฝ่ายสื่อสารองค์กรที่ ' + getSetting_('contactEmail', DEFAULT_SETTINGS.contactEmail);
}

/** ผู้ขอแก้ไขรายละเอียดงาน แจ้งเจ้าหน้าที่ ผู้ออกแบบ และตัวผู้ขอทางอีเมล */
function editOwnRequest_(jobId, email, token, payload) {
  var id = str_(requireRequester_(jobId, email, token).jobId);
  var src = (payload && typeof payload === 'object') ? payload : {};
  var clean = {};
  REQUESTER_EDIT_FIELDS.forEach(function (k) {
    if (Object.prototype.hasOwnProperty.call(src, k)) clean[k] = src[k];
  });
  var actor = str_(getRequest_(id).requesterName);
  var res = editRequest_(id, clean, actor, {
    notify: true,
    byRequester: true,
    guard: function (req, data, current) {
      if (!requesterCanEdit_(req)) throw appError_(lockedMessage_(req, 'แก้ไข'));
      var used = getTimeline_(id).filter(function (t) { return str_(t.action) === 'REQ_EDIT'; }).length;
      if (used >= REQUESTER_EDIT_MAX) {
        throw appError_('แก้ไขคำขอนี้เองครบ ' + REQUESTER_EDIT_MAX + ' ครั้งแล้ว หากต้องแก้เพิ่ม กรุณาติดต่อฝ่ายสื่อสารองค์กร');
      }
      // ตรวจกำหนดใช้งานเฉพาะเมื่อเปลี่ยน คำขอที่ยื่นไว้นานแล้วต้องแก้ช่องอื่นได้โดยไม่ติดกติกางานด่วน
      if (data.dueDate === current.dueDate) return;
      var days = daysBetween_(new Date(), data.dueDate);
      if (days < 0) throw appError_('วันที่ต้องการใช้งานต้องไม่เป็นวันที่ผ่านมาแล้ว');
      var minLead = getSettingInt_('minLeadDays', 7);
      if (days < minLead && !data.rushReason) {
        throw appError_('กำหนดใช้งานเหลือน้อยกว่า ' + minLead + ' วัน กรุณาระบุเหตุผลความจำเป็นเร่งด่วน');
      }
    }
  });
  if (res.changes.length > 0) {
    notifyRequesterChange_(id, 'edit', res.changes.map(function (c) { return c.text; }));
  }
  return { jobId: id, changes: res.changes.map(function (c) { return c.text; }) };
}

/** ผู้ขอยกเลิกคำขอ ผู้ขอได้อีเมลยืนยันด้วย จึงรู้ทันทีถ้ามีคนอื่นยกเลิกแทน */
function cancelOwnRequest_(jobId, email, token, reason) {
  var req = requireRequester_(jobId, email, token);
  var text = truncate_(reason, 400);
  if (text.length < 3) throw appError_('กรุณาระบุเหตุผลในการยกเลิก เช่น เลื่อนโครงการ หรือยื่นซ้ำ');
  changeStatus_(req.jobId, STATUS.CANCELLED.key, str_(req.requesterName), {
    cancelReason: 'ผู้ขอยกเลิกเอง: ' + text,
    guard: function (r) {
      if (!requesterCanCancel_(r)) throw appError_(lockedMessage_(r, 'ยกเลิก'));
    }
  });
  notifyRequesterChange_(str_(req.jobId), 'cancel', [text]);
  return { jobId: str_(req.jobId) };
}

function notifyRequesterChange_(id, kind, lines) {
  try {
    sendRequesterChangeToStaffEmail_(getRequest_(id), kind, lines);
  } catch (err) {
    logTimeline_(id, 'system', 'EMAIL_ERROR', '', '', 'แจ้งเจ้าหน้าที่ไม่สำเร็จ: ' + err.message);
  }
}

/* --------------------------------------------------- เพิ่มลง Google Calendar */

/**
 * ลิงก์เปิดหน้าสร้างนัดใน Google Calendar ของผู้กด (ระบบไม่เชื่อมต่อปฏิทินของใคร)
 * ปฏิทินมักแชร์กับคนอื่น จึงไม่ใส่ข้อมูลติดต่อหรือลิงก์ที่มี token
 */
function calendarLinks_(req, sla) {
  var st = str_(req.status);
  if (!str_(req.submittedAt) || st === STATUS.DELIVERED.key || st === STATUS.CANCELLED.key) return [];
  var id = str_(req.jobId);
  var base = safeWebAppUrl_();
  var out = [];
  function add(key, label, title, date) {
    var d = startOfDay_(parseDate_(date));
    if (!d || daysBetween_(new Date(), d) < 0) return;
    var end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    var f = function (x) { return Utilities.formatDate(x, APP.TIMEZONE, 'yyyyMMdd'); };
    out.push({
      key: key, label: label, date: Utilities.formatDate(d, APP.TIMEZONE, 'yyyy-MM-dd'),
      url: 'https://calendar.google.com/calendar/render?action=TEMPLATE' +
        '&text=' + encodeURIComponent(title + ': ' + truncate_(req.projectName, 100)) +
        '&dates=' + f(d) + '/' + f(end) +
        '&details=' + encodeURIComponent('เลขที่คำขอ ' + id + (base ? '\nติดตามงาน ' + base + '?page=track&job=' + id : ''))
    });
  }
  if (sla) add('draft', 'กำหนดส่งร่างแรก', 'ส่งร่างแรก', sla.dueDate);
  add('due', 'กำหนดใช้งาน', 'ใช้งานชิ้นงาน', req.dueDate);
  return out;
}
