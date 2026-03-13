/**
 * 示例 02-01: 基础 Agent (Basic Agent)
 *
 * 演示如何使用 pi-agent-core 的 Agent 类进行对话。
 * Agent 自动管理对话历史，无需手动维护 messages 数组。
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 02-pi-agent-core/01-basic-agent.ts
 *   npm run 02:agent
 */

import { Agent } from "@mariozechner/pi-agent-core";
import { autoSelectModel } from "../_utils/auto-model.js";

const { model, apiKey, label } = autoSelectModel();
console.log(`使用: ${label}\n`);

// ① 创建 Agent 实例
const agent = new Agent({
  // getApiKey: 每次 LLM 调用前动态获取 API Key
  getApiKey: () => apiKey,
  initialState: {
    systemPrompt: "你是一个数学老师，用简单的方式解释数学概念。",
    model,
    thinkingLevel: "off",
    tools: [],
    messages: [],
    isStreaming: false,
    streamMessage: null,
    pendingToolCalls: new Set(),
  },
});

// ② 订阅事件，实时打印 AI 输出
agent.subscribe((event) => {
  if (event.type === "message_update") {
    const ae = event.assistantMessageEvent;
    if (ae.type === "text_delta") {
      process.stdout.write(ae.delta);
    }
  }
  if (event.type === "message_end" && event.message.role === "assistant") {
    process.stdout.write("\n");
  }
});

// ③ 第一轮对话
console.log("用户: 什么是质数？\n");
process.stdout.write("AI: ");
await agent.prompt("什么是质数？");

// ④ 第二轮对话（Agent 自动记住了第一轮的上下文）
console.log("\n用户: 给我三个例子\n");
process.stdout.write("AI: ");
await agent.prompt("给我三个例子");

// ⑤ 查看对话历史
console.log("\n--- 对话历史摘要 ---");
console.log(`共 ${agent.state.messages.length} 条消息`);
