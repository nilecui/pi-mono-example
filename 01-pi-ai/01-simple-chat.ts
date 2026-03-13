/**
 * 示例 01-01: 简单对话 (Simple Chat)
 *
 * 演示如何用 pi-ai 发送一条消息并获取完整回复。
 * 自动检测系统环境变量或 pi-agent 保存的 API Key。
 *
 * 运行（任选一种方式设置 key）:
 *   MINIMAX_CN_API_KEY=...  tsx 01-pi-ai/01-simple-chat.ts
 *   ANTHROPIC_API_KEY=...   tsx 01-pi-ai/01-simple-chat.ts
 *   npm run 01:chat                          # 自动检测已配置的 key
 */

import { completeSimple } from "@mariozechner/pi-ai";
import { autoSelectModel } from "../_utils/auto-model.js";

// ① 自动选择可用的 Provider 和 API Key
const { model, apiKey, label } = autoSelectModel();
console.log(`使用: ${label} (${model.provider})\n`);

// ② 构造上下文 (Context)
const context = {
  systemPrompt: "你是一个友好的 AI 助手，回答简洁清晰。",
  messages: [
    {
      role: "user" as const,
      content: "用一句话解释什么是递归？",
      timestamp: Date.now(),
    },
  ],
};

console.log("正在调用 API...\n");

// ③ completeSimple —— 等待完整回复（不流式）
const reply = await completeSimple(model, context, { apiKey });

// ④ 读取结果
const text = reply.content
  .filter((c) => c.type === "text")
  .map((c) => (c as { type: "text"; text: string }).text)
  .join("");

console.log("AI 回复:", text);
console.log("\n--- 使用量 ---");
console.log(`输入 tokens: ${reply.usage.input}`);
console.log(`输出 tokens: ${reply.usage.output}`);
console.log(`费用: $${reply.usage.cost.total.toFixed(6)}`);
