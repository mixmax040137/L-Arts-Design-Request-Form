/**
 * ระบบขอรับบริการออกแบบสื่อประชาสัมพันธ์ (Design Request System)
 * ฝ่ายสื่อสารองค์กร คณะศิลปศาสตร์ มหาวิทยาลัยธรรมศาสตร์
 *
 * 00_Config.gs — ค่าคงที่ทั้งหมดของระบบ
 * ไฟล์นี้ต้องไม่มีการเรียกใช้ฟังก์ชันจากไฟล์อื่นในระดับ top-level
 */

var APP = {
  NAME: 'ระบบขอรับบริการออกแบบสื่อประชาสัมพันธ์',
  SHORT_NAME: 'L-Arts Design Request',
  ORG: 'ฝ่ายสื่อสารองค์กร คณะศิลปศาสตร์ มหาวิทยาลัยธรรมศาสตร์',
  ORG_SHORT: 'คณะศิลปศาสตร์ มธ.',
  VERSION: '1.5.0',
  // รุ่นของส่วนที่ Cloudflare กับ Apps Script ใช้ร่วมกัน (15_Bridge.gs และ COLUMNS)
  // เพิ่มเลขเฉพาะเมื่อแก้ส่วนนี้ แล้วต้องวาง Code.gs ใหม่ แก้แค่หน้าจอหรือตรรกะบน Cloudflare ไม่ต้องเพิ่ม
  // (1 = รุ่นก่อน 1.5.0 ที่ยังไม่บอกเลขนี้)
  BRIDGE: 2,
  TIMEZONE: 'Asia/Bangkok',
  ROOT_FOLDER_NAME: 'Design Request System'
};

/** คีย์ที่เก็บใน Script Properties */
var PROP = {
  SPREADSHEET_ID: 'SPREADSHEET_ID',
  ROOT_FOLDER_ID: 'ROOT_FOLDER_ID',
  JOBS_FOLDER_ID: 'JOBS_FOLDER_ID',
  ASSET_FOLDER_ID: 'ASSET_FOLDER_ID',
  SECRET: 'APP_SECRET',
  ANTHROPIC_API_KEY: 'ANTHROPIC_API_KEY',
  SETUP_AT: 'SETUP_AT',
  SETUP_KEY: 'SETUP_KEY',
  OWNER_EMAIL: 'OWNER_EMAIL',
  WEBAPP_URL: 'WEBAPP_URL',
  RESOURCE_FOLDER_ID: 'RESOURCE_FOLDER_ID',
  ARCHIVE_SPREADSHEET_ID: 'ARCHIVE_SPREADSHEET_ID',
  DAILY_SENT_ON: 'DAILY_SENT_ON'
};

/** ชื่อชีตทั้งหมด */
var SHEET = {
  REQUESTS: 'Requests',
  DELIVERABLES: 'Deliverables',
  ATTACHMENTS: 'Attachments',
  REVISIONS: 'Revisions',
  TIMELINE: 'Timeline',
  USERS: 'Users',
  SETTINGS: 'Settings',
  COUNTERS: 'Counters',
  REPLIES: 'Replies',       // ผู้ขอตอบ "รอข้อมูลเพิ่มเติม" ผ่านระบบ
  FEEDBACK: 'Feedback',     // แบบประเมินความพึงพอใจหลังส่งมอบ (คะแนนโดยรวมและความเห็น)
  FEEDBACK_ITEMS: 'FeedbackItems', // คะแนนรายด้าน 4 ข้อ (ชีตใหม่ เพราะห้ามเพิ่มคอลัมน์ในชีตเดิม)
  RESOURCES: 'Resources',   // คลังไฟล์ CI ให้ดาวน์โหลดเอง
  DESIGNERS: 'Designers'    // รายชื่อผู้ออกแบบที่ผู้ขอเลือกได้
};

/**
 * สีประจำตัวผู้ออกแบบ (เรียงตามลำดับที่เพิ่ม) ใช้ในปฏิทินและกราฟภาระงาน
 * 4 สีแรกแยกกันชัดสำหรับทีม 4 คน สีเทาสงวนไว้สำหรับงานที่ยังไม่ระบุผู้ออกแบบ
 */
var DESIGNER_COLORS = ['#2563eb', '#db2777', '#059669', '#9333ea', '#ea580c', '#0891b2', '#ca8a04', '#be123c'];
var UNASSIGNED_COLOR = '#94a3b8';

