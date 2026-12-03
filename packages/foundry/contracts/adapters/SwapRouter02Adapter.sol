// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import { IERC20 } from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import { ISwapRouter02 } from "../interfaces/ISwapRouter02.sol";

/// @title SwapRouter02Adapter
/// @notice Fixed-pair, fixed-route Uniswap v3 SwapRouter02 adapter (USDC -> WETH, exactInputSingle only).
abstract contract SwapRouter02Adapter {
    IERC20 public immutable USDC;
    IERC20 public immutable WETH;
    uint24 public immutable POOL_FEE;
    ISwapRouter02 public immutable ROUTER;

    error InvalidAdapterConfig();

    constructor(address usdc_, address weth_, uint24 poolFee_, address router_) {
        if (usdc_ == address(0) || weth_ == address(0) || router_ == address(0) || usdc_ == weth_ || poolFee_ == 0) {
            revert InvalidAdapterConfig();
        }
        USDC = IERC20(usdc_);
        WETH = IERC20(weth_);
        POOL_FEE = poolFee_;
        ROUTER = ISwapRouter02(router_);
    }

    function _swapExactInput(uint256 amountIn, uint256 minOut, address recipient)
        internal
        virtual
        returns (uint256 amountOut)
    {
        return ROUTER.exactInputSingle(
            ISwapRouter02.ExactInputSingleParams({
                tokenIn: address(USDC),
                tokenOut: address(WETH),
                fee: POOL_FEE,
                recipient: recipient,
                amountIn: amountIn,
                amountOutMinimum: minOut,
                sqrtPriceLimitX96: 0
            })
        );
    }
}
