# BinWhere

[English](#english) · [中文](#中文)

<a id="english"></a>

BinWhere is an AI recycling guide and islandwide drop-off map for Singapore. Snap a photo or type an item, and it tells you where the item goes (the Blue Bin, a BCRS return point for drink containers, e-waste, textile and donation points, or general waste), what to do before you drop it off, and where the nearest drop-off point is.

Answers come from large language models through TokenHub on Tencent Cloud: Tencent's `hy4-flash` for typed items and Moonshot AI's Kimi (`kimi-k3.1-pro-highspeed`) for photos.

- Website: <https://binwhere.sg>
- Islandwide 3D Map (15,237 drop-off points + walking routes): <https://binwhere.sg/map>
- Item & Planning Area Guides: <https://binwhere.sg/items> · <https://binwhere.sg/areas>
- 2026 Singapore Recycling Access Report: <https://binwhere.sg/reports/singapore-recycling-access-2026>
- iPhone app: [BinWhere on the App Store (Singapore)](https://apps.apple.com/sg/app/binwhere/id6816734145)

AI classification answers in English, 中文, Bahasa Melayu and தமிழ். No account, no ads.

## What is in this repository

| Path | Contents |
| --- | --- |
| `app/` | Next.js website (`/`, `/map`, `/items`, `/areas`, `/benchmark`, `/mcp`, `/reports/...`), geo snapshots (`app/data/geo-snapshot`), open benchmark runner (`app/scripts/benchmark`) and production API (`/api/v1`, `/api/v2`, `/api/mcp`) |
| `mobile/` | Expo (React Native) iPhone app and self-hosted vector map assets |
| `packages/core/` | `@binwhere/core`: shared types, recycling categories, BCRS rules, translations and the frozen API contracts |
| `packages/mcp/` | `@binwhere/mcp`: offline `stdio` and HTTP MCP server for Singapore recycling guidance and 15,000+ drop-off points |

## Running it locally

Use the Node.js version in `.nvmrc`.

```bash
cd packages/core && npm ci
cd ../../app && npm ci && npm run prebuild && npm run dev
```

`npm run prebuild` unpacks the verified recycling-point snapshot in `app/data/geo-snapshot` and stages the self-hosted MapLibre Web 3D map assets without going online. To refresh the point datasets from upstream public sources, run `npm run data:refresh` inside `app/`. Classification needs a TokenHub API key, `TOKENHUB_API_KEY`, in `app/.env`.

After the core step, the iPhone app builds with `cd mobile && npm ci && npm run ios` (Xcode and CocoaPods; Expo Go is not supported). It talks to `https://binwhere.sg` by default.

## Data and licences

The source code in this repository is licensed under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`).

The AGPL-3.0 licence does **not** cover the following non-code assets, for which **all rights are reserved**:

- **Brand assets**: the BinWhere name, logo and app icons (`app/public/icons/`, `mobile/assets/icon-1024.png`).
- **Original editorial content**: long-form guides, reports and item articles under `app/src/data/media/articles/`, `app/src/data/seo-items.ts` and their projected copies in `packages/mcp/data/guides.json`.

Bundled datasets under `app/data/geo-snapshot/` and derived statistics are published for transparency, reproducibility and public use, and **remain subject to their respective upstream licences and ownership** rather than AGPL-3.0:

- **Blue Bins (12,578), E-Waste (675) and Reuse / Donation Channels (75)**: NEA datasets on [data.gov.sg](https://data.gov.sg), licensed under the [Singapore Open Data Licence](https://data.gov.sg/open-data-licence).
- **BCRS Return Points (1,483) and Textile Bins (426)**: public location data fetched from NEA's [recycle.gov.sg](https://www.recycle.gov.sg) (BCRS return points operated under BCRS Ltd.; textile bins operated by Cloop).
- **Planning Area Boundaries (32 URA Planning Areas)**: URA Master Plan 2025 Planning Area Boundary dataset via [data.gov.sg](https://data.gov.sg) (Singapore Open Data Licence).
- **Basemap tiles, trees and walking routes**: derived from OpenStreetMap and Protomaps (`ODbL-1.0`), with full sources, hashes and build methods published at <https://binwhere.sg/data-license>.

BinWhere is an independent project and is not affiliated with or endorsed by NEA, BCRS Ltd., Cloop or URA. If you are an upstream data publisher or operator and would like attribution updated or a bundled snapshot removed, please open an [issue](https://github.com/ichoyb/binwhere-sg/issues) or reach out via the contact in [SECURITY.md](SECURITY.md).

## Issues and contributions

Bug reports, wrong answers and missing or outdated recycling points are welcome as [issues](https://github.com/ichoyb/binwhere-sg/issues). Development happens in a private repository and this one is a filtered copy, updated after releases, so pull requests are not merged here. To propose a change, please open an issue first.

Please report security problems privately; see [SECURITY.md](SECURITY.md).

---

<a id="中文"></a>

# BinWhere（中文）

BinWhere 是新加坡的 AI 回收指南与全岛回收点地图。拍一张照片或输入物品名称，它会告诉你这件东西该去哪里（蓝色回收桶、饮料容器押金退还点、电子垃圾、旧衣与捐赠点，或一般垃圾），投放前要怎么处理，以及最近的投放点在哪里。

回答由腾讯云 TokenHub 上的大语言模型生成：文字用腾讯的 `hy4-flash`，照片用月之暗面的 Kimi（`kimi-k3.1-pro-highspeed`）。

- 网站：<https://binwhere.sg>
- 全岛 3D 回收地图（15,237 个点位 + 步行路线）：<https://binwhere.sg/map>
- 物品与 32 规划区指南：<https://binwhere.sg/items> · <https://binwhere.sg/areas>
- 《2026 新加坡回收可达性报告》：<https://binwhere.sg/reports/singapore-recycling-access-2026>
- iPhone App：[App Store（新加坡）上的 BinWhere](https://apps.apple.com/sg/app/binwhere/id6816734145)

AI 识别支持英文、中文、马来文和泰米尔文。无需注册，没有广告。

## 仓库内容

| 路径 | 内容 |
| --- | --- |
| `app/` | Next.js 网站（`/`、`/map`、`/items`、`/areas`、`/benchmark`、`/mcp`、`/reports/...`）、点位快照（`app/data/geo-snapshot`）、公开评测工具（`app/scripts/benchmark`）和生产 API（`/api/v1`、`/api/v2`、`/api/mcp`） |
| `mobile/` | Expo（React Native）iPhone App 与自托管矢量地图资源 |
| `packages/core/` | `@binwhere/core`：共享类型、回收类别、BCRS 规则、多语言文案和冻结的 API 契约 |
| `packages/mcp/` | `@binwhere/mcp`：离线 `stdio` 与 HTTP MCP 服务，提供新加坡回收规则与 15,000+ 回收点查询 |

## 本地运行

使用 `.nvmrc` 指定的 Node.js 版本。

```bash
cd packages/core && npm ci
cd ../../app && npm ci && npm run prebuild && npm run dev
```

`npm run prebuild` 会在离线状态下展开 `app/data/geo-snapshot` 中的回收点快照，并准备好自托管 Web 3D 地图资源。如需从上游公开源重新抓取点位数据，可在 `app/` 下运行 `npm run data:refresh`。识别功能需要在 `app/.env` 中设置 TokenHub 的 API key：`TOKENHUB_API_KEY`。

完成 core 那一步后，iPhone App 用 `cd mobile && npm ci && npm run ios` 构建（需要 Xcode 和 CocoaPods，不支持 Expo Go），默认连接 `https://binwhere.sg`。

## 数据与许可

本仓库的源代码采用 [GNU Affero General Public License v3.0](LICENSE)（`AGPL-3.0-only`）授权。

以下非代码资产**不受 AGPL-3.0 授权覆盖，保留全部权利（All Rights Reserved）**：

- **品牌资产**：BinWhere 的名称、标志与 App 图标（`app/public/icons/`、`mobile/assets/icon-1024.png`）。
- **原创编辑内容**：`app/src/data/media/articles/`、`app/src/data/seo-items.ts` 中的原创长文指南、专题报告和物品说明，以及其在 `packages/mcp/data/guides.json` 中的对应投影文本。

`app/data/geo-snapshot/` 中的点位快照及相关统计数据为便于透明复现和公共使用而公开，**其权属与许可仍归原数据发布方所有，不受 AGPL-3.0 覆盖**：

- **蓝色回收桶（12,578）、电子垃圾（675）与旧物捐赠 / 再利用渠道（75）**：NEA 在 [data.gov.sg](https://data.gov.sg) 发布的数据集，适用[新加坡开放数据许可（Singapore Open Data Licence）](https://data.gov.sg/open-data-licence)。
- **BCRS 饮料容器退还点（1,483）与旧衣回收箱（426）**：来自 NEA 官方 [recycle.gov.sg](https://www.recycle.gov.sg) 公开点位数据（BCRS 退还点由 BCRS Ltd. 运营，旧衣回收箱由 Cloop 运营）。
- **规划区边界（32 个 URA 规划区）**：URA Master Plan 2025 边界数据集，来自 [data.gov.sg](https://data.gov.sg)（新加坡开放数据许可）。
- **地图底图、树木与步行路网**：衍生自 OpenStreetMap 与 Protomaps（`ODbL-1.0`），完整来源、校验哈希与构建方法见 <https://binwhere.sg/data-license>。

BinWhere 是独立项目，与 NEA、BCRS Ltd.、Cloop、URA 等机构没有隶属或背书关系。如原数据发布方或运营方需要调整署名方式或移除仓库中的打包快照，请通过 [Issues](https://github.com/ichoyb/binwhere-sg/issues) 或 [SECURITY.md](SECURITY.md) 中的联系方式告知处理。

## Issue 与贡献

欢迎通过 [Issues](https://github.com/ichoyb/binwhere-sg/issues) 反馈程序错误、不对的识别结果，或缺失、过时的回收点。开发在私有仓库进行，本仓库是它的过滤副本，在发布后更新，因此这里不合并 Pull Request；如果想提议修改，请先开一个 Issue。

安全问题请私下报告，见 [SECURITY.md](SECURITY.md)。
