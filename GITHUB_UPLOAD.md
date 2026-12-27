# 上传到 GitHub 完整指南

本指南假设你已经在本地拿到完整的 `dsh-bili-live` 仓库目录。下面的命令都在该目录内执行。

> 仓库中**不要**上传：`node_modules/`、`.npm-cache/`、`package-lock.json`、`.env`、B 站 Cookie、API Key、`bili-live-data/`、日志、截图或任何运行时记忆。仓库的 `.gitignore` 已经排除了这些文件，提交前仍请用 `git status` 再确认一次。

## 1. 上传前检查

```powershell
cd dsh-bili-live
npm install --ignore-scripts
npm run check
npm test
```

`npm test` 不联网，只验证 bundle 导入、9 个工具注册和生命周期清理。如果需要验证 Python 环境：

```powershell
python scripts/check_env.py
```

不要把 `.env`、Cookie、API Key 或 `bili-live-data/` 加入暂存区；第 3 步初始化 Git 后会再用 `git status --short --ignored` 确认一次。

> 如果 PowerShell 报“禁止运行脚本”并指向 `npm.ps1`，可以改用 `npm.cmd`，例如 `npm.cmd install`、`npm.cmd run check`、`npm.cmd test`。

## 2. 在 GitHub 创建空仓库

### 图形界面方式

1. 打开 <https://github.com/new>。
2. **Repository name** 填 `dsh-bili-live`。
3. 选择 Public 或 Private。
4. **不要**勾选 “Add a README file”“Add .gitignore”“Choose a license”。本仓库已经包含这些文件，避免首次推送冲突。
5. 点 **Create repository**。
6. 记下仓库地址，例如：
   - HTTPS：`https://github.com/<GITHUB_USER>/dsh-bili-live.git`
   - SSH：`git@github.com:<GITHUB_USER>/dsh-bili-live.git`

### GitHub CLI 方式（可选）

如果已安装并登录 GitHub CLI，可以创建一个空仓库：

```powershell
gh auth login
gh repo create dsh-bili-live --public
```

创建完成后再按本文后面的步骤初始化本地 Git、提交并推送。也可以先在本地完成第 3 步的初始化与提交，然后执行：

```powershell
gh repo create dsh-bili-live --public --source . --remote origin --push
```

## 3. 初始化本地 Git 并提交

如果本目录还不是 Git 仓库：

```powershell
git init
git branch -M main
git config user.name "<你的名字>"
git config user.email "<你的 GitHub 邮箱>"
```

初始化后确认忽略规则生效，再暂存：

```powershell
git status --short --ignored
git add .
git status --short
```

应该看到 `index.js`、`runtime/`、`cordis.patch.yml`、`locale/`、`icon.svg`、`README.md`、`LICENSE`、`scripts/`、`test/` 等文件；不应看到 `node_modules/`、`bili-live-data/`、`.env`。然后提交：

```powershell
git commit -m "feat: package bili-live watcher as a DeepSeek Harness bundle"
```

如果 Git 提示用户身份未配置，按上面的 `git config` 命令补上。

## 4. 关联远程仓库并推送

```powershell
git remote add origin https://github.com/<GITHUB_USER>/dsh-bili-live.git
git remote -v
git push -u origin main
```

如果使用 SSH：

```powershell
git remote add origin git@github.com:<GITHUB_USER>/dsh-bili-live.git
git push -u origin main
```

### 推送认证

- 使用 HTTPS 时，Windows 版 Git 通常自带 Git Credential Manager，第一次 push 会弹出浏览器登录或要求输入凭据。
- 如果要使用 **Personal Access Token（PAT）**：在 GitHub 的 Settings → Developer settings → Personal access tokens 创建 token；private 仓库需要 `repo` 权限。用户名填 GitHub 用户名，密码处填 token，**不要填账号密码**。
- 使用 SSH 时，先确认 `~/.ssh/id_ed25519.pub` 已加入 GitHub 的 SSH keys，再运行 `ssh -T git@github.com` 验证。

