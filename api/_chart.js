/**
 * /api/jacket?kind=chart&id=106&d=expert — 譜面（SUS）代理
 *
 * 不另開 api/chart.js：Hobby 方案一次部署最多 12 個 Serverless Function，api/ 已經滿 12 個。
 * 檔名底線開頭不算一個 function，由 api/jacket.js 依 kind=chart 轉進來（兩者都是 storage.sekai.best 代理）。
 *
 * 跟 /api/jacket 同一個理由：storage.sekai.best 擋帶 Referer 的瀏覽器請求，
 * 所以由 Vercel 函式代抓再轉發。打歌助手（play-assistant.html）用。
 *
 * 快取：官方偶爾會修譜面，不設 immutable；CDN 留一天、過期後一週內先給舊的再背景更新。
 */
const UPSTREAM = 'https://storage.sekai.best/sekai-jp-assets/music/music_score';
const DIFFS = new Set(['easy', 'normal', 'hard', 'expert', 'master', 'append']);

module.exports = async (req, res) => {
  const id = Number(req.query.id);
  const d = String(req.query.d || '').toLowerCase();

  // 只收 1–9999 的整數 id 與六個難度名，擋掉路徑穿越與任意 URL 轉發
  if (!Number.isInteger(id) || id < 1 || id > 9999 || !DIFFS.has(d)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(400).json({ error: 'bad_params' });
  }

  const url = `${UPSTREAM}/${String(id).padStart(4, '0')}_01/${d}.txt`;

  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': 'pjsk-practicehouse-site' },
      referrerPolicy: 'no-referrer',
    });

    if (!r.ok) {
      // 404＝這首沒有這個難度（例如沒有 APPEND），短暫快取避免一直打上游
      res.setHeader('Cache-Control', 'public, max-age=300');
      return res.status(r.status === 404 ? 404 : 502).json({ error: 'upstream', status: r.status });
    }

    const text = await r.text();
    // SUS 一定有 #TITLE 之類的 meta 或小節資料；抓到 HTML 錯誤頁就當失敗
    if (!/^#\w/m.test(text)) {
      res.setHeader('Cache-Control', 'no-store');
      return res.status(502).json({ error: 'not_sus' });
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).send(text);
  } catch (e) {
    console.error('[chart]', id, d, e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'fetch_failed' });
  }
};
