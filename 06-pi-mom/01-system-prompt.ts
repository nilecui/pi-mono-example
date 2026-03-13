/**
 * 示例 06-01: pi-mom 系统提示词构建
 *
 * 演示 pi-mom 在每次收到 Slack 消息时，是如何动态构建系统提示词的。
 * 系统提示词包含：执行环境说明、工作区布局、频道/用户映射、记忆内容、技能列表、事件格式。
 *
 * 这是一个"离线演示"——不需要 Slack，不需要 API Key。
 * 直接运行可以看到 mom 的完整系统提示词结构。
 *
 * 运行:
 *   tsx 06-pi-mom/01-system-prompt.ts
 *   npm run 06:prompt
 */

import { existsSync, readFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

// ─────────────────────────────────────────────────────────────
// 模拟 pi-mom 的数据结构
// ─────────────────────────────────────────────────────────────

interface ChannelInfo {
  id: string;
  name: string;
}

interface UserInfo {
  id: string;
  userName: string;
  displayName: string;
}

interface SandboxConfig {
  type: "host" | "docker";
  container?: string;
}

interface Skill {
  name: string;
  description: string;
  filePath: string;
  baseDir: string;
}

// ─────────────────────────────────────────────────────────────
// 模拟数据
// ─────────────────────────────────────────────────────────────

const channels: ChannelInfo[] = [
  { id: "C0A34FL8PMH", name: "general" },
  { id: "C0B12XY9ZKL", name: "dev" },
  { id: "C0C99TEAM01", name: "ops" },
];

const users: UserInfo[] = [
  { id: "U0A1MARIO01", userName: "mario",   displayName: "Mario Z" },
  { id: "U0B2ALICE02", userName: "alice",   displayName: "Alice L" },
  { id: "U0C3BOB0003", userName: "bob",     displayName: "Bob K" },
];

const skills: Skill[] = [
  {
    name: "send-email",
    description: "Send email via SMTP using configured credentials",
    filePath: "/workspace/skills/send-email/SKILL.md",
    baseDir:  "/workspace/skills/send-email",
  },
  {
    name: "gh-summary",
    description: "Summarize open GitHub issues/PRs for a repo",
    filePath: "/workspace/C0A34FL8PMH/skills/gh-summary/SKILL.md",
    baseDir:  "/workspace/C0A34FL8PMH/skills/gh-summary",
  },
];

// ─────────────────────────────────────────────────────────────
// getMemory() — 从磁盘读取记忆文件（和 agent.ts 中逻辑一致）
// ─────────────────────────────────────────────────────────────

function getMemory(channelDir: string): string {
  const parts: string[] = [];

  // 全局记忆（跨所有频道共享）
  const globalMemoryPath = join(channelDir, "..", "MEMORY.md");
  if (existsSync(globalMemoryPath)) {
    const content = readFileSync(globalMemoryPath, "utf-8").trim();
    if (content) parts.push(`### Global Workspace Memory\n${content}`);
  }

  // 频道专属记忆
  const channelMemoryPath = join(channelDir, "MEMORY.md");
  if (existsSync(channelMemoryPath)) {
    const content = readFileSync(channelMemoryPath, "utf-8").trim();
    if (content) parts.push(`### Channel-Specific Memory\n${content}`);
  }

  return parts.length === 0 ? "(no working memory yet)" : parts.join("\n\n");
}

// ─────────────────────────────────────────────────────────────
// formatSkillsForPrompt() — 技能列表格式化
// ─────────────────────────────────────────────────────────────

function formatSkillsForPrompt(skills: Skill[]): string {
  return skills
    .map((s) => `- **${s.name}**: ${s.description}\n  Location: ${s.baseDir}`)
    .join("\n");
}

// ─────────────────────────────────────────────────────────────
// buildSystemPrompt() — 核心：每次收消息前动态构建
// 这是 packages/mom/src/agent.ts 中 buildSystemPrompt() 的简化版
// ─────────────────────────────────────────────────────────────

function buildSystemPrompt(
  workspacePath: string,
  channelId: string,
  memory: string,
  sandboxConfig: SandboxConfig,
  channels: ChannelInfo[],
  users: UserInfo[],
  skills: Skill[],
): string {
  const channelPath = `${workspacePath}/${channelId}`;
  const isDocker = sandboxConfig.type === "docker";

  const channelMappings = channels.map((c) => `${c.id}\t#${c.name}`).join("\n");
  const userMappings    = users.map((u) => `${u.id}\t@${u.userName}\t${u.displayName}`).join("\n");

  const envDescription = isDocker
    ? `You are running inside a Docker container (Alpine Linux).
- Bash working directory: / (use cd or absolute paths)
- Install tools with: apk add <package>
- Your changes persist across sessions`
    : `You are running directly on the host machine.
- Bash working directory: ${process.cwd()}
- Be careful with system modifications`;

  return `You are mom, a Slack bot assistant. Be concise. No emojis.

## Context
- For current date/time, use: date
- You have access to previous conversation context including tool results from prior turns.
- For older history beyond your context, search log.jsonl (contains user messages and your final responses, but not tool results).

## Slack Formatting (mrkdwn, NOT Markdown)
Bold: *text*, Italic: _text_, Code: \`code\`, Block: \`\`\`code\`\`\`, Links: <url|text>
Do NOT use **double asterisks** or [markdown](links).

## Slack IDs
Channels:
${channelMappings}

Users:
${userMappings}

When mentioning users, use <@username> format (e.g., <@mario>).

## Environment
${envDescription}

## Workspace Layout
${workspacePath}/
├── MEMORY.md                    # Global memory (all channels)
├── events/                      # Scheduled event JSON files
├── skills/                      # Global CLI tools you create
└── ${channelId}/                # This channel
    ├── MEMORY.md                # Channel-specific memory
    ├── context.jsonl            # Full conversation history (with tool results)
    ├── log.jsonl                # Message history (no tool results)
    ├── attachments/             # User-shared files
    ├── scratch/                 # Your working directory
    └── skills/                  # Channel-specific tools

## Skills (Custom CLI Tools)
Store in \`${workspacePath}/skills/<name>/\` (global) or \`${channelPath}/skills/<name>/\` (channel-specific).
Each skill directory needs a \`SKILL.md\` with YAML frontmatter:

\`\`\`markdown
---
name: skill-name
description: Short description of what this skill does
---

# Skill Name
Usage instructions, examples, etc.
Scripts are in: {baseDir}/
\`\`\`

### Available Skills
${skills.length > 0 ? formatSkillsForPrompt(skills) : "(no skills installed yet)"}

## Events
Events are JSON files in \`${workspacePath}/events/\`.

**Immediate** - Triggers as soon as watcher sees the file:
\`\`\`json
{"type": "immediate", "channelId": "${channelId}", "text": "New GitHub issue opened"}
\`\`\`

**One-shot** - Triggers once at specific time:
\`\`\`json
{"type": "one-shot", "channelId": "${channelId}", "text": "Remind Mario about dentist", "at": "2025-12-15T09:00:00+08:00"}
\`\`\`

**Periodic** - Triggers on cron schedule:
\`\`\`json
{"type": "periodic", "channelId": "${channelId}", "text": "Check inbox", "schedule": "0 9 * * 1-5", "timezone": "Asia/Shanghai"}
\`\`\`

For periodic events with nothing to report, respond with just \`[SILENT]\`.

## Memory
- Global (${workspacePath}/MEMORY.md): skills, preferences, project info
- Channel (${channelPath}/MEMORY.md): channel-specific decisions, ongoing work

### Current Memory
${memory}

## Tools
- bash: Run shell commands (primary tool). Install packages as needed.
- read: Read files
- write: Create/overwrite files
- edit: Surgical file edits
- attach: Share files to Slack

Each tool requires a "label" parameter (shown to user as status indicator).`;
}

// ─────────────────────────────────────────────────────────────
// 主程序：构建并展示系统提示词
// ─────────────────────────────────────────────────────────────

// 模拟 workspace 和 channel 目录（使用临时目录）
const workspacePath = "/workspace";
const channelId     = "C0A34FL8PMH";
const channelDir    = join(tmpdir(), "mom-demo", channelId);

const sandboxDockerConfig: SandboxConfig = { type: "docker", container: "pi-mom-sandbox" };
const sandboxHostConfig:   SandboxConfig = { type: "host" };

// 模拟没有记忆文件时的情况
const memory = getMemory(channelDir);

console.log("═".repeat(70));
console.log("【pi-mom 系统提示词结构演示】");
console.log("═".repeat(70));

console.log("\n▶ 场景1: Docker 沙箱模式（推荐生产使用）\n");
console.log("─".repeat(70));
const promptDocker = buildSystemPrompt(
  workspacePath, channelId, memory,
  sandboxDockerConfig, channels, users, skills,
);
console.log(promptDocker);

console.log("\n\n" + "═".repeat(70));
console.log("▶ 场景2: 添加记忆内容后（MEMORY.md 有内容时）\n");
console.log("─".repeat(70));

const memoryWithContent = `### Global Workspace Memory
## 团队信息
- 团队规模：8人，主要技术栈：TypeScript + React + PostgreSQL
- 代码仓库：github.com/company/product

## 常用命令
- 部署到测试环境：\`npm run deploy:staging\`
- 运行测试：\`npm test\`

### Channel-Specific Memory
## #general 频道
- 当前冲刺：用户认证重构（截止 3/15）
- 已知 Bug：iOS Safari 上的登录问题（优先级高）`;

const promptWithMemory = buildSystemPrompt(
  workspacePath, channelId, memoryWithContent,
  sandboxHostConfig, channels, users, [],
);
console.log(promptWithMemory);

console.log("\n\n" + "═".repeat(70));
console.log("【要点总结】");
console.log("─".repeat(70));
console.log(`
系统提示词的关键设计决策：

1. 每次消息前动态构建
   → 记忆文件每次从磁盘读取，始终是最新状态
   → 频道列表和用户列表也实时更新

2. 双层记忆
   → MEMORY.md（全局）：跨频道共享的知识
   → <channelId>/MEMORY.md（频道级）：频道专属上下文

3. Slack 格式说明
   → 使用 mrkdwn 而非 Markdown（*bold* 而非 **bold**）
   → 用户提及格式：<@username>

4. 环境切换
   → Docker 模式：apk add 安装包，在容器内执行
   → Host 模式：直接在宿主机执行（风险较高）

5. [SILENT] 响应
   → 周期事件检查后无需上报时使用
   → mom 回复 [SILENT] → SlackBot 删除状态消息，不发任何内容
`);