/** ชีตที่เก็บข้อมูลของคำขอแต่ละใบ (ใช้ตอนลบคำขอ ล้างข้อมูล และย้ายข้อมูลเก่าไปเก็บถาวร) */
var JOB_SHEETS = ['Deliverables', 'Attachments', 'Revisions', 'Timeline', 'Replies', 'Feedback', 'FeedbackItems'];

/**
 * แบบประเมินความพึงพอใจรายด้าน (1-5 ดาว) ผู้ขอต้องให้คะแนนครบทุกข้อพร้อมคะแนนโดยรวม
 * แต่ละข้อตอบปัญหาของกระบวนการเดิม: ข้อมูลไม่ครบ ติดตามงานไม่ได้ ระบุวันใช้งานไม่ได้ และคุณภาพชิ้นงาน
 * key เป็นชื่อคอลัมน์ในชีต FeedbackItems ห้ามเปลี่ยน key ของข้อที่มีข้อมูลแล้ว (แก้ label ได้)
 */
var FEEDBACK_ITEMS = [
  { key: 'ease',     label: 'ความสะดวกในการยื่นคำขอ',        hint: 'แบบฟอร์มเข้าใจง่าย กรอกครบได้ในครั้งเดียว' },
  { key: 'tracking', label: 'ความสะดวกในการติดตามสถานะงาน', hint: 'ทราบความคืบหน้าได้เองโดยไม่ต้องสอบถาม' },
  { key: 'speed',    label: 'ความรวดเร็วในการให้บริการ',     hint: 'ได้ร่างและได้ชิ้นงานทันวันที่ต้องการใช้' },
  { key: 'quality',  label: 'คุณภาพของชิ้นงาน',             hint: 'สวยงาม และตรงตามที่ต้องการ' }
];
var FEEDBACK_OVERALL_LABEL = 'ความพึงพอใจโดยรวม';

/** หมวดของไฟล์ในคลังไฟล์ CI */
var RESOURCE_CATEGORIES = [
  'ตราสัญลักษณ์และโลโก้',
  'เทมเพลตสื่อประชาสัมพันธ์',
  'เทมเพลตสไลด์และเอกสาร',
  'ฟอนต์และชุดสี',
  'คู่มืออัตลักษณ์องค์กร (CI)',
  'ภาพถ่ายคณะ',
  'อื่น ๆ'
];

/**
 * สถานะงาน 5 ระดับหลัก + สถานะยกเว้น 2 สถานะ
 * step > 0 = อยู่ใน stepper ปกติ, step = 0 = สถานะยกเว้น (แสดงแยก)
 */
var STATUS = {
  NEW:        { key: 'NEW',        label: 'รับคำขอ',              en: 'Received',        step: 1, color: '#0f766e', icon: 'bi-inbox-fill' },
  DESIGNING:  { key: 'DESIGNING',  label: 'อยู่ระหว่างออกแบบ',      en: 'Designing',       step: 2, color: '#c24a00', icon: 'bi-pencil-square' },
  REVIEW:     { key: 'REVIEW',     label: 'รอตรวจร่าง',            en: 'Awaiting Review', step: 3, color: '#b45309', icon: 'bi-eye-fill' },
  REVISING:   { key: 'REVISING',   label: 'อยู่ระหว่างแก้ไข',       en: 'Revising',        step: 4, color: '#7c3aed', icon: 'bi-arrow-repeat' },
  DELIVERED:  { key: 'DELIVERED',  label: 'ส่งมอบแล้ว',            en: 'Delivered',       step: 5, color: '#047857', icon: 'bi-check-circle-fill' },
  INFO_NEEDED:{ key: 'INFO_NEEDED',label: 'รอข้อมูลเพิ่มเติม',      en: 'Info Needed',     step: 0, color: '#dc2626', icon: 'bi-exclamation-triangle-fill' },
  CANCELLED:  { key: 'CANCELLED',  label: 'ยกเลิกคำขอ',            en: 'Cancelled',       step: 0, color: '#56657a', icon: 'bi-x-circle-fill' }
};

/** ลำดับสถานะใน stepper */
var STATUS_FLOW = ['NEW', 'DESIGNING', 'REVIEW', 'REVISING', 'DELIVERED'];

