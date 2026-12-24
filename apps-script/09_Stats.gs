/**
 * 09_Stats.gs — สรุปสถิติสำหรับแดชบอร์ดและรายงานประจำปี
 */

/**
 * สถิติภาพรวม
 * filter: { from, to }  (ถ้าไม่ระบุจะนับทั้งหมด)
 */
function getStats_(filter) {
  var f = filter || {};
  var from = startOfDay_(f.from);
  var to = f.to ? new Date(startOfDay_(f.to).getTime() + 86400000) : null;

  // รวมงานที่ย้ายไปเก็บถาวรแล้ว ตัวเลขย้อนหลังรายปีจึงไม่หายไปหลังย้ายข้อมูล
  var all = readAll_(SHEET.REQUESTS).concat(readArchive_(SHEET.REQUESTS));
  var rows = all.filter(function (r) {
    var created = parseDate_(r.createdAt);
    if (!created) return false;
    if (from && created < from) return false;
    if (to && created >= to) return false;
    return true;
  });

  var jobIds = {};
  for (var i = 0; i < rows.length; i++) jobIds[str_(rows[i].jobId)] = true;

  // นับตามสถานะ
  var statusCount = {};
  var keys = Object.keys(STATUS);
  for (var k = 0; k < keys.length; k++) statusCount[keys[k]] = 0;

  var today = new Date();
  var totals = { all: rows.length, active: 0, delivered: 0, overdue: 0, cancelled: 0 };
  var leadTimes = [];
  var revisionCounts = [];
  var onTime = 0;
  var onTimeBase = 0;
  var firstDraftDays = [];

  for (var r = 0; r < rows.length; r++) {
    var row = rows[r];
    var st = str_(row.status).toUpperCase();
    if (statusCount[st] === undefined) statusCount[st] = 0;
    statusCount[st]++;

    if (st === STATUS.DELIVERED.key) {
      totals.delivered++;
      var lt = int_(row.leadTimeDays, -1);
      if (lt >= 0) leadTimes.push(lt);
      revisionCounts.push(int_(row.revisionCount));
      var due = parseDate_(row.dueDate);
      var deliveredAt = parseDate_(row.deliveredAt);
      if (due && deliveredAt) {
        onTimeBase++;
        if (daysBetween_(deliveredAt, due) >= 0) onTime++;
      }
      var fd = daysBetween_(row.submittedAt || row.createdAt, row.firstDraftAt);
      if (fd !== null && fd >= 0) firstDraftDays.push(fd);
    } else if (st === STATUS.CANCELLED.key) {
      totals.cancelled++;
    } else {
      totals.active++;
      var left = daysBetween_(today, row.dueDate);
      if (left !== null && left < 0) totals.overdue++;
    }
  }

  var byStatus = [];
  for (var s = 0; s < keys.length; s++) {
    var info = STATUS[keys[s]];
    byStatus.push({
      key: info.key,
      label: info.label,
      color: info.color,
      count: statusCount[info.key] || 0
    });
  }

  // นับตามประเภทสื่อ (นับตามจำนวนรายการชิ้นงาน)
  var mediaCount = {};
  var deliverables = readAll_(SHEET.DELIVERABLES).concat(readArchive_(SHEET.DELIVERABLES));
  for (var d = 0; d < deliverables.length; d++) {
    if (!jobIds[str_(deliverables[d].jobId)]) continue;
    var label = str_(deliverables[d].mediaLabel) || 'ไม่ระบุ';
    mediaCount[label] = (mediaCount[label] || 0) + 1;
  }
  var byMedia = Object.keys(mediaCount).map(function (label) {
    return { label: label, count: mediaCount[label] };
  }).sort(function (a, b) { return b.count - a.count; });

  // นับตามหน่วยงาน
  var deptCount = {};
  for (var q = 0; q < rows.length; q++) {
    var dept = canonicalDepartment_(rows[q].department) || 'ไม่ระบุ';
    deptCount[dept] = (deptCount[dept] || 0) + 1;
  }
  var byDepartment = Object.keys(deptCount).map(function (label) {
    return { label: label, count: deptCount[label] };
  }).sort(function (a, b) { return b.count - a.count; }).slice(0, 10);

  // นับรายเดือน 12 เดือนล่าสุด
  var monthMap = {};
  for (var m = 0; m < rows.length; m++) {
    var created = parseDate_(rows[m].createdAt);
    if (!created) continue;
    var key = Utilities.formatDate(created, APP.TIMEZONE, 'yyyy-MM');
    if (!monthMap[key]) monthMap[key] = { received: 0, delivered: 0 };
    monthMap[key].received++;
    if (str_(rows[m].status) === STATUS.DELIVERED.key) monthMap[key].delivered++;
  }
  var byMonth = Object.keys(monthMap).sort().slice(-12).map(function (key) {
    var parts = key.split('-');
    var monthIdx = int_(parts[1]) - 1;
    return {
      key: key,
      label: THAI_MONTHS[monthIdx].substring(0, 3) + ' ' + (int_(parts[0]) + 543 - 2500),
      received: monthMap[key].received,
      delivered: monthMap[key].delivered
    };
  });

  function average(arr) {
    if (arr.length === 0) return null;
    var sum = 0;
    for (var i = 0; i < arr.length; i++) sum += arr[i];
    return Math.round((sum / arr.length) * 10) / 10;
  }

  return {
    generatedAt: nowIso_(),
    range: {
      from: f.from ? str_(f.from) : '',
      to: f.to ? str_(f.to) : ''
    },
    totals: totals,
    byStatus: byStatus,
    byMedia: byMedia,
    byDepartment: byDepartment,
    byMonth: byMonth,
    avgLeadTimeDays: average(leadTimes),
    avgFirstDraftDays: average(firstDraftDays),
    avgRevisions: average(revisionCounts),
    onTimeRate: onTimeBase > 0 ? Math.round((onTime / onTimeBase) * 100) : null,
    satisfaction: satisfactionStats_(rows, totals.delivered),
    briefCoverage: (function () {
      var withBrief = rows.filter(function (r) { return str_(r.briefStatus) === 'DONE'; }).length;
      return rows.length > 0 ? Math.round((withBrief / rows.length) * 100) : null;
    })(),
    completeOnFirstSubmit: (function () {
      // ร้อยละของคำขอที่ข้อมูลครบตั้งแต่ครั้งแรก (ไม่ถูกตีกลับขอข้อมูลเพิ่ม)
      if (rows.length === 0) return null;
      var timeline = readAll_(SHEET.TIMELINE).concat(readArchive_(SHEET.TIMELINE));
      var bounced = {};
      for (var i = 0; i < timeline.length; i++) {
        if (str_(timeline[i].toStatus) === STATUS.INFO_NEEDED.key) {
          bounced[str_(timeline[i].jobId)] = true;
        }
      }
      var clean = 0;
      for (var j = 0; j < rows.length; j++) {
        if (!bounced[str_(rows[j].jobId)]) clean++;
      }
      return Math.round((clean / rows.length) * 100);
    })()
  };
}

