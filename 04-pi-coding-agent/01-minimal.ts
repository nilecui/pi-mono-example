/**
 * 示例 04-01: 最简 Coding Agent (Minimal Coding Agent)
 *
 * 演示如何用 pi-coding-agent 的 SDK 创建一个具备文件读写能力的 AI 助手。
 * createAgentSession 自动配置：
 * - 内置工具（read, write, bash, grep 等）
 * - 模型配置（从 ~/.pi/settings.json 或环境变量读取）
 * - 技能和扩展（从 ~/.pi/agent/ 目录加载）
 *
 * 运行前提：
 *   1. 确保已设置 API Key 环境变量，如 ANTHROPIC_API_KEY=sk-...
 *      或运行过 pi-ai 命令并保存了 settings.json
 *   2. npm run build（构建所有包）
 *
 * 运行:
 *   ANTHROPIC_API_KEY=sk-... tsx 04-pi-coding-agent/01-minimal.ts
 */

import { createAgentSession, SessionManager } from "@mariozechner/pi-coding-agent";

// ① createAgentSession —— 创建一个包含完整工具链的 Agent 会话
//    SessionManager.inMemory() —— 会话数据仅在内存中，不持久化
const { session } = await createAgentSession({
  sessionManager: SessionManager.inMemory(),
});

// ② 订阅事件 —— 实时打印 AI 输出
session.subscribe((event) => {
  if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
    process.stdout.write(event.assistantMessageEvent.delta);
  }
  if (event.type === "tool_execution_start") {
    console.log(`\n  [工具] 调用: ${event.toolName}`);
  }
  if (event.type === "tool_execution_end") {
    console.log(`  [工具] 完成: ${event.toolName}`);
  }
});

// ③ 发送任务
const task = "当前目录有哪些文件？列出它们的名称。";
console.log(`用户: ${task}\n`);
console.log("AI: ");

await session.prompt(task);

console.log("\n\n--- 说明 ---");
console.log(`对话共 ${session.state.messages.length} 条消息`);
console.log("pi-coding-agent 自动管理工具调用循环，无需手动实现。");