/**
 * ขั้นถัดไปตามขั้นตอนปกติ (from -> [to]) ใช้แสดงเป็นปุ่มแนะนำในหน้าจัดการงาน
 * เจ้าหน้าที่เปลี่ยนไปสถานะอื่นนอกรายการนี้ได้เสมอ (ข้ามขั้น ย้อนขั้น หรือเปิดงานที่ปิดแล้วอีกครั้ง)
 * เพราะบางครั้งคุยกับผู้ขอโดยตรงและแก้ไขเสร็จทันทีโดยไม่ผ่านระบบ
 */
var STATUS_TRANSITIONS = {
  NEW:         ['DESIGNING', 'INFO_NEEDED', 'CANCELLED'],
  INFO_NEEDED: ['NEW', 'DESIGNING', 'CANCELLED'],
  DESIGNING:   ['REVIEW', 'INFO_NEEDED', 'CANCELLED'],
  REVIEW:      ['REVISING', 'DELIVERED', 'DESIGNING', 'CANCELLED'],
  REVISING:    ['REVIEW', 'DELIVERED', 'CANCELLED'],
  DELIVERED:   [],
  CANCELLED:   []
};

/**
 * ประเภทสื่อ + ขนาดมาตรฐานที่เลือกได้
 * fields = หัวข้อที่ชิ้นงานประเภทนี้มักต้องมี แบบฟอร์มใช้เป็นปุ่มเติมในช่อง "ข้อความบังคับ" (ไม่บังคับกรอก)
 * tip = คำแนะนำสั้น ๆ ที่แสดงเมื่อเลือกสื่อประเภทนั้น
 * หัวข้อที่ความหมายเดียวกันต้องสะกดเหมือนกันทุกประเภท ผู้ขอหลายชิ้นงานจะได้ไม่เห็นหัวข้อซ้ำ
 */
var MEDIA_TYPES = [
  { key: 'poster',      label: 'โปสเตอร์ประชาสัมพันธ์',      sizes: ['A4 (21 x 29.7 ซม.)', 'A3 (29.7 x 42 ซม.)', 'A2 (42 x 59.4 ซม.)', 'A1 (59.4 x 84.1 ซม.)'],
    fields: ['วันที่จัดงาน', 'เวลา', 'สถานที่', 'วิทยากร', 'ผู้จัด', 'ช่องทางลงทะเบียนหรือติดต่อ'], tip: 'แนบภาพวิทยากรและตราสัญลักษณ์ของผู้ร่วมจัดเป็นไฟล์ความละเอียดสูง' },
  { key: 'social',      label: 'สื่อโซเชียลมีเดีย',           sizes: ['จัตุรัส 1080 x 1080 px', 'แนวตั้ง 1080 x 1350 px', 'สตอรี่ 1080 x 1920 px', 'แนวนอน 1200 x 628 px'],
    fields: ['วันที่จัดงาน', 'เวลา', 'สถานที่', 'ช่องทางลงทะเบียนหรือติดต่อ'], tip: 'ใช้ข้อความสั้น รายละเอียดยาวใส่ในคำบรรยายโพสต์แทนได้' },
  { key: 'banner_web',  label: 'แบนเนอร์เว็บไซต์',            sizes: ['1920 x 600 px', '1200 x 628 px', '1080 x 1080 px'],
    fields: ['หัวข้อบนแบนเนอร์', 'วันที่จัดงาน', 'ลิงก์ปลายทาง'], tip: 'แบนเนอร์อ่านผ่านเร็ว ควรมีข้อความไม่เกิน 2 บรรทัด' },
  { key: 'vinyl',       label: 'ป้ายไวนิล / แบ็คดรอป',        sizes: ['1 x 2 เมตร', '1.2 x 2.4 เมตร', '2 x 3 เมตร', '2.4 x 4 เมตร'],
    fields: ['ชื่องานบนป้าย', 'วันที่จัดงาน', 'สถานที่', 'ผู้จัด'], tip: 'วัดขนาดพื้นที่ติดตั้งจริงก่อนระบุขนาด' },
  { key: 'certificate', label: 'เกียรติบัตร / ประกาศนียบัตร',  sizes: ['A4 แนวนอน', 'A4 แนวตั้ง'],
    fields: ['ชื่อโครงการบนเกียรติบัตร', 'ข้อความรับรอง', 'วันที่บนเกียรติบัตร', 'ชื่อและตำแหน่งผู้ลงนาม'], tip: 'แนบรายชื่อผู้รับเป็นไฟล์ Excel และตรวจตัวสะกดให้ครบก่อนส่ง' },
  { key: 'infographic', label: 'อินโฟกราฟิก',                sizes: ['1080 x 1350 px', '1080 x 1920 px', 'A4 แนวตั้ง'],
    fields: ['หัวข้อ', 'ประเด็นสำคัญ', 'ตัวเลขหรือสถิติ', 'แหล่งที่มาของข้อมูล'], tip: 'เรียงประเด็นตามลำดับที่ต้องการให้อ่าน' },
  { key: 'cover',       label: 'ปกเอกสาร / ปกรายงาน',        sizes: ['A4 แนวตั้ง', 'A5 แนวตั้ง'],
    fields: ['ชื่อเอกสาร', 'ชื่อผู้จัดทำหรือหน่วยงาน', 'ปี พ.ศ.'], tip: 'ระบุจำนวนหน้าโดยประมาณในหมายเหตุ ถ้าต้องการสันปก' },
  { key: 'ecard',       label: 'อีการ์ด / การ์ดเชิญ',         sizes: ['1080 x 1080 px', '1200 x 628 px', 'A5 แนวนอน'],
    fields: ['ผู้เชิญ', 'ผู้รับเชิญ', 'วันที่จัดงาน', 'เวลา', 'สถานที่', 'การแต่งกาย', 'ตอบรับภายในวันที่'], tip: 'ระบุคำขึ้นต้นและคำลงท้ายตามที่ต้องการให้ปรากฏ' },
  { key: 'standee',     label: 'ป้ายสแตนดี้ / X-Stand',       sizes: ['60 x 160 ซม.', '80 x 180 ซม.'],
    fields: ['ชื่องานบนป้าย', 'วันที่จัดงาน', 'สถานที่'], tip: 'เว้นข้อความสำคัญไว้ครึ่งบนของป้าย จะเห็นได้จากระยะไกล' },
  { key: 'slide',       label: 'เทมเพลตสไลด์นำเสนอ',          sizes: ['16:9 (1920 x 1080 px)', '4:3 (1024 x 768 px)'],
    fields: ['หัวข้อการนำเสนอ', 'ชื่อและตำแหน่งผู้นำเสนอ', 'วันที่จัดงาน'], tip: 'ระบุจำนวนรูปแบบหน้าสไลด์ที่ต้องการในหมายเหตุ' },
  { key: 'other',       label: 'อื่น ๆ (ระบุเอง)',            sizes: [],
    fields: ['วันที่จัดงาน', 'เวลา', 'สถานที่'], tip: '' }
];