/**
 * สรุปผลประเมินความพึงพอใจของงานในช่วงเวลาที่เลือก
 * responseRate = ร้อยละของงานที่ส่งมอบแล้วที่ผู้ขอตอบแบบประเมิน
 */
function satisfactionStats_(rows, deliveredCount) {
  var byJob = {};
  for (var i = 0; i < rows.length; i++) byJob[str_(rows[i].jobId)] = rows[i];
  var all = readAll_(SHEET.FEEDBACK).concat(readArchive_(SHEET.FEEDBACK)).filter(function (f) {
    return !!byJob[str_(f.jobId)];
  });
  var dist = [0, 0, 0, 0, 0];
  var sum = 0;
  for (var j = 0; j < all.length; j++) {
    var score = int_(all[j].rating);
    if (score < 1 || score > 5) continue;
    dist[score - 1]++;
    sum += score;
  }
  var count = dist[0] + dist[1] + dist[2] + dist[3] + dist[4];
  var sq = 0;
  for (var d = 0; d < 5; d++) sq += dist[d] * Math.pow((d + 1) - (count > 0 ? sum / count : 0), 2);

  // คะแนนรายด้าน (เฉพาะงานที่ประเมินหลังเปิดใช้แบบประเมินรายด้าน)
  var itemRows = readAll_(SHEET.FEEDBACK_ITEMS).concat(readArchive_(SHEET.FEEDBACK_ITEMS)).filter(function (f) {
    return !!byJob[str_(f.jobId)];
  });
  var items = FEEDBACK_ITEMS.map(function (it) {
    var vals = [];
    for (var k = 0; k < itemRows.length; k++) {
      var v = int_(itemRows[k][it.key]);
      if (v >= 1 && v <= 5) vals.push(v);
    }
    return { key: it.key, label: it.label, count: vals.length, avg: meanOf_(vals), sd: sdOf_(vals) };
  });

  var recent = sortByTime_(all.filter(function (f) { return !!str_(f.comment); }), 'updatedAt')
    .reverse().slice(0, 6).map(function (f) {
      var r = byJob[str_(f.jobId)];
      return {
        jobId: str_(f.jobId), projectName: str_(r.projectName), rating: int_(f.rating),
        comment: str_(f.comment), at: str_(f.updatedAt) || str_(f.createdAt)
      };
    });
  return {
    count: count,
    avg: count > 0 ? Math.round((sum / count) * 10) / 10 : null,
    avg2: count > 0 ? Math.round((sum / count) * 100) / 100 : null,
    sd: count > 1 ? Math.round(Math.sqrt(sq / (count - 1)) * 100) / 100 : null,
    overallLabel: FEEDBACK_OVERALL_LABEL,
    items: items,
    responseRate: deliveredCount > 0 ? Math.round((count / deliveredCount) * 100) : null,
    dist: dist,
    recent: recent
  };
}

