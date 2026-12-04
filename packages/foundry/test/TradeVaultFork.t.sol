// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test, console2 } from "forge-std/Test.sol";
import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

import { ITradeVault } from "../contracts/interfaces/ITradeVault.sol";
import { TradeVault } from "../contracts/TradeVault.sol";
import { PriceMath } from "../contracts/libraries/PriceMath.sol";

interface IQuoterV2 {
    struct QuoteExactInputSingleParams {
        address tokenIn;
        address tokenOut;
        uint256 amountIn;
        uint24 fee;
        uint160 sqrtPriceLimitX96;
    }

    function quoteExactInputSingle(QuoteExactInputSingleParams memory params)
        external
        returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate);
}

interface IFiatTokenV2 {
    function masterMinter() external view returns (address);
    function configureMinter(address minter, uint256 minterAllowedAmount) external returns (bool);
    function mint(address to, uint256 amount) external returns (bool);
}

/// @title TradeVaultForkTest
/// @notice Sepolia fork test verifying TradeVault against real Uniswap v3 QuoterV2 and SwapRouter02.
/// @dev Official address sources (copied from origin/t04-uniswap-direct lib/uniswap/config.ts):
///      - QuoterV2 & SwapRouter02: https://developers.uniswap.org/deployments.json
///      - WETH9: https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments
///      - USDC (Circle Sepolia): https://developers.circle.com/stablecoins/usdc-contract-addresses
contract TradeVaultForkTest is Test {
    // Ethereum Sepolia (chainId 11155111) official addresses
    address internal constant SEPOLIA_USDC = 0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238;
    address internal constant SEPOLIA_WETH = 0xfFf9976782d46CC05630D1f6eBAb18b2324d6B14;
    address internal constant SEPOLIA_QUOTER_V2 = 0xEd1f6473345F45b75F8179591dd5bA1888cf2FB3;
    address internal constant SEPOLIA_SWAP_ROUTER_02 = 0x3bFA4769FB09eefC5a80d6E87c3B9C650f7Ae48E;
    uint24 internal constant POOL_FEE = 500;
    uint256 internal constant FORK_BLOCK = 12_264_697;

    uint256 internal constant TEST_AMOUNT_IN = 5 * 1e6; // 5 USDC (6 decimals)

    address internal owner = makeAddr("forkOwner");
    address internal user = makeAddr("forkUser");

    TradeVault internal vault;
    bool internal forkActive;

    function setUp() public {
        string memory rpc = vm.envOr("SEPOLIA_RPC_URL", string(""));
        if (bytes(rpc).length == 0) {
            vm.skip(true);
            return;
        }

        vm.createSelectFork(rpc, FORK_BLOCK);
        forkActive = true;

        vault = new TradeVault(SEPOLIA_USDC, SEPOLIA_WETH, POOL_FEE, SEPOLIA_SWAP_ROUTER_02, owner);

        // Fund user with 5 USDC via Circle FiatTokenV2 masterMinter on the fork (deal() fails on proxy storage).
        _fundSepoliaUsdc(user, TEST_AMOUNT_IN);

        vm.prank(user);
        IERC20(SEPOLIA_USDC).approve(address(vault), TEST_AMOUNT_IN);
    }

    function _fundSepoliaUsdc(address to, uint256 amount) internal {
        // Circle FiatTokenV2 is a proxy, so deal() cannot set USDC balances; fund gas ETH and mint USDC via masterMinter prank (fork test only).
        try vm.deal(to, 1 ether) { } catch { }
        address masterMinter = IFiatTokenV2(SEPOLIA_USDC).masterMinter();
        address minter = makeAddr("forkUsdcMinter");
        vm.prank(masterMinter);
        IFiatTokenV2(SEPOLIA_USDC).configureMinter(minter, amount);
        vm.prank(minter);
        IFiatTokenV2(SEPOLIA_USDC).mint(to, amount);
    }

    function test_Fork_ExecuteBuy_SepoliaSwapRouter02() public {
        if (!forkActive) vm.skip(true);

        (uint256 quoteOut,,, uint256 gasEstimate) = IQuoterV2(SEPOLIA_QUOTER_V2)
            .quoteExactInputSingle(
                IQuoterV2.QuoteExactInputSingleParams({
                    tokenIn: SEPOLIA_USDC,
                    tokenOut: SEPOLIA_WETH,
                    amountIn: TEST_AMOUNT_IN,
                    fee: POOL_FEE,
                    sqrtPriceLimitX96: 0
                })
            );
        assertGt(quoteOut, 0, "QuoterV2 returned zero quote");

        uint256 quotedPriceX6 = PriceMath.quotedUsdcPerEthX6(TEST_AMOUNT_IN, quoteOut);
        // Set max price slightly above the Sepolia pool quote so priceFloor <= quoteOut for the swap test.
        uint256 maxUsdcPerEthX6 = (quotedPriceX6 * 105) / 100;

        ITradeVault.BuyParams memory p = ITradeVault.BuyParams({
            requestId: keccak256("sepolia-fork-swap-1"),
            amountIn: TEST_AMOUNT_IN,
            maxUsdcPerEthX6: maxUsdcPerEthX6,
            quoteOut: quoteOut,
            maxSlippageBps: 100, // 1%
            deadline: block.timestamp + 90
        });

        (,, uint256 effectiveMinOut) = vault.previewMinOut(p);

        uint256 usdcBefore = IERC20(SEPOLIA_USDC).balanceOf(user);
        uint256 wethBefore = IERC20(SEPOLIA_WETH).balanceOf(user);

        vm.prank(user);
        uint256 received = vault.executeBuy(p);

        uint256 usdcAfter = IERC20(SEPOLIA_USDC).balanceOf(user);
        uint256 wethAfter = IERC20(SEPOLIA_WETH).balanceOf(user);

        console2.log("Fork block:", block.number);
        console2.log("QuoterV2 gasEstimate:", gasEstimate);
        console2.log("QuoteOut (WETH wei):", quoteOut);
        console2.log("Quoted price (USDC/ETH X6):", quotedPriceX6);
        console2.log("EffectiveMinOut (WETH wei):", effectiveMinOut);
        console2.log("Received (WETH wei):", received);

        assertGt(wethAfter, wethBefore, "WETH balance did not increase");
        assertEq(wethAfter - wethBefore, received, "WETH delta mismatch");
        assertGe(received, effectiveMinOut, "received below effectiveMinOut");
        assertEq(usdcBefore - usdcAfter, TEST_AMOUNT_IN, "USDC spent mismatch");
        assertTrue(vault.executed(user, p.requestId), "requestId not marked executed");
        assertEq(
            IERC20(SEPOLIA_USDC).allowance(address(vault), SEPOLIA_SWAP_ROUTER_02), 0, "router allowance not reset"
        );
    }

    function test_Fork_RevertWhen_PriceFloorAbovePoolQuote() public {
        if (!forkActive) vm.skip(true);

        (uint256 quoteOut,,,) = IQuoterV2(SEPOLIA_QUOTER_V2)
            .quoteExactInputSingle(
                IQuoterV2.QuoteExactInputSingleParams({
                    tokenIn: SEPOLIA_USDC,
                    tokenOut: SEPOLIA_WETH,
                    amountIn: TEST_AMOUNT_IN,
                    fee: POOL_FEE,
                    sqrtPriceLimitX96: 0
                })
            );

        // Realistic mainnet-like limit (3,000 USDC/ETH) is far below Sepolia pool rate (~47,293 USDC/ETH),
        // so on-chain priceFloor >> quoteOut and the real SwapRouter02 swap must revert.
        uint256 strictMaxUsdcPerEthX6 = 3_000_000_000;
        ITradeVault.BuyParams memory p = ITradeVault.BuyParams({
            requestId: keccak256("sepolia-fork-pricefloor-revert"),
            amountIn: TEST_AMOUNT_IN,
            maxUsdcPerEthX6: strictMaxUsdcPerEthX6,
            quoteOut: quoteOut,
            maxSlippageBps: 100,
            deadline: block.timestamp + 90
        });

        (uint256 priceFloor,, uint256 effectiveMinOut) = vault.previewMinOut(p);
        assertGt(priceFloor, quoteOut, "expected priceFloor above pool quote");
        assertEq(effectiveMinOut, priceFloor);

        uint256 usdcBefore = IERC20(SEPOLIA_USDC).balanceOf(user);
        uint256 wethBefore = IERC20(SEPOLIA_WETH).balanceOf(user);

        vm.expectRevert(bytes("Too little received"));
        vm.prank(user);
        vault.executeBuy(p);

        assertEq(IERC20(SEPOLIA_USDC).balanceOf(user), usdcBefore, "USDC should remain intact");
        assertEq(IERC20(SEPOLIA_WETH).balanceOf(user), wethBefore, "WETH should remain unchanged");
        assertFalse(vault.executed(user, p.requestId), "requestId should remain unexecuted");
    }

    function test_Fork_ExecuteBuyFor_AutonomousAndPolicyLimit() public {
        if (!forkActive) vm.skip(true);

        address agent = makeAddr("forkAgent");

        // Top up user so two 5 USDC swaps would be affordable if not capped by dailyLimit.
        _fundSepoliaUsdc(user, TEST_AMOUNT_IN);

        (uint256 quoteOut,,,) = IQuoterV2(SEPOLIA_QUOTER_V2)
            .quoteExactInputSingle(
                IQuoterV2.QuoteExactInputSingleParams({
                    tokenIn: SEPOLIA_USDC,
                    tokenOut: SEPOLIA_WETH,
                    amountIn: TEST_AMOUNT_IN,
                    fee: POOL_FEE,
                    sqrtPriceLimitX96: 0
                })
            );
        assertGt(quoteOut, 0, "QuoterV2 returned zero quote");

        uint256 quotedPriceX6 = PriceMath.quotedUsdcPerEthX6(TEST_AMOUNT_IN, quoteOut);
        uint256 maxUsdcPerEthX6 = (quotedPriceX6 * 105) / 100;

        // User approves 10 USDC and configures an autonomous policy with a 7 USDC daily cap.
        vm.startPrank(user);
        IERC20(SEPOLIA_USDC).approve(address(vault), 2 * TEST_AMOUNT_IN);
        vault.setAgentPolicy(
            ITradeVault.AgentPolicy({
                agent: agent,
                maxAmountPerTrade: TEST_AMOUNT_IN,
                dailyLimit: 7 * 1e6,
                maxUsdcPerEthX6: maxUsdcPerEthX6,
                maxSlippageBps: 100,
                validUntil: uint64(block.timestamp + 1 days)
            })
        );
        vm.stopPrank();

        ITradeVault.BuyParams memory p1 = ITradeVault.BuyParams({
            requestId: keccak256("sepolia-fork-autonomous-1"),
            amountIn: TEST_AMOUNT_IN,
            maxUsdcPerEthX6: maxUsdcPerEthX6,
            quoteOut: quoteOut,
            maxSlippageBps: 100,
            deadline: block.timestamp + 90
        });
        (,, uint256 effectiveMinOut) = vault.previewMinOut(p1);

        uint256 userUsdcBefore = IERC20(SEPOLIA_USDC).balanceOf(user);
        uint256 userWethBefore = IERC20(SEPOLIA_WETH).balanceOf(user);

        vm.prank(agent);
        uint256 received = vault.executeBuyFor(user, p1);

        uint256 userUsdcAfter = IERC20(SEPOLIA_USDC).balanceOf(user);
        uint256 userWethAfter = IERC20(SEPOLIA_WETH).balanceOf(user);

        console2.log("Autonomous fork received (WETH wei):", received);

        assertGt(received, 0, "received zero WETH");
        assertGe(received, effectiveMinOut, "received below effectiveMinOut");
        assertEq(userWethAfter - userWethBefore, received, "WETH must go to user");
        assertEq(userUsdcBefore - userUsdcAfter, TEST_AMOUNT_IN, "USDC must come from user");
        assertEq(IERC20(SEPOLIA_USDC).balanceOf(agent), 0, "agent must hold no USDC");
        assertEq(IERC20(SEPOLIA_WETH).balanceOf(agent), 0, "agent must hold no WETH");
        assertEq(IERC20(SEPOLIA_USDC).balanceOf(address(vault)), 0, "vault must hold no USDC");
        assertEq(IERC20(SEPOLIA_WETH).balanceOf(address(vault)), 0, "vault must hold no WETH");
        assertEq(
            IERC20(SEPOLIA_USDC).allowance(address(vault), SEPOLIA_SWAP_ROUTER_02), 0, "router allowance not reset"
        );
        assertTrue(vault.executed(user, p1.requestId), "requestId not marked executed");
        assertEq(vault.spentToday(user), TEST_AMOUNT_IN, "spentToday mismatch");

        // Second 5 USDC swap pushes daily spend to 10 > 7 USDC dailyLimit -> PolicyLimitExceeded.
        ITradeVault.BuyParams memory p2 = ITradeVault.BuyParams({
            requestId: keccak256("sepolia-fork-autonomous-2"),
            amountIn: TEST_AMOUNT_IN,
            maxUsdcPerEthX6: maxUsdcPerEthX6,
            quoteOut: quoteOut,
            maxSlippageBps: 100,
            deadline: block.timestamp + 90
        });

        vm.expectRevert(ITradeVault.PolicyLimitExceeded.selector);
        vm.prank(agent);
        vault.executeBuyFor(user, p2);

        assertEq(IERC20(SEPOLIA_USDC).balanceOf(user), userUsdcAfter, "user USDC changed on rejected call");
        assertEq(IERC20(SEPOLIA_WETH).balanceOf(user), userWethAfter, "user WETH changed on rejected call");
        assertFalse(vault.executed(user, p2.requestId), "rejected requestId marked executed");
    }
}
