/* วิเคราะห์อาชญากรรม — แผนที่จุดเกิดเหตุ + นาฬิกาอาชญากรรม
 * แหล่งข้อมูล (ดึงสดทุกครั้งที่เปิดหน้า):
 *   1) ชีทรับแจ้งเหตุ 191 (แท็บรายเดือน) — จัดกลุ่มคดี 1–5 จากประเภทเหตุ ตามแบบเดียวกับแดชบอร์ด 191
 *   2) แท็บ "รถจักรยานยนต์หาย" ในชีทข้อมูลท้องถิ่น (กลุ่มที่ 2 ความผิดเกี่ยวกับทรัพย์)
 */
(function(){
  'use strict';
  var MON = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
  var DOW = ['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'];
  // กลุ่มคดี 5 กลุ่มตามแบบรายงานสถิติคดีอาญา (+ กลุ่ม 6 = เหตุอื่นที่ไม่อยู่ใน 5 กลุ่ม)
  var CATS = [
    null,
    { name: 'กลุ่มที่ 1 คดีอุกฉกรรจ์และสะเทือนขวัญ', short: 'อุกฉกรรจ์/สะเทือนขวัญ', c: '#e5484d' },
    { name: 'กลุ่มที่ 2 คดีความผิดเกี่ยวกับชีวิต ร่างกายและเพศ', short: 'ชีวิต ร่างกาย เพศ', c: '#f97316' },
    { name: 'กลุ่มที่ 3 คดีความผิดเกี่ยวกับทรัพย์', short: 'ความผิดเกี่ยวกับทรัพย์', c: '#e3a008' },
    { name: 'กลุ่มที่ 4 ประเภทคดีที่น่าสนใจ', short: 'คดีที่น่าสนใจ', c: '#14b8a6' },
    { name: 'กลุ่มที่ 5 คดีประเภทที่รัฐเป็นผู้เสียหาย', short: 'รัฐเป็นผู้เสียหาย', c: '#3b82f6' },
    { name: 'เหตุอื่น ๆ (ไม่อยู่ใน 5 กลุ่มคดี)', short: 'เหตุอื่น ๆ', c: '#a855f7' }
  ];
  var CAT_IDS = [1, 2, 3, 4, 5, 6];
  var INC_ID = '1t2cDw5JzW2Q2GIJ9ipQKsp65fccHpwk0l1V6hUc9v70';
  var LOST_SID = '1961H33DBY2Q1iLwByXm0ZB70-s-3jYyZWHzFeELZ4Wg', LOST_GID = 3001;

  // ---------- ตัวช่วย ----------
  function el(id){ return document.getElementById(id); }
  function esc(x){ return String(x == null ? '' : x).replace(/[&<>"']/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]; }); }
  function p2(n){ return (n < 10 ? '0' : '') + n; }
  function hrLabel(h){ return p2(h) + '.00–' + p2(h) + '.59'; }
  function fdate(d){ return d ? d.getDate() + ' ' + MON[d.getMonth()] + ' ' + String((d.getFullYear() + 543) % 100) : '-'; }
  function parseCSV(t){
    var out = [], row = [], f = '', q = false;
    for(var i = 0; i < t.length; i++){
      var c = t[i];
      if(q){ if(c === '"'){ if(t[i + 1] === '"'){ f += '"'; i++; } else q = false; } else f += c; }
      else if(c === '"') q = true; else if(c === ','){ row.push(f); f = ''; } else if(c === '\n'){ row.push(f); out.push(row); row = []; f = ''; } else if(c !== '\r') f += c;
    }
    if(f !== '' || row.length){ row.push(f); out.push(row); }
    return out;
  }
  function thDate(t){ // "1 ต.ค.69  08.44 น." -> Date
    if(!t) return null; var m = t.match(/(\d{1,2})\s*([ก-๙]+\.[ก-๙]+\.?)\s*(\d{2,4})/); if(!m) return null;
    var mi = MON.findIndex(function(x){ return m[2].replace(/\.$/, '') === x.replace(/\.$/, ''); }); if(mi < 0) return null;
    var y = +m[3]; if(y < 100) y += 2500; if(y > 2400) y -= 543;
    return new Date(y, mi, +m[1]);
  }
  function hms(t){ var m = String(t || '').match(/(\d{1,2})[:.](\d{2})/); return m && +m[1] < 24 ? [+m[1], +m[2]] : null; }
  function maskPhone(t){ return String(t || '').replace(/(?:\+?66|0)\d(?:[\s-]?\d){7,9}/g, '(ปิดเบอร์)').replace(/\b\d{9,10}\b/g, '(ปิดเบอร์)').replace(/\?{2,}/g, ' ').replace(/[ \t]+/g, ' ').trim(); }
  // จัดประเภทเหตุ -> [กลุ่ม, หัวข้อตามแบบรายงาน] ตรวจตามลำดับ ข้อแรกที่ตรงจะถูกใช้
  var RULES = [
    [/ฆ่าตัวตาย/, 6, 'เหตุอื่น ๆ'],
    [/พยายามฆ่า/, 2, '2.3 พยายามฆ่า'],
    [/ไม่เจตนา/, 2, '2.1 ฆ่าผู้อื่นโดยไม่เจตนา'],
    [/ประมาท.*(ตาย|เสียชีวิต)/, 2, '2.2 กระทำประมาทเป็นเหตุให้ผู้อื่นถึงแก่ความตาย'],
    [/ฆ่า/, 1, '1.1 ฆ่าผู้อื่นโดยเจตนา'],
    [/ปล้น/, 1, '1.2 ปล้นทรัพย์'],
    [/ชิงทรัพย์|ชิงรถ/, 1, '1.3 ชิงทรัพย์'],
    [/วางเพลิง/, 1, '1.4 วางเพลิง'],
    [/ค่าไถ่/, 1, '1.5 ลักพาตัวเรียกค่าไถ่'],
    [/ข่มขืน|กระทำชำเรา|อนาจาร|ล่วงละเมิดทางเพศ|ทางเพศ/, 2, '2.5 ข่มขืนกระทำชำเรา / ความผิดทางเพศ'],
    [/ทำร้าย|ชกต่อย|แทง|ชีวิต\s*ร่างกาย|ข่มขู่|กักขัง|หน่วงเหนี่ยว|ลักพาตัว/, 2, '2.4 ทำร้ายร่างกาย'],
    [/คอมพิวเตอร์|ออนไลน์|คอลเซ็นเตอร์|แก๊งคอล/, 4, '4.1 อาชญากรรมทางเทคโนโลยี'],
    [/บัตร(เอทีเอ็ม|ATM|เครดิต|อิเล็ก)/i, 4, '4.2 ความผิดเกี่ยวกับบัตรอิเล็กทรอนิกส์'],
    [/ฉ้อโกงทรัพย์/, 4, '4.3 ฉ้อโกงทรัพย์'],
    [/ยักยอก/, 4, '4.4 ยักยอกทรัพย์'],
    [/เสียทรัพย์/, 4, '4.5 ทำให้เสียทรัพย์'],
    [/รถจักรยานยนต์.*หาย|จยย.*หาย|โจรกรรม.*จักรยานยนต์/, 3, '3.1.2 โจรกรรมรถจักรยานยนต์'],
    [/รถยนต์.*หาย|โจรกรรม.*รถยนต์|รถเก๋ง.*หาย|รถกระบะ.*หาย/, 3, '3.1.3 โจรกรรมรถยนต์'],
    [/วิ่งราว/, 3, '3.2 วิ่งราวทรัพย์'],
    [/รีดเอาทรัพย์/, 3, '3.3 รีดเอาทรัพย์'],
    [/กรรโช[คก]/, 3, '3.4 กรรโชกทรัพย์'],
    [/รับของโจร/, 3, '3.5 รับของโจร'],
    [/ฉ้อโกง/, 3, '3.6 ฉ้อโกง'],
    [/ลักทรัพย์|ขโมย|งัด|(รถ|ทรัพย์|ของ|กระเป๋า|โทรศัพท์|มือถือ|จักรยาน|เงิน).{0,12}หาย/, 3, '3.1.1 ลักทรัพย์ทั่วไป'],
    [/อาวุธ|ยิงปืน|ปืน|ระเบิด/, 5, '5.1 คดีอาวุธและวัตถุระเบิด'],
    [/พนัน|หวย|สลากกินรวบ|บอลออนไลน์/, 5, '5.2 การพนัน'],
    [/ลามก/, 5, '5.3 วัตถุ สิ่งพิมพ์ลามกอนาจาร'],
    [/ต่างด้าว|เข้าเมือง/, 5, '5.4 พ.ร.บ.คนเข้าเมือง'],
    [/ค้าประเวณี/, 5, '5.5 การค้าประเวณี'],
    [/สถานบริการ/, 5, '5.6 สถานบริการ'],
    [/จำหน่ายสุรา|ขายสุรา|เครื่องดื่มแอลกอฮอล์/, 5, '5.7 ควบคุมเครื่องดื่มแอลกอฮอล์'],
    [/ค้ามนุษย์/, 5, '5.8 การค้ามนุษย์'],
    [/ฟอกเงิน/, 5, '5.9 ฟอกเงิน'],
    [/ยาเสพติด|ยาบ้า|ไอซ์|กัญชา|กระท่อม|เสพ/, 5, 'คดีเกี่ยวกับยาเสพติด'],
    [/คุ้มครองเด็ก|ลิขสิทธิ์|สิทธิบัตร|เครื่องหมายการค้า|ป่าไม้|ป่าสงวน|อุทยาน|สัตว์ป่า|สิ่งแวดล้อม|เลื่อยโซ่|ขุดดิน|ถมดิน|ศุลกากร|ดอกเบี้ย|บุหรี่เถื่อน|ของเถื่อน/, 5, 'ความผิดเฉพาะทาง']
  ];
  function classify(t){
    t = String(t || '');
    for(var i = 0; i < RULES.length; i++) if(RULES[i][0].test(t)) return { cat: RULES[i][1], sub: RULES[i][2] };
    return { cat: 6, sub: 'เหตุอื่น ๆ' };
  }
  // จุดอยู่ในเขตตรวจใด (zones.geojson พิกัด [lng,lat])
  var geo = null;
  function pip(x, y, ring){ var a = false; for(var i = 0, j = ring.length - 1; i < ring.length; j = i++){ var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1]; if(((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) a = !a; } return a; }
  function zoneOf(lat, lng){ if(!geo || lat == null) return ''; for(var i = 0; i < geo.features.length; i++){ var f = geo.features[i]; if(f.geometry.type === 'Polygon' && pip(lng, lat, f.geometry.coordinates[0])) return f.properties.name; } return ''; }
  function zoneColor(z){ var c = '#d4af37'; if(geo) geo.features.forEach(function(f){ if(f.properties.name === z) c = f.properties.color; }); return c; }

  // ---------- โหลดชีท 191 ----------
  function incTabs(){
    var T = [{ gid: 0, m: [2026, 8], label: 'ก.ย.69' }, { gid: 802412987, m: [2026, 9], label: 'ต.ค.69' }, { gid: 1362863962, m: [2026, 10], label: 'พ.ย.69' }];
    var now = new Date(), y = 2026, m = 10;
    for(;;){ m++; if(m > 11){ m = 0; y++; } if(new Date(y, m, 1) > new Date(now.getFullYear(), now.getMonth() + 2, 1)) break; T.push({ sheet: MON[m] + String((y + 543) % 100), m: [y, m], label: MON[m] + String((y + 543) % 100) }); }
    return T;
  }
  function loadInc(cfg){
    var url = 'https://docs.google.com/spreadsheets/d/' + INC_ID + '/gviz/tq?tqx=out:csv&headers=0&' + (cfg.sheet ? 'sheet=' + encodeURIComponent(cfg.sheet) : 'gid=' + cfg.gid) + '&t=' + Date.now();
    return fetch(url, { cache: 'no-store' }).then(function(r){ if(!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(function(txt){
      if(/^\s*</.test(txt)) throw new Error('not shared');
      var rows = parseCSV(txt).filter(function(r){ return r.some(function(c){ return c.trim() !== ''; }); });
      var hi = rows.findIndex(function(r){ return r.some(function(c){ return /หมายเลขเหตุ/.test(c); }); }); if(hi < 0) return [];
      var H = rows[hi].map(function(c){ return c.trim(); }), body = rows.slice(hi + 1);
      function c(re){ return H.findIndex(function(h){ return re.test(h); }); }
      var C = { no: c(/หมายเลขเหตุ/), type: c(/^เหตุ/), date: c(/วันที่รับแจ้ง/), det: c(/รายละเอียด/), place: c(/สถานที่/), unit: c(/จนท\.ปฏิบัติ/), close: c(/ปิดเหตุ/) };
      var tRecv = c(/เวลารับแจ้ง/) >= 0 ? c(/เวลารับแจ้ง/) : C.date + 1;
      function nums(i){ return body.map(function(r){ return (r[i] || '').trim(); }).filter(function(v){ return /^-?\d+\.\d{3,}$/.test(v); }).map(Number); }
      var cLat = c(/^lat/i), cLng = c(/^lon|^lng/i);
      if(cLat < 0) cLat = H.findIndex(function(h, i){ var n = nums(i); return !h && n.length && n.every(function(x){ return x > 5 && x < 21; }); });
      if(cLng < 0) cLng = H.findIndex(function(h, i){ var n = nums(i); return !h && n.length && n.every(function(x){ return x > 97 && x < 106; }); });
      function g(r, i){ return i >= 0 ? (r[i] || '').trim() : ''; }
      var seen = {}, out = [];
      body.forEach(function(r){
        var no = g(r, C.no); if(!no || seen[no]) return; seen[no] = 1;
        var ds = g(r, C.date), d = thDate(ds); if(!d) return;
        var tm = hms(g(r, tRecv)) || hms(ds.replace(/^[^ ]+\s*[ก-๙.]+\s*\d{2,4}/, ''));
        if(tm) d.setHours(tm[0], tm[1]);
        var lat = parseFloat(g(r, cLat)), lng = parseFloat(g(r, cLng)), ok = isFinite(lat) && isFinite(lng) && lat > 5 && lat < 21 && lng > 97 && lng < 106;
        var type = g(r, C.type) || 'ไม่ระบุประเภท', unit = maskPhone(g(r, C.unit)), zone = ok ? zoneOf(lat, lng) : '';
        if(!zone){ var z = (unit.match(/(?:เขต|เสาธง)\s*(12[1-3])/) || [])[1]; if(z) zone = 'เขต ' + z; }
        var k = classify(type);
        out.push({ src: '191', no: no, d: d, hour: tm ? tm[0] : null, cat: k.cat, sub: k.sub, type: type, place: maskPhone(g(r, C.place)), det: maskPhone(g(r, C.det)),
          result: maskPhone(g(r, C.close)), zone: zone, lat: ok ? lat : null, lng: ok ? lng : null });
      });
      // แท็บที่เรียกตามชื่อแต่ยังไม่มี gviz จะคืนแท็บแรกมาแทน: เก็บไว้เฉพาะเมื่อเหตุส่วนใหญ่อยู่ในเดือนนั้น
      if(cfg.sheet){ var inM = out.filter(function(x){ return x.d.getFullYear() === cfg.m[0] && x.d.getMonth() === cfg.m[1]; }).length; if(inM < out.length * .5) return []; }
      cfg.n = out.length;
      return out;
    });
  }
  // ---------- โหลดแท็บรถหาย (JSONP gviz) ----------
  function loadLost(){
    return new Promise(function(ok, no){
      var cb = '__crLost' + Date.now(), s = document.createElement('script'), done = false;
      function end(t){ if(done) return; done = true; clearTimeout(tm); try{ delete window[cb]; }catch(e){ window[cb] = undefined; } if(s.parentNode) s.parentNode.removeChild(s); t ? ok(t) : no(new Error('lost')); }
      var tm = setTimeout(function(){ end(null); }, 15000);
      window[cb] = function(r){ end(r && r.status !== 'error' && r.table ? r.table : null); };
      s.onerror = function(){ end(null); };
      s.src = 'https://docs.google.com/spreadsheets/d/' + LOST_SID + '/gviz/tq?tqx=out:json;responseHandler:' + cb + '&gid=' + LOST_GID + '&headers=1&_=' + Date.now();
      document.head.appendChild(s);
    }).then(function(t){
      var P = window.__ltParse; if(!P) return [];
      return P(t).filter(function(x){ return x.d; }).map(function(x){
        var d = new Date(+x.d), tm = hms(x.timeTxt); if(tm) d.setHours(tm[0], tm[1]);
        return { src: 'lost', no: x.cno, d: d, hour: x.hour, cat: 3, sub: '3.1.2 โจรกรรมรถจักรยานยนต์', type: 'รถจักรยานยนต์หาย', place: x.place, det: [x.brand, x.model, x.color && 'สี' + x.color, x.plate].filter(Boolean).join(' '),
          result: x.back ? 'ได้รถคืนแล้ว' : 'ยังไม่ได้คืน', zone: x.zone || zoneOf(x.lat, x.lng), lat: x.lat, lng: x.lng };
      });
    });
  }

  // ---------- สถานะ ----------
  var TABS = incTabs(), ALL = null, busy = false, selHour = null, cats = { 1: true, 2: true, 3: true, 4: true, 5: true, 6: false }, srcOn = { '191': true, lost: true };
  var map = null, mode = 'pt', is3d = true, satApply = null, popup = null;

  function iso(d){ return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function ymd(v){ var m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; }
  // ช่วงเวลาสำเร็จรูป -> วันที่เริ่ม/สิ้นสุด (null = ไม่จำกัด)
  function presetRange(p){
    var now = new Date(), y = now.getFullYear(), m = now.getMonth(), today = new Date(y, m, now.getDate());
    if(p === 'month') return [new Date(y, m, 1), today];
    if(p === 'prev') return [new Date(y, m - 1, 1), new Date(y, m, 0)];
    if(p === '3m') return [new Date(y, m - 2, 1), today];
    if(p === 'year') return [new Date(y, 0, 1), today];
    return [null, null];
  }
  function syncDates(){
    var r = presetRange(el('crPeriod').value);
    if(el('crPeriod').value === 'all' && ALL && ALL.length){ r = [ALL[ALL.length - 1].d, ALL[0].d]; }
    if(el('crPeriod').value !== 'custom'){ el('crFrom').value = r[0] ? iso(r[0]) : ''; el('crTo').value = r[1] ? iso(r[1]) : ''; }
  }
  function filtered(ignoreHour){
    var z = el('crZone').value, a = ymd(el('crFrom').value), b = ymd(el('crTo').value);
    if(el('crPeriod').value === 'all'){ a = null; b = null; }
    if(b) b = new Date(b.getFullYear(), b.getMonth(), b.getDate() + 1);   // รวมทั้งวันสุดท้าย
    return (ALL || []).filter(function(x){
      if(!srcOn[x.src] || !cats[x.cat]) return false;
      if(a && x.d < a) return false; if(b && x.d >= b) return false;
      if(z && x.zone !== z) return false;
      if(!ignoreHour && selHour != null && x.hour !== selHour) return false;
      return true;
    });
  }

  // ---------- นาฬิกาอาชญากรรม ----------
  function heat(t){ // 0..1 -> ทอง -> แดง
    var A = [212, 175, 55], B = [229, 57, 53];
    return 'rgb(' + A.map(function(v, i){ return Math.round(v + (B[i] - v) * t); }).join(',') + ')';
  }
  function drawClock(L){
    var h = [], i; for(i = 0; i < 24; i++) h.push(0);
    L.forEach(function(x){ if(x.hour != null) h[x.hour]++; });
    var mx = Math.max.apply(null, h), tot = h.reduce(function(a, b){ return a + b; }, 0), C = 170, R0 = 62, R1 = 132, s = '';
    function pt(r, a){ return (C + r * Math.sin(a)).toFixed(1) + ',' + (C - r * Math.cos(a)).toFixed(1); }
    // วงนอก: กลางวัน (06–18) / กลางคืน
    for(i = 0; i < 24; i++){
      var b0 = i * Math.PI / 12, b1 = (i + 1) * Math.PI / 12;
      s += '<path d="M' + pt(R1 + 5, b0) + 'A' + (R1 + 5) + ',' + (R1 + 5) + ' 0 0 1 ' + pt(R1 + 5, b1) + 'L' + pt(R1 + 11, b1) + 'A' + (R1 + 11) + ',' + (R1 + 11) + ' 0 0 0 ' + pt(R1 + 11, b0) + 'Z" fill="' + (i >= 6 && i < 18 ? '#f2c94c' : '#3b5998') + '" opacity=".75"/>';
    }
    for(i = 0; i < 24; i++){
      var a0 = i * Math.PI / 12 + .014, a1 = (i + 1) * Math.PI / 12 - .014, n = h[i];
      // ความยาวแท่งตามจำนวน (อย่างน้อยเต็มวงพื้นหลัง)
      var r = mx ? R0 + (R1 - R0) * (n / mx) : R0;
      s += '<path class="bg" data-h="' + i + '" d="M' + pt(R1, a0) + 'A' + R1 + ',' + R1 + ' 0 0 1 ' + pt(R1, a1) + 'L' + pt(R0, a1) + 'A' + R0 + ',' + R0 + ' 0 0 0 ' + pt(R0, a0) + 'Z"/>';
      if(n) s += '<path class="seg" data-h="' + i + '" d="M' + pt(r, a0) + 'A' + r + ',' + r + ' 0 0 1 ' + pt(r, a1) + 'L' + pt(R0, a1) + 'A' + R0 + ',' + R0 + ' 0 0 0 ' + pt(R0, a0) + 'Z" fill="' + heat(mx > 1 ? (n - 1) / (mx - 1) : 1) + '"' + (selHour === i ? ' stroke="#fff" stroke-width="2.5"' : '') + '/>';
      if(selHour === i && !n) s += '<path d="M' + pt(R1, a0) + 'A' + R1 + ',' + R1 + ' 0 0 1 ' + pt(R1, a1) + 'L' + pt(R0, a1) + 'A' + R0 + ',' + R0 + ' 0 0 0 ' + pt(R0, a0) + 'Z" fill="none" stroke="#fff" stroke-width="2"/>';
      if(n){ var m = pt(Math.max(r - 13, R0 + 12), (i + .5) * Math.PI / 12).split(','); s += '<text x="' + m[0] + '" y="' + (+m[1] + 4) + '" class="v">' + n + '</text>'; }
      var l = pt(R1 + 25, i * Math.PI / 12).split(',');
      s += '<text x="' + l[0] + '" y="' + (+l[1] + 4) + '" class="' + (i % 6 ? 'hl' : 'hl big') + '">' + p2(i) + '</text>';
    }
    var pk = mx ? h.indexOf(mx) : -1;
    s += '<circle cx="' + C + '" cy="' + C + '" r="' + (R0 - 5) + '" class="mid"/>' +
      '<text x="' + C + '" y="' + (C - 4) + '" class="tot">' + (selHour != null ? h[selHour] : tot) + '</text>' +
      '<text x="' + C + '" y="' + (C + 16) + '" class="sub">' + (selHour != null ? 'เหตุ ' + hrLabel(selHour) : 'เหตุ (ระบุเวลา)') + '</text>';
    el('crClock').innerHTML = '<svg viewBox="0 0 340 340" role="img" aria-label="นาฬิกาอาชญากรรม 24 ชั่วโมง">' + s + '</svg>';

    // ช่วงเวลาเสี่ยงสูงสุด 5 อันดับ พร้อมสัดส่วนกลุ่มคดี
    var rank = h.map(function(n, i){ return { h: i, n: n }; }).filter(function(x){ return x.n; }).sort(function(a, b){ return b.n - a.n || a.h - b.h; }).slice(0, 5);
    el('crTop').innerHTML = rank.length ? rank.map(function(x, k){
      var by = {}; L.forEach(function(r){ if(r.hour === x.h) by[r.cat] = (by[r.cat] || 0) + 1; });
      var bar = CAT_IDS.filter(function(c){ return by[c]; }).map(function(c){ return '<i style="flex:' + by[c] + ';background:' + CATS[c].c + '" title="' + esc(CATS[c].short) + ' ' + by[c] + '"></i>'; }).join('');
      return '<button type="button" class="cr-rk' + (selHour === x.h ? ' on' : '') + '" data-h="' + x.h + '"><span class="no">' + (k + 1) + '</span><span class="t"><b>' + hrLabel(x.h) + ' น.</b><span class="mix">' + bar + '</span></span><span class="n">' + x.n + '</span></button>';
    }).join('') : '<div class="lt-none">ยังไม่มีข้อมูลเวลาเกิดเหตุ</div>';

    // สรุป 4 ห้วงเวลา
    var Q = [['00.00–05.59', 0], ['06.00–11.59', 6], ['12.00–17.59', 12], ['18.00–23.59', 18]].map(function(q){ var n = 0; for(var j = q[1]; j < q[1] + 6; j++) n += h[j]; return { l: q[0], n: n }; });
    el('crQuart').innerHTML = Q.map(function(q){ return '<div><span>' + q.l + ' น.</span><b>' + q.n + '</b><small>' + (tot ? Math.round(q.n * 100 / tot) : 0) + '%</small></div>'; }).join('');
    return { h: h, pk: pk, tot: tot };
  }
  // ตารางความร้อน วัน × ชั่วโมง
  function drawGrid(L){
    var g = [], d, i; for(d = 0; d < 7; d++){ g.push([]); for(i = 0; i < 24; i++) g[d].push(0); }
    L.forEach(function(x){ if(x.hour != null) g[x.d.getDay()][x.hour]++; });
    var mx = Math.max.apply(null, [1].concat(g.map(function(r){ return Math.max.apply(null, r); })));
    var order = [1, 2, 3, 4, 5, 6, 0], s = '<div class="cr-grid"><span></span>';
    for(i = 0; i < 24; i++) s += '<span class="hh">' + (i % 3 ? '' : p2(i)) + '</span>';
    order.forEach(function(d){
      s += '<span class="dd">' + DOW[d] + '</span>';
      for(i = 0; i < 24; i++){ var n = g[d][i]; s += '<span class="cc' + (selHour === i ? ' sel' : '') + '" title="' + DOW[d] + ' ' + hrLabel(i) + ' น. : ' + n + ' เหตุ"' + (n ? ' style="background:' + heat(n / mx) + ';opacity:' + (.35 + .65 * n / mx).toFixed(2) + '"' : '') + '>' + (n || '') + '</span>'; }
    });
    el('crGrid').innerHTML = s + '</div>';
  }
  function hbars(id, list, colorOf){
    var box = el(id); list = list.filter(function(x){ return x.n; });
    if(!list.length){ box.innerHTML = '<div class="lt-none">ยังไม่มีข้อมูล</div>'; return; }
    var mx = Math.max.apply(null, list.map(function(x){ return x.n; }));
    box.innerHTML = list.map(function(x){ return '<div class="lt-hb"><span class="l" title="' + esc(x.label) + '">' + esc(x.label) + '</span><span class="t"><i style="width:' + (x.n * 100 / mx) + '%;--c:' + colorOf(x) + '"></i></span><span class="n">' + x.n + '</span></div>'; }).join('');
  }
  function countBy(L, key){ var m = {}; L.forEach(function(x){ var k = key(x) || 'ไม่ระบุ'; m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map(function(k){ return { label: k, n: m[k] }; }).sort(function(a, b){ return b.n - a.n; }); }

  // ---------- แผนที่ ----------
  function fc(L){
    return { type: 'FeatureCollection', features: L.filter(function(x){ return x.lat != null; }).map(function(x){
      return { type: 'Feature', geometry: { type: 'Point', coordinates: [x.lng, x.lat] }, properties: { i: ALL.indexOf(x), c: CATS[x.cat].c } };
    }) };
  }
  function setMode(){
    if(!map || !map.getLayer('cr-pt')) return;
    map.setLayoutProperty('cr-pt', 'visibility', mode === 'pt' ? 'visible' : 'none');
    map.setLayoutProperty('cr-heat', 'visibility', mode === 'heat' ? 'visible' : 'none');
    el('crModePt').classList.toggle('on', mode === 'pt'); el('crModeHeat').classList.toggle('on', mode === 'heat');
  }
  function fit(L){
    if(!map) return; var b = new maplibregl.LngLatBounds(), n = 0;
    (L || filtered()).forEach(function(x){ if(x.lat != null){ b.extend([x.lng, x.lat]); n++; } });
    if(!n && geo) geo.features.forEach(function(f){ f.geometry.coordinates[0].forEach(function(p){ b.extend(p); n++; }); });
    if(n) map.fitBounds(b, { padding: 50, maxZoom: 16, pitch: is3d ? 45 : 0, bearing: is3d ? -10 : 0, duration: 700 });
  }
  function drawMap(L){
    if(!map || !map.getSource('cr')) return;
    if(popup){ popup.remove(); popup = null; }
    map.getSource('cr').setData(fc(L));
    fit(L);
  }
  function popHtml(x){
    return '<b>' + esc(x.type) + '</b><span class="z" style="color:' + CATS[x.cat].c + '">' + esc(CATS[x.cat].name) + '</span>' + (x.cat !== 6 && x.sub ? '<br><span class="z">' + esc(x.sub) + '</span>' : '') + '<br>' +
      esc(fdate(x.d)) + (x.hour != null ? ' เวลา ' + p2(x.d.getHours()) + '.' + p2(x.d.getMinutes()) + ' น.' : '') +
      (x.place ? '<br>' + esc(x.place) : '') + (x.zone ? '<br>' + esc(x.zone) : '') + (x.det ? '<br><small>' + esc(x.det.length > 160 ? x.det.slice(0, 160) + '…' : x.det) + '</small>' : '') +
      (x.result ? '<br>ผล: ' + esc(x.result.length > 120 ? x.result.slice(0, 120) + '…' : x.result) : '') +
      '<br><small>ที่มา: ' + (x.src === '191' ? 'รับแจ้งเหตุ 191' + (x.no ? ' #' + esc(x.no) : '') : 'ข้อมูลรถหาย' + (x.no ? ' · คดี ' + esc(x.no) : '')) + '</small>';
  }
  // กรอบเขตตรวจ + ป้ายชื่อเขต (เรียกได้ทั้งตอนแผนที่พร้อมและตอนโหลด zones.geojson เสร็จ)
  var zoneMarks = [], zonesOn = true;
  function ctr(g){ var a = 1e9, b = -1e9, c = 1e9, d = -1e9; g.coordinates[0].forEach(function(p){ a = Math.min(a, p[0]); b = Math.max(b, p[0]); c = Math.min(c, p[1]); d = Math.max(d, p[1]); }); return [(a + b) / 2, (c + d) / 2]; }
  function addZones(){
    if(!map || !geo || map.getSource('cz')) return;
    if(!map.isStyleLoaded()){ map.once('idle', addZones); return; }
    var before = map.getLayer('cr-heat') ? 'cr-heat' : undefined;
    map.addSource('cz', { type: 'geojson', data: geo });
    map.addLayer({ id: 'cz-fill', type: 'fill', source: 'cz', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': .14 } }, before);
    map.addLayer({ id: 'cz-line', type: 'line', source: 'cz', paint: { 'line-color': ['get', 'color'], 'line-width': 3 } }, before);
    geo.features.forEach(function(f){
      var d = document.createElement('div'); d.innerHTML = '<div class="zn-lab" style="cursor:default"></div>'; d.firstChild.style.setProperty('--c', f.properties.color); d.firstChild.textContent = f.properties.name; d.style.zIndex = 0;
      zoneMarks.push(new maplibregl.Marker({ element: d, anchor: 'center' }).setLngLat(ctr(f.geometry)).addTo(map));
    });
    showZones(); hiZone();
  }
  function showZones(){
    if(!map || !map.getLayer('cz-fill')) return; var v = zonesOn ? 'visible' : 'none';
    map.setLayoutProperty('cz-fill', 'visibility', v); map.setLayoutProperty('cz-line', 'visibility', v);
    zoneMarks.forEach(function(m){ m.getElement().style.display = zonesOn ? '' : 'none'; });
    el('crZones').classList.toggle('on', zonesOn);
  }
  function hiZone(){ // เน้นเขตที่เลือกในตัวกรอง
    if(!map || !map.getLayer('cz-fill')) return; var z = el('crZone').value;
    map.setPaintProperty('cz-fill', 'fill-opacity', z ? ['case', ['==', ['get', 'name'], z], .3, .04] : .14);
    map.setPaintProperty('cz-line', 'line-width', z ? ['case', ['==', ['get', 'name'], z], 4, 1.5] : 3);
  }
  function initMap(){
    if(map || initMap.busy) return; initMap.busy = true;
    window.__mapLib().then(function(){
      map = new maplibregl.Map({ container: 'crMap', center: [100.8, 13.6], zoom: 11, pitch: 45, bearing: -10, maxPitch: 70, style: window.__baseStyle() });
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');
      map.on('load', function(){
        map.addSource('cr', { type: 'geojson', data: fc([]) });
        map.addLayer({ id: 'cr-heat', type: 'heatmap', source: 'cr', layout: { visibility: 'none' }, paint: {
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 18, 15, 40], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 1, 15, 2.5], 'heatmap-opacity': .85,
          'heatmap-color': ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', .2, 'rgba(59,89,152,.6)', .45, '#f2c94c', .7, '#f59e0b', 1, '#e53935'] } });
        map.addLayer({ id: 'cr-pt', type: 'circle', source: 'cr', paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 5, 16, 10], 'circle-color': ['get', 'c'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.6, 'circle-opacity': .92 } });
        map.on('click', 'cr-pt', function(e){
          var f = e.features && e.features[0]; if(!f) return; var x = ALL[f.properties.i]; if(!x) return;
          if(popup) popup.remove();
          popup = new maplibregl.Popup({ offset: 12, maxWidth: '320px' }).setLngLat(f.geometry.coordinates).setHTML(popHtml(x)).addTo(map);
        });
        map.on('mouseenter', 'cr-pt', function(){ map.getCanvas().style.cursor = 'pointer'; });
        map.on('mouseleave', 'cr-pt', function(){ map.getCanvas().style.cursor = ''; });
        addZones(); satApply(); setMode(); render();
      });
    }, function(){ initMap.busy = false; el('crMap').innerHTML = '<div class="lt-none" style="padding:30px">โหลดแผนที่ไม่ได้ ตรวจสอบอินเทอร์เน็ต</div>'; });
  }

  // ---------- วาดทั้งหน้า ----------
  function render(){
    if(!ALL) return;
    var L = filtered(), LA = filtered(true), now = new Date();
    var ck = drawClock(LA); drawGrid(LA);
    var zc = countBy(L.filter(function(x){ return x.zone; }), function(x){ return x.zone; });
    var noPt = L.filter(function(x){ return x.lat == null; }).length;
    function nc(c){ return L.filter(function(x){ return x.cat === c; }).length; }
    el('crKpi').innerHTML =
      '<div><span>เหตุทั้งหมด' + (selHour != null ? ' (' + hrLabel(selHour) + ')' : '') + '</span><b>' + L.length + ' <small>เหตุ</small></b><small class="ksub">ปักหมุดได้ ' + (L.length - noPt) + ' เหตุ</small></div>' +
      '<div class="red"><span>อุกฉกรรจ์/สะเทือนขวัญ</span><b>' + nc(1) + ' <small>เหตุ</small></b></div>' +
      '<div><span>ชีวิต ร่างกาย เพศ</span><b>' + nc(2) + ' <small>เหตุ</small></b></div>' +
      '<div><span>ความผิดเกี่ยวกับทรัพย์</span><b>' + nc(3) + ' <small>เหตุ</small></b></div>' +
      '<div><span>ช่วงเวลาเสี่ยงสูงสุด</span><b style="font-size:1.25rem">' + (ck.pk >= 0 ? hrLabel(ck.pk) + ' น.' : '-') + '</b><small class="ksub">' + (ck.pk >= 0 ? ck.h[ck.pk] + ' เหตุ' : '') + '</small></div>' +
      '<div><span>เขตที่เกิดมากสุด</span><b style="font-size:1.25rem">' + esc(zc[0] ? zc[0].label : '-') + '</b><small class="ksub">' + (zc[0] ? zc[0].n + ' เหตุ' : '') + '</small></div>';
    hbars('crByCat', CAT_IDS.map(function(c){ return { label: CATS[c].short, n: L.filter(function(x){ return x.cat === c; }).length, c: c }; }), function(x){ return CATS[x.c].c; });
    hbars('crByType', countBy(L, function(x){ return x.type; }).slice(0, 8), function(){ return '#94a3b8'; });
    var subs = countBy(L, function(x){ return x.sub; }), subCat = {}; L.forEach(function(x){ subCat[x.sub] = x.cat; });
    subs.sort(function(a, b){ return a.label.localeCompare(b.label, 'th', { numeric: true }); });
    hbars('crBySub', subs, function(x){ return CATS[subCat[x.label]] ? CATS[subCat[x.label]].c : '#d4af37'; });
    hbars('crByZone', zc, function(x){ return zoneColor(x.label); });
    el('crHourChip').hidden = selHour == null;
    if(selHour != null) el('crHourChip').querySelector('b').textContent = hrLabel(selHour) + ' น.';
    var n191 = ALL.filter(function(x){ return x.src === '191'; }).length, nl = ALL.length - n191;
    el('crMeta').textContent = 'แสดง ' + L.length + ' เหตุ · ข้อมูลทั้งหมด: รับแจ้ง 191 ' + n191 + ' เหตุ, รถหาย ' + nl + ' คัน' + (noPt ? ' · ไม่มีพิกัด ' + noPt + ' เหตุ (นับในสถิติแต่ไม่ปักหมุด)' : '') + ' · อัปเดต ' + now.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.';
    hiZone(); drawMap(L);
  }
  function load(){
    if(busy) return; busy = true; el('crMeta').textContent = 'กำลังโหลดข้อมูลจากชีทรับแจ้งเหตุ 191 และข้อมูลรถหาย…';
    var gp = geo ? Promise.resolve(geo) : fetch('zones.geojson?_=' + Date.now()).then(function(r){ return r.ok ? r.json() : null; }).catch(function(){ return null; });
    gp.then(function(g){
      geo = g;
      TABS = incTabs(); var jobs = TABS.map(loadInc); jobs.push(loadLost());
      return Promise.all(jobs.map(function(p){ return p.then(function(v){ return { ok: true, v: v }; }, function(){ return { ok: false, v: [] }; }); }));
    }).then(function(res){
      busy = false;
      if(!res.some(function(r){ return r.ok; })){ el('crMeta').textContent = 'โหลดข้อมูลจากชีทไม่ได้ — ตรวจสอบอินเทอร์เน็ต หรือสิทธิ์ชีท "ทุกคนที่มีลิงก์ดูได้"'; if(!ALL){ ALL = []; render(); } return; }
      ALL = [].concat.apply([], res.map(function(r){ return r.v; })).sort(function(a, b){ return b.d - a.d; });
      var zs = {}, sel = el('crZone'), cur = sel.value; ALL.forEach(function(x){ if(x.zone) zs[x.zone] = 1; });
      sel.innerHTML = '<option value="">ทุกเขต</option>' + Object.keys(zs).sort(function(a, b){ return a.localeCompare(b, 'th'); }).map(function(z){ return '<option' + (z === cur ? ' selected' : '') + '>' + esc(z) + '</option>'; }).join('');
      addZones(); syncDates();
      sheetMenu(); render();
    });
  }
  // เมนูเปิดชีทรายเดือน: แท็บที่มี gid เปิดตรงแท็บ, แท็บที่หาตามชื่อเปิดชีทแล้วเลือกแท็บเอง
  function sheetMenu(){
    var base = 'https://docs.google.com/spreadsheets/d/' + INC_ID + '/edit';
    var list = TABS.filter(function(t){ return t.gid != null || t.n; }).slice().reverse();
    el('crSheetMenu').innerHTML = '<div class="hd">ชีทรับแจ้งเหตุ 191 รายเดือน</div>' + list.map(function(t){
      return '<a target="_blank" rel="noopener" href="' + base + (t.gid != null ? '?gid=' + t.gid + '#gid=' + t.gid : '') + '"><span>' + esc(t.label) + '</span><small>' + (t.n != null ? t.n + ' เหตุ' : '') + (t.gid == null ? ' · เลือกแท็บในชีท' : '') + '</small></a>';
    }).join('') + '<a target="_blank" rel="noopener" href="' + base + '"><span>เปิดทั้งไฟล์</span><small>↗</small></a>';
  }

  // ---------- ผูกเหตุการณ์ ----------
  function setup(){
    el('crCats').innerHTML = CAT_IDS.map(function(c){ return '<button type="button" class="cr-chip' + (cats[c] ? ' on' : '') + '" data-c="' + c + '" style="--c:' + CATS[c].c + '"><i></i>' + esc(CATS[c].short) + '</button>'; }).join('') +
      '<span class="cr-sep"></span><button type="button" class="cr-chip on" data-s="191" style="--c:#d4af37"><i></i>รับแจ้ง 191</button><button type="button" class="cr-chip on" data-s="lost" style="--c:#d4af37"><i></i>รถหาย</button>';
    el('crCats').addEventListener('click', function(e){
      var b = e.target.closest('.cr-chip'); if(!b) return;
      if(b.dataset.c){ cats[b.dataset.c] = !cats[b.dataset.c]; b.classList.toggle('on', cats[b.dataset.c]); }
      else { srcOn[b.dataset.s] = !srcOn[b.dataset.s]; b.classList.toggle('on', srcOn[b.dataset.s]); }
      render();
    });
    el('crPeriod').addEventListener('change', function(){ syncDates(); render(); });
    el('crZone').addEventListener('change', render);
    ['crFrom', 'crTo'].forEach(function(id){ el(id).addEventListener('change', function(){
      var a = el('crFrom').value, b = el('crTo').value;
      if(a && b && a > b){ if(id === 'crFrom') el('crTo').value = a; else el('crFrom').value = b; }   // กันช่วงกลับด้าน
      el('crPeriod').value = 'custom'; render();
    }); });
    function pickHour(h){ selHour = (selHour === h ? null : h); render(); }
    el('crClock').addEventListener('click', function(e){ var p = e.target.closest('[data-h]'); if(p) pickHour(+p.getAttribute('data-h')); });
    el('crTop').addEventListener('click', function(e){ var p = e.target.closest('[data-h]'); if(p) pickHour(+p.getAttribute('data-h')); });
    el('crHourChip').addEventListener('click', function(){ selHour = null; render(); });
    el('crReload').addEventListener('click', load);
    sheetMenu();
    function menu(on){ el('crSheetMenu').hidden = !on; el('crSheetBtn').setAttribute('aria-expanded', on); }
    el('crSheetBtn').addEventListener('click', function(e){ e.stopPropagation(); menu(el('crSheetMenu').hidden); });
    el('crSheetMenu').addEventListener('click', function(e){ if(e.target.closest('a')) menu(false); });
    document.addEventListener('click', function(e){ if(!e.target.closest('#crSheetDd')) menu(false); });
    document.addEventListener('keydown', function(e){ if(e.key === 'Escape') menu(false); });
    el('crZones').addEventListener('click', function(){ zonesOn = !zonesOn; showZones(); });
    el('crFit').addEventListener('click', function(){ fit(); });
    el('crModePt').addEventListener('click', function(){ mode = 'pt'; setMode(); });
    el('crModeHeat').addEventListener('click', function(){ mode = 'heat'; setMode(); });
    satApply = window.__satToggle(el('crSat'), function(){ return map; });
    el('cr3d').addEventListener('click', function(){ is3d = !is3d; this.textContent = is3d ? 'ซ่อน 3D' : 'แสดง 3D'; if(map) map.easeTo({ pitch: is3d ? 45 : 0, bearing: is3d ? -10 : 0, duration: 600 }); });
  }
  setup();
  var last = 0;
  window.__crimePage = function(on){
    if(!on) return; initMap(); if(map) setTimeout(function(){ map.resize(); }, 50);
    if(Date.now() - last > 120000){ last = Date.now(); load(); }
  };
})();