/** ช่องทางเผยแพร่ */
var CHANNELS = [
  'Facebook คณะศิลปศาสตร์',
  'Instagram',
  'เว็บไซต์คณะ',
  'จอ LED / จอในอาคาร',
  'ป้ายพิมพ์จริง (โรงพิมพ์)',
  'อีเมล / จดหมายเวียน',
  'LINE Official',
  'อื่น ๆ'
];

/** หน่วยงาน / สาขาวิชา ภายในคณะ */
/**
 * หน่วยงานและสาขาวิชาของคณะศิลปศาสตร์ แบ่งกลุ่มตาม https://arts.tu.ac.th/th
 * (หลักสูตรปริญญาตรี บัณฑิตศึกษา ศูนย์ และสำนักงานคณะ) แบบฟอร์มแสดงเป็นกลุ่มใน dropdown
 * หน่วยงานในสำนักงานคณะตามหน้าบุคลากร https://arts.tu.ac.th/th/staff
 * คำขอเดิมเก็บชื่อหน่วยงานเป็นข้อความ แก้รายชื่อนี้แล้วข้อมูลเดิมไม่เปลี่ยน
 */
var DEPARTMENT_GROUPS = [
  // 21 สาขา ชื่อและลำดับตรงกับ https://arts.tu.ac.th/th/teacherlarts (ตรวจล่าสุด 24 ธ.ค. 2569)
  { group: 'สาขาวิชา', items: [
    'สาขาวิชาบรรณารักษศาสตร์และสารสนเทศศาสตร์',
    'สาขาวิชาประวัติศาสตร์',
    'สาขาวิชาปรัชญา',
    'สาขาวิชาภาษาศาสตร์',
    'สาขาวิชาภาษาและวรรณคดีอังกฤษ',
    'สาขาวิชาภาษาสเปนและลาตินอเมริกันศึกษา',
    'สาขาวิชาภาษาฝรั่งเศส',
    'สาขาวิชาภาษาเยอรมัน',
    'สาขาวิชาภาษารัสเซีย',
    'สาขาวิชาภาษาจีน',
    'สาขาวิชาภาษาญี่ปุ่น',
    'สาขาวิชาภาษาไทย',
    'สาขาวิชาภาษาอังกฤษ',
    'สาขาวิชาจิตวิทยา',
    'สาขาวิชาภูมิศาสตร์',
    'สาขาวิชาเอเชียศึกษา',
    'สาขาวิชาการแปลและการล่ามในยุคดิจิทัล',
    'สาขาวิชารัสเซียและยูเรเซียศึกษา',
    'สาขาวิชาเอเชียตะวันออกเฉียงใต้ศึกษา',
    'สาขาวิชาการสื่อสารธุรกิจ',
    'สาขาวิชานานาชาติศึกษาและการสื่อสารระดับสากล'
  ] },
  { group: 'บัณฑิตศึกษา (ปริญญาโทและเอก)', items: [
    'สาขาวิชาญี่ปุ่นศึกษา',
    'สาขาวิชาพุทธศาสนศึกษา',
    'สาขาวิชาภาษาอังกฤษศึกษา',
    'สาขาวิชาวรรณกรรมและการศึกษาเปรียบเทียบ',
    'สาขาวิชาเอเชียตะวันออกเฉียงใต้และอาณาบริเวณศึกษาเปรียบเทียบ'
  ] },
  { group: 'ศูนย์และโครงการ', items: [
    'ศูนย์การแปลราชนครินทร์',
    'ศูนย์ทดสอบวัดระดับภาษา',
    'ศูนย์อบรมและพัฒนาทักษะ',
    'ศูนย์ฟิลิปปินส์ศึกษา',
    'โครงการบริการวิชาการ'
  ] },
  { group: 'สำนักงานคณะ', items: [
    'สำนักงานเลขานุการคณะศิลปศาสตร์',
    'สำนักงานคณบดี',
    'งานบริหารทรัพยากรมนุษย์ บริหารงานทั่วไปและธุรการ',
    'ฝ่ายสารบรรณและรับ-ส่ง',
    'กลุ่มงานทรัพยากรมนุษย์',
    'หน่วยเทคโนโลยีสารสนเทศ',
    'หน่วยสื่อสารองค์กร',
    'หน่วยเลขานุการสาขาวิชา',
    'หน่วยอาคารและสถานที่',
    'งานการคลังและพัสดุ',
    'กลุ่มงานพัสดุ',
    'งานงบประมาณ แผน และพัฒนาคุณภาพการศึกษา',
    'กลุ่มงานมาตรฐานการศึกษา',
    'งานบริหารการศึกษาและวิจัย',
    'กลุ่มงานบัณฑิตศึกษา',
    'กลุ่มงานส่งเสริมผลงานวิชาการและวิจัย',
    'กลุ่มงานเครือข่ายสัมพันธ์',
    'โครงการบริการการศึกษา',
    'โครงการบริการสังคม',
    'หน่วยบริการยานพาหนะ',
    'พนักงานสถานที่ ศูนย์รังสิต',
    'พนักงานสถานที่ ท่าพระจันทร์'
  ] }
];

