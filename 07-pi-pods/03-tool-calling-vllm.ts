/**
 * 示例 07-03: vLLM 工具调用 (Function Calling)
 *
 * 演示在自托管 vLLM 上使用工具调用功能。
 * Qwen2.5 系列原生支持 function calling，vLLM 自动处理。
 *
 * 运行:
 *   tsx 07-pi-pods/03-tool-calling-vllm.ts
 */

import { completeSimple, Type } from "@mariozechner/pi-ai";
import type { Model, Context, ToolResultMessage, AssistantMessage, ToolCall } from "@mariozechner/pi-ai";

const VLLM_BASE_URL = process.env.VLLM_BASE_URL || "http://192.168.12.178:8383/v1";
const MODEL_ID = process.env.VLLM_MODEL_ID || "Qwen2.5-32B-Instruct";

const vllmModel: Model<"openai-completions"> = {
  id: MODEL_ID,
  name: MODEL_ID,
  api: "openai-completions",
  provider: "vllm",
  baseUrl: VLLM_BASE_URL,
  reasoning: false,
  input: ["text"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 32768,
  maxTokens: 4096,
  compat: {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsUsageInStreaming: true,
  },
};

// ① 定义工具：查询服务器状态
const tools = [
  {
    name: "get_gpu_status",
    description: "获取 GPU 服务器的运行状态，包括显存使用率和温度",
    parameters: Type.Object({
      server_id: Type.String({ description: "服务器 ID，如 'gpu-server-01'" }),
    }),
  },
  {
    name: "get_model_info",
    description: "获取指定模型的详细信息",
    parameters: Type.Object({
      model_name: Type.String({ description: "模型名称，如 'Qwen2.5-32B'" }),
    }),
  },
];

// ② 工具实现（模拟返回）
function executeToolCall(toolCall: ToolCall): string {
  if (toolCall.name === "get_gpu_status") {
    const { server_id } = toolCall.arguments as { server_id: string };
    return JSON.stringify({
      server_id,
      gpus: [
        { id: 0, name: "A100 80GB", utilization: "87%", memory: "72.3/80GB", temperature: "68°C" },
        { id: 1, name: "A100 80GB", utilization: "85%", memory: "71.8/80GB", temperature: "66°C" },
      ],
      uptime: "3天12小时",
      total_requests: 45230,
    });
  }
  if (toolCall.name === "get_model_info") {
    const { model_name } = toolCall.arguments as { model_name: string };
    return JSON.stringify({
      model_name,
      parameters: "32B",
      quantization: "FP16",
      context_window: 32768,
      supported_languages: ["中文", "英文", "日文", "代码"],
      vllm_args: "--tensor-parallel-size 2 --max-model-len 32768",
    });
  }
  return JSON.stringify({ error: "未知工具" });
}

// ③ 构建对话
const context: Context = {
  systemPrompt: "你是一个 GPU 服务器运维助手，可以查询服务器状态和模型信息。",
  messages: [
    {
      role: "user",
      content: "帮我查看 gpu-server-01 的状态，以及 Qwen2.5-32B 这个模型的信息。",
      timestamp: Date.now(),
    },
  ],
  tools,
};

console.log(`vLLM: ${VLLM_BASE_URL} | 模型: ${MODEL_ID}\n`);
console.log("用户: 帮我查看 gpu-server-01 的状态，以及 Qwen2.5-32B 这个模型的信息。\n");

// ④ 工具调用循环
let turn = 1;
while (true) {
  console.log(`--- 第 ${turn++} 轮 LLM 调用 ---`);
  const reply: AssistantMessage = await completeSimple(vllmModel, context, { apiKey: "not-needed" });
  context.messages.push(reply);

  const toolCalls = reply.content.filter((c): c is ToolCall => c.type === "toolCall");

  if (toolCalls.length === 0) {
    const text = reply.content
      .filter((c) => c.type === "text")
      .map((c) => (c as { type: "text"; text: string }).text)
      .join("");
    console.log("\nAI 最终回答:\n", text);
    break;
  }

  for (const tc of toolCalls) {
    console.log(`  调用工具: ${tc.name}`, tc.arguments);
    const result = executeToolCall(tc);
    console.log(`  工具结果: ${result}\n`);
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
