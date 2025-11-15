// src/monitor-v7-direct.ts
// ------------------------------------------
// ⭐️ 版本 8: 修复 (1) Checksum 错误 (2) 错误的 Router 地址
// ------------------------------------------

import { ethers } from "ethers";
import dotenv from "dotenv";

// 同样的 V2 ABI
const UNISWAP_V2_ROUTER_ABI = [
  "function getAmountsOut(uint amountIn, address[] memory path) public view returns (uint[] memory amounts)"
];

dotenv.config();

// 1. 加载 RPC URLs (不变)
const BASE_RPC_URL = process.env.BASE_RPC_URL;
const OPTIMISM_RPC_URL = process.env.OPTIMISM_RPC_URL;

if (!BASE_RPC_URL || !OPTIMISM_RPC_URL) {
    console.error("错误：请在 .env 文件中设置 BASE_RPC_URL 和 OPTIMISM_RPC_URL");
    process.exit(1);
}

// 2. ⭐️ 资产定义 (全部已修复)

// --- Base (⭐️ 全部改为小写以避免 Checksum 错误) ---
const BASE_ROUTER_ADDR = "0x4752ba8db2519335802c06a4518113221974d080"; // Base SushiSwap Router
const WETH_ADDR_BASE: string = "0x4200000000000000000000000000000000000006";
const USDC_ADDR_BASE: string = "0x833589fcd6ed6e08f4c7c32d4f71b54bda02913"; // Native USDC (6 位)

// --- Optimism (⭐️ 全部改为小写以避免 Checksum 错误) ---
const OPTIMISM_ROUTER_ADDR = "0x39a13a772b93a126151320b13b86c045b736ab02"; // OP SushiSwap Router
const WETH_ADDR_OPT: string = "0x4200000000000000000000000000000000000006";
const USDC_ADDR_OPT: string = "0x0b2c639c533813f4aa9d7837caf62653d097ff85";// Native USDC (6 位)
// 3. 策略参数 (不变)
const TRADE_AMOUNT_USD: number = 100;
const PROFIT_THRESHOLD_USD: number = 0.50;
const CHECK_INTERVAL_MS: number = 10000;

// 4. Ethers Provider (不变)
const providerBase = new ethers.JsonRpcProvider(BASE_RPC_URL);
const providerOpt = new ethers.JsonRpcProvider(OPTIMISM_RPC_URL);

// 5. ⭐️ 创建合约实例 (现在指向了正确的地址)
const routerBase = new ethers.Contract(BASE_ROUTER_ADDR, UNISWAP_V2_ROUTER_ABI, providerBase);
const routerOpt = new ethers.Contract(OPTIMISM_ROUTER_ADDR, UNISWAP_V2_ROUTER_ABI, providerOpt); // ⭐️


async function checkArbitrage() {
    console.log("------------------------------------------");
    console.log(`[${new Date().toLocaleTimeString()}] 正在检查 $${TRADE_AMOUNT_USD} WETH/USDC 的机会 (直接查询合约)...`);

    try {
        // --- Gas 估算 (保持简单) ---
        const GAS_COST_BASE_USD: number = 0.05; 
        const GAS_COST_OPT_USD: number = 0.05;
        const TOTAL_GAS_COST: number = GAS_COST_BASE_USD + GAS_COST_OPT_USD;

        // --- 场景 1: 在 Optimism 买 (USDC -> WETH), 在 Base 卖 (WETH -> USDC) ---

        const pathOptBuy: string[] = [USDC_ADDR_OPT, WETH_ADDR_OPT]; // ⭐️ 使用已修复的地址
        const pathBaseSell: string[] = [WETH_ADDR_BASE, USDC_ADDR_BASE];

        const usdcAmountIn_6_decimals = ethers.parseUnits(TRADE_AMOUNT_USD.toString(), 6);

        // A. ⭐️ 在 Optimism 上用 $100 USDC 能买多少 WETH？
        console.log("    [DEBUG] 1. 正在查询 OPTIMISM (Buy)...");
        const amountsOptOut = await routerOpt.getAmountsOut(usdcAmountIn_6_decimals, pathOptBuy);
        const wethAmountOut: ethers.BigNumberish = amountsOptOut[1];
        console.log("    [DEBUG] 1. OPTIMISM 查询成功。");

        // B. ⭐️ 在 Base 上卖出这些 WETH 能得到多少 USDC？
        console.log("    [DEBUG] 2. 正在查询 BASE (Sell)...");
        const amountsBaseOut = await routerBase.getAmountsOut(wethAmountOut, pathBaseSell);
        const usdcAmountOut: ethers.BigNumberish = amountsBaseOut[1];
        console.log("    [DEBUG] 2. BASE 查询成功。");

        // C. 计算利润 (不变)
        const usdcAmountOut_formatted: number = parseFloat(ethers.formatUnits(usdcAmountOut, 6));
        const profit: number = usdcAmountOut_formatted - TRADE_AMOUNT_USD - TOTAL_GAS_COST;
        console.log("    [DEBUG] 3. 利润计算成功。");

        if (profit > PROFIT_THRESHOLD_USD) {
            console.log(`\x1b[32m%s\x1b[0m`, `!!! 利润机会 (OPT -> BASE) !!!`); // 绿色
            console.log(`    在 Optimism 买入 $${TRADE_AMOUNT_USD} USDC`);
            console.log(`    在 Base 卖出得到 $${usdcAmountOut_formatted.toFixed(2)} USDC`);
            console.log(`    Gas 成本: ~$${TOTAL_GAS_COST.toFixed(2)}`);
            console.log(`    净利润: $${profit.toFixed(2)}`);
        } else {
            console.log(`[OPT -> BASE] 卖出 $${usdcAmountOut_formatted.toFixed(2)} | 利润 $${profit.toFixed(2)} (未达标)`);
        }

    } catch (error: any) { 
        console.error(`\x1b[31m%s\x1b[0m`, `!!! 核心错误 !!!`);
        if (error.reason) {
            console.error(`    合约错误: ${error.reason}`);
        } else {
            console.error(`    非合约错误: ${(error as Error).message}`);
        }
    }
}

// 启动“大脑”
function startMonitor() {
    console.log("启动跨链套利“大脑”（只读监控器）... [v8: 已修复 Checksum 和 Router 地址]");
    console.log(`监控链: Base, Optimism | 资产: WETH/USDC`);
    console.log(`------------------------------------------`);
    
    checkArbitrage();
    setInterval(checkArbitrage, CHECK_INTERVAL_MS);
}

startMonitor();