/** รายชื่อแบบเรียงต่อกัน (ตัวเลือกสุดท้าย "อื่น ๆ" ให้ผู้ขอพิมพ์ชื่อหน่วยงานเอง) */
var DEPARTMENTS = (function () {
  var all = [];
  for (var i = 0; i < DEPARTMENT_GROUPS.length; i++) all = all.concat(DEPARTMENT_GROUPS[i].items);
  all.push('อื่น ๆ');
  return all;
})();

/**
 * ชื่อเดิมของสาขาวิชาที่เปลี่ยนให้ตรงกับเว็บคณะ (ชื่อเดิม: ชื่อปัจจุบัน)
 * คำขอเก่ายังเก็บชื่อเดิมไว้ในชีต แต่รายงานและหน้าจอนับรวมเป็นสาขาเดียวกันด้วย canonicalDepartment_()
 * เปลี่ยนชื่อหน่วยงานครั้งต่อไปให้เพิ่มชื่อเดิมที่นี่เสมอ ไม่เช่นนั้นสถิติจะแยกเป็นสองแถว
 */
var DEPARTMENT_ALIASES = {
  'สาขาวิชาสเปนและลาตินอเมริกันศึกษา': 'สาขาวิชาภาษาสเปนและลาตินอเมริกันศึกษา',
  'สาขาวิชาภูมิศาสตร์และภูมิสารสนเทศ': 'สาขาวิชาภูมิศาสตร์',
  'สาขาวิชาการแปลและล่ามในยุคดิจิทัล': 'สาขาวิชาการแปลและการล่ามในยุคดิจิทัล',
  'สาขาวิชารัสเซียและยูเรเชียศึกษา': 'สาขาวิชารัสเซียและยูเรเซียศึกษา',
  'สาขาวิชานานาชาติศึกษาและการสื่อสารระดับสากล (IGC)': 'สาขาวิชานานาชาติศึกษาและการสื่อสารระดับสากล',
  'สาขาวิชาการสื่อสารเชิงธุรกิจ (BC)': 'สาขาวิชาการสื่อสารธุรกิจ'
};

