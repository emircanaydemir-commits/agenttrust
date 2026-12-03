// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { SafeERC20 } from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import { ISwapRouter02 } from "../interfaces/ISwapRouter02.sol";
import { MockERC20 } from "./MockERC20.sol";

/// @title MockSwapRouter
/// @notice Configurable SwapRouter02 mock for local anvil testing and Foundry unit tests.
contract MockSwapRouter is ISwapRouter02 {
    using SafeERC20 for IERC20;

    /// @notice Default mock price: 3,000 USDC per 1 WETH (6 decimals).
    uint256 public mockUsdcPerEthX6 = 3_000_000_000;

    /// @notice If non-zero, exactInputSingle outputs this fixed WETH amount.
    uint256 public fixedAmountOut;

    /// @notice Optional router-level minOut enforcement (off by default so TradeVault InsufficientOutput can be tested).
    bool public enforceMinOut;

    error RouterInsufficientOutput();

    function setFixedAmountOut(uint256 amountOut_) external {
        fixedAmountOut = amountOut_;
    }

    function setMockUsdcPerEthX6(uint256 usdcPerEthX6_) external {
        mockUsdcPerEthX6 = usdcPerEthX6_;
    }

    function setEnforceMinOut(bool enforce_) external {
        enforceMinOut = enforce_;
    }

    function exactInputSingle(ExactInputSingleParams calldata params)
        external
        payable
        override
        returns (uint256 amountOut)
    {
        IERC20(params.tokenIn).safeTransferFrom(msg.sender, address(this), params.amountIn);

        amountOut = fixedAmountOut > 0 ? fixedAmountOut : (params.amountIn * 1e18) / mockUsdcPerEthX6;

        if (enforceMinOut && amountOut < params.amountOutMinimum) {
            revert RouterInsufficientOutput();
        }

        uint256 available = IERC20(params.tokenOut).balanceOf(address(this));
        if (available >= amountOut) {
            IERC20(params.tokenOut).safeTransfer(params.recipient, amountOut);
        } else {
            MockERC20(params.tokenOut).mint(params.recipient, amountOut);
        }
    }
}
