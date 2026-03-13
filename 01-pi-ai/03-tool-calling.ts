/**
 * 示例 01-03: 工具调用 (Tool Calling / Function Calling)
 *
 * 演示如何让 AI 调用自定义工具（函数），实现 AI 与真实代码交互。
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 01-pi-ai/03-tool-calling.ts
 *   npm run 01:tools
 */

import { completeSimple, Type } from "@mariozechner/pi-ai";
import type { Context, ToolResultMessage, AssistantMessage, ToolCall } from "@mariozechner/pi-ai";
import { autoSelectModel } from "../_utils/auto-model.js";

const { model, apiKey, label } = autoSelectModel();
console.log(`使用: ${label}\n`);

// ① 定义工具 —— 用 TypeBox (Type) 描述参数 Schema
const tools = [
  {
    name: "get_weather",
    description: "获取指定城市的当前天气",
    parameters: Type.Object({
      city: Type.String({ description: "城市名称，如 '北京'" }),
      unit: Type.Optional(
        Type.Union([Type.Literal("celsius"), Type.Literal("fahrenheit")], {
          description: "温度单位，默认 celsius",
        })
      ),
    }),
  },
  {
    name: "calculate",
    description: "执行数学计算",
    parameters: Type.Object({
      expression: Type.String({ description: "数学表达式，如 '2 + 3 * 4'" }),
    }),
  },
];

// ② 工具实现（真实函数）
function executeToolCall(toolCall: ToolCall): string {
  if (toolCall.name === "get_weather") {
    const { city, unit = "celsius" } = toolCall.arguments as { city: string; unit?: string };
    const temp = unit === "celsius" ? 22 : 72;
    return JSON.stringify({ city, temperature: temp, unit, condition: "晴天", humidity: "45%" });
  }
  if (toolCall.name === "calculate") {
    const { expression } = toolCall.arguments as { expression: string };
    try {
      const result = Function(`"use strict"; return (${expression})`)();
      return JSON.stringify({ result, expression });
    } catch {
      return JSON.stringify({ error: "计算失败" });
    }
  }
  return JSON.stringify({ error: "未知工具" });
}

// ③ 构建初始上下文
const context: Context = {
  systemPrompt: "你是一个智能助手，可以查询天气和做数学计算。",
  messages: [
    {
      role: "user",
      content: "北京今天天气怎样？顺便帮我算一下 (15 + 27) * 3 是多少？",
      timestamp: Date.now(),
    },
  ],
  tools,
};

console.log("用户: 北京今天天气怎样？顺便帮我算一下 (15 + 27) * 3 是多少？\n");

// ④ 工具调用循环
let turn = 1;
while (true) {
  console.log(`\n--- 第 ${turn++} 轮 LLM 调用 ---`);
  const reply: AssistantMessage = await completeSimple(model, context, { apiKey });
  context.messages.push(reply);

  const toolCalls = reply.content.filter((c): c is ToolCall => c.type === "toolCall");

  if (toolCalls.length === 0) {
    const text = reply.content
      .filter((c) => c.type === "text")
      .map((c) => (c as { type: "text"; text: string }).text)
      .join("");
    console.log("\nAI 最终回答:", text);
    break;
  }

  for (const tc of toolCalls) {
    console.log(`  调用工具: ${tc.name}`, tc.arguments);
    const result = executeToolCall(tc);
    console.log(`  工具结果: ${result}`);
    const toolResult: ToolResultMessage = {
      role: "toolResult",
      toolCallId: tc.id,
      toolName: tc.name,
      content: [{ type: "text", text: result }],
      isError: false,
      timestamp: Date.now(),
    };
    context.messages.push(toolResult);
  }
}
