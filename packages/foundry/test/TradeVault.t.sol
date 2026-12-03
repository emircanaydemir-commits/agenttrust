// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { Test } from "forge-std/Test.sol";
import { Ownable } from "@openzeppelin/contracts/access/Ownable.sol";
import { Pausable } from "@openzeppelin/contracts/utils/Pausable.sol";

import { ITradeVault } from "../contracts/interfaces/ITradeVault.sol";
import { TradeVault } from "../contracts/TradeVault.sol";
import { MockERC20 } from "../contracts/mocks/MockERC20.sol";
import { MockSwapRouter } from "../contracts/mocks/MockSwapRouter.sol";

contract TradeVaultTest is Test {
    uint24 internal constant POOL_FEE = 3000;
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
        router = new MockSwapRouter();
        vault = new TradeVault(address(usdc), address(weth), POOL_FEE, address(router), owner);

        usdc.mint(alice, INITIAL_USDC);
        vm.prank(alice);
        usdc.approve(address(vault), type(uint256).max);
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
}