/** ค่าเฉลี่ยทศนิยม 2 ตำแหน่ง (ไม่มีข้อมูลคืน null) */
function meanOf_(vals) {
  if (!vals.length) return null;
  var s = 0;
  for (var i = 0; i < vals.length; i++) s += vals[i];
  return Math.round((s / vals.length) * 100) / 100;
}

/** ส่วนเบี่ยงเบนมาตรฐานของกลุ่มตัวอย่าง (n - 1) ทศนิยม 2 ตำแหน่ง */
function sdOf_(vals) {
  if (vals.length < 2) return null;
  var m = 0;
  for (var i = 0; i < vals.length; i++) m += vals[i];
  m = m / vals.length;
  var sq = 0;
  for (var j = 0; j < vals.length; j++) sq += Math.pow(vals[j] - m, 2);
  return Math.round(Math.sqrt(sq / (vals.length - 1)) * 100) / 100;
}

/** ข้อมูลสำหรับส่งออกเป็น CSV (รายงานประจำปี) */
function exportRows_(filter) {
  var rows = listRequests_(filter || {}, { includeArchive: true });
  var media = {};
  var items = readAll_(SHEET.DELIVERABLES).concat(readArchive_(SHEET.DELIVERABLES));
  for (var i = 0; i < items.length; i++) {
    var id = str_(items[i].jobId);
    var label = str_(items[i].mediaLabel) + (int_(items[i].quantity) > 1 ? ' x' + int_(items[i].quantity) : '');
    media[id] = media[id] ? media[id] + ', ' + label : label;
  }
  var header = ['เลขที่คำขอ', 'วันที่ยื่น', 'สถานะ', 'ความเร่งด่วน', 'ผู้ขอรับบริการ', 'อีเมล',
    'โทรศัพท์', 'หน่วยงาน', 'ชื่อโครงการ', 'ชิ้นงาน', 'กำหนดใช้งาน', 'วันที่ส่งมอบ',
    'ระยะเวลาดำเนินการ (วัน)', 'ผู้รับผิดชอบ', 'รอบแก้ไข', 'คะแนน' + FEEDBACK_OVERALL_LABEL]
    .concat(FEEDBACK_ITEMS.map(function (it) { return 'คะแนน' + it.label; }))
    .concat(['ความเห็นผู้ขอ']);
  var feedback = {};
  var fb = readAll_(SHEET.FEEDBACK).concat(readArchive_(SHEET.FEEDBACK));
  for (var f = 0; f < fb.length; f++) feedback[str_(fb[f].jobId)] = fb[f];
  var itemsByJob = {};
  var fi = readAll_(SHEET.FEEDBACK_ITEMS).concat(readArchive_(SHEET.FEEDBACK_ITEMS));
  for (var g = 0; g < fi.length; g++) itemsByJob[str_(fi[g].jobId)] = fi[g];
  var body = rows.map(function (r) {
    var rating = feedback[str_(r.jobId)];
    return [r.jobId, r.createdAt, r.statusLabel, r.priorityLabel, r.requesterName, r.requesterEmail,
      r.requesterPhone, r.department, r.projectName, media[str_(r.jobId)] || '', r.dueDate,
      r.deliveredAt, r.leadTimeDays, r.assignedTo, r.revisionCount + '/' + r.revisionLimit,
      rating ? int_(rating.rating) : ''].concat(FEEDBACK_ITEMS.map(function (it) {
        var row = itemsByJob[str_(r.jobId)];
        var v = row ? int_(row[it.key]) : 0;
        return v >= 1 && v <= 5 ? v : '';
      })).concat([rating ? str_(rating.comment) : '']);
  });
  return { header: header, rows: body };
}
