// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test, console2 } from "forge-std/Test.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { Pausable } from "@openzeppelin/contracts/utils/Pausable.sol";

import { ITradeVault } from "../contracts/interfaces/ITradeVault.sol";
import { TradeVault } from "../contracts/TradeVault.sol";
import { MockERC20 } from "../contracts/mocks/MockERC20.sol";
import { MockSwapRouter } from "../contracts/mocks/MockSwapRouter.sol";

contract TradeVaultTest is Test {
    uint24 internal constant POOL_FEE = 500;
    uint256 internal constant INITIAL_USDC = 5_000 * 1e6;

    address internal owner = makeAddr("owner");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");

    MockERC20 internal usdc;
    MockERC20 internal weth;
    MockSwapRouter internal router;
    TradeVault internal vault;

    function setUp() public {
        vm.warp(1_765_000_000);

        usdc = new MockERC20("USD Coin", "USDC", 6);
        weth = new MockERC20("Wrapped Ether", "WETH", 18);
        // Note: MockSwapRouter.enforceMinOut defaults to false so TradeVault's own
        // InsufficientOutput check is directly exercised (real SwapRouter02 also enforces amountOutMinimum).
        router = new MockSwapRouter();
        vault = new TradeVault(address(usdc), address(weth), POOL_FEE, address(router), owner);

        usdc.mint(alice, INITIAL_USDC);
        vm.prank(alice);
        usdc.approve(address(vault), type(uint256).max);

        usdc.mint(bob, INITIAL_USDC);
        vm.prank(bob);
        usdc.approve(address(vault), type(uint256).max);
    }

    function _defaultParams(bytes32 requestId) internal view returns (ITradeVault.BuyParams memory) {
        return ITradeVault.BuyParams({
            requestId: requestId,
            amountIn: 100 * 1e6, // 100 USDC
            maxUsdcPerEthX6: 3_200_000_000, // 3,200 USDC / ETH -> floor = 31_250_000_000_000_000 wei
            quoteOut: 32_000_000_000_000_000, // 0.032 WETH
            maxSlippageBps: 100, // 1% -> userApproved = 31_680_000_000_000_000 wei (effective)
            deadline: block.timestamp + 90
        });
    }

    // 1. Successful swap sends WETH to msg.sender
    function test_ExecuteBuy_SucceedsAndSendsWethToMsgSender() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("req-1"));
        (,, uint256 effective) = vault.previewMinOut(p);
        uint256 expectedOut = 32_500_000_000_000_000;
        router.setFixedAmountOut(expectedOut);

        uint256 usdcBefore = usdc.balanceOf(alice);
        uint256 wethBefore = weth.balanceOf(alice);

        vm.expectEmit(true, true, false, true, address(vault));
        emit ITradeVault.SwapExecuted(alice, p.requestId, p.amountIn, expectedOut, effective, false);

        vm.prank(alice);
        uint256 amountOut = vault.executeBuy(p);

        assertEq(amountOut, expectedOut);
        assertEq(weth.balanceOf(alice) - wethBefore, expectedOut);
        assertEq(usdcBefore - usdc.balanceOf(alice), p.amountIn);
        assertTrue(vault.executed(alice, p.requestId));
    }

    // 2. Output == effectiveMin succeeds; effectiveMin - 1 reverts InsufficientOutput
    function test_ExecuteBuy_ExactEffectiveMinAccepted_OneWeiBelowReverts() public {
        ITradeVault.BuyParams memory p1 = _defaultParams(keccak256("req-exact"));
        (,, uint256 effective) = vault.previewMinOut(p1);

        router.setFixedAmountOut(effective);
        vm.prank(alice);
        uint256 out1 = vault.executeBuy(p1);
        assertEq(out1, effective);

        ITradeVault.BuyParams memory p2 = _defaultParams(keccak256("req-below"));
        router.setFixedAmountOut(effective - 1);
        vm.expectRevert(abi.encodeWithSelector(ITradeVault.InsufficientOutput.selector, effective - 1, effective));
        vm.prank(alice);
        vault.executeBuy(p2);
    }

    // 3. Expired deadline -> DeadlineExpired
    function test_RevertWhen_DeadlineExpired() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("req-expired"));
        p.deadline = block.timestamp - 1;

        vm.expectRevert(ITradeVault.DeadlineExpired.selector);
        vm.prank(alice);
        vault.executeBuy(p);
    }

    // 4. Reusing same requestId for same user -> RequestAlreadyExecuted
    function test_RevertWhen_RequestAlreadyExecuted() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("req-replay"));
        (,, uint256 effective) = vault.previewMinOut(p);
        router.setFixedAmountOut(effective);

        vm.prank(alice);
        vault.executeBuy(p);

        vm.expectRevert(ITradeVault.RequestAlreadyExecuted.selector);
        vm.prank(alice);
        vault.executeBuy(p);
    }

    // 5. Another user cannot spend Alice's funds
    function test_ExecuteBuy_CannotSpendAnotherUsersFunds() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("req-carol"));
        (,, uint256 effective) = vault.previewMinOut(p);
        router.setFixedAmountOut(effective);

        address carol = makeAddr("carol");
        uint256 aliceUsdcBefore = usdc.balanceOf(alice);

        // Carol has 0 USDC and 0 allowance; vault pulls strictly from msg.sender (carol)
        vm.expectRevert();
        vm.prank(carol);
        vault.executeBuy(p);

        assertEq(usdc.balanceOf(alice), aliceUsdcBefore);
        assertFalse(vault.executed(alice, p.requestId));
        assertFalse(vault.executed(carol, p.requestId));
    }

    // 6. Pause blocks executeBuy; non-owner cannot pause/unpause
    function test_PauseAndUnpause_OnlyOwner_BlocksExecuteBuy() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("req-pause"));
        (,, uint256 effective) = vault.previewMinOut(p);
        router.setFixedAmountOut(effective);

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, bob));
        vm.prank(bob);
        vault.pause();

        vm.prank(owner);
        vault.pause();

        vm.expectRevert(Pausable.EnforcedPause.selector);
        vm.prank(alice);
        vault.executeBuy(p);

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, bob));
        vm.prank(bob);
        vault.unpause();

        vm.prank(owner);
        vault.unpause();

        vm.prank(alice);
        uint256 out = vault.executeBuy(p);
        assertEq(out, effective);
    }

    // 7. Router allowance is 0 and vault holds 0 USDC & 0 WETH after swap
    function test_ExecuteBuy_ZeroRouterAllowanceAndZeroVaultBalanceAfterSwap() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("req-clean"));
        (,, uint256 effective) = vault.previewMinOut(p);
        router.setFixedAmountOut(effective);

        vm.prank(alice);
        vault.executeBuy(p);

        assertEq(usdc.allowance(address(vault), address(router)), 0);
        assertEq(usdc.balanceOf(address(vault)), 0);
        assertEq(weth.balanceOf(address(vault)), 0);
    }

    // 8. Slippage > 500 BPS -> SlippageTooHigh
    function test_RevertWhen_SlippageTooHigh() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("req-slip"));
        p.maxSlippageBps = 501;

        vm.expectRevert(ITradeVault.SlippageTooHigh.selector);
        vm.prank(alice);
        vault.executeBuy(p);
    }

    // ── Additional T22 Edge Case Tests ────────────────────────────────────────

    // 9. Exact deadline (block.timestamp == p.deadline) succeeds; +1s reverts DeadlineExpired
    function test_ExecuteBuy_ExactDeadlineSucceeds_OneSecondPastReverts() public {
        ITradeVault.BuyParams memory pExact = _defaultParams(keccak256("req-deadline-exact"));
        pExact.deadline = block.timestamp; // inclusive boundary per block.timestamp > p.deadline
        (,, uint256 effective) = vault.previewMinOut(pExact);
        router.setFixedAmountOut(effective);

        vm.prank(alice);
        uint256 out = vault.executeBuy(pExact);
        assertEq(out, effective);

        ITradeVault.BuyParams memory pPast = _defaultParams(keccak256("req-deadline-past"));
        pPast.deadline = block.timestamp;
        vm.warp(block.timestamp + 1);

        vm.expectRevert(ITradeVault.DeadlineExpired.selector);
        vm.prank(alice);
        vault.executeBuy(pPast);
    }

    // 10. Amount boundaries: 0 and MAX+1 revert InvalidAmount; 1 micro-USDC and MAX succeed
    function test_ExecuteBuy_AmountBoundaries() public {
        ITradeVault.BuyParams memory pZero = _defaultParams(keccak256("req-zero"));
        pZero.amountIn = 0;
        vm.expectRevert(ITradeVault.InvalidAmount.selector);
        vm.prank(alice);
        vault.executeBuy(pZero);

        ITradeVault.BuyParams memory pOver = _defaultParams(keccak256("req-over"));
        pOver.amountIn = vault.MAX_AMOUNT_IN() + 1;
        vm.expectRevert(ITradeVault.InvalidAmount.selector);
        vm.prank(alice);
        vault.executeBuy(pOver);

        // Min positive amount (1 micro-USDC)
        ITradeVault.BuyParams memory pMin = ITradeVault.BuyParams({
            requestId: keccak256("req-min-amount"),
            amountIn: 1,
            maxUsdcPerEthX6: 3_000_000_000,
            quoteOut: 333_333_334,
            maxSlippageBps: 500,
            deadline: block.timestamp + 90
        });
        (,, uint256 minEff) = vault.previewMinOut(pMin);
        router.setFixedAmountOut(minEff);
        vm.prank(alice);
        assertEq(vault.executeBuy(pMin), minEff);

        // Exact MAX_AMOUNT_IN (1,000 USDC)
        ITradeVault.BuyParams memory pMax = ITradeVault.BuyParams({
            requestId: keccak256("req-max-amount"),
            amountIn: vault.MAX_AMOUNT_IN(),
            maxUsdcPerEthX6: 3_200_000_000,
            quoteOut: 320_000_000_000_000_000,
            maxSlippageBps: 0,
            deadline: block.timestamp + 90
        });
        (,, uint256 maxEff) = vault.previewMinOut(pMax);
        router.setFixedAmountOut(maxEff);
        vm.prank(alice);
        assertEq(vault.executeBuy(pMax), maxEff);
    }

    // 11. maxUsdcPerEthX6 == 0 or quoteOut == 0 reverts InvalidPrice in executeBuy & previewMinOut
    function test_RevertWhen_MaxPriceOrQuoteOutIsZero() public {
        ITradeVault.BuyParams memory pNoPrice = _defaultParams(keccak256("req-no-price"));
        pNoPrice.maxUsdcPerEthX6 = 0;

        vm.expectRevert(ITradeVault.InvalidPrice.selector);
        vault.previewMinOut(pNoPrice);

        vm.expectRevert(ITradeVault.InvalidPrice.selector);
        vm.prank(alice);
        vault.executeBuy(pNoPrice);

        ITradeVault.BuyParams memory pNoQuote = _defaultParams(keccak256("req-no-quote"));
        pNoQuote.quoteOut = 0;

        vm.expectRevert(ITradeVault.InvalidPrice.selector);
        vault.previewMinOut(pNoQuote);

        vm.expectRevert(ITradeVault.InvalidPrice.selector);
        vm.prank(alice);
        vault.executeBuy(pNoQuote);
    }

    // 12. Even if backend submits a low quoteOut with max slippage, priceFloor enforces user's max price
    function test_ExecuteBuy_PriceFloorProtectsWhenQuoteOutIsArtificiallyLow() public {
        ITradeVault.BuyParams memory p = ITradeVault.BuyParams({
            requestId: keccak256("req-floor-guard"),
            amountIn: 100 * 1e6,
            maxUsdcPerEthX6: 3_200_000_000, // floor = 31_250_000_000_000_000 wei
            quoteOut: 20_000_000_000_000_000, // artificially low quote from backend
            maxSlippageBps: 500, // 5% -> userApproved = 19_000_000_000_000_000 wei
            deadline: block.timestamp + 90
        });

        (uint256 priceFloor, uint256 userApproved, uint256 effective) = vault.previewMinOut(p);
        assertEq(priceFloor, 31_250_000_000_000_000);
        assertEq(userApproved, 19_000_000_000_000_000);
        assertEq(effective, priceFloor);

        // Router outputs userApproved (far below priceFloor) -> TradeVault still rejects
        router.setFixedAmountOut(userApproved);
        vm.expectRevert(abi.encodeWithSelector(ITradeVault.InsufficientOutput.selector, userApproved, priceFloor));
        vm.prank(alice);
        vault.executeBuy(p);

        // Only output >= priceFloor succeeds
        router.setFixedAmountOut(priceFloor);
        vm.prank(alice);
        assertEq(vault.executeBuy(p), priceFloor);
    }

    // 13. InsufficientOutput rolls back user USDC, WETH, allowance, and executed flag atomically
    function test_ExecuteBuy_InsufficientOutputRollsBackUsdcAndExecutedFlag() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("req-rollback"));
        (,, uint256 effective) = vault.previewMinOut(p);

        uint256 usdcBefore = usdc.balanceOf(alice);
        uint256 wethBefore = weth.balanceOf(alice);

        router.setFixedAmountOut(effective - 1);
        vm.expectRevert(abi.encodeWithSelector(ITradeVault.InsufficientOutput.selector, effective - 1, effective));
        vm.prank(alice);
        vault.executeBuy(p);

        assertEq(usdc.balanceOf(alice), usdcBefore);
        assertEq(weth.balanceOf(alice), wethBefore);
        assertFalse(vault.executed(alice, p.requestId));
        assertEq(usdc.allowance(address(vault), address(router)), 0);

        // User can retry the same requestId once output meets effectiveMin
        router.setFixedAmountOut(effective);
        vm.prank(alice);
        assertEq(vault.executeBuy(p), effective);
        assertTrue(vault.executed(alice, p.requestId));
    }

    // 14. Replay protection is scoped per user: Alice executing reqId does not block Bob
    function test_ExecuteBuy_SameRequestIdAllowedForDifferentUsers() public {
        bytes32 sharedReqId = keccak256("shared-req-id");
        ITradeVault.BuyParams memory p = _defaultParams(sharedReqId);
        (,, uint256 effective) = vault.previewMinOut(p);
        router.setFixedAmountOut(effective);

        vm.prank(alice);
        vault.executeBuy(p);
        assertTrue(vault.executed(alice, sharedReqId));
        assertFalse(vault.executed(bob, sharedReqId));

        vm.prank(bob);
        uint256 bobOut = vault.executeBuy(p);
        assertEq(bobOut, effective);
        assertTrue(vault.executed(bob, sharedReqId));
    }

    // 15. Ownable2Step requires explicit acceptance by new owner & autonomous stubs remain unimplemented
    function test_Ownable2Step_AndAutonomousStubs() public {
        address newOwner = makeAddr("newOwner");

        vm.prank(owner);
        vault.transferOwnership(newOwner);
        assertEq(vault.owner(), owner);
        assertEq(vault.pendingOwner(), newOwner);

        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, bob));
        vm.prank(bob);
        vault.acceptOwnership();

        vm.prank(newOwner);
        vault.acceptOwnership();
        assertEq(vault.owner(), newOwner);

        vm.expectRevert("NOT_IMPLEMENTED");
        vault.revokeAgent();
    }

    // ── Demo Scene 3: On-Chain Min Output Protection ──────────────────────────

    /// @notice Demo Scene 3 (pass): exact effectiveMin output succeeds on-chain.
    function test_Demo_AcceptsExactEffectiveMin() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("demo-scene3-exact"));
        (uint256 priceFloor, uint256 userApproved, uint256 effective) = vault.previewMinOut(p);

        console2.log("Demo Scene 3 - priceFloor (wei):", priceFloor);
        console2.log("Demo Scene 3 - userApproved (wei):", userApproved);
        console2.log("Demo Scene 3 - effectiveMinOut (wei):", effective);

        router.setFixedAmountOut(effective);
        vm.prank(alice);
        uint256 received = vault.executeBuy(p);

        console2.log("Demo Scene 3 - received == effectiveMinOut -> PASS:", received);
        assertEq(received, effective);
    }

    /// @notice Demo Scene 3 (revert): 1 wei below effectiveMin reverts with InsufficientOutput.
    function test_Demo_RevertWhen_OutputOneWeiBelowMin() public {
        ITradeVault.BuyParams memory p = _defaultParams(keccak256("demo-scene3-revert"));
        (,, uint256 effective) = vault.previewMinOut(p);
        uint256 oneWeiBelow = effective - 1;

        console2.log("Demo Scene 3 - required effectiveMinOut (wei):", effective);
        console2.log("Demo Scene 3 - router output (1 wei below):", oneWeiBelow);

        router.setFixedAmountOut(oneWeiBelow);
        vm.expectRevert(abi.encodeWithSelector(ITradeVault.InsufficientOutput.selector, oneWeiBelow, effective));
        vm.prank(alice);
        vault.executeBuy(p);

        console2.log("Demo Scene 3 - TradeVault reverted with InsufficientOutput");
    }
}
