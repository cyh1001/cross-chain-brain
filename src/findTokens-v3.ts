// findTokens-v3.ts
// ------------------------------------------
// ⭐️ 版本 3: 修复 (添加 '0x-version: v2' Header)
// ------------------------------------------

import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

const ZERO_EX_API_KEY = process.env.ZERO_EX_API_KEY;

if (!ZERO_EX_API_KEY) {
    console.error("错误：请在 .env 文件中设置 ZERO_EX_API_KEY");
    process.exit(1);
}

// ⭐️ 关键修复: 添加 0x-version header
const API_HEADERS = { 
    "0x-api-key": ZERO_EX_API_KEY,
    "0x-version": "v2" // <-- 必需的 V2 Header
};

const CHAIN_ENDPOINTS: { [key: string]: string } = {
    "optimism": "https://optimism.api.0x.org",
    "base": "https://base.api.0x.org",
    "arbitrum": "https://arbitrum.api.0x.org",
    "polygon": "https://polygon.api.0x.org",
};

const chain = process.argv[2];
const symbol = process.argv[3];

if (!chain || !symbol) {
    console.error("用法: npx ts-node findTokens-v3.ts <CHAIN> <SYMBOL>");
    console.log("例如: npx ts-node findTokens-v3.ts optimism USDC");
    process.exit(1);
}

const endpoint = CHAIN_ENDPOINTS[chain.toLowerCase()];

if (!endpoint) {
    console.error(`错误：不支持的链 "${chain}"`);
    process.exit(1);
}

async function findToken() {
    console.log(`正在 ${chain.toUpperCase()} 上搜索 "${symbol.toUpperCase()}" (使用 v2 Header)...`);
    console.log(`查询 URL: ${endpoint}/swap/v2/tokens`); // ⭐️ 使用 /v2/tokens
    
    try {
        // ⭐️ 确保我们调用 /v2/tokens 端点
        const response = await axios.get(
            `${endpoint}/swap/v2/tokens`,
            { headers: API_HEADERS }
        );

        const tokens = response.data.records;
        const results = tokens.filter((token: any) => 
            token.symbol.toUpperCase() === symbol.toUpperCase()
        );

        if (results.length > 0) {
            console.log(`\x1b[32m%s\x1b[0m`, `✅ 找到了 ${results.length} 个匹配项:`);
            results.forEach((token: any) => {
                console.log(`  ---------------------------------`);
                console.log(`  - 符号: ${token.symbol}`);
                console.log(`    地址: ${token.address}`);
                console.log(`    小数: ${token.decimals}`);
                console.log(`    名称: ${token.name}`);
            });
            console.log(`  ---------------------------------`);
        } else {
            console.log(`\x1b[31m%s\x1b[0m`, `❌ 未能在 0x 列表中找到 "${symbol.toUpperCase()}"`);
        }

    } catch (error: any) {
        if (axios.isAxiosError(error) && error.response) {
            console.error(`\x1b[31mAPI 错误: ${error.response.status}`);
            console.error(`    错误数据: ${JSON.stringify(error.response.data, null, 2)}`); 
        } else {
            console.error(`\x1b[31m错误: ${(error as Error).message}\x1b[0m`);
        }
    }
}

findToken();