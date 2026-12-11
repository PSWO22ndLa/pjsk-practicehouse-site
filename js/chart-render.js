/* ---------- 打歌助手：譜面圖繪製 ----------
   從 Project-sekai-center 的 js/maker.js（cpRender）抽出來的純函式版：不依賴 App 實例，
   renderChart(canvas, C, cp) 一次畫完整張。
     C  ＝ { score, chart, title, artist, diff, level, jacket(Image|null), officialNotes, hl(-1), exp(null|{s,tr}) }
     cp ＝ { mpc, combo, bpm, skill }
   畫完會寫回 C.cvW／C.cvH（畫布像素）與 C.mpos[小節] = { x, y }（跳到第 N 小節用）。 */
import { comboBefore, secondsAt, EASE } from './sus.js';

const F_SANS = '"Noto Sans JP","Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif';
const font = (w, px, fam) => w + ' ' + px + 'px ' + (fam || F_SANS);
const DIFFS = ['easy', 'normal', 'hard', 'expert', 'master', 'append'];
const DIFF_COL = { easy: '#5bd15b', normal: '#4aa8ff', hard: '#ffb340', expert: '#ff5a7a', master: '#c95cff', append: '#ff7fc0' };
const APD_GRAD = ['#c56ef5', '#ff74b4'];   // APPEND 漸層（亮紫→亮粉），DIFF_COL.append 留給需要單色的地方
const LW = 24, NL = 12, GL = 46, GR = 56, BH = 48, NH = 14, GAP = 22, PAD = 28, FOOT_H = 48, MIN_W = 600;
const COL = { tap: '#3fc8ff', crit: '#ffd43b', flick: '#ff6b9d', slide: '#5be38b', traceTap: '#8fe8ff', traceCrit: '#ffe066', traceFlick: '#ff8fb3' };
const BAND = { slide: ['rgba(90,230,140,.32)', 'rgba(140,255,185,.65)'], crit: ['rgba(255,214,80,.32)', 'rgba(255,232,130,.65)'], guide: ['rgba(120,170,255,.2)', 'rgba(165,200,255,.45)'], guideCrit: ['rgba(255,214,80,.16)', 'rgba(255,230,140,.4)'] };

