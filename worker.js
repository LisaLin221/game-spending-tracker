// Cloudflare Worker: JSON API, D1 records and R2 image storage.
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const bad = (message, status = 400) => json({ error: message }, status);
const rows = async (stmt) => ((await stmt.all()).results || []);
const imageUrl = k => k ? `/api/images/${encodeURIComponent(k)}` : '';
async function readJson(req) {
    try {
        return await req.json();
    }
    catch {
        return null;
    }
}
async function uploadImage(req, env, prefix) {
    const form = await req.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string')
        throw new Error('請選擇圖片');
    if (!file.type.startsWith('image/'))
        throw new Error('只能上傳圖片');
    if (file.size > 5 * 1024 * 1024)
        throw new Error('圖片請小於 5 MB');
    const ext = (file.name.split('.').pop() || 'jpg').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const key = `${prefix}/${crypto.randomUUID()}.${ext}`;
    await env.IMAGES.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
    return key;
}
export default {
    async fetch(req, env) {
        const url = new URL(req.url), p = url.pathname;
        try {
            // Load the application state.
            if (p === '/api/bootstrap' && req.method === 'GET') {
                const [merch, cards, payments, packages] = await Promise.all([
                    rows(env.DB.prepare('SELECT id,name,category,price,quantity,sort_order AS sortOrder,image_key FROM merchandise ORDER BY sort_order ASC,id DESC')),
                    rows(env.DB.prepare('SELECT id,name,pulls,image_key FROM cards ORDER BY id DESC')),
                    rows(env.DB.prepare('SELECT id,date,package_id AS packageId,package_name AS packageName,amount,note FROM payments ORDER BY date DESC,id DESC')),
                    rows(env.DB.prepare('SELECT id,name,price FROM packages ORDER BY sort_order,id'))
                ]);
                merch.forEach(x => x.image = imageUrl(x.image_key));
                cards.forEach(x => x.image = imageUrl(x.image_key));
                return json({
                    merch, cards, payments, packages
                });
            }
            // Serve images from the private R2 binding.
            if (p.startsWith('/api/images/') && req.method === 'GET') {
                const key = decodeURIComponent(p.slice('/api/images/'.length));
                const obj = await env.IMAGES.get(key);
                if (!obj)
                    return new Response('Not found', { status: 404 });
                const h = new Headers();
                obj.writeHttpMetadata(h);
                h.set('etag', obj.httpEtag);
                h.set('cache-control', 'public,max-age=31536000,immutable');
                return new Response(obj.body, { headers: h });
            }
            // Merchandise records and ordering.
            if (p === '/api/merch' && req.method === 'POST') {
                const b = await readJson(req);
                if (!b?.name)
                    return bad('請輸入週邊名稱');
                const pos = await env.DB.prepare('SELECT COALESCE(MIN(sort_order),1)-1 AS sort_order FROM merchandise').first();
                const r = await env.DB.prepare('INSERT INTO merchandise(name,category,price,quantity,sort_order,image_key) VALUES(?,?,?,?,?,?)')
                    .bind(b.name, b.category || '其他', Number(b.price) || 0, Math.max(1, Math.floor(Number(b.quantity) || 1)), Number(pos?.sort_order) || 0, b.image_key || null)
                    .run();
                return json({ id: r.meta.last_row_id }, 201);
            }
            if (p === '/api/merch/reorder' && req.method === 'PUT') {
                const b = await readJson(req);
                if (!Array.isArray(b?.ids))
                    return bad('排序格式錯誤');
                const ids = b.ids.map(Number);
                if (ids.some(id => !Number.isInteger(id) || id < 1) || new Set(ids).size !== ids.length)
                    return bad('排序資料錯誤');
                if (ids.length)
                    await env.DB.batch(ids.map((id, i) => env.DB.prepare('UPDATE merchandise SET sort_order=? WHERE id=?').bind(i + 1, id)));
                return json({ ok: true });
            }
            let m = p.match(/^\/api\/merch\/(\d+)$/);
            if (m && req.method === 'PUT') {
                const b = await readJson(req);
                const old = await env.DB.prepare('SELECT image_key FROM merchandise WHERE id=?').bind(m[1]).first();
                if (!old)
                    return bad('找不到紀錄', 404);
                await env.DB.prepare('UPDATE merchandise SET name=?,category=?,price=?,quantity=?,image_key=? WHERE id=?')
                    .bind(b.name, b.category || '其他', Number(b.price) || 0, Math.max(1, Math.floor(Number(b.quantity) || 1)), b.image_key ?? old.image_key, m[1])
                    .run();
                return json({ ok: true });
            }
            if (m && req.method === 'DELETE') {
                const old = await env.DB.prepare('SELECT image_key FROM merchandise WHERE id=?').bind(m[1]).first();
                await env.DB.prepare('DELETE FROM merchandise WHERE id=?').bind(m[1]).run();
                if (old?.image_key)
                    await env.IMAGES.delete(old.image_key);
                return json({ ok: true });
            }
            // Card collection.
            if (p === '/api/cards' && req.method === 'POST') {
                const b = await readJson(req);
                if (!b?.name)
                    return bad('請輸入卡片名稱');
                const r = await env.DB.prepare('INSERT INTO cards(name,pulls,image_key) VALUES(?,?,?)').bind(b.name, Number(b.pulls) || 0, b.image_key || null).run();
                return json({ id: r.meta.last_row_id }, 201);
            }
            m = p.match(/^\/api\/cards\/(\d+)$/);
            if (m && req.method === 'PUT') {
                const b = await readJson(req), old = await env.DB.prepare('SELECT image_key FROM cards WHERE id=?').bind(m[1]).first();
                if (!old)
                    return bad('找不到紀錄', 404);
                await env.DB.prepare('UPDATE cards SET name=?,pulls=?,image_key=? WHERE id=?')
                    .bind(b.name, Number(b.pulls) || 0, b.image_key ?? old.image_key, m[1])
                    .run();
                return json({ ok: true });
            }
            if (m && req.method === 'DELETE') {
                const old = await env.DB.prepare('SELECT image_key FROM cards WHERE id=?').bind(m[1]).first();
                await env.DB.prepare('DELETE FROM cards WHERE id=?').bind(m[1]).run();
                if (old?.image_key)
                    await env.IMAGES.delete(old.image_key);
                return json({ ok: true });
            }
            // Spending records.
            if (p === '/api/payments' && req.method === 'POST') {
                const b = await readJson(req);
                const r = await env.DB.prepare('INSERT INTO payments(date,package_id,package_name,amount,note) VALUES(?,?,?,?,?)')
                    .bind(b.date, b.packageId || null, b.packageName || '其他', Number(b.amount) || 0, b.note || '')
                    .run();
                return json({ id: r.meta.last_row_id }, 201);
            }
            m = p.match(/^\/api\/payments\/(\d+)$/);
            if (m && req.method === 'PUT') {
                const b = await readJson(req);
                await env.DB.prepare('UPDATE payments SET date=?,package_id=?,package_name=?,amount=?,note=? WHERE id=?')
                    .bind(b.date, b.packageId || null, b.packageName || '其他', Number(b.amount) || 0, b.note || '', m[1])
                    .run();
                return json({ ok: true });
            }
            if (m && req.method === 'DELETE') {
                await env.DB.prepare('DELETE FROM payments WHERE id=?').bind(m[1]).run();
                return json({ ok: true });
            }
            // Common package presets.
            if (p === '/api/packages' && req.method === 'PUT') {
                const b = await readJson(req);
                if (!Array.isArray(b))
                    return bad('格式錯誤');
                await env.DB.batch([env.DB.prepare('DELETE FROM packages'), ...b.map((x, i) => env.DB.prepare('INSERT INTO packages(name,price,sort_order) VALUES(?,?,?)').bind(x.name, Number(x.price) || 0, i + 1))]);
                return json({ ok: true });
            }
            if (p === '/api/upload/merch' && req.method === 'POST')
                return json({ key: await uploadImage(req, env, 'merch') }, 201);
            if (p === '/api/upload/card' && req.method === 'POST')
                return json({ key: await uploadImage(req, env, 'cards') }, 201);
            return env.ASSETS.fetch(req);
        }
        catch (e) {
            return bad(e.message || '伺服器錯誤', 500);
        }
    }
};