/** ระดับความเร่งด่วน คำนวณจากจำนวนวันก่อนกำหนดส่ง */
var PRIORITY = {
  URGENT: { key: 'URGENT', label: 'ด่วนมาก', color: '#dc2626', maxDays: 3 },
  HIGH:   { key: 'HIGH',   label: 'ด่วน',    color: '#b45309', maxDays: 7 },
  NORMAL: { key: 'NORMAL', label: 'ปกติ',    color: '#0f766e', maxDays: 9999 }
};

/** ค่าตั้งต้นของ Settings (แก้ไขได้ในชีต Settings หรือหน้าผู้ดูแลระบบ) */
/**
 * วันหยุดราชการที่ไม่นับเป็นวันทำการ (ค่าตั้งต้น ผู้ดูแลระบบแก้ได้ที่หน้าตั้งค่า)
 * ปี 2570: วันหยุดประจำปีตามประกาศสำนักนายกรัฐมนตรี และวันชดเชยที่ตรงกับประกาศวันหยุดธนาคาร (ธปท. 37/2569)
 * ณ วันที่จัดทำยังไม่พบมติ ครม. ของปี 2570 จึงต้องตรวจอีกครั้งเมื่อมีมติ (วันพืชมงคลและวันหยุดพิเศษยังไม่ประกาศ)
 */
var DEFAULT_HOLIDAYS = [
  '31/12/2569 วันสิ้นปี', '1/1/2570 วันขึ้นปีใหม่', '22/2/2570 ชดเชยวันมาฆบูชา', '6/4/2570 วันจักรี',
  '13/4/2570 วันสงกรานต์', '14/4/2570 วันสงกรานต์', '15/4/2570 วันสงกรานต์', '4/5/2570 วันฉัตรมงคล',
  '20/5/2570 วันวิสาขบูชา', '3/6/2570 วันเฉลิมพระชนมพรรษาสมเด็จพระราชินี', '19/7/2570 วันเข้าพรรษา',
  '28/7/2570 วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว', '12/8/2570 วันแม่แห่งชาติ',
  '13/10/2570 วันนวมินทรมหาราช', '25/10/2570 ชดเชยวันปิยมหาราช', '6/12/2570 ชดเชยวันพ่อแห่งชาติ',
  '10/12/2570 วันรัฐธรรมนูญ', '31/12/2570 วันสิ้นปี'
].join('\n');

var DEFAULT_SETTINGS = {
  holidays: DEFAULT_HOLIDAYS,
  revisionLimit: '3',
  minLeadDays: '7',
  slaFirstDraftDays: '5',
  notifyEmails: 'pr@arts.tu.ac.th',
  notifyOwnerAlways: 'true',
  fromName: 'ฝ่ายสื่อสารองค์กร คณะศิลปศาสตร์ มธ.',
  replyTo: 'pr@arts.tu.ac.th',
  maxFileMB: '10',
  maxFiles: '8',
  allowedFileTypes: 'pdf,jpg,jpeg,png,ai,psd,eps,svg,doc,docx,xls,xlsx,ppt,pptx,zip,webp',
  aiEnabled: 'true',
  aiModel: 'claude-opus-5',
  publicFormOpen: 'true',
  publicWorkload: 'true',
  closedMessage: 'ขณะนี้ระบบปิดรับคำขอชั่วคราว กรุณาติดต่อฝ่ายสื่อสารองค์กรโดยตรง'
};

