// src/monitor.ts
// ------------------------------------------
// ⭐️ 版本 6: 最终方案 (Base vs. Optimism)
// ------------------------------------------

import { ethers, BigNumberish } from "ethers";
import axios from "axios";
import dotenv from "dotenv";

dotenv.config();

// 1. 加载所有密钥 (包括 OPTIMISM)
const BASE_RPC_URL = process.env.BASE_RPC_URL;
const OPTIMISM_RPC_URL = process.env.OPTIMISM_RPC_URL; // ⭐️
const ZERO_EX_API_KEY = process.env.ZERO_EX_API_KEY;

if (!BASE_RPC_URL || !OPTIMISM_RPC_URL || !ZERO_EX_API_KEY) {
    console.error("错误：请在 .env 文件中设置 BASE_RPC_URL, OPTIMISM_RPC_URL 和 ZERO_EX_API_KEY");
    process.exit(1);
}

// 2. ⭐️ 资产定义 (Base & Optimism)
// WETH 在这两条链上地址“几乎”相同，但 USDC 不同
const WETH_ADDR_BASE: string = "0x4200000000000000000000000000000000000006"; // Base WETH
const WETH_ADDR_OPT: string = "0x4200000000000000000000000000000000000006";  // Optimism WETH (是的, 它们是一样的)

const USDC_ADDR_BASE: string = "0x833589fCD6eDb6E08f4c7C32D4f71b54bda02913"; // Base USDC (Native, 6 位)
const USDC_ADDR_OPT: string = "0x0b2C639c533813f4Aa9D7837E111Ea3fE563A4aC";  // Optimism USDC (Native, 6 位)

// 3. 策略参数 (不变)
const TRADE_AMOUNT_USD: number = 100;
const PROFIT_THRESHOLD_USD: number = 0.50;
const CHECK_INTERVAL_MS: number = 10000;

// 4. Ethers Provider (Base & Optimism)
const providerBase = new ethers.JsonRpcProvider(BASE_RPC_URL);
const providerOpt = new ethers.JsonRpcProvider(OPTIMISM_RPC_URL); // ⭐️

// 5. ⭐️ 0x API 配置 (Base & Optimism)
const API_BASE_URL_OPT: string = "https://optimism.api.0x.org"; // ⭐️
const API_BASE_URL_BASE: string = "https://base.api.0x.org";
const API_HEADERS = { "0x-api-key": ZERO_EX_API_KEY };

interface ZeroExQuoteResponse {
    buyAmount: string;
    gas: string;
}

async function checkArbitrage() {
    console.log("------------------------------------------");
    console.log(`[${new Date().toLocaleTimeString()}] 正在检查 $${TRADE_AMOUNT_USD} WETH/USDC 的机会 (Base vs Optimism)...`);

    try {
        // --- Gas 估算 (保持简单) ---
        const GAS_COST_BASE_USD: number = 0.05;
        const GAS_COST_OPT_USD: number = 0.05; // Optimism Gas 也很便宜
        const TOTAL_GAS_COST: number = GAS_COST_BASE_USD + GAS_COST_OPT_USD;

        // --- 场景 1: 在 Optimism 买 (USDC -> WETH), 在 Base 卖 (WETH -> USDC) ---

        const usdcAmountToSwapStr: string = ethers.parseUnits(TRADE_AMOUNT_USD.toString(), 6).toString();

        // A. ⭐️ 在 Optimism 上用 $100 USDC 能买多少 WETH？
        console.log("    [DEBUG] 1. 正在查询 OPTIMISM (Buy)...");
        const optParams = {
            sellToken: USDC_ADDR_OPT,
            buyToken: WETH_ADDR_OPT,
            sellAmount: usdcAmountToSwapStr
        };
        const quoteOptBuy = await axios.get<ZeroExQuoteResponse>(
            `${API_BASE_URL_OPT}/swap/v1/quote`,
            { headers: API_HEADERS, params: optParams }
        );
        console.log("    [DEBUG] 1. OPTIMISM 查询成功。");
        const wethAmountOut: string = quoteOptBuy.data.buyAmount;

        // B. ⭐️ 在 Base 上卖出这些 WETH 能得到多少 USDC？
        console.log("    [DEBUG] 2. 正在查询 BASE (Sell)...");
        const baseParams = {
            sellToken: WETH_ADDR_BASE,
            buyToken: USDC_ADDR_BASE,
            sellAmount: wethAmountOut
        };
        const quoteBaseSell = await axios.get<ZeroExQuoteResponse>(
            `${API_BASE_URL_BASE}/swap/v1/quote`,
            { headers: API_HEADERS, params: baseParams }
        );
        console.log("    [DEBUG] 2. BASE 查询成功。");
        const usdcAmountOutStr: string = quoteBaseSell.data.buyAmount;

        // C. 计算利润 (不变)
        const usdcAmountOut: number = parseFloat(ethers.formatUnits(usdcAmountOutStr, 6));
        const profit: number = usdcAmountOut - TRADE_AMOUNT_USD - TOTAL_GAS_COST;
        console.log("    [DEBUG] 3. 利润计算成功。");

        if (profit > PROFIT_THRESHOLD_USD) {
            console.log(`\x1b[32m%s\x1b[0m`, `!!! 利润机会 (OPT -> BASE) !!!`);
            console.log(`    在 Optimism 买入 $${TRADE_AMOUNT_USD} USDC`);
            console.log(`    在 Base 卖出得到 $${usdcAmountOut.toFixed(2)} USDC`);
            console.log(`    Gas 成本: ~$${TOTAL_GAS_COST.toFixed(2)}`);
            console.log(`    净利润: $${profit.toFixed(2)}`);
        } else {
            console.log(`[OPT -> BASE] 卖出 $${usdcAmountOut.toFixed(2)} | 利润 $${profit.toFixed(2)} (未达标)`);
        }

        // --- 场景 2: 在 Base 买, 在 Optimism 卖 (反向) ---
        // (作为练习)

    } catch (error: any) { 
        console.error(`\x1b[31m%s\x1b[0m`, `!!! 核心错误 !!!`);
        if (axios.isAxiosError(error) && error.response) {
            console.error(`    错误状态: ${error.response.status}`);
            console.error(`    错误数据: ${JSON.stringify(error.response.data, null, 2)}`); 
        } else {
            console.error(`    非 API 错误: ${(error as Error).message}`);
        }
    }
}

// 启动“大脑”
function startMonitor() {
    console.log("启动跨_链套利“大脑”（只读监控器）... [v6: Base vs Optimism]");
    console.log(`监控链: Base, Optimism | 资产: WETH/USDC`);
    console.log(`------------------------------------------`);

    checkArbitrage();
    setInterval(checkArbitrage, CHECK_INTERVAL_MS);
}

startMonitor();