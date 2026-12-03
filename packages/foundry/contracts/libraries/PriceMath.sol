// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PriceMath
/// @notice Deterministic ceiling-division pricing helpers shared with TypeScript (`lib/pricing/math.ts`).
library PriceMath {
    uint256 internal constant BPS_DENOMINATOR = 10_000;
    uint16 internal constant MAX_SLIPPAGE_BPS = 500;
    uint256 internal constant WETH_DECIMALS_SCALE = 1e18;

    error DivisionByZero();
    error InvalidSlippageBps();

    /// @notice Returns ceil(a / b), reverting if b == 0.
    function ceilDiv(uint256 a, uint256 b) internal pure returns (uint256) {
        if (b == 0) revert DivisionByZero();
        if (a == 0) return 0;
        return (a - 1) / b + 1;
    }

    /// @notice Minimum WETH (wei) required to respect the user's max USDC/ETH price (rounded up in user's favor).
    function priceFloorMinOut(uint256 amountIn, uint256 maxUsdcPerEthX6) internal pure returns (uint256) {
        return ceilDiv(amountIn * WETH_DECIMALS_SCALE, maxUsdcPerEthX6);
    }

    /// @notice Minimum WETH (wei) allowed by the quoted output minus max slippage (rounded up in user's favor).
    function userApprovedMinOut(uint256 quoteOut, uint16 maxSlippageBps) internal pure returns (uint256) {
        if (maxSlippageBps > MAX_SLIPPAGE_BPS) revert InvalidSlippageBps();
        return ceilDiv(quoteOut * (BPS_DENOMINATOR - maxSlippageBps), BPS_DENOMINATOR);
    }

    /// @notice Returns the stricter of priceFloor and userApproved.
    function effectiveMinOut(uint256 priceFloor, uint256 userApproved) internal pure returns (uint256) {
        return priceFloor >= userApproved ? priceFloor : userApproved;
    }

    /// @notice Computes quoted buy price in USDC per 1 ETH (6 decimals), rounded up.
    function quotedUsdcPerEthX6(uint256 amountIn, uint256 quoteOut) internal pure returns (uint256) {
        return ceilDiv(amountIn * WETH_DECIMALS_SCALE, quoteOut);
    }
}