export function renderChart(cv, C, cp) {
    if (!cv || !cp) return;
    const ctx = cv.getContext('2d');
    const rr = (x, y, w, h, r) => { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
    const fitText = (t, maxW, px, min, w, fam) => { for (let s = px; s >= min; s--) { ctx.font = font(w, s, fam); if (ctx.measureText(t).width <= maxW) return s; } return min; };
    const sc = C.score, ch = C.chart;
    if (!sc) {
      C.cvW = C.cvH = 0; C.mpos = [];
      cv.width = 1200; cv.height = 500; ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#171a2b'; ctx.fillRect(0, 0, 1200, 500);
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = font('800', 34, F_SANS); ctx.fillText('選一首歌與難度', 600, 230);
      ctx.font = font('500', 18); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillText('譜面從素材站代抓，第一次載入會慢一點', 600, 280);
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; return;
    }
    /* 版面：每欄 mpc 小節，時間由下往上；超過 iOS canvas 面積上限就整張縮小 */
    const cols = []; const ms = sc.measures;
    for (let i = 0; i < ms.length; i += cp.mpc) { const part = ms.slice(i, i + cp.mpc); cols.push({ ms: part, t0: part[0].start, t1: part[part.length - 1].start + part[part.length - 1].len }); }
    const span = Math.max(...cols.map(c => c.t1 - c.t0)), colH = span * BH / sc.tpb, CW = GL + NL * LW + GR, laneW = NL * LW, k = BH / sc.tpb;
    /* 寬度：欄數決定，但至少 MIN_W，標頭才不會擠；欄比畫布窄時置中（不會右邊一大片空白） */
    const colsW = cols.length * CW + (cols.length - 1) * GAP, W = Math.max(PAD * 2 + colsW, MIN_W), OX = (W - colsW) / 2;
    C.lay = { pad: OX, colW: CW, gap: GAP };   // 給頁面算「一欄剛好塞滿」的縮放
    /* 標頭版面先量好（標題、資訊列會換行、圖例獨立一列），才知道畫布高度 */
    const JS = 130, TX = PAD + JS + 26, TW = W - TX - PAD;
    const bpmList = []; sc.bpms.forEach(b => { if (!bpmList.includes(b.bpm)) bpmList.push(b.bpm); });
    const bpmText = bpmList.length > 1 ? Math.min(...bpmList) + '–' + Math.max(...bpmList) : String(bpmList[0] || '—');
    const lastT = ch.judged.length ? ch.judged[ch.judged.length - 1] : 0, sec = Math.round(secondsAt(sc, lastT));
    const parts = ['Notes ' + ch.total + (C.officialNotes && C.officialNotes !== ch.total ? '（官方 ' + C.officialNotes + '）' : ''), 'BPM ' + bpmText, sc.measures.length + ' 小節', '長度 ' + Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'), '每欄 ' + cp.mpc + ' 小節'];
    const SEP = '　·　', META_PX = 20, META_LH = 30, META_Y = 162;
    ctx.font = font('500', META_PX);
    const metaLines = [];
    for (const t of parts) { const cur = metaLines[metaLines.length - 1]; if (cur && ctx.measureText(cur + SEP + t).width <= TW) metaLines[metaLines.length - 1] = cur + SEP + t; else metaLines.push(t); }
    const legend = [['點擊', COL.tap], ['關鍵', COL.crit], ['滑鍵', COL.flick], ['軌跡', COL.traceTap], ['長條', COL.slide], ['引導線', 'rgba(165,200,255,.8)']];
    const LG_PX = 17, SW = 26, SH = 15, LG_GAP = 16, LG_LH = 32;
    ctx.font = font('600', LG_PX);
    const lgRows = [[]]; { let x = 0; for (const it of legend) { const w = SW + 8 + ctx.measureText(it[0]).width; if (x && x + w > W - PAD * 2) { lgRows.push([]); x = 0; } lgRows[lgRows.length - 1].push(it); x += w + LG_GAP; } }
    const headBottom = Math.max(22 + JS, META_Y + (metaLines.length - 1) * META_LH + 10);
    const LG_Y = headBottom + 34, HD = LG_Y + (lgRows.length - 1) * LG_LH + 22;
    const H = HD + 18 + colH + 30 + FOOT_H;
    /* 匯出（C.exp）時照倍率放大；面積上限：iOS 約 16M 像素，其他瀏覽器放寬到 64M、單邊 32000 */
    const X = C.exp, ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const SC = X ? Math.min(X.s, Math.sqrt((ios ? 16e6 : 64e6) / (W * H)), 32000 / W, 32000 / H) : Math.min(1, Math.sqrt(16e6 / (W * H)));
    cv.width = Math.round(W * SC); cv.height = Math.round(H * SC);
    ctx.setTransform(SC, 0, 0, SC, 0, 0);
    C.cvW = cv.width; C.cvH = cv.height;
    C.mpos = [];
    const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#191c30'); g.addColorStop(1, '#141726');
    if (!(X && X.tr)) { ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    /* 標頭：曲繪｜難度徽章＋標題＋資訊列（放不下就換行）；下面一整列圖例 */
    { const jx = PAD, jy = 22;
      rr(jx, jy, JS, JS, 0); ctx.fillStyle = '#2a2f4a'; ctx.fill();
      if (C.jacket) { ctx.save(); rr(jx, jy, JS, JS, 0); ctx.clip(); ctx.drawImage(C.jacket, jx, jy, JS, JS); ctx.restore(); }
      else { ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.font = font('800', 40, F_SANS); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('♪', jx + JS / 2, jy + JS / 2); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; }
      const diff = C.diff || 'custom', label = (DIFFS.includes(diff) ? diff.toUpperCase() : 'CUSTOM') + (C.level ? ' ' + C.level : '');
      ctx.font = font('800', 24, F_SANS); const bw = ctx.measureText(label).width + 34;
      rr(TX, 30, bw, 42, 18); if (diff === 'append') { const gr = ctx.createLinearGradient(TX, 30, TX + bw, 72); gr.addColorStop(0, APD_GRAD[0]); gr.addColorStop(1, APD_GRAD[1]); ctx.fillStyle = gr; } else ctx.fillStyle = DIFF_COL[diff] || '#8b93ac'; ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(label, TX + 17, 52); ctx.textBaseline = 'alphabetic';
      const title = (C.title || '（未命名）') + (C.artist ? ' - ' + C.artist : '');
      const ts = fitText(title, TW, 46, 24, '900', F_SANS);
      ctx.font = font('900', ts, F_SANS); ctx.fillStyle = '#fff'; ctx.fillText(title, TX, 122);
      ctx.font = font('500', META_PX); ctx.fillStyle = '#b4bad6';
      metaLines.forEach((t, i) => ctx.fillText(t, TX, META_Y + i * META_LH));
      ctx.font = font('600', LG_PX); ctx.textBaseline = 'middle';
      lgRows.forEach((row, r) => { let lx = PAD; const ly = LG_Y + r * LG_LH;
        row.forEach(([t, c]) => { ctx.fillStyle = c; ctx.fillRect(lx, ly - SH / 2, SW, SH); ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5; ctx.strokeRect(lx, ly - SH / 2, SW, SH); ctx.fillStyle = '#d3d7ea'; ctx.fillText(t, lx + SW + 8, ly + 1); lx += SW + 8 + ctx.measureText(t).width + LG_GAP; }); });
      ctx.textBaseline = 'alphabetic';
      ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(PAD, HD - 2.5); ctx.lineTo(W - PAD, HD - 2.5); ctx.stroke();
    }
    /* 頁尾 */
    { const y = H - 18, a = 'Project Sekai 練習屋 · Play Assistant · 版面參考 pjsekai.moe', b = '譜面資料 © SEGA / Colorful Palette / Crypton Future Media · 僅供學習與交流';
      ctx.font = font('500', 15); ctx.fillStyle = '#7f86a6';
      const two = ctx.measureText(a).width + ctx.measureText(b).width + 40 > W - PAD * 2;
      ctx.fillText(a, PAD, two ? y - 20 : y); ctx.textAlign = 'right'; ctx.fillText(b, W - PAD, y); ctx.textAlign = 'left'; }
    /* 各欄 */
    cols.forEach((col, i) => {
      const x = OX + i * (CW + GAP), lx = x + GL, top = HD + 18, bottom = top + colH;
      const y = t => bottom - (t - col.t0) * k, colTop = y(col.t1);
      ctx.fillStyle = '#0c0f1e'; ctx.fillRect(lx, colTop, laneW, bottom - colTop);
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(255,255,255,.07)';
      for (let l = 1; l < NL; l++) { ctx.beginPath(); ctx.moveTo(lx + l * LW + .5, colTop); ctx.lineTo(lx + l * LW + .5, bottom); ctx.stroke(); }
      ctx.font = font('700', 13); ctx.textBaseline = 'alphabetic';
      for (const m of col.ms) {
        C.mpos[m.m] = { x: x * SC, y: y(m.start + m.len) * SC };
        if (C.hl === m.m) { ctx.fillStyle = 'rgba(255,209,102,.22)'; ctx.fillRect(lx - 4, y(m.start + m.len), laneW + 8, m.len * k); ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.strokeRect(lx - 4, y(m.start + m.len), laneW + 8, m.len * k); ctx.lineWidth = 1; }
        const beats = Math.max(1, Math.round(m.len / sc.tpb));
        for (let b = 0; b < beats; b++) {
          const ty = Math.round(y(m.start + b * sc.tpb)) + .5;
          ctx.beginPath(); ctx.moveTo(lx, ty); ctx.lineTo(lx + laneW, ty);
          if (b === 0) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.lineWidth = 1;
            if (cp.combo) { ctx.fillStyle = '#dfe3f5'; ctx.textAlign = 'right'; ctx.fillText(String(m.m + 1), lx - 8, ty - 4); const c = comboBefore(ch.judged, m.start); if (c > 0) { ctx.fillStyle = '#aab0cc'; ctx.textAlign = 'left'; ctx.fillText(String(c), lx + laneW + 8, ty - 4); } ctx.textAlign = 'left'; }
          } else { ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.stroke(); }
        }
      }
      if (cp.combo && i === cols.length - 1) { const ty = Math.round(colTop) + .5; ctx.fillStyle = '#ffd166'; ctx.textAlign = 'left'; ctx.fillText(String(ch.total), lx + laneW + 8, ty + 15); }
      ctx.strokeStyle = 'rgba(255,255,255,.3)'; ctx.lineWidth = 1; ctx.strokeRect(lx + .5, Math.round(colTop) + .5, laneW - 1, Math.round(bottom - colTop) - 1);
      const inCol = t => t >= col.t0 && t < col.t1;
      if (cp.bpm) { ctx.font = font('700', 12); sc.bpms.forEach((b, bi) => { if (!inCol(b.tick) && !(bi === 0 && i === 0)) return; const ty = Math.round(y(Math.max(b.tick, col.t0))) + .5; ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = 'rgba(255,209,102,.7)'; ctx.beginPath(); ctx.moveTo(lx, ty); ctx.lineTo(lx + laneW, ty); ctx.stroke(); ctx.restore(); ctx.fillStyle = '#ffd166'; ctx.textAlign = 'left'; ctx.fillText('BPM ' + b.bpm, lx + laneW + 8, ty + 14); }); }
      if (cp.skill) { ctx.font = font('700', 12); ch.skills.forEach(t => { if (!inCol(t)) return; const ty = Math.round(y(t)) + .5; ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = 'rgba(140,240,238,.75)'; ctx.beginPath(); ctx.moveTo(lx, ty); ctx.lineTo(lx + laneW, ty); ctx.stroke(); ctx.restore(); ctx.fillStyle = '#8ff0ee'; ctx.textAlign = 'right'; ctx.fillText('SKILL', lx - 8, ty + 14); ctx.textAlign = 'left'; }); }
      ctx.save(); ctx.beginPath(); ctx.rect(lx - 3, colTop - 26, laneW + 6, bottom - colTop + 52); ctx.clip();
      const slack = sc.tpb, overlaps = o => o.t1 >= col.t0 - slack && o.t0 <= col.t1 + slack;
      const xl = c => lx + (c.lane - 2) * LW, xr = c => lx + (c.lane - 2 + c.width) * LW;
      const band = (o, kind) => {
        const J = o.joints, seg = (a, b, side, rev) => {
          const f = EASE[a.ease] || EASE.linear, ya = y(a.tick), yb = y(b.tick), n = Math.max(2, Math.ceil(Math.abs(yb - ya) / 6));
          const xa = side === 'l' ? xl(a) + 1 : xr(a) - 1, xb = side === 'l' ? xl(b) + 1 : xr(b) - 1;
          for (let s = 0; s <= n; s++) { const p = (rev ? n - s : s) / n, e = f(p); ctx.lineTo(xa + (xb - xa) * e, ya + (yb - ya) * p); }
        };
        ctx.beginPath(); ctx.moveTo(xl(J[0]) + 1, y(J[0].tick));
        for (let j = 0; j < J.length - 1; j++) seg(J[j], J[j + 1], 'l', false);
        for (let j = J.length - 1; j > 0; j--) seg(J[j - 1], J[j], 'r', true);
        ctx.closePath(); ctx.fillStyle = BAND[kind][0]; ctx.fill(); ctx.strokeStyle = BAND[kind][1]; ctx.lineWidth = 1.5; ctx.stroke();
      };
      const posAt = (o, t) => { const J = o.joints; for (let j = 0; j < J.length - 1; j++) { const a = J[j], b = J[j + 1]; if (t >= a.tick - 1e-6 && t <= b.tick + 1e-6) { const p = b.tick > a.tick ? (t - a.tick) / (b.tick - a.tick) : 0, e = (EASE[a.ease] || EASE.linear)(p); return [xl(a) + (xl(b) - xl(a)) * e, xr(a) + (xr(b) - xr(a)) * e]; } } const a = J[J.length - 1]; return [xl(a), xr(a)]; };
      const diamond = (cx, cy, r, color, border) => { ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = border || 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.5; ctx.stroke(); };
      const note = (x0, x1, yc, color, thin) => { const h = thin ? 7 : NH; rr(x0 + 1.5, yc - h / 2, x1 - x0 - 3, h, thin ? 3 : 5); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = thin ? 1.2 : 2; ctx.stroke(); if (thin) diamond((x0 + x1) / 2, yc, 4.5, '#fff', color); };
      const arrow = (cx, yc, dir, color) => { ctx.save(); ctx.translate(cx, yc - NH / 2 - 7); ctx.rotate(dir === 'left' ? -.55 : dir === 'right' ? .55 : 0); ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.beginPath(); ctx.moveTo(-9, 5); ctx.lineTo(0, -5); ctx.lineTo(9, 5); ctx.stroke(); ctx.restore(); };
      ch.slides.forEach(o => { if (!o.active && overlaps(o)) band(o, o.critical ? 'guideCrit' : 'guide'); });
      ch.slides.forEach(o => { if (o.active && overlaps(o)) band(o, o.critical ? 'crit' : 'slide'); });
      ch.slides.forEach(o => {
        if (!o.active || !overlaps(o)) return;
        const base = o.critical ? COL.crit : COL.slide;
        o.conns.forEach(c => {
          if (c.tick < col.t0 - slack || c.tick > col.t1 + slack) return;
          const yc = y(c.tick);
          if (c.type === 'tick') { const cx = (xl(c) + xr(c)) / 2; diamond(cx, yc, 7, c.critical ? COL.crit : COL.slide); if (c.trace) diamond(cx, yc, 3, '#fff', c.critical ? COL.crit : COL.slide); }
          else if (c.type === 'attach') { const [a, b] = posAt(o, c.tick); diamond((a + b) / 2, yc, 5.5, c.critical ? COL.crit : COL.slide); }
          else if (c.type === 'start') note(xl(c), xr(c), yc, c.critical ? COL.crit : base, c.trace);
          else if (c.type === 'end') { const color = c.flick ? (c.critical ? COL.crit : COL.flick) : (c.critical ? COL.crit : base); note(xl(c), xr(c), yc, color, c.trace); if (c.flick) arrow((xl(c) + xr(c)) / 2, yc, c.flick, c.critical ? COL.crit : COL.flick); }
        });
      });
      ch.singles.forEach(n => {
        if (n.tick < col.t0 - slack || n.tick > col.t1 + slack) return;
        const yc = y(n.tick), x0 = xl(n), x1 = xr(n);
        const color = n.trace ? (n.flick ? COL.traceFlick : n.critical ? COL.traceCrit : COL.traceTap) : (n.flick ? (n.critical ? COL.crit : COL.flick) : n.critical ? COL.crit : COL.tap);
        note(x0, x1, yc, color, n.trace);
        if (n.flick) arrow((x0 + x1) / 2, yc, n.flick, n.critical ? COL.crit : COL.flick);
      });
      ctx.restore();
    });
}
