/**
 * 示例 07-04: 多模型路由器
 *
 * 演示如何配置多个 vLLM 模型端点，根据任务类型自动选择最合适的模型。
 * 这是多模型并行部署的典型用法。
 *
 * 场景：
 *   - 简单问答 → 小模型（快速、省资源）
 *   - 代码生成 → 代码专用模型
 *   - 复杂推理 → 大模型
 *
 * 运行:
 *   tsx 07-pi-pods/04-multi-model-router.ts
 */

import { completeSimple } from "@mariozechner/pi-ai";
import type { Model, Context } from "@mariozechner/pi-ai";

// ① 定义模型注册表 —— 每个模型对应一个 vLLM 端点
//    实际部署中，不同模型可能在不同端口或不同服务器上
interface ModelEntry {
  model: Model<"openai-completions">;
  tags: string[];          // 适用场景标签
  description: string;
}

function createVllmModel(
  id: string,
  baseUrl: string,
  contextWindow = 32768,
  maxTokens = 4096
): Model<"openai-completions"> {
  return {
    id, name: id,
    api: "openai-completions",
    provider: "vllm",
    baseUrl,
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow, maxTokens,
    compat: { supportsStore: false, supportsDeveloperRole: false, supportsUsageInStreaming: true },
  };
}

// ② 注册可用模型（这里都指向同一个 vLLM 实例做演示）
const VLLM_BASE = process.env.VLLM_BASE_URL || "http://192.168.12.178:8383/v1";

const registry: ModelEntry[] = [
  {
    model: createVllmModel("Qwen2.5-32B-Instruct", VLLM_BASE),
    tags: ["chat", "code", "reasoning"],
    description: "通用 32B 模型，适合大多数任务",
  },
  // 如果你有多个模型在不同端口，可以这样配置：
  // {
  //   model: createVllmModel("Qwen2.5-Coder-32B-Instruct", "http://gpu-server:8001/v1"),
  //   tags: ["code"],
  //   description: "代码专用模型",
  // },
  // {
  //   model: createVllmModel("Qwen2.5-7B-Instruct", "http://gpu-server:8002/v1"),
  //   tags: ["chat", "simple"],
  //   description: "轻量模型，简单问答用",
  // },
];

// ③ 简单路由：根据关键词选择模型
function selectModel(question: string): ModelEntry {
  const codeKeywords = ["代码", "编程", "函数", "class", "bug", "实现", "code"];
  const reasonKeywords = ["分析", "推理", "比较", "为什么", "原因", "设计"];

  if (codeKeywords.some(k => question.includes(k))) {
    return registry.find(e => e.tags.includes("code")) || registry[0];
  }
  if (reasonKeywords.some(k => question.includes(k))) {
    return registry.find(e => e.tags.includes("reasoning")) || registry[0];
  }
  return registry.find(e => e.tags.includes("chat")) || registry[0];
}

// ④ 测试不同类型的问题
const questions = [
  "用 Python 实现一个简单的 LRU 缓存",
  "分析一下：自托管 LLM 和云 API 各自的优劣？",
  "今天天气怎么样？",
];

for (const question of questions) {
  const entry = selectModel(question);
  console.log(`\n${"═".repeat(60)}`);
  console.log(`问题: ${question}`);
  console.log(`路由 → ${entry.model.id} (${entry.description})`);
  console.log(`端点: ${entry.model.baseUrl}`);
  console.log("─".repeat(60));

  const context: Context = {
    systemPrompt: "你是一个智能助手，回答简洁直接。",
    messages: [{ role: "user", content: question, timestamp: Date.now() }],
  };

  try {
    const reply = await completeSimple(entry.model, context, { apiKey: "not-needed" });
    const text = reply.content
      .filter((c) => c.type === "text")
      .map((c) => (c as { type: "text"; text: string }).text)
      .join("");
    console.log(`\n回答: ${text}`);
    console.log(`\n(tokens: ${reply.usage.input} in / ${reply.usage.output} out)`);
  } catch (err: any) {
    console.error(`调用失败: ${err.message}`);
  }
}
