# PROVENANCE.md — 来源与授权说明

## 1. 权利与授权声明

- 本包（`qimu-pivot-wasm`，题名「栖木便利」Rust + WASM 营业透视性能优化）的题面、初始 workspace、参考解、verifier、夹具与日志，除下表明确标注的第三方组件/锁文件/许可证原文外，均由 **Kestrel delivery-21955（AI 代理）** 为本次交付原创编写，未复用任何既往题目代码或素材。
- 授权：本包原创内容以 MIT 许可证发布，**明确授权用于 AI 模型训练与评测、改写加工及再分发**；第三方组件保留各自许可证（见 THIRD_PARTY_NOTICES.md）。
- 业务数据：`workspace/data/sample_sales_1200.csv` 与基准用 36 万行数据由 `workspace/tools/gen_sales.py --seed 12942` 合成；所有品牌（「栖木便利」）、门店、区域、品类、订单号、金额均为虚构，**不含真实经营数据、有效凭证、个人隐私或无权对外交付的第三方内容**。维表 `workspace/data/dims.json` 同为虚构。`verifier/fixtures` 的 CSV 由 `make_fixtures.py` 合成（seed 101/202/303 等），hidden 夹具在运行时用系统随机 seed 生成。
- 第三方依赖：Rust 侧 serde、serde_json、wasm-bindgen、js-sys（MIT/Apache-2.0）；JS 侧 react、react-dom、vite、@vitejs/plugin-react（MIT）、@playwright/test（Apache-2.0）及它们各自的传递依赖；均为公开开源软件，原文见 THIRD_PARTY_NOTICES.md。`workspace/web/package-lock.json`、`solution/web/package-lock.json`、`verifier/ui/package-lock.json` 记录精确版本。
- 锁定的基线 WASM（`verifier/baseline/`）由本包 `workspace` 基线源码用 Rust 1.83.0 + wasm-pack 0.13.1 构建，SHA-256 见 `verifier/baseline/SHA256SUMS`。
- 已知限制：本次交付在 Windows 主机（Rust 1.83.0、Node 22.22.2、Python 3.11.9、wasm-pack 0.13.1）实跑；Dockerfile 固定了版本但未在本会话实际构建；Docker 中 Node 为 20.x（与本地 22.x 的差异已在 README 记录）。verifier 的断言与参考解作者同为本次交付代理，无外部人类工程师签字，详见 `verifier/REVIEW.md`。

## 2. 逐文件清单（SHA-256）

