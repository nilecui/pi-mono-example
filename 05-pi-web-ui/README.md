# 模块 05：pi-web-ui 示例

将 AI 聊天界面嵌入浏览器的示例集合。基于 Vite 构建，使用 MiniMax-M2.5 模型。

## 文件说明

| 文件 | 说明 |
|------|------|
| `src/01-chat-panel.ts` | ChatPanel 最简用法，一步创建完整聊天界面 |
| `src/02-agent-interface.ts` | 自定义顶栏 + 聊天区域 + 状态栏布局 |
| `src/04-customer-service.ts` | AI 客服悬浮窗实战（嵌入产品页面） |
| `03-cors-proxy.ts` | CORS 代理服务器（浏览器跨域必需） |

## 运行步骤

```bash
# 1. 进入示例目录并安装依赖
cd examples/05-pi-web-ui
npm install

# 2. 启动 CORS 代理（新终端窗口）
cd examples
npm run 05:proxy

# 3. 启动 Vite 开发服务器
cd examples/05-pi-web-ui
npm run dev

# 4. 打开浏览器
#    首页导航：http://localhost:5173
#    示例 1：  http://localhost:5173/01-chat-panel.html
#    示例 2：  http://localhost:5173/02-agent-interface.html
#    示例 4：  http://localhost:5173/04-customer-service.html
```

## 环境要求

```bash
# 设置 MiniMax API Key
export MINIMAX_CN_API_KEY=你的key

# 或在页面的设置面板中输入 API Key（ChatPanel 内置了 Key 管理界面）
```

> **注意**：pi-web-ui 使用 Lit Web Components + Tailwind CSS，需要通过 Vite 打包才能在浏览器运行。
