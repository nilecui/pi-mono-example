/**
 * 示例 06-03: pi-mom 记忆系统 + 工具架构
 *
 * 演示：
 *  1. 双层记忆结构（全局 MEMORY.md + 频道 MEMORY.md）
 *  2. 每次请求前动态加载记忆（不缓存，始终读最新版）
 *  3. pi-mom 的 5 个工具：bash / read / write / edit / attach
 *  4. context.jsonl（完整对话历史）vs log.jsonl（无 tool results 的摘要日志）
 *
 * 不需要 Slack，不需要 API Key。
 *
 * 运行:
 *   tsx 06-pi-mom/03-memory-and-tools.ts
 *   npm run 06:memory
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { appendFile } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";

// ─────────────────────────────────────────────────────────────
// 1. 双层记忆结构
// ─────────────────────────────────────────────────────────────

function setupMemoryDemo(workspaceDir: string, channelId: string): void {
  const channelDir = join(workspaceDir, channelId);
  mkdirSync(channelDir, { recursive: true });

  // 全局记忆（所有频道可见）
  writeFileSync(
    join(workspaceDir, "MEMORY.md"),
    `# Global Workspace Memory

## Team Info
- Stack: TypeScript + React + PostgreSQL
- Repo: github.com/company/product
- Deploy: \`npm run deploy:staging\` (staging), \`npm run deploy:prod\` (prod)

## Password Policy
- Minimum 12 chars, must include uppercase, digit, and special char

## API Keys
- Managed via 1Password vault "Engineering"
- Never hardcode API keys in source files
`,
  );

  // 频道专属记忆
  writeFileSync(
    join(channelDir, "MEMORY.md"),
    `# Channel Memory: #dev

## Current Sprint (ends 2026-03-15)
- Owner: Alice (frontend), Bob (backend)
- Known bug: iOS Safari login issue (high priority)
- Blocker: OAuth library upgrade needed

## Solved Issues Log
- 2026-01-10: Fixed API rate limiting — exponential backoff retry
- 2026-02-20: Docker build speed — multi-stage build, 4min → 45s
`,
  );
}

// getMemory() 的逻辑 —— 每次消息前动态读取（不缓存）
function getMemory(workspaceDir: string, channelId: string): string {
  const channelDir = join(workspaceDir, channelId);
  const parts: string[] = [];

  const globalPath = join(workspaceDir, "MEMORY.md");
  if (existsSync(globalPath)) {
    const content = readFileSync(globalPath, "utf-8").trim();
    if (content) parts.push(`### Global Workspace Memory\n${content}`);
  }

  const channelPath = join(channelDir, "MEMORY.md");
  if (existsSync(channelPath)) {
    const content = readFileSync(channelPath, "utf-8").trim();
    if (content) parts.push(`### Channel-Specific Memory\n${content}`);
  }

  return parts.length === 0 ? "(no working memory yet)" : parts.join("\n\n");
}

// ─────────────────────────────────────────────────────────────
// 2. 工具定义（与 packages/mom/src/tools/ 中的结构一致）
// ─────────────────────────────────────────────────────────────

interface ToolDef {
  name: string;
  label: string;         // 必需参数：在 Slack 中显示给用户的状态标签
  description: string;
  parameters: string[];  // 参数列表（简化描述）
  sandboxed: boolean;    // 是否在沙箱中执行
}

const momTools: ToolDef[] = [
  {
    name: "bash",
    label: "（每次调用时由 Agent 填入，如 '正在安装 jq...'）",
    description: "Run shell commands. Primary tool for most tasks. Commands run inside Docker container (Alpine Linux) or on host.",
    parameters: [
      "command: string  — shell 命令，支持管道、重定向、多行",
      "label:   string  — Slack 状态标签（必需）",
    ],
    sandboxed: true,
  },
  {
    name: "read",
    label: "",
    description: "Read a file's contents. Supports offset and limit for large files.",
    parameters: [
      "path:   string  — 文件绝对路径",
      "offset: number? — 起始行号（可选）",
      "limit:  number? — 最多读取行数（可选）",
      "label:  string  — Slack 状态标签（必需）",
    ],
    sandboxed: true,
  },
  {
    name: "write",
    label: "",
    description: "Create or overwrite a file with given content.",
    parameters: [
      "path:    string — 文件绝对路径",
      "content: string — 文件内容",
      "label:   string — Slack 状态标签（必需）",
    ],
    sandboxed: true,
  },
  {
    name: "edit",
    label: "",
    description: "Surgical line-range edit of an existing file. Replace specific lines without rewriting the whole file.",
    parameters: [
      "path:        string — 文件绝对路径",
      "startLine:   number — 替换起始行（1-indexed）",
      "endLine:     number — 替换结束行（含）",
      "replacement: string — 替换内容",
      "label:       string — Slack 状态标签（必需）",
    ],
    sandboxed: true,
  },
  {
    name: "attach",
    label: "",
    description: "Upload a local file to Slack as an attachment. The file must already exist.",
    parameters: [
      "path:    string  — 要上传的本地文件路径",
      "comment: string? — 附件说明（可选）",
      "label:   string  — Slack 状态标签（必需）",
    ],
    sandboxed: false,  // attach 直接调用 Slack API，不在沙箱中
  },
];

// ─────────────────────────────────────────────────────────────
// 3. context.jsonl vs log.jsonl
// ─────────────────────────────────────────────────────────────

interface ContextEntry {
  role: "user" | "assistant";
  content: string | Array<{ type: string; text?: string; id?: string; name?: string }>;
  timestamp?: number;
}

interface LogEntry {
  date: string;
  ts: string;
  user: string;
  userName: string;
  text: string;
  isBot: boolean;
}

async function demoContextVsLog(channelDir: string): Promise<void> {
  const contextFile = join(channelDir, "context.jsonl");
  const logFile     = join(channelDir, "log.jsonl");

  // context.jsonl — 完整对话（含 tool use 和 tool results）
  const contextEntries: ContextEntry[] = [
    {
      role: "user",
      content: "帮我查一下 /workspace/data/users.csv 有多少行",
      timestamp: Date.now() - 5000,
    },
    {
      role: "assistant",
      content: [
        {
          type: "tool_use",
          id: "tool_abc123",
          name: "bash",
          // input would be { command: "wc -l /workspace/data/users.csv", label: "统计行数" }
        },
      ],
    },
    {
      role: "user", // tool result is sent as user role
      content: [
        {
          type: "tool_result",
          // tool_use_id: "tool_abc123",
          text: "1247 /workspace/data/users.csv",
        },
      ],
    },
    {
      role: "assistant",
      content: "users.csv 共有 1247 行（含表头）。",
    },
  ];

  // log.jsonl — 仅用户消息 + Bot 最终回复（不含 tool calls/results）
  const logEntries: LogEntry[] = [
    {
      date: new Date(Date.now() - 5000).toISOString(),
      ts: "1234567890.123456",
      user: "U0A1MARIO01",
      userName: "mario",
      text: "帮我查一下 /workspace/data/users.csv 有多少行",
      isBot: false,
    },
    {
      date: new Date().toISOString(),
      ts: "1234567891.654321",
      user: "mom",
      userName: "mom",
      text: "users.csv 共有 1247 行（含表头）。",
      isBot: true,
    },
  ];

  // 写入文件
  writeFileSync(contextFile, contextEntries.map((e) => JSON.stringify(e)).join("\n") + "\n");
  writeFileSync(logFile,     logEntries.map((e) => JSON.stringify(e)).join("\n") + "\n");

  console.log("\n[context.jsonl 内容] — 完整对话，含 tool calls/results（Agent 的工作记忆）:");
  console.log("─".repeat(50));
  for (const entry of contextEntries) {
    const role    = entry.role.padEnd(9);
    const preview = typeof entry.content === "string"
      ? entry.content
      : JSON.stringify(entry.content).slice(0, 80) + "...";
    console.log(`  ${role} │ ${preview}`);
  }

  console.log("\n[log.jsonl 内容] — 仅消息摘要（历史搜索用）:");
  console.log("─".repeat(50));
  for (const entry of logEntries) {
    const who = (entry.isBot ? "[mom]" : `[${entry.userName}]`).padEnd(10);
    console.log(`  ${who} │ ${entry.text}`);
  }

  console.log("\n[历史查询命令示例]:");
  console.log(`  # 最近 30 条消息`);
  console.log(`  tail -30 log.jsonl | jq -c '{date: .date[0:19], user: .userName, text}'`);
  console.log(`  # 搜索关键词`);
  console.log(`  grep -i "users.csv" log.jsonl | jq -c '{date: .date[0:19], text}'`);
  console.log(`  # 搜索特定用户`);
  console.log(`  grep '"userName":"mario"' log.jsonl | tail -20 | jq -c '.text'`);
}

// ─────────────────────────────────────────────────────────────
// 主程序
// ─────────────────────────────────────────────────────────────

const workspaceDir = join(tmpdir(), "mom-memory-demo");
const channelId    = "C0B12XY9ZKL";  // #dev
const channelDir   = join(workspaceDir, channelId);

mkdirSync(channelDir, { recursive: true });

console.log("═".repeat(60));
console.log("【pi-mom 记忆系统 + 工具架构演示】");
console.log("═".repeat(60));

// ── 1. 记忆系统 ──────────────────────────────────────────────

console.log("\n▶ 1. 双层记忆结构");
console.log("─".repeat(60));
console.log("设置演示记忆文件...");
setupMemoryDemo(workspaceDir, channelId);

console.log("\n[第1次请求] 加载记忆:");
const memory1 = getMemory(workspaceDir, channelId);
console.log(memory1);

// 模拟 Agent 更新了频道记忆
console.log("\n\n[Agent 处理后] 更新频道 MEMORY.md（添加新解决的问题）...");
const channelMemPath = join(channelDir, "MEMORY.md");
const existing = readFileSync(channelMemPath, "utf-8");
writeFileSync(
  channelMemPath,
  existing + `- 2026-03-06: iOS Safari OAuth bug fixed — upgraded to oauth-lib v3.2\n`,
);

console.log("\n[第2次请求] 重新加载记忆（始终读最新文件，无缓存）:");
const memory2 = getMemory(workspaceDir, channelId);
// 只显示更新后多出来的部分
const diff = memory2.split("\n").filter((line) => line.includes("2026-03-06"));
console.log("  → 变化的行:", diff[0] ?? "(无变化)");
console.log("  → 记忆更新对下次请求立即生效 ✓");

// ── 2. 工具架构 ──────────────────────────────────────────────

console.log("\n\n▶ 2. pi-mom 工具架构（5 个工具）");
console.log("─".repeat(60));

for (const tool of momTools) {
  console.log(`\n  [${tool.name}]`);
  console.log(`    说明: ${tool.description}`);
  console.log(`    沙箱: ${tool.sandboxed ? "✓ Docker 容器内执行" : "✗ 直接调用 Slack API"}`);
  console.log(`    参数:`);
  for (const p of tool.parameters) {
    console.log(`      - ${p}`);
  }
}

console.log("\n  注意事项:");
console.log("  - 所有工具都有必需的 'label' 参数");
console.log("  - label 显示在 Slack 消息中（'正在...'，用户可见进度）");
console.log("  - bash 是主要工具（安装包、运行脚本、文件操作都用它）");
console.log("  - attach 上传文件后，文件 URL 显示在 Slack 频道中");

// ── 3. context.jsonl vs log.jsonl ────────────────────────────

console.log("\n\n▶ 3. context.jsonl vs log.jsonl");
console.log("─".repeat(60));

await demoContextVsLog(channelDir);

// ── 总结 ─────────────────────────────────────────────────────

console.log("\n\n" + "═".repeat(60));
console.log("【设计要点总结】");
console.log("─".repeat(60));
console.log(`
记忆系统：
  全局记忆 = workspace/MEMORY.md          → 跨频道共享
  频道记忆 = workspace/<channelId>/MEMORY.md  → 频道专属
  每次请求前从磁盘重新读取（不缓存）
  Agent 自己负责写入 MEMORY.md 来"记住"重要信息

对话历史：
  context.jsonl = 完整 LLM 上下文（含 tool calls + results）
  log.jsonl     = 人类可读摘要（用于搜索旧历史）
  两个文件都在 workspace/<channelId>/ 目录下

工具设计：
  bash  → 最强大，做 90% 的事
  read/write/edit → 文件操作便捷工具
  attach → 把文件发到 Slack
  全部要求 label 参数 → 用户体验（进度可见）

沙箱模式：
  Docker → bash/read/write/edit 在容器中执行（安全隔离）
  Host   → 直接在宿主机执行（方便开发，有风险）
`);
