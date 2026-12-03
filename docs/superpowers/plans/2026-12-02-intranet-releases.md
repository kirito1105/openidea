# 内网开发版发布与验收

OpenIDEA 内网客户端从 `dev` 构建。管理员可以把 Windows 安装包和 Markdown 更新说明一起传到内网，在独立服务 `../openidea-release` 核对后发布。服务按架构和安装器维护清单，接受 SemVer 应用版本和单独递增的 MSI ProductVersion。

## 客户端

- `scripts/intranet-build.ts` 通过 Tauri 配置覆盖写入内网 HTTP 或 HTTPS 地址、更新公钥、独立应用标识及两种版本号。运行 `pnpm build:intranet --help` 查看参数。
- 在构建命令末尾追加 `--notes <更新说明.md>`，会在 `release/bundle/` 下生成发布 ZIP。已有两个安装包时，把原名 EXE 和 MSI 放在同一目录，执行 `pnpm package:intranet --version 0.1.57-dev.6 --arch x64 --from <目录> --notes <更新说明.md>`，即可在该目录生成 `OpenIDEA-Dev_0.1.57-dev.6_windows-x64.zip`。支持 `x64` 和 `arm64`。
- `src-tauri/src/commands/window.rs` 按当前安装器及架构拼接清单地址。安装、定时检查和更新说明共享路由，未配置私有渠道的普通构建沿用原有来源。
- 设置页和更新提示依据构建标记决定可选来源。通过 `cargo test -p openidea --lib` 和 `pnpm exec vitest run scripts/intranet-build.test.ts src/features/settings/__tests__/updateSources.test.ts src/features/app/__tests__/updates.test.ts src/features/whats-new/__tests__/whatsNew.test.tsx` 验证。

## 发布平台

- 独立项目的 `installer.mjs` 从安装包读取客户端信息，由发布服务使用私钥签名。`server.mjs` 和 `store.mjs` 保存草稿、发布记录、固定下载地址及当前清单。
- 管理员在 `/admin` 导入一个 ZIP，核对 EXE、MSI 和可编辑的更新说明。确认发布后，两个渠道一起更新。ZIP 根目录存放原名 EXE、以 `_en-US.msi` 结尾的 MSI 和 UTF-8 的 `RELEASE_NOTES.md`。员工从 `/` 首次安装，后续在客户端确认升级。部署步骤在独立项目的 `README.md`。

## 内网验收

用部署公钥和内网域名构建两版，在测试机安装第一个版本。先只发布新版 MSI，确认 MSI 客户端下载、验签、安装并显示新版本，同架构 NSIS 客户端继续看到自身渠道的版本。随后发布 NSIS，重复检查，并验证断网恢复后的下载及非本渠道公钥签名的包被拒绝。