/** อายุ token ของเจ้าหน้าที่ (มิลลิวินาที) = 12 ชั่วโมง */
var SESSION_TTL_MS = 12 * 60 * 60 * 1000;

/** อายุลิงก์ตั้งรหัสผ่านใหม่ (มิลลิวินาที) = 30 นาที */
var RESET_TTL_MS = 30 * 60 * 1000;

/** จำนวนครั้งต่อชั่วโมงที่อีเมลหนึ่งขอรายการคำขอหรือลิงก์ตั้งรหัสผ่านได้ (กันใช้ระบบส่งอีเมลรบกวนคนอื่น) */
var MAIL_ME_LIMIT = 3;

/** จำนวนรอบการ hash รหัสผ่าน */
var PASSWORD_ROUNDS = 2000;

/** จำกัดจำนวนครั้งการ login ที่ผิดพลาด */
var LOGIN_MAX_ATTEMPTS = 5;
var LOGIN_LOCK_SECONDS = 900;

/** โครงสร้างคอลัมน์ของแต่ละชีต (ลำดับสำคัญ) */
var COLUMNS = {
  Requests: [
    'jobId', 'createdAt', 'status', 'priority',
    'requesterName', 'requesterEmail', 'requesterPhone', 'department', 'lineId',
    'projectName', 'eventDate', 'dueDate', 'objective', 'targetAudience',
    'keyMessage', 'mandatoryText', 'referenceUrl', 'channels', 'notes',
    'rushReason', 'folderId', 'folderUrl', 'attachmentCount',
    'briefStatus', 'briefText', 'briefMissing', 'briefGeneratedAt', 'briefSource',
    'draftUrl', 'revisionCount', 'revisionLimit', 'assignedTo',
    'submittedAt', 'startedAt', 'firstDraftAt', 'deliveredAt', 'closedAt',
    'leadTimeDays', 'cancelReason', 'trackToken', 'updatedAt', 'updatedBy'
  ],
  Deliverables: ['id', 'jobId', 'seq', 'mediaType', 'mediaLabel', 'size', 'quantity', 'note'],
  Attachments: ['id', 'jobId', 'kind', 'fileName', 'fileId', 'fileUrl', 'mimeType', 'sizeBytes', 'uploadedAt', 'uploadedBy'],
  Revisions:  ['id', 'jobId', 'round', 'createdAt', 'byName', 'byEmail', 'comment', 'draftUrl', 'resolvedAt'],
  Timeline:   ['id', 'jobId', 'at', 'actor', 'action', 'fromStatus', 'toStatus', 'detail'],
  Users:      ['email', 'name', 'role', 'passwordHash', 'salt', 'active', 'createdAt', 'lastLoginAt'],
  Settings:   ['key', 'value', 'updatedAt'],
  Counters:   ['name', 'value'],
  Replies:    ['id', 'jobId', 'createdAt', 'byName', 'byEmail', 'question', 'answer', 'fileCount', 'returnedTo'],
  Feedback:   ['id', 'jobId', 'createdAt', 'updatedAt', 'rating', 'comment', 'byEmail'],
  FeedbackItems: ['id', 'jobId', 'createdAt', 'updatedAt', 'ease', 'tracking', 'speed', 'quality'],
  Resources:  ['id', 'title', 'description', 'category', 'kind', 'url', 'fileId', 'fileName', 'mimeType',
    'sizeBytes', 'active', 'sortOrder', 'createdAt', 'createdBy', 'updatedAt'],
  Designers:  ['id', 'name', 'shortName', 'specialty', 'color', 'email', 'capacity', 'accepting', 'active',
    'sortOrder', 'createdAt', 'updatedAt']
};

/** สีหลักของระบบ (ใช้ทั้งใน UI และอีเมล) */
var BRAND = {
  primary: '#c24a00',      // ตัวอักษรขาวบนสีนี้อ่านชัด 4.9:1 (สีส้มเดิม #e65c00 ได้ 3.6 ต่ำกว่าเกณฑ์ 4.5)
  primaryDark: '#a63f00',
  accent: '#fbbf24',
  textDark: '#1e293b',
  textLight: '#56657a',
  bg: '#f8fafc',
  border: '#e2e8f0'
};
