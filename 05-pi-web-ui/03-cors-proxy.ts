/**
 * 示例 3：简单 CORS 代理服务器
 *
 * 浏览器由于跨域限制，无法直接请求 LLM API。
 * 这个代理转发请求并添加 CORS 头，让浏览器端的 pi-web-ui 能正常工作。
 *
 * 运行方式：
 *   npm run 05:proxy
 *   # 或
 *   tsx 05-pi-web-ui/03-cors-proxy.ts
 *
 * 代理监听 http://localhost:3001
 * pi-web-ui 会自动发送 /?url=<encoded-url> 格式的请求
 */

import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { request as httpsRequest } from "node:https";
import { request as httpRequest } from "node:http";
import { URL } from "node:url";

const PORT = 3001;

function handleCors(res: ServerResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Expose-Headers", "*");
}

async function handler(req: IncomingMessage, res: ServerResponse) {
  handleCors(res);

  // 预检请求直接返回
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  // 从查询参数中提取目标地址（匹配 pi-web-ui 的 proxy-utils 格式）
  // pi-web-ui 把 model.baseUrl 编码到 ?url= 参数中，SDK 再追加 API 路径
  // 例如：http://localhost:3001/?url=https%3A%2F%2Fapi.minimaxi.com%2Fanthropic/v1/messages
  //   →  转发到 https://api.minimaxi.com/anthropic/v1/messages
  const rawUrl = req.url ?? "";

  // 提取 ?url= 后面的全部内容（包括 SDK 追加的路径）
  const urlParamMatch = rawUrl.match(/[?&]url=([^&]+)(.*)/);
  let targetUrl: string | null = null;

  if (urlParamMatch) {
    // 解码 baseUrl，再拼接 SDK 追加的路径
    const baseUrl = decodeURIComponent(urlParamMatch[1]);
    // urlParamMatch[2] 可能包含 SDK 追加的路径（在 ?url=xxx 之后）
    // 但实际上 SDK 是把路径直接追加到整个 URL 后面
    // 所以实际的 req.url 是：/?url=<encoded-base>/v1/messages
    // 我们需要找到编码部分的结尾和追加路径的开始
    targetUrl = baseUrl;

    // 检查 rawUrl 中在 ?url= 参数值之后是否有额外路径
    // SDK 追加路径后，URL 变成: /?url=https%3A%2F%2Fapi.minimaxi.com%2Fanthropic/v1/messages
    // 找到未编码的路径部分（/v1/messages）
    const questionMarkIdx = rawUrl.indexOf("?url=");
    if (questionMarkIdx !== -1) {
      const afterParam = rawUrl.slice(questionMarkIdx + 5); // 跳过 "?url="
      // 找到第一个未编码的 "/" —— 这是 SDK 追加的路径
      // 编码后的 "/" 是 "%2F"，所以原始 "/" 就是追加的路径分隔符
      const firstSlash = afterParam.indexOf("/");
      if (firstSlash !== -1) {
        const encodedBase = afterParam.slice(0, firstSlash);
        const appendedPath = afterParam.slice(firstSlash);
        targetUrl = decodeURIComponent(encodedBase) + appendedPath;
      }
    }
  }

  if (!targetUrl || !targetUrl.startsWith("http")) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      error: "请提供目标 URL",
      usage: `http://localhost:${PORT}/?url=${encodeURIComponent("https://api.minimaxi.com/anthropic")}`,
    }));
    return;
  }

  console.log(`[代理] ${req.method} → ${targetUrl}`);

  try {
    const url = new URL(targetUrl);
    const isHttps = url.protocol === "https:";
    const reqFn = isHttps ? httpsRequest : httpRequest;

    // 构建转发请求的 headers（移除 host 相关的）
    const forwardHeaders: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (["host", "origin", "referer"].includes(key.toLowerCase())) continue;
      if (value) forwardHeaders[key] = Array.isArray(value) ? value.join(", ") : value;
    }

    // 转发请求
    const proxyReq = reqFn(
      url,
      {
        method: req.method,
        headers: forwardHeaders,
      },
      (proxyRes) => {
        handleCors(res);
        res.writeHead(proxyRes.statusCode ?? 500, proxyRes.headers);
        // 流式管道传输——支持 SSE 流式响应
        proxyRes.pipe(res);
      },
    );

    proxyReq.on("error", (err) => {
      console.error(`[代理错误] ${err.message}`);
      res.writeHead(502, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "代理请求失败", detail: err.message }));
    });

    // 将请求体转发
    req.pipe(proxyReq);
  } catch (err: any) {
    res.writeHead(400, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "无效的目标 URL", detail: err.message }));
  }
}

const server = createServer(handler);

server.listen(PORT, () => {
  console.log(`\n🌐 CORS 代理已启动: http://localhost:${PORT}`);
  console.log(`\n使用方式（查询参数格式，匹配 pi-web-ui proxy-utils）：`);
  console.log(`  原始请求:  https://api.minimax.chat/v1/chat/completions`);
  console.log(`  代理请求:  http://localhost:${PORT}/?url=${encodeURIComponent("https://api.minimax.chat/v1/chat/completions")}`);
  console.log(`\n按 Ctrl+C 停止`);
});