常见错误：

| 错误 | 处理 |
|---|---|
| `remote origin already exists` | `git remote set-url origin <正确地址>` |
| `Updates were rejected ... non-fast-forward` | 先执行 `git pull --rebase origin main`，解决冲突后再 push |
| `fatal: not a git repository` | 确认当前目录是 `dsh-bili-live`，并且执行过 `git init` |
| `Permission denied (publickey)` | 重新配置 SSH key，或改用 HTTPS |
| `support for password authentication was removed` | 必须使用 PAT 或 Git Credential Manager，不能用 GitHub 登录密码 |

## 5. 验证 GitHub 上的仓库

推送成功后，打开：

```text
https://github.com/<GITHUB_USER>/dsh-bili-live
```

检查：

- 项目首页能显示 `README.md` 的说明。
- 文件列表中包含 `package.json`、`index.js`、`cordis.patch.yml`、`runtime/`（其中的 Python worker）、`scripts/`、`locale/`、`icon.svg`。
- 仓库里没有 Cookie、API Key、`node_modules/`、`bili-live-data/`。
- 推荐在 Settings → Code security 中启用 Secret scanning 和 Dependabot alerts。

## 6. 在 DeepSeek Harness 中安装

打开 DSH 的 **Plugins** 页面，在 Add plugin 中填入：

```text
github:<GITHUB_USER>/dsh-bili-live
```

或完整的 Git 地址：

```text
https://github.com/<GITHUB_USER>/dsh-bili-live.git
```

安装完成后：

1. 确认 bundle `dsh-bili-live` 已选中/启用。
2. 确认插件行 `bili-live` 处于启用状态。
3. 刷新/重开 DSH 窗口后，左侧导航栏应出现 **B站直播**；也可以打开 **Settings → B站直播** 或 **Plugins → dsh-bili-live** 的配置入口。这是本插件提供的可视化调整界面。
4. 新开一个会话，让 Agent 调用 `bili_live_status`，或直接说「开始看 B 站直播 5440」。
5. 如果工具列表或侧边栏入口没有出现，重启 DSH 后重试；同时查看 Plugins 的详情和诊断信息。

### 使用固定提交安装（推荐用于长期使用）

先把本次提交哈希取出来：

```powershell
git rev-parse HEAD
```

然后安装或更新为：

```text
github:<GITHUB_USER>/dsh-bili-live#<40位提交哈希>
```

这样后续仓库继续开发也不会意外改变你当前使用的版本。

## 7. 后续更新

```powershell
git add .
git commit -m "fix: ..."
git push
```

DSH 的插件管理器更新 Git 来源的 bundle 时有自己的规则：通常需要给插件管理器提供固定提交的 Git spec，或者在 Plugins 页面重新安装/更新来源。只改 GitHub 默认分支不保证已运行实例立刻更新。修改后请重新加载插件或重启 DSH，并重新检查工具列表。

## 8. 发布 Release / Tag（可选）

```powershell
git tag -a v1.0.0 -m "dsh-bili-live 1.0.0"
git push origin v1.0.0
```

然后在 GitHub 的 **Releases** 页面基于 `v1.0.0` 创建 release。DSH 从 GitHub 安装通常不需要 release；release 主要方便人类查看版本和下载源码包。

## 9. 安全提醒

- **不要**把 B 站 `SESSDATA`、`bili_jct`、模型 API Key 提交到 GitHub；用环境变量。
- 如果曾经误提交 Cookie 或 API Key：立即在 B 站退出/使 Cookie 失效，并在模型平台吊销/轮换 Key；仅仅删除 Git 文件不会从历史中清除。
- 公开发仓库前，确认原插件代码、图标、文档和移植逻辑有权公开；本仓库自带 MIT LICENSE，可根据你的实际情况调整版权人。
- 如果仓库私有，用户安装需要拥有私有仓库读取权限的 Git 凭据；公开仓库安装最简单。
