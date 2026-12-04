// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { Pausable } from "@openzeppelin/contracts/utils/Pausable.sol";

import { ITradeVault } from "../contracts/interfaces/ITradeVault.sol";
import { TradeVault } from "../contracts/TradeVault.sol";
import { MockERC20 } from "../contracts/mocks/MockERC20.sol";
import { MockSwapRouter } from "../contracts/mocks/MockSwapRouter.sol";

contract TradeVaultAutonomousTest is Test {
    uint24 internal constant POOL_FEE = 500;
    uint256 internal constant INITIAL_USDC = 5_000 * 1e6;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal agent = makeAddr("agent");
    address internal stranger = makeAddr("stranger");

    MockERC20 internal usdc;
    MockERC20 internal weth;
    MockSwapRouter internal router;
    TradeVault internal vault;

    function setUp() public {
        // Align to exact UTC day boundary + 1 hour so day-rollover math is deterministic.
        vm.warp(1_765_000_000);

        usdc = new MockERC20("USD Coin", "USDC", 6);
        weth = new MockERC20("Wrapped Ether", "WETH", 18);
        router = new MockSwapRouter();
        vault = new TradeVault(address(usdc), address(weth), POOL_FEE, address(router), owner);

        usdc.mint(alice, INITIAL_USDC);
        vm.prank(alice);
        usdc.approve(address(vault), type(uint256).max);

        usdc.mint(bob, INITIAL_USDC);
        vm.prank(bob);
        usdc.approve(address(vault), type(uint256).max);
    }

    function _defaultPolicy() internal view returns (ITradeVault.AgentPolicy memory) {
        return ITradeVault.AgentPolicy({
            agent: agent,
            maxAmountPerTrade: 100 * 1e6, // 100 USDC per trade
            dailyLimit: 250 * 1e6, // 250 USDC per UTC day
            maxUsdcPerEthX6: 3_200_000_000, // 3,200 USDC / ETH
            maxSlippageBps: 100, // 1%
            validUntil: uint64(block.timestamp + 2 days)
        });
    }

    function _defaultParams(bytes32 requestId) internal view returns (ITradeVault.BuyParams memory) {
        return ITradeVault.BuyParams({
            requestId: requestId,
            amountIn: 100 * 1e6,
            maxUsdcPerEthX6: 3_200_000_000,
            quoteOut: 32_000_000_000_000_000,
            maxSlippageBps: 100,
            deadline: block.timestamp + 90
        });
    }

    function _setAliceDefaultPolicy() internal returns (ITradeVault.AgentPolicy memory policy) {
        policy = _defaultPolicy();
        vm.prank(alice);
        vault.setAgentPolicy(policy);
    }

    // 1. Policy setup stores values, emits AgentPolicySet, and rejects invalid inputs
    function test_SetAgentPolicy_StoresAndValidatesInputs() public {
        ITradeVault.AgentPolicy memory policy = _defaultPolicy();

        vm.expectEmit(true, true, false, true, address(vault));
        emit ITradeVault.AgentPolicySet(alice, agent, policy.validUntil);
        vm.prank(alice);
        vault.setAgentPolicy(policy);

        (
            address storedAgent,
            uint256 maxPerTrade,
            uint256 dailyLimit,
            uint256 maxPrice,
            uint16 maxSlippage,
            uint64 validUntil
        ) = vault.policies(alice);
        assertEq(storedAgent, policy.agent);
        assertEq(maxPerTrade, policy.maxAmountPerTrade);
        assertEq(dailyLimit, policy.dailyLimit);
        assertEq(maxPrice, policy.maxUsdcPerEthX6);
        assertEq(maxSlippage, policy.maxSlippageBps);
        assertEq(validUntil, policy.validUntil);

        // Zero agent
        ITradeVault.AgentPolicy memory bad = _defaultPolicy();
        bad.agent = address(0);
        vm.expectRevert(ITradeVault.NotAuthorizedAgent.selector);
        vm.prank(alice);
        vault.setAgentPolicy(bad);

        // Already expired validUntil
        bad = _defaultPolicy();
        bad.validUntil = uint64(block.timestamp);
        vm.expectRevert(ITradeVault.PolicyExpired.selector);
        vm.prank(alice);
        vault.setAgentPolicy(bad);

        // Zero or over-cap maxAmountPerTrade, or dailyLimit < maxAmountPerTrade
        bad = _defaultPolicy();
        bad.maxAmountPerTrade = 0;
        vm.expectRevert(ITradeVault.InvalidAmount.selector);
        vm.prank(alice);
        vault.setAgentPolicy(bad);

        bad = _defaultPolicy();
        bad.maxAmountPerTrade = vault.MAX_AMOUNT_IN() + 1;
        bad.dailyLimit = bad.maxAmountPerTrade;
        vm.expectRevert(ITradeVault.InvalidAmount.selector);
        vm.prank(alice);
        vault.setAgentPolicy(bad);

        bad = _defaultPolicy();
        bad.dailyLimit = bad.maxAmountPerTrade - 1;
        vm.expectRevert(ITradeVault.InvalidAmount.selector);
        vm.prank(alice);
        vault.setAgentPolicy(bad);

        // Zero max price
        bad = _defaultPolicy();
        bad.maxUsdcPerEthX6 = 0;
        vm.expectRevert(ITradeVault.InvalidPrice.selector);
        vm.prank(alice);
        vault.setAgentPolicy(bad);

        // Slippage > 500 bps
        bad = _defaultPolicy();
        bad.maxSlippageBps = 501;
        vm.expectRevert(ITradeVault.SlippageTooHigh.selector);
        vm.prank(alice);
        vault.setAgentPolicy(bad);
    }

    // 2. Successful autonomous buy: funds pulled from user, WETH sent to user, agent holds 0, autonomous=true
    function test_ExecuteBuyFor_SucceedsAndSendsWethToUser() public {
        _setAliceDefaultPolicy();

        ITradeVault.BuyParams memory p = _defaultParams(keccak256("auto-ok-1"));
        (,, uint256 effective) = vault.previewMinOut(p);
        uint256 expectedOut = 32_500_000_000_000_000;
        router.setFixedAmountOut(expectedOut);

        uint256 aliceUsdcBefore = usdc.balanceOf(alice);
        uint256 aliceWethBefore = weth.balanceOf(alice);

        vm.expectEmit(true, true, false, true, address(vault));
        emit ITradeVault.SwapExecuted(alice, p.requestId, p.amountIn, expectedOut, effective, true);

        vm.prank(agent);
        uint256 amountOut = vault.executeBuyFor(alice, p);

        assertEq(amountOut, expectedOut);
        assertEq(aliceUsdcBefore - usdc.balanceOf(alice), p.amountIn);
        assertEq(weth.balanceOf(alice) - aliceWethBefore, expectedOut);
        assertEq(usdc.balanceOf(agent), 0);
        assertEq(weth.balanceOf(agent), 0);
        assertEq(usdc.balanceOf(address(vault)), 0);
        assertEq(weth.balanceOf(address(vault)), 0);
        assertEq(usdc.allowance(address(vault), address(router)), 0);
        assertTrue(vault.executed(alice, p.requestId));
        assertEq(vault.spentToday(alice), p.amountIn);
        assertEq(vault.spentDay(alice), block.timestamp / 1 days);
    }

    // 3. Unauthorized agent: caller not matching policy, or no policy set for target user
    function test_RevertWhen_UnauthorizedAgent() public {
        _setAliceDefaultPolicy();
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("auto-unauth"));

        // Stranger tries to execute for Alice
        vm.expectRevert(ITradeVault.NotAuthorizedAgent.selector);
        vm.prank(stranger);
        vault.executeBuyFor(alice, p);

        // Alice's agent tries to execute for Bob (Bob has no policy)
        vm.expectRevert(ITradeVault.NotAuthorizedAgent.selector);
        vm.prank(agent);
        vault.executeBuyFor(bob, p);
    }

    // 4. Policy expiry: exact validUntil succeeds; validUntil + 1 reverts PolicyExpired
    function test_ExecuteBuyFor_PolicyExpiryBoundary() public {
        ITradeVault.AgentPolicy memory policy = _setAliceDefaultPolicy();

        // Exact validUntil timestamp -> succeeds
        vm.warp(policy.validUntil);
        ITradeVault.BuyParams memory pExact = _defaultParams(keccak256("auto-valid-exact"));
        (,, uint256 effective) = vault.previewMinOut(pExact);
        router.setFixedAmountOut(effective);

        vm.prank(agent);
        assertEq(vault.executeBuyFor(alice, pExact), effective);

        // 1 second past validUntil -> PolicyExpired
        vm.warp(policy.validUntil + 1);
        ITradeVault.BuyParams memory pExpired = _defaultParams(keccak256("auto-expired"));
        vm.expectRevert(ITradeVault.PolicyExpired.selector);
        vm.prank(agent);
        vault.executeBuyFor(alice, pExpired);
    }

    // 5. Per-trade limit: exact maxAmountPerTrade succeeds; +1 reverts PolicyLimitExceeded
    function test_ExecuteBuyFor_PerTradeLimit() public {
        _setAliceDefaultPolicy(); // maxAmountPerTrade = 100 USDC

        ITradeVault.BuyParams memory pTooBig = _defaultParams(keccak256("auto-over-per-trade"));
        pTooBig.amountIn = 100 * 1e6 + 1;

        vm.expectRevert(ITradeVault.PolicyLimitExceeded.selector);
        vm.prank(agent);
        vault.executeBuyFor(alice, pTooBig);

        // Exact limit succeeds
        ITradeVault.BuyParams memory pExact = _defaultParams(keccak256("auto-exact-per-trade"));
        (,, uint256 effective) = vault.previewMinOut(pExact);
        router.setFixedAmountOut(effective);

        vm.prank(agent);
        assertEq(vault.executeBuyFor(alice, pExact), effective);
    }

    // 6. Daily limit enforced across trades and resets on next UTC day
    function test_ExecuteBuyFor_DailyLimitAndNextDayReset() public {
        _setAliceDefaultPolicy(); // maxAmountPerTrade = 100 USDC, dailyLimit = 250 USDC

        // Trade 1: 100 USDC -> spentToday = 100
        ITradeVault.BuyParams memory p1 = _defaultParams(keccak256("auto-day1-1"));
        (,, uint256 eff1) = vault.previewMinOut(p1);
        router.setFixedAmountOut(eff1);
        vm.prank(agent);
        vault.executeBuyFor(alice, p1);
        assertEq(vault.spentToday(alice), 100 * 1e6);

        // Trade 2: 100 USDC -> spentToday = 200
        ITradeVault.BuyParams memory p2 = _defaultParams(keccak256("auto-day1-2"));
        router.setFixedAmountOut(eff1);
        vm.prank(agent);
        vault.executeBuyFor(alice, p2);
        assertEq(vault.spentToday(alice), 200 * 1e6);

        // Trade 3: 51 USDC would push total to 251 > 250 -> PolicyLimitExceeded
        ITradeVault.BuyParams memory p3Over = _defaultParams(keccak256("auto-day1-3-over"));
        p3Over.amountIn = 51 * 1e6;
        p3Over.quoteOut = 16_320_000_000_000_000;
        vm.expectRevert(ITradeVault.PolicyLimitExceeded.selector);
        vm.prank(agent);
        vault.executeBuyFor(alice, p3Over);
        assertEq(vault.spentToday(alice), 200 * 1e6);

        // Trade 3 exact remaining 50 USDC -> spentToday = 250
        ITradeVault.BuyParams memory p3Exact = _defaultParams(keccak256("auto-day1-3-exact"));
        p3Exact.amountIn = 50 * 1e6;
        p3Exact.quoteOut = 16_000_000_000_000_000;
        (,, uint256 eff3) = vault.previewMinOut(p3Exact);
        router.setFixedAmountOut(eff3);
        vm.prank(agent);
        vault.executeBuyFor(alice, p3Exact);
        assertEq(vault.spentToday(alice), 250 * 1e6);

        // Any further trade on the same UTC day -> PolicyLimitExceeded
        ITradeVault.BuyParams memory p4SameDay = _defaultParams(keccak256("auto-day1-4"));
        p4SameDay.amountIn = 1;
        p4SameDay.quoteOut = 1;
        vm.expectRevert(ITradeVault.PolicyLimitExceeded.selector);
        vm.prank(agent);
        vault.executeBuyFor(alice, p4SameDay);

        // Advance into the next UTC day -> daily spend resets
        uint256 nextDayStart = ((block.timestamp / 1 days) + 1) * 1 days;
        vm.warp(nextDayStart);

        ITradeVault.BuyParams memory pNextDay = _defaultParams(keccak256("auto-day2-1"));
        (,, uint256 effNext) = vault.previewMinOut(pNextDay);
        router.setFixedAmountOut(effNext);
        vm.prank(agent);
        assertEq(vault.executeBuyFor(alice, pNextDay), effNext);

        assertEq(vault.spentDay(alice), nextDayStart / 1 days);
        assertEq(vault.spentToday(alice), pNextDay.amountIn);
    }

    // 7. Revoke clears policy, emits AgentRevoked, blocks subsequent executeBuyFor, and works while paused
    function test_RevokeAgent_BlocksFutureAutonomousTrades() public {
        _setAliceDefaultPolicy();

        vm.expectEmit(true, false, false, false, address(vault));
        emit ITradeVault.AgentRevoked(alice);
        vm.prank(alice);
        vault.revokeAgent();

        (address storedAgent,,,,, uint64 validUntil) = vault.policies(alice);
        assertEq(storedAgent, address(0));
        assertEq(validUntil, 0);

        ITradeVault.BuyParams memory p = _defaultParams(keccak256("auto-after-revoke"));
        vm.expectRevert(ITradeVault.NotAuthorizedAgent.selector);
        vm.prank(agent);
        vault.executeBuyFor(alice, p);

        // User can still revoke even when vault is paused
        _setAliceDefaultPolicy();
        vm.prank(owner);
        vault.pause();

        vm.prank(alice);
        vault.revokeAgent();
        (storedAgent,,,,,) = vault.policies(alice);
        assertEq(storedAgent, address(0));
    }

    // 8. Looser max price or looser slippage than policy reverts PolicyLimitExceeded; stricter succeeds
    function test_ExecuteBuyFor_RejectsLooserPriceOrSlippage_AllowsStricter() public {
        _setAliceDefaultPolicy(); // maxUsdcPerEthX6 = 3_200_000_000, maxSlippageBps = 100

        // Looser price (+1 above policy ceiling) -> PolicyLimitExceeded
        ITradeVault.BuyParams memory pLooserPrice = _defaultParams(keccak256("auto-loose-price"));
        pLooserPrice.maxUsdcPerEthX6 = 3_200_000_001;
        vm.expectRevert(ITradeVault.PolicyLimitExceeded.selector);
        vm.prank(agent);
        vault.executeBuyFor(alice, pLooserPrice);

        // Looser slippage (+1 bps above policy) -> PolicyLimitExceeded
        ITradeVault.BuyParams memory pLooserSlip = _defaultParams(keccak256("auto-loose-slip"));
        pLooserSlip.maxSlippageBps = 101;
        vm.expectRevert(ITradeVault.PolicyLimitExceeded.selector);
        vm.prank(agent);
        vault.executeBuyFor(alice, pLooserSlip);

        // Stricter price and stricter slippage -> allowed
        ITradeVault.BuyParams memory pStricter = _defaultParams(keccak256("auto-stricter"));
        pStricter.maxUsdcPerEthX6 = 3_100_000_000;
        pStricter.maxSlippageBps = 50;
        (,, uint256 effective) = vault.previewMinOut(pStricter);
        router.setFixedAmountOut(effective);

        vm.prank(agent);
        assertEq(vault.executeBuyFor(alice, pStricter), effective);
    }

    // 9. Autonomous shares effectiveMinOut protection, replay protection, and pause guard with manual mode
    function test_ExecuteBuyFor_EnforcesMinOutReplayAndPause() public {
        _setAliceDefaultPolicy();

        // 1 wei below effectiveMin reverts InsufficientOutput and rolls back spentToday
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("auto-shared-checks"));
        (,, uint256 effective) = vault.previewMinOut(p);
        router.setFixedAmountOut(effective - 1);

        vm.expectRevert(abi.encodeWithSelector(ITradeVault.InsufficientOutput.selector, effective - 1, effective));
        vm.prank(agent);
        vault.executeBuyFor(alice, p);
        assertEq(vault.spentToday(alice), 0);
        assertFalse(vault.executed(alice, p.requestId));

        // Exact effectiveMin succeeds
        router.setFixedAmountOut(effective);
        vm.prank(agent);
        vault.executeBuyFor(alice, p);
        assertTrue(vault.executed(alice, p.requestId));

        // Same requestId cannot be replayed by agent OR manually by user
        vm.expectRevert(ITradeVault.RequestAlreadyExecuted.selector);
        vm.prank(agent);
        vault.executeBuyFor(alice, p);

        vm.expectRevert(ITradeVault.RequestAlreadyExecuted.selector);
        vm.prank(alice);
        vault.executeBuy(p);

        // Pause blocks executeBuyFor
        vm.prank(owner);
        vault.pause();
        ITradeVault.BuyParams memory pPaused = _defaultParams(keccak256("auto-paused"));
        vm.expectRevert(Pausable.EnforcedPause.selector);
        vm.prank(agent);
        vault.executeBuyFor(alice, pPaused);
    }
}
