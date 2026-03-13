/**
 * Hello World 函数
 * @param name 可选的名称，默认值为 "World"
 * @returns Hello World 问候语
 */
export function helloWorld(name: string = "World"): string {
    return `Hello, ${name}!`;
}

// 如果直接运行此文件
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

if (process.argv[1] === __filename) {
    console.log(helloWorld());
    console.log(helloWorld("张三"));
}
