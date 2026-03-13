/**
 * 示例 02-03: Agent 事件系统 (Agent Events)
 *
 * 演示所有 AgentEvent 类型，了解 Agent 的完整生命周期。
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 02-pi-agent-core/03-agent-events.ts
 *   npm run 02:events
 */

import { Agent } from "@mariozechner/pi-agent-core";
import { Type } from "@mariozechner/pi-ai";
import type { AgentEvent, AgentTool } from "@mariozechner/pi-agent-core";
import { autoSelectModel } from "../_utils/auto-model.js";

const { model, apiKey, label } = autoSelectModel();
console.log(`使用: ${label}\n`);

// 简单工具：返回当前时间
const timeTool: AgentTool = {
  name: "get_time",
  label: "获取时间",
  description: "获取当前的日期和时间",
  parameters: Type.Object({}),
  async execute() {
    const now = new Date().toLocaleString("zh-CN");
    return {
      content: [{ type: "text" as const, text: now }],
      details: { time: now },
    };
  },
};

const agent = new Agent({
  getApiKey: () => apiKey,
  initialState: {
    systemPrompt: "你是一个助手，需要时可以查询当前时间。",
    model,
    thinkingLevel: "off",
    tools: [timeTool],
    messages: [],
    isStreaming: false,
    streamMessage: null,
    pendingToolCalls: new Set(),
  },
});

// 全量事件监控
agent.subscribe((event: AgentEvent) => {
  const time = new Date().toISOString().slice(11, 23);

  switch (event.type) {
    case "agent_start":
      console.log(`[${time}] agent_start  → Agent 开始运行`);
      break;
    case "agent_end":
      console.log(`[${time}] agent_end    → 共 ${event.messages.length} 条新消息`);
      break;
    case "turn_start":
      console.log(`[${time}] turn_start   → 新的一轮`);
      break;
    case "turn_end":
      console.log(`[${time}] turn_end     → 工具调用 ${event.toolResults.length} 次`);
      break;
    case "message_start":
      console.log(`[${time}] message_start → role=${event.message.role}`);
      break;
    case "message_end":
      console.log(`[${time}] message_end   → role=${event.message.role}`);
      break;
    case "message_update":
      if (event.assistantMessageEvent.type !== "text_delta") {
        console.log(`[${time}] message_update → ${event.assistantMessageEvent.type}`);
      } else {
        process.stdout.write(event.assistantMessageEvent.delta);
      }
      break;
    case "tool_execution_start":
      console.log(`\n[${time}] tool_execution_start → ${event.toolName}`);
      break;
    case "tool_execution_end":
      console.log(`[${time}] tool_execution_end   → ${event.toolName} (error=${event.isError})`);
      break;
  }
});

console.log("用户: 现在几点？请告诉我当前时间。\n");
await agent.prompt("现在几点？请告诉我当前时间。");
console.log("\n");
