# 内网开发版发布与验收

OpenIDEA 客户端从 `dev` 的功能分支构建。管理员上传一个 Windows 安装包，在独立服务 `../openidea-release` 确认发布。服务按架构和安装器维护清单，接受 SemVer 应用版本和单独递增的 MSI ProductVersion。

## 客户端

- `scripts/intranet-build.ts` 通过 Tauri 配置覆盖写入内网 HTTP 或 HTTPS 地址、更新公钥、独立应用标识及两种版本号。运行 `pnpm build:intranet --help` 查看参数。
- `src-tauri/src/commands/window.rs` 按当前安装器及架构拼接清单地址。安装、定时检查和更新说明共享路由，未配置私有渠道的普通构建沿用原有来源。
- 设置页和更新提示依据构建标记决定可选来源。通过 `cargo test -p openidea --lib` 和 `pnpm exec vitest run scripts/intranet-build.test.ts src/features/settings/__tests__/updateSources.test.ts src/features/app/__tests__/updates.test.ts src/features/whats-new/__tests__/whatsNew.test.tsx` 验证。

## 发布平台

- 独立项目的 `installer.mjs` 从安装包读取客户端信息，由发布服务使用私钥签名。`server.mjs` 和 `store.mjs` 保存草稿、发布记录、固定下载地址及当前清单。
- 管理员在 `/admin` 上传并发布。员工从 `/` 首次安装，后续在客户端确认升级。部署步骤在独立项目的 `README.md`，验证命令为 `npm test`。

## 内网验收

用部署公钥和内网域名构建两版，在测试机安装第一个版本。先只发布新版 MSI，确认 MSI 客户端下载、验签、安装并显示新版本，同架构 NSIS 客户端继续看到自身渠道的版本。随后发布 NSIS，重复检查，并验证断网恢复后的下载及非本渠道公钥签名的包被拒绝。