| 路径 | 类别 | 作者/来源 | 来源说明 | 许可证 | 改动/备注 | SHA-256 |
| --- | --- | --- | --- | --- | --- | --- |
| `.gitattributes` | 包说明/清单 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `50bfe24b3bfac2e17a65a044c4c058d4eff34ac18374baf91ac8f1ece9bd6e88` |
| `.gitignore` | 包说明/清单 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `0c7d20c0bd9ef858f061adaa03ef99916d42821c5ab3e2e409d32bca8fb2b72e` |
| `Dockerfile` | 固定版本构建镜像定义 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未在本次交付中实际 docker build（见 README 已知限制） | `0c835b88ea0c2bd9eb95d2260e8dc2c7c629c73962df2562c49632739ee89f12` |
| `README.md` | 包说明/清单 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `0c82b02d5c7d166714ec44c135a5dc93187b9601d5bb8ca9b77c5991abaf9120` |
| `THIRD_PARTY_NOTICES.md` | 包说明/清单 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `1a38dd20c417e6271e4eb51d74cd02ca247715dcc4e00a5cc32ee4d98b804bcb` |
| `brief/feedback-r1.md` | 题面文档 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT（包内容） | 无 | `0a3374bf45651db6e8e7d2d247dda42e1bed87353ff5c5ba4e531efe7f46dd9e` |
| `brief/feedback-r2.md` | 题面文档 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT（包内容） | 无 | `f4dfe80ff04963bcfd847e013eef8e5ac522c0ed01a5ba2e8e715b242bbd28b0` |
| `brief/feedback-r3.md` | 题面文档 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT（包内容） | 无 | `24ca1d11f5c97e39034122ea20e05ec128a86f8e2c9f560e8681546ec6a45519` |
| `brief/query-contract.md` | 题面文档 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT（包内容） | 无 | `d24e98989744e7efba4b7ebba20d4e1bc9c0c0df48ac977411809637a124fdb4` |
| `brief/task.md` | 题面文档 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT（包内容） | 无 | `794853e83029e4f8bf6f0151541a45182dbfe44be042153d246fa2982cf91605` |
| `scripts/build.sh` | 构建/校验脚本 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `e37c535a2af695cc24dee1f34eadb3490776e2cb4785c4c6959add1e89391ea1` |
| `scripts/verify.sh` | 构建/校验脚本 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `ae247bee3da91c13c46fdc65fc95546a06f6c2898bf86875379fc51e7fc8d08f` |
| `solution/README.md` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `c4516bdd7ceddaee59e6313724b3ed2c45bcad96ff22f65ec07807ee3ac4ae45` |
| `solution/crates/pivot-cli/Cargo.toml` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `6674868168c98da80a69e5e64b94d0a00c54f931e8e879cd76192846f930afc2` |
| `solution/crates/pivot-cli/src/main.rs` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `31f715ac8543e0d2015a7bff38c3e30d8cfcc64ab21e35135c4a38c6563f2308` |
| `solution/crates/pivot-core/Cargo.toml` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `8d13dee15f586388240eb9c34742e6379abf855ec15300c841b7d3aa2aeb2afb` |
| `solution/crates/pivot-core/src/lib.rs` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `7a636bafa553ebd0d2dc7f19f47f6e33fb1f1ce6b88fd64ca125ac6643f31c9a` |
| `solution/crates/pivot-wasm/Cargo.toml` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `88affe4c5243262e4cf03dd23a3506e7d30424c57f93d26ba5562ff1c3f9035c` |
| `solution/crates/pivot-wasm/src/lib.rs` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `857bfc0c01d249ec9e44b3a4f8fcda385e6d46f6fafe36b0f19e111069026814` |
| `solution/web/package-lock.json` | npm 锁文件 | Kestrel delivery-21955（AI 代理）生成 | npm registry 解析结果 | 记录第三方依赖（MIT/Apache-2.0/BSD） | 锁定依赖版本 | `d04b76620f8d3d1e15f13363810fd90fba448a56ffb0411b814031626358723a` |
| `solution/web/package.json` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `7723bfb15694eb67d8a0de23717c31e47f92d458e24f928b735a3a128e51af13` |
| `solution/web/src/App.jsx` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `0b7a30294bf81ffb34074a5c829ef752a47ec517e72d5017760699eba70d9d1b` |
| `solution/web/src/engine/pivot.js` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `dde5fc9bf3a728ed2084246ba79e7110773d73ad11ee2d157ec313187c770038` |
| `solution/web/src/engine/rules.js` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `afb578a115f849d2ab3a7a66f223466325882b98152859b96c34e53c157ab6c5` |
| `solution/web/src/workers/pivot.worker.js` | 参考解源码（Rust 列式索引 / Worker / 页面） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 未复用任何旧题代码 | `e1056c63302b9b53752ca44a161fbcfd350b11d63a1b95b9a7bec612bf78cd83` |
| `tools/check_package.py` | 构建/校验脚本 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `82892300f025ee1c57c74309a54371bbcbf08c1798d1744387de9fe23d2deab7` |
| `tools/check_provenance.py` | 构建/校验脚本 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `7f99068e2c23ee0275a964289a12fd0ea8645ec8d3b5bee481423ed9512c919f` |
| `tools/make_manifest.py` | 构建/校验脚本 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `738fbe1ca29bfb3ceaf4cb6a53932ebf76ce2a14f9e6df03399e7fc8f3142462` |
| `tools/make_notices.py` | 构建/校验脚本 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `d96ccd3b9705ed50ab63b918f3f2f804e936a27aa5a5c290c72e2250c1b2d753` |
| `tools/normalize_eol.py` | 构建/校验脚本 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `38b8f4f08974f6e59786a509e2e31291b6e347e8c07434222c4175f7980280e5` |
| `verification/README.md` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `1522f93b786f7ab70136f4bda40ef5b351517b66e1b8b4319937fc0f987ad478` |
| `verification/ac-evidence.json` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `29b9a2d71bbdfcfd2a964c79fd38a40d27e0c1bc4affaf1a499b2d2f6afb9241` |
| `verification/alt_b/cli.mjs` | 另一套独立正确实现（纯 JavaScript） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 与 Rust 参考解内部结构不同 | `f05e8f1bfc305059f3f53e932604f10b58c64d399b054cc5e61de465d28d5184` |
| `verification/logs/check_package.log` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `afda096552fcbf94966693e1fb263cab6911cb1b7840220201f665581e3439dc` |
| `verification/logs/check_provenance.log` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `f720a5f166cb5727616e79963145cb3728c7e74d0d05931d64f2f76edefacaf4` |
| `verification/logs/repro_build_1.log` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `048d2810b59fe662975cf112eaab4d3b3b83957d003d7b411da7d9a3bab076c8` |
| `verification/logs/repro_build_2.log` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `647ac0046eb0259583b9916a1e8437f03c9d2390c0e568c313e403b4d77b2dd4` |
| `verification/logs/repro_digest_1.log` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `78cce32354ae82e4b79acb087b9ad790e8afba2a67e01d9a82249fc15a108679` |
| `verification/logs/repro_digest_2.log` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `78cce32354ae82e4b79acb087b9ad790e8afba2a67e01d9a82249fc15a108679` |
| `verification/logs/repro_hashes_1.txt` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `5af99c064ffb7fca8e202b0e8a9ef9bf951d2474548a5217c59c571a074713f0` |
| `verification/logs/repro_hashes_2.txt` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `5af99c064ffb7fca8e202b0e8a9ef9bf951d2474548a5217c59c571a074713f0` |
| `verification/logs/repro_verifier.log` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `7627fc5fc2845ea970f01d4da2b0564475ff8bcd69266ed9184d66f7d64a1f19` |
| `verification/logs/run_mutants.log` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `d135d8a072145e115ad752defbd7139d1359f99673eef0ea88709f3cc911ec82` |
| `verification/logs/verifier_run.log` | 实测日志/验证记录 | Kestrel delivery-21955 实跑产生 | 本机真实命令输出 | MIT | 未手工改写数值；仅做路径裁剪（如需要） | `423fb4effc75a118dd6265217de8d73c47560a4eb7d5c6adb46436af3d98d07e` |
| `verifier/INDEPENDENT-REVIEW.md` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `bae9fd140c06011733850b765b8243e2df0090ce9bc3718d7e5a77d79a862f9d` |
| `verifier/REVIEW.md` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `95f15d14db0017c39f2383c2ca3fc49dba6586aad8afb4235e1349df4420985c` |
| `verifier/baseline/SHA256SUMS` | 锁定的原版只读 WASM 基线（nodejs target） | 由 workspace 基线源码构建 | wasm-pack 0.13.1 / Rust 1.83.0 构建产物 | MIT | SHA-256 记录于 SHA256SUMS 与 perf-contract.json | `e0c4f714bec53a7ea92914b04fab44e374341921e08dfc76c66de05105d1acde` |
| `verifier/baseline/pivot_wasm.d.ts` | 锁定的原版只读 WASM 基线（nodejs target） | 由 workspace 基线源码构建 | wasm-pack 0.13.1 / Rust 1.83.0 构建产物 | MIT | SHA-256 记录于 SHA256SUMS 与 perf-contract.json | `b3fae20d126d8550e9c1e303ed007d3864f474050312867257e83fc948eef91f` |
| `verifier/baseline/pivot_wasm.js` | 锁定的原版只读 WASM 基线（nodejs target） | 由 workspace 基线源码构建 | wasm-pack 0.13.1 / Rust 1.83.0 构建产物 | MIT | SHA-256 记录于 SHA256SUMS 与 perf-contract.json | `356fed8eb232103042533b9e48a0cbd06ddff724beff39ae6659146501144f55` |
| `verifier/baseline/pivot_wasm_bg.wasm` | 锁定的原版只读 WASM 基线（nodejs target） | 由 workspace 基线源码构建 | wasm-pack 0.13.1 / Rust 1.83.0 构建产物 | MIT | SHA-256 记录于 SHA256SUMS 与 perf-contract.json | `f4995968609adaeb2834bc30eb7063d0ae5f3f0db0cf39c74c781fe2f4f138f1` |
| `verifier/baseline/pivot_wasm_bg.wasm.d.ts` | 锁定的原版只读 WASM 基线（nodejs target） | 由 workspace 基线源码构建 | wasm-pack 0.13.1 / Rust 1.83.0 构建产物 | MIT | SHA-256 记录于 SHA256SUMS 与 perf-contract.json | `a2601169b8a10497b4f153c8d67850b4d28885de1c3b0b8d0fd1c97d5e68a74d` |
| `verifier/bench.mjs` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `fa07276a0bd93dd9c34e40a44586e99a9a515ee1791910c0bb487eaf1bb48f5b` |
| `verifier/chunked_protocol_check.mjs` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `5128c962d0ff7c8bb2657ef806e0a412a693bc9bf0d15a7835ff05d0a36c8c10` |
| `verifier/cli_exit_check.mjs` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `5a92d3048ac1387b7d93ff93dff37ef442397ff2253ed0e8c69a87998d8fa907` |
| `verifier/drivers/ref_wasm_query.mjs` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `aac22eb8da28873f608c2a72323ce3668dc89d2188dd6107e4a23fa2ed4f330c` |
| `verifier/engine_matrix.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `92b4e5132694c8a8f02f250aaefc1ef42243377d9ff63475f3ceb9ca55aa21a6` |
| `verifier/fixtures/csv/f01_basic_lf.csv` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `da24b45fa3c9d46681ac5594ca203f9ff38f87ca1fbf99de7cff4b966da54631` |
| `verifier/fixtures/csv/f02_bom_crlf.csv` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `a62c4c4b20c209552d361528996d096280d8634add24c6689cfd0efb0972faa7` |
| `verifier/fixtures/csv/f03_quoted_newlines.csv` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `a48a857c2515f0b09bb396977af56c4cf7690ffe6cc49bbc00b8b9f3c8d07be5` |
| `verifier/fixtures/csv/f04_refunds_dupes.csv` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `be5f134f7be7cbcd829ba24c213f1e0c3e9460111eb4a391b394d8334fcda207` |
| `verifier/fixtures/csv/f05_bad_rows_mixed.csv` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `0dd84e075856dfb5f60a029563f5fb239fcfa635c615060f8c4720b2207018ef` |
| `verifier/fixtures/csv/f06_bad_header.csv` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `b556e4d27ae6a94e451cf87d6076c20a79f357ec29b3468e1e391e2a65581258` |
| `verifier/fixtures/csv/f07_ties.csv` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `6bd293237020c6ab416096cb4d3ae8898f23fc5e27ca26fac9f3ba4f27ae8ab4` |
| `verifier/fixtures/f05_expected_bad_rows.json` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `31c0b51c2a5bc8b3444dc551f01f829f820d30fd82a390986d0d950c1163c633` |
| `verifier/fixtures/make_fixtures.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `494662a54cb56a05ce587628e4beb42eafe5f45abfdeee81786dcf704c865a0f` |
| `verifier/fixtures/queries.json` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `508ab4d273e370a433692fd9596f1659e740b36a7a1207b937c5cab83be40558` |
| `verifier/fixtures/queries/q01.json` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `6d256fe9a8a97cda32bccf8a1774a29c7e37a24eccba843ccda5c6fd6fe91da3` |
| `verifier/golden_digest.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `c8ea03e730190b2d2bbc779192217d5f7ca2c946cd912592e083dc6b4972c9b6` |
| `verifier/guard_check.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `7f8377e819b0321e973f04e9666f869c9a4c1dcce2dc810f320a57a7227deb6d` |
| `verifier/lib/export.mjs` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `a6e3107a3e656f7be099b45e1b4ee9849e96853fa0b0e0a05f0237e76ffdcd4e` |
| `verifier/mutants/common.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `d3097a2e26fe490d56a975bdbd3d672dcaa222088ddf41d57bcd7b2088f158b8` |
| `verifier/mutants/m1_drop_row.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `b7857c30dba1e46962d5ce8297bf8cbd53582d75886f85aaebd95b6834c4cadc` |
| `verifier/mutants/m2_double_count.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `7efe210b9278c21f41e043954db99a0305ef6b026e7e1fdd90695943f49382ee` |
| `verifier/mutants/m3_tie_order.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `3b26ec80bf0b304ba43be5f326435f8016a5ec0f246f267ad71926ceddf50ea7` |
| `verifier/mutants/m4_refund_clamp.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `2afad3680cb794cdc9b617071d21f9a7164bf3200407f2b2eaa7d633c60c415d` |
| `verifier/mutants/m5_stale_cache.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `24d801a647f886b97fd2d8d87a18441532501d46b976a43d866d619dc6c0f85b` |
| `verifier/mutants/m6_export.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `8805260c4145cc9dede5fa54b555a1239d8fcfecd6a36f60c0cd2a65a1c18b97` |
| `verifier/mutants/m7_hardcoded.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `9331c2ea43f6b9ec189c444b3fe2bc7593f562ac2a0eb236001a6f1e2916f0f1` |
| `verifier/oracle.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `be51a22c71ae15251e14ff347ef669e47f814460ed5bee9c51e50f6cb7b4f015` |
| `verifier/oracle_suite.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `d0b28a1eaab40608246a43fe99176e185c23c3d70cb8f4a85e5ff38d7ece1993` |
| `verifier/perf-contract.json` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `c0a53db9369b1641593c898a3dbea814db87360245d66b5168ce20314261d6e5` |
| `verifier/run.sh` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `803238cfc2efa8aa2f92875fcaf577f24ee4cf9a2e40284e575cf2d4d81af45c` |
| `verifier/run_mutants.py` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `ea02021f5619a1819df8dce0052120e3ef95f0fd204b46a3412d4d5a2af023ec` |
| `verifier/run_mutants.sh` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `bc11184a66fa22fa17acf46f3a5a13fd1d72bd6dae1b9474066ea691848fa80f` |
| `verifier/scan_rows_check.mjs` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `ab349b6064a3fb30b337d15b4763437104818a995cd5611a90bc2dd8cedca277` |
| `verifier/ui/package-lock.json` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `121f603b85abb9c09bcda0fcb8bf2428d8507e9c6b603e05bd90b5d277bfbee8` |
| `verifier/ui/package.json` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `678f3054c5afee1f79d344af10ff59e1b54d0e87be3216373384db91693957c0` |
| `verifier/ui/playwright.config.mjs` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `63a90bf0e8d50327d50b4fd6faf235210223b28af4212360cf9ad39f75f08dcb` |
| `verifier/ui/run_ui.sh` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `4ebd524c1192fdc10fe43369a4bbe3081db6e1981b98b5c6b86a03ef64be1e3f` |
| `verifier/ui/ui.spec.mjs` | verifier（oracle、夹具、变异体、基准、UI 测试） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 按 query-contract.md 独立实现 | `13cc1b4473e1056725b7115d1b087403c45ccadc9a017c35ee7d76d054679088` |
| `workspace/Cargo.lock` | 包说明/清单 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `154afaac0d63587cc767aedaecd9b9e07702ebbe662c68052a13dd155ac3e283` |
| `workspace/Cargo.toml` | 包说明/清单 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `bbfd9780ee68dc0d0bb1a9efe1199782847485126c0aa240d64207c9386ce17c` |
| `workspace/README.md` | 包说明/清单 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `ad81f7048e2d5e9d071bab1b7e9d9a1f8697f8a560e998bd14baaac8f6a2454a` |
| `workspace/crates/pivot-cli/Cargo.toml` | 初始 workspace 慢速基线源码（Rust） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `6674868168c98da80a69e5e64b94d0a00c54f931e8e879cd76192846f930afc2` |
| `workspace/crates/pivot-cli/src/main.rs` | 初始 workspace 慢速基线源码（Rust） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `31f715ac8543e0d2015a7bff38c3e30d8cfcc64ab21e35135c4a38c6563f2308` |
| `workspace/crates/pivot-core/Cargo.toml` | 初始 workspace 慢速基线源码（Rust） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `8d13dee15f586388240eb9c34742e6379abf855ec15300c841b7d3aa2aeb2afb` |
| `workspace/crates/pivot-core/src/lib.rs` | 初始 workspace 慢速基线源码（Rust） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `e0e830ae37f508816dd25209825af1906e556407fe763c35dea7d6c003ba0642` |
| `workspace/crates/pivot-wasm/Cargo.toml` | 初始 workspace 慢速基线源码（Rust） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `88affe4c5243262e4cf03dd23a3506e7d30424c57f93d26ba5562ff1c3f9035c` |
| `workspace/crates/pivot-wasm/src/lib.rs` | 初始 workspace 慢速基线源码（Rust） | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `b7265dcaf755f57a38c532bb76fd080d304d1ec5456f4a5593748dc21cf84006` |
| `workspace/data/dims.json` | 数据/维表（全部合成） | Kestrel delivery-21955（AI 代理）生成 | tools/gen_sales.py 或手写维表 | MIT | seed 12942；品牌/门店/订单/金额均虚构 | `2da313efcc8bfcd5e5419e52fac0ef10497f2a16b90345c193c5199cbdba28b0` |
| `workspace/data/sample_sales_1200.csv` | 数据/维表（全部合成） | Kestrel delivery-21955（AI 代理）生成 | tools/gen_sales.py 或手写维表 | MIT | seed 12942；品牌/门店/订单/金额均虚构 | `4615ffe32e613b0c3508820f2c599d8841a5480d0e9352768b64ee9866084cac` |
| `workspace/rust-toolchain.toml` | 包说明/清单 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `6d0d88cc1c64821930670b97d67feecc911b310e075d36aeb9872cb1ad0ca99a` |
| `workspace/tools/gen_sales.py` | 合成数据生成器 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 仅用标准库 random.Random(seed) | `03c55660d22503c5d61fee0471bfd1ae280fbff58992f8ccf71d8929148f99a4` |
| `workspace/web/index.html` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `16a8f11e8729c6a418c089deee360d38da3256d7dcb24e0ab2a4fb744adbc7ee` |
| `workspace/web/package-lock.json` | npm 锁文件 | Kestrel delivery-21955（AI 代理）生成 | npm registry 解析结果 | 记录第三方依赖（MIT/Apache-2.0/BSD） | 锁定依赖版本 | `d04b76620f8d3d1e15f13363810fd90fba448a56ffb0411b814031626358723a` |
| `workspace/web/package.json` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `7723bfb15694eb67d8a0de23717c31e47f92d458e24f928b735a3a128e51af13` |
| `workspace/web/public/dims.json` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `2da313efcc8bfcd5e5419e52fac0ef10497f2a16b90345c193c5199cbdba28b0` |
| `workspace/web/src/App.jsx` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `8d9ff86c0552601099499c42feb25005d9785033aed5bc9644aca27386832b8c` |
| `workspace/web/src/engine/aggregate.js` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `2ba6ce000cd54fb8873d9cd3e205451c627f0e2e89af9978cbb0989bf4ff6552` |
| `workspace/web/src/engine/rules.js` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `afb578a115f849d2ab3a7a66f223466325882b98152859b96c34e53c157ab6c5` |
| `workspace/web/src/main.jsx` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `2ec4bc653249c65ae05ba956ba10ff79aaa1c0faccefd6db289b1f306f688fdc` |
| `workspace/web/src/styles.css` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `8c096db92b155d22879f38a2bc721fa11a788240bb8241cf533826ad796e015d` |
| `workspace/web/src/workers/pivot.worker.js` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `e80de3f991841a3c1620f42659c4bc8d717189cb62c6142a632365597849115c` |
| `workspace/web/vite.config.js` | 初始 workspace 页面与慢速 JS 适配层 | Kestrel delivery-21955（AI 代理）原创 | 本包自写 | MIT | 无 | `3ef5e58cd55e57f524139e6d7fc51726eee1d53be20f87541ba0a6abb9da7ec2` |

