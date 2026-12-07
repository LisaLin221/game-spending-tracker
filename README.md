# Game Spending Tracker | 遊戲收藏與課金紀錄

一款以個人遊戲收藏管理為出發點的響應式 Web 應用程式，整合實體週邊收藏、遊戲卡面抽取紀錄及每月消費分析。使用原生 JavaScript 與 Cloudflare 的無伺服器服務，支援跨裝置資料同步，不需要自行維護 VM。

`JavaScript` · `HTML5` · `CSS3` · `Cloudflare Workers` · `D1 / SQLite` · `R2` · `SortableJS`

## 功能介紹

| 功能 | 說明 |
| --- | --- |
| 週邊櫥櫃 | 圖片、名稱、分類、購入單價、數量與總價值統計；長按拖曳排序並保存順序。 |
| 滿花紀錄 | 完整橫式卡面、滿花抽數、總抽數及平均抽數。 |
| 每月課金 | 依年月篩選，記錄常用禮包或自行輸入金額，計算月／年總額及年度趨勢。 |
| 響應式介面 | 桌面及手機版，深綠色系與固定寬度導覽圖示。 |
| 雲端儲存 | D1 保存結構化資料，R2 保存圖片；私人部署可搭配 Cloudflare Access。 |

## 公開展示（Demo）

展示版使用獨立的瀏覽器記憶體資料，預載虛構收藏、示意卡面與課金紀錄。可操作新增、編輯、刪除、分類、排序及統計，重新整理頁面即重置。它不使用 Cloudflare 帳號、不存取私人資料庫，也不會將訪客上傳的圖片傳往 R2。

### 本機預覽（不需要 Cloudflare）

在專案根目錄執行以下指令（需安裝 Python 3）：

```bash
python -m http.server 8080 --directory public
```

Windows 也可以使用 `py -m http.server 8080 --directory public`。

開啟 <http://localhost:8080/?demo=1>。

Phosphor Icons 與 SortableJS 由 CDN 載入，因此圖示與實際拖曳功能需要可連線至相應 CDN。

### GitHub Pages

1. 將專案上傳至自己的 GitHub repository，主要分支命名為 `main`。
2. 在 repository 的 **Settings → Pages → Build and deployment → Source** 選擇 **GitHub Actions**。
3. 進入 **Actions → Publish public demo → Run workflow**，執行內附的工作流程。
4. 部署完成後，Pages 設定頁面會顯示公開展示網址。

工作流程只發布 `public/`，並強制啟用展示模式；不會部署 Worker 或要求提供 Cloudflare 憑證。公開網站不可作為私人資料同步版本使用。

## 系統架構

```mermaid
flowchart LR
    Browser[Web browser] --> Access[Cloudflare Access]
    Access --> Worker[Cloudflare Worker]
    Worker --> Assets[Static assets]
    Worker -->|SQL| D1[(D1 database)]
    Worker -->|Images| R2[(R2 bucket)]
    Visitor[Public visitor] --> Pages[GitHub Pages]
    Pages --> Demo[In-memory demo API]
```

私人版本的前端透過 REST API 向 Worker 取得資料與寫入紀錄；圖片另行上傳至 R2，D1 僅保存圖片物件的 key。拖曳排序使用完整的 ID 序列更新 D1 的 `sort_order`；在分類內排序時，保留其他分類原有位置。

## 專案結構

```text
game-spending-tracker/
├── public/
│   ├── index.html              # 頁面與表單骨架
│   ├── styles.css              # 響應式樣式
│   ├── app.js                  # 前端狀態、渲染、事件與 API
│   ├── demo.js                 # 瀏覽器展示模式與範例資料
│   └── demo-assets/             # 自製示意圖，非遊戲原始卡面
├── worker.js                   # Cloudflare Worker API
├── schema.sql                  # D1 初始資料表與預設禮包
├── migrations/                 # 舊版資料庫遷移腳本
├── wrangler.example.toml       # 無私人資訊的部署設定範本
├── package.json
├── .github/workflows/pages.yml # 公開展示自動部署
└── .gitignore
```

## 私人雲端版本：Cloudflare 部署

建議使用支援中的 Node.js LTS。以下指令僅用於自行部署私人版本，GitHub Pages 展示不需執行。

```bash
npm install
npx wrangler login
npx wrangler d1 create game-spending-db
npx wrangler r2 bucket create game-spending-images
```

將 `wrangler.example.toml` 複製為 `wrangler.toml`（Windows CMD：`copy wrangler.example.toml wrangler.toml`），填入自己建立的 D1 database ID。若已存在 D1 或 R2，可直接使用原有資源，不必重建。

全新資料庫初始化及本機開發：

```bash
npx wrangler d1 execute game-spending-db --local --file=./schema.sql
npm run dev
```

確認功能後，若要部署至**全新遠端資料庫**：

```bash
npx wrangler d1 execute game-spending-db --remote --file=./schema.sql
npm run deploy
```

**安全性：** 本專案原本是私人單人應用，Worker 沒有自行實作多使用者驗證或資料隔離。正式開放私人版本前，必須以 Cloudflare Access 保護整個 Worker（包括 API、圖片、production 和 preview URLs），並確認未授權訪客不能讀取或修改資料。不要公開私人 Worker URL、憑證、資料庫匯出檔或真實收藏照片。

既有資料庫不要重跑遷移腳本。`migrations/` 只供缺少對應欄位的舊版資料庫使用；已具有 `quantity` 和 `sort_order` 時不需要執行任何遷移。

## API 摘要

| 方法 | 路徑 | 用途 |
| --- | --- | --- |
| GET | `/api/bootstrap` | 載入所有紀錄及常用禮包 |
| POST / PUT / DELETE | `/api/merch` 或 `/api/merch/:id` | 新增、修改、刪除週邊 |
| PUT | `/api/merch/reorder` | 更新週邊排序，傳入 `{ "ids": [...] }` |
| POST / PUT / DELETE | `/api/cards` 或 `/api/cards/:id` | 滿花卡片管理 |
| POST / PUT / DELETE | `/api/payments` 或 `/api/payments/:id` | 課金紀錄管理 |
| PUT | `/api/packages` | 更新常用禮包清單 |
| POST | `/api/upload/merch`、`/api/upload/card` | 上傳圖片（5 MB 以內） |
| GET | `/api/images/:key` | 讀取圖片 |

## 檢查與限制

```bash
npm run check
```

整理版已檢查 JavaScript 語法、SQLite 初始化與重複初始化時的預設資料，並以隔離瀏覽器測試展示模式的核心流程（週邊數量、排序 callback、卡片新增、兩種課金輸入方式、課金編輯及手機選單）。外部 CDN 在測試環境使用替代物，因此實際長按手勢與 Cloudflare 遠端部署仍需在自己的裝置驗證。

## 第三方資源

- [Phosphor Icons](https://phosphoricons.com/)：介面圖示。
- [SortableJS](https://sortablejs.github.io/Sortable/)：拖曳排序。
- 展示資料與示意圖均為範例，並非實際消費紀錄或遊戲官方素材。

## 開發與協作

本專案為個人開發作品，使用 ChatGPT 協助程式開發、技術問題排解及文件撰寫。

本專案僅供個人收藏管理、消費紀錄及技術交流使用，非遊戲官方服務，亦與遊戲官方無任何合作或隸屬關係。
