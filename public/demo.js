// Public, isolated browser-only demo. No requests reach the private API.
(() => {
    const enabled = document.documentElement.dataset.demo === 'true'
        || new URLSearchParams(location.search).get('demo') === '1'
        || location.hostname.endsWith('.github.io');
    if (!enabled) return;

    document.querySelector('#demoNotice').hidden = false;
    const year = new Date().getFullYear();
    const month = new Date().getMonth() + 1;
    const date = (m, d) => `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    let nextId = 100;
    const images = new Map();
    const record = (id, name, category, price, quantity, asset) => ({
        id, name, category, price, quantity, image_key: asset, image: asset
    });
    const state = {
        merch: [
            record(1, '森林系列 · 棉花娃', '娃娃', 480, 2, 'demo-assets/plush.svg'),
            record(2, '星光系列 · 壓克力立牌', '立牌', 320, 1, 'demo-assets/stand.svg'),
            record(3, '月色系列 · 收藏徽章', '徽章', 120, 3, 'demo-assets/badge.svg'),
            record(4, '森林系列 · 小卡', '小卡', 80, 2, 'demo-assets/card.svg')
        ],
        cards: [
            { id: 1, name: '森林來信', pulls: 280, image: 'demo-assets/forest.svg', image_key: 'demo-assets/forest.svg' },
            { id: 2, name: '月光之約', pulls: 450, image: 'demo-assets/moon.svg', image_key: 'demo-assets/moon.svg' },
            { id: 3, name: '晨曦旅程', pulls: 360, image: 'demo-assets/dawn.svg', image_key: 'demo-assets/dawn.svg' }
        ],
        payments: [
            ...Array.from({ length: month }, (_, i) => ({
                id: i + 1, date: date(i + 1, 1), packageId: 1,
                packageName: '小月卡', amount: 170, note: '範例紀錄'
            })),
            ...Array.from({ length: month }, (_, i) => ({
                id: i + 20, date: date(i + 1, 3), packageId: null,
                packageName: '活動禮包', amount: [340, 640, 190, 890, 320, 500][i % 6], note: '範例紀錄'
            }))
        ],
        packages: null
    };

    function readImage(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(new Error('無法讀取圖片'));
            reader.readAsDataURL(file);
        });
    }

    // Mirror the live API's request/response shapes for the demonstration.
    window.demoApi = async (path, options = {}) => {
        const method = options.method || 'GET';
        if (!state.packages) {
            state.packages = DEFAULT_PACKAGES.map(([name, price], i) => ({ id: i + 1, name, price }));
        }
        if (path === '/api/bootstrap' && method === 'GET') {
            return structuredClone(state);
        }
        if (path.startsWith('/api/upload/') && method === 'POST') {
            const file = options.body.get('file');
            if (!file || !file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) {
                throw new Error('請選擇 5 MB 以下的圖片');
            }
            const key = `demo-${nextId++}`;
            images.set(key, await readImage(file));
            return { key };
        }
        const body = options.body ? JSON.parse(options.body) : null;
        if (path === '/api/merch/reorder' && method === 'PUT') {
            const byId = new Map(state.merch.map(item => [item.id, item]));
            if (body.ids.length !== byId.size || new Set(body.ids).size !== byId.size || body.ids.some(id => !byId.has(id))) {
                throw new Error('排序格式錯誤');
            }
            state.merch = body.ids.map(id => byId.get(id));
            return { ok: true };
        }
        if (path === '/api/packages' && method === 'PUT') {
            state.packages = body.map(item => ({ ...item, id: nextId++ }));
            return { ok: true };
        }
        const match = path.match(/^\/api\/(merch|cards|payments)(?:\/(\d+))?$/);
        if (!match) throw new Error('展示模式不支援此操作');
        const [, collection, rawId] = match;
        const records = state[collection];
        const index = records.findIndex(item => item.id === Number(rawId));
        const withImage = item => collection === 'payments' ? item : ({
            ...item, image: images.get(item.image_key) || item.image_key || ''
        });
        if (method === 'POST') {
            const id = nextId++;
            records.unshift(withImage({ ...body, id }));
            return { id };
        }
        if (index < 0) throw new Error('找不到紀錄');
        if (method === 'PUT') records[index] = withImage({ ...records[index], ...body });
        else if (method === 'DELETE') records.splice(index, 1);
        else throw new Error('展示模式不支援此操作');
        return { ok: true };
    };
})();